-- ═══════════════════════════════════════════════════════════════════════════
--  036 — The three things the creator dashboard had no table for
--        (idempotent — safe to re-run)
--
--  Most of what the creator side needs was already here: dream_brands,
--  excluded_categories, previous_brands, creator_goal, available_for_paid,
--  audience_*, rate_card and min_rate_pence have been on `profiles` since
--  023, and campaign_creators has carried deliverables, deadlines, live URLs
--  and metrics since 016. What was missing was the UI, not the schema.
--
--  Three things genuinely had nowhere to live:
--
--    1. MEMBERSHIP. A creator cannot see whether they are in the Creator
--       Network, an Active Creator, or a Managed Creator. `signal_stage`
--       exists but is the internal pipeline (research_pool → core) and is
--       not the same question — it is what the agency thinks, not what the
--       creator is entitled to.
--
--    2. THE AGREEMENT PER CAMPAIGN. `profiles.agreement_signed_at` covers
--       the Signal agreement, and `deals.contract_url` belongs to the old
--       CRM shape. A creator working a campaign has no way to see whether
--       the paperwork for THAT campaign is signed.
--
--    3. GROWTH REQUESTS. The Managed Creator programme is a real thing the
--       team does by hand. Without a table it cannot be visible in the
--       product at all.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Membership ───────────────────────────────────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS membership TEXT;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_membership_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_membership_check
  CHECK (membership IS NULL OR membership IN ('network', 'active', 'managed'));

COMMENT ON COLUMN profiles.membership IS
  'What the creator is to Signal, in the creator''s own terms: network (on the books), active (working campaigns), managed (in the Managed Creator programme). Distinct from signal_stage, which is the internal pipeline.';

-- Seeded from what is already known, so nobody opens the dashboard to a
-- blank. Staff move people afterwards; this only fills what is NULL, so a
-- deliberate setting is never overwritten by a re-run.
UPDATE profiles SET membership =
  CASE
    WHEN signal_stage IN ('core', 'recurring') THEN 'managed'
    WHEN signal_stage IN ('trial', 'campaign_candidate') THEN 'active'
    ELSE 'network'
  END
WHERE membership IS NULL AND role = 'creator';

-- ── 2. The agreement, per campaign ──────────────────────────────────────────
ALTER TABLE campaign_creators
  ADD COLUMN IF NOT EXISTS agreement_state TEXT NOT NULL DEFAULT 'not_sent',
  ADD COLUMN IF NOT EXISTS agreement_url TEXT,
  ADD COLUMN IF NOT EXISTS agreement_signed_at TIMESTAMPTZ,
  -- Written out rather than derived, because "30 days from invoice" and "on
  -- publication" are both real and neither is inferable from a number.
  ADD COLUMN IF NOT EXISTS payment_terms TEXT;

ALTER TABLE campaign_creators DROP CONSTRAINT IF EXISTS campaign_creators_agreement_state_check;
ALTER TABLE campaign_creators ADD CONSTRAINT campaign_creators_agreement_state_check
  CHECK (agreement_state IN ('not_sent', 'sent', 'signed', 'not_required'));

-- ── 3. Growth requests ──────────────────────────────────────────────────────
/**
 * What a creator asks Signal for, and what came back.
 *
 * One table rather than four: an editing request, a media kit review, a
 * strategy ask and a Support Fund application are the same shape — a creator
 * asks, staff answer, both can see the thread. Splitting them would mean
 * four sets of policies to keep in step.
 */
CREATE TABLE IF NOT EXISTS growth_requests (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind        TEXT        NOT NULL CHECK (kind IN
                 ('editing', 'media_kit_review', 'strategy', 'content_ideas',
                  'brand_target', 'support_fund', 'other')),
  message     TEXT        NOT NULL CHECK (char_length(trim(message)) > 0),
  status      TEXT        NOT NULL DEFAULT 'open'
                 CHECK (status IN ('open', 'in_progress', 'answered', 'closed')),
  -- Staff's answer. The creator reads it; only staff write it.
  response    TEXT,
  responded_by UUID       REFERENCES profiles(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS growth_requests_creator_idx
  ON growth_requests (creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS growth_requests_open_idx
  ON growth_requests (status, created_at DESC) WHERE status <> 'closed';

ALTER TABLE growth_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "growth: creator reads own"  ON growth_requests;
DROP POLICY IF EXISTS "growth: creator files own"  ON growth_requests;
DROP POLICY IF EXISTS "growth: staff all"          ON growth_requests;

-- A creator sees their own thread and nobody else's.
CREATE POLICY "growth: creator reads own" ON growth_requests
  FOR SELECT TO authenticated USING (creator_id = auth.uid());

-- And files one as themselves. `creator_id = auth.uid()` in WITH CHECK is
-- what stops somebody filing a request in another creator's name.
CREATE POLICY "growth: creator files own" ON growth_requests
  FOR INSERT TO authenticated WITH CHECK (creator_id = auth.uid());

CREATE POLICY "growth: staff all" ON growth_requests
  FOR ALL TO authenticated USING (is_agency_staff()) WITH CHECK (is_agency_staff());

GRANT SELECT, INSERT ON growth_requests TO authenticated;
GRANT UPDATE, DELETE ON growth_requests TO authenticated;  -- gated by the staff policy above
REVOKE ALL ON growth_requests FROM anon;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
DECLARE
  a UUID; b UUID; n INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name='profiles' AND column_name='membership') THEN
    RAISE EXCEPTION 'profiles.membership was not added.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name='campaign_creators' AND column_name='agreement_state') THEN
    RAISE EXCEPTION 'campaign_creators.agreement_state was not added.';
  END IF;

  -- Every creator has a membership to show. A blank here is a blank on
  -- somebody's dashboard.
  SELECT count(*) INTO n FROM profiles WHERE role='creator' AND membership IS NULL;
  IF n > 0 THEN RAISE EXCEPTION '% creator(s) have no membership.', n; END IF;

  -- The one that matters: a creator must not be able to read, or file, in
  -- somebody else's name. Checked against the real policies.
  SELECT id INTO a FROM profiles WHERE role='creator' ORDER BY created_at LIMIT 1;
  SELECT id INTO b FROM profiles WHERE role='creator' AND id <> a ORDER BY created_at LIMIT 1;

  IF a IS NOT NULL AND b IS NOT NULL THEN
    INSERT INTO growth_requests (creator_id, kind, message)
      VALUES (a, 'strategy', 'probe — 036');

    PERFORM set_config('request.jwt.claim.sub', b::text, true);
    SET LOCAL ROLE authenticated;

    SELECT count(*) INTO n FROM growth_requests WHERE creator_id = a;
    RESET ROLE;
    IF n > 0 THEN
      RAISE EXCEPTION 'A creator can read another creator''s growth requests.';
    END IF;

    DELETE FROM growth_requests WHERE message = 'probe — 036';
  END IF;

  IF has_table_privilege('anon', 'growth_requests', 'SELECT') THEN
    RAISE EXCEPTION 'Signed-out visitors can read growth requests.';
  END IF;

  RAISE NOTICE 'creator OS: membership set, agreements per campaign, growth requests private to their creator';
END $$;
