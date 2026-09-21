-- ═══════════════════════════════════════════════════════════════════════════
--  021 — What the outside world may see
--        (idempotent — safe to re-run)
--
--  Two things Signal promises and could not do.
--
--  1. THE PUBLIC MEDIA KIT WAS BROKEN. PublicMediaKit runs
--     `from('profiles').select('*')` as `anon`, and `profiles` has policies
--     for "own read" and "staff read all" and nothing else. Every media kit
--     link a creator has ever sent a brand returned "permission denied" and
--     rendered the not-found state. Tested, not inferred.
--
--     The naive fix — an anon SELECT policy on profiles — is worse than the
--     bug, because `select('*')` would then hand an anonymous visitor email,
--     health_score, xp, manager_id and every other internal column. So the
--     page gets a function that returns a FIXED LIST of public fields, and
--     `profiles` stays closed to anon.
--
--  2. A BRAND COULD NOT SEE ANYTHING WITHOUT AN ACCOUNT. Signal is the
--     managed middle: it sources creators against a brief and takes work back
--     for approval. Both of those are conversations with somebody who does
--     not have a login and should not need one. Without a share link, a staff
--     member had to screenshot a lineup into an email.
--
--  WHY FUNCTIONS AND NOT ANON POLICIES, for both. A policy grants anon a
--  table and then tries to narrow it; every future column is exposed by
--  default and has to be remembered. A SECURITY DEFINER function grants
--  nothing and returns an explicit list, so a new column is private until
--  somebody deliberately adds it here. 013 already established this stance —
--  it revoked anon EXECUTE on every internal helper for exactly this reason.
--  These are the deliberate exceptions, and they are written to be read.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The public media kit ────────────────────────────────────────────────
--
-- Returns at most one row, and only for a creator who has been APPROVED.
-- A pending applicant is not a Signal creator yet and their page must not
-- imply otherwise; a rejected one must not have a page at all. That check is
-- here rather than in the client because the client is the thing being
-- protected from.

CREATE OR REPLACE FUNCTION public_media_kit(p_username TEXT)
RETURNS TABLE (
  full_name           TEXT,
  username            TEXT,
  niche               TEXT,
  niches              TEXT[],
  bio                 TEXT,
  location            TEXT,
  avatar_url          TEXT,
  banner_url          TEXT,
  instagram_handle    TEXT,
  tiktok_handle       TEXT,
  youtube_handle      TEXT,
  instagram_followers INTEGER,
  tiktok_followers    INTEGER,
  youtube_subscribers INTEGER,
  engagement_rate     NUMERIC
)
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT
    p.full_name, p.username, p.niche, p.niches, p.bio, p.location,
    p.avatar_url, p.banner_url,
    p.instagram_handle, p.tiktok_handle, p.youtube_handle,
    p.instagram_followers, p.tiktok_followers, p.youtube_subscribers,
    p.engagement_rate
  FROM profiles p
  WHERE lower(p.username) = lower(trim(p_username))
    AND p.approval_status = 'approved'
    AND p.role = 'creator'
  LIMIT 1;
$$;

-- Note what is NOT in that list: email, health_score, xp, level, tier,
-- manager_id, signal_stage, approval_status, joined_at, last_active. Adding a
-- column to `profiles` does not add it here.

REVOKE ALL ON FUNCTION public_media_kit(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_media_kit(TEXT) TO anon, authenticated;


-- ── 2. Share links ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS campaign_share_links (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID        NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  -- 'lineup' shows the brand who has been put forward.
  -- 'review'  shows the brand what has been submitted, and lets them respond.
  kind           TEXT        NOT NULL CHECK (kind IN ('lineup', 'review')),
  token          TEXT        NOT NULL UNIQUE,
  label          TEXT,
  created_by     UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  expires_at     TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  revoked_at     TIMESTAMPTZ,
  view_count     INTEGER     NOT NULL DEFAULT 0,
  last_viewed_at TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The reconciler pattern from 001: CREATE TABLE IF NOT EXISTS is a silent
-- no-op against an existing table of a different shape, which is exactly how
-- this project acquired a TEXT `role` column that a later migration expected
-- to be an enum. Never assume the table above was the one that got created.
DO $$
BEGIN
  IF to_regclass('public.campaign_share_links') IS NOT NULL THEN
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS label          TEXT;
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS expires_at     TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days');
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS revoked_at     TIMESTAMPTZ;
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS view_count     INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS last_viewed_at TIMESTAMPTZ;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_share_links_token       ON campaign_share_links(token);
CREATE INDEX IF NOT EXISTS idx_share_links_opportunity ON campaign_share_links(opportunity_id);

ALTER TABLE campaign_share_links ENABLE ROW LEVEL SECURITY;

-- Staff only. `anon` never touches this table directly — it reaches the data
-- through the functions below, which check the token themselves.
DROP POLICY IF EXISTS "share links: staff read"  ON campaign_share_links;
DROP POLICY IF EXISTS "share links: staff write" ON campaign_share_links;
CREATE POLICY "share links: staff read"  ON campaign_share_links FOR SELECT USING (is_agency_staff());
CREATE POLICY "share links: staff write" ON campaign_share_links FOR ALL    USING (is_agency_staff()) WITH CHECK (is_agency_staff());

GRANT SELECT, INSERT, UPDATE, DELETE ON campaign_share_links TO authenticated;


-- ── Minting a link ─────────────────────────────────────────────────────────
--
-- The token is 32 bytes from gen_random_bytes, base64url-encoded. Not a UUID:
-- a v4 UUID carries 122 bits and is often generated from a predictable clock
-- source, and this is the ONLY thing standing between an anonymous request
-- and a brand's campaign. 256 bits is not expensive.

CREATE OR REPLACE FUNCTION create_share_link(
  p_opportunity_id UUID,
  p_kind           TEXT,
  p_label          TEXT DEFAULT NULL,
  p_days           INTEGER DEFAULT 30
)
RETURNS TABLE (id UUID, token TEXT, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_token TEXT;
  v_days  INTEGER := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can create a share link.';
  END IF;
  IF p_kind NOT IN ('lineup', 'review') THEN
    RAISE EXCEPTION 'Unknown share link kind: %', p_kind;
  END IF;

  v_token := translate(encode(gen_random_bytes(32), 'base64'), '+/=', '-_');

  RETURN QUERY
  INSERT INTO campaign_share_links (opportunity_id, kind, token, label, created_by, expires_at)
  VALUES (p_opportunity_id, p_kind, v_token, NULLIF(trim(COALESCE(p_label, '')), ''),
          auth.uid(), NOW() + (v_days || ' days')::INTERVAL)
  RETURNING campaign_share_links.id, campaign_share_links.token, campaign_share_links.expires_at;
END;
$$;

REVOKE ALL ON FUNCTION create_share_link(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_share_link(UUID, TEXT, TEXT, INTEGER) TO authenticated;


-- ── Resolving a token ──────────────────────────────────────────────────────
--
-- Shared by both read functions. Returns the campaign id, or NULL when the
-- token is unknown, revoked or expired — the three are deliberately
-- indistinguishable to the caller, so a probe cannot tell "wrong token" from
-- "right token, expired" and learn that the campaign exists.

CREATE OR REPLACE FUNCTION resolve_share_token(p_token TEXT, p_kind TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  -- A short token is never valid, and refusing it early keeps an empty or
  -- one-character probe from touching the table at all.
  IF p_token IS NULL OR length(p_token) < 20 THEN RETURN NULL; END IF;

  UPDATE campaign_share_links
     SET view_count = view_count + 1, last_viewed_at = NOW()
   WHERE token = p_token
     AND kind = p_kind
     AND revoked_at IS NULL
     AND expires_at > NOW()
  RETURNING opportunity_id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION resolve_share_token(TEXT, TEXT) FROM PUBLIC, anon, authenticated;


-- ── The lineup a brand sees ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION shared_lineup(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
-- NOT STABLE: resolve_share_token records the view, and Postgres refuses a
-- write inside a non-volatile function.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign UUID;
  v_result   JSONB;
BEGIN
  v_campaign := resolve_share_token(p_token, 'lineup');
  IF v_campaign IS NULL THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'campaign', jsonb_build_object(
      'title',        o.title,
      'description',  o.description,
      'deliverables', o.deliverables_json
    ),
    'creators', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name',       p.full_name,
        'username',   p.username,
        'avatar_url', p.avatar_url,
        'niche',      p.niche,
        'niches',     p.niches,
        'bio',        p.bio,
        'location',   p.location,
        'instagram_followers', p.instagram_followers,
        'tiktok_followers',    p.tiktok_followers,
        'youtube_subscribers', p.youtube_subscribers,
        'engagement_rate',     p.engagement_rate
      ) ORDER BY p.full_name)
      FROM campaign_creators cc
      JOIN profiles p ON p.id = cc.creator_id
      WHERE cc.opportunity_id = v_campaign
        -- Only people actually being put forward. An invitation nobody has
        -- accepted is not a lineup, and showing it would misrepresent both
        -- the creator and the campaign's readiness.
        AND cc.state IN ('shortlisted', 'selected', 'in_production', 'delivered', 'live', 'complete')
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM opportunities o
  WHERE o.id = v_campaign;

  RETURN v_result;
END;
$$;

-- Deliberately NOT exposed on the lineup: every creator's fee, the commission
-- rate, internal notes, signal_stage, and the names of anyone who declined.
-- A brand sees who is being proposed, not how the sausage is priced.

REVOKE ALL ON FUNCTION shared_lineup(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shared_lineup(TEXT) TO anon, authenticated;


-- ── The content a brand reviews ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION shared_review(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
-- NOT STABLE: resolve_share_token records the view, and Postgres refuses a
-- write inside a non-volatile function.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign UUID;
  v_result   JSONB;
BEGIN
  v_campaign := resolve_share_token(p_token, 'review');
  IF v_campaign IS NULL THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'campaign', jsonb_build_object('title', o.title, 'description', o.description),
    'submissions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id',           ca.id,
        'creator',      p.full_name,
        'avatar_url',   p.avatar_url,
        'content_url',  ca.content_url,
        'caption',      ca.caption,
        'version',      ca.version,
        'brand_status', ca.brand_status,
        'submitted_at', ca.created_at
      ) ORDER BY ca.created_at DESC)
      FROM content_approvals ca
      JOIN campaign_creators cc ON cc.id = ca.campaign_creator_id
      JOIN profiles p ON p.id = ca.creator_id
      WHERE cc.opportunity_id = v_campaign
        -- Signal reviews first. Work that has not passed internal review is
        -- not shown to the brand, so the brand never sees a draft Signal
        -- would itself have sent back.
        AND ca.status = 'approved'
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM opportunities o
  WHERE o.id = v_campaign;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION shared_review(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shared_review(TEXT) TO anon, authenticated;


-- ── A brand's decision ─────────────────────────────────────────────────────
--
-- The only write an anonymous holder of a token can perform, and it is
-- narrow: brand_status and a note, on one submission, belonging to the one
-- campaign that token opens. It cannot touch `status` — Signal's own review
-- decision is not the brand's to overwrite.

CREATE OR REPLACE FUNCTION shared_review_decide(
  p_token       TEXT,
  p_approval_id UUID,
  p_decision    TEXT,
  p_note        TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign UUID;
  v_ok       BOOLEAN := FALSE;
BEGIN
  IF p_decision NOT IN ('approved', 'revision_requested') THEN
    RAISE EXCEPTION 'Unknown decision: %', p_decision;
  END IF;

  v_campaign := resolve_share_token(p_token, 'review');
  IF v_campaign IS NULL THEN RETURN FALSE; END IF;

  UPDATE content_approvals ca
     SET brand_status = p_decision,
         brand_feedback = NULLIF(trim(COALESCE(p_note, '')), ''),
         brand_reviewed_at = NOW()
    FROM campaign_creators cc
   WHERE ca.id = p_approval_id
     AND cc.id = ca.campaign_creator_id
     -- The token's campaign, not the one named in the request. A token for
     -- campaign A cannot decide a submission in campaign B by id.
     AND cc.opportunity_id = v_campaign
     AND ca.status = 'approved';

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

-- Columns the brand decision writes into. Added here rather than in 016 so
-- the brand's verdict is never confused with Signal's.
ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS brand_feedback    TEXT;
ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS brand_reviewed_at TIMESTAMPTZ;

REVOKE ALL ON FUNCTION shared_review_decide(TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shared_review_decide(TEXT, UUID, TEXT, TEXT) TO anon, authenticated;
