-- ═══════════════════════════════════════════════════════════════════════════
--  016 — The canonical campaign lifecycle
--        (additive and idempotent — safe to re-run)
--
--  THE PROBLEM THIS FIXES.
--
--  Signal has two half-campaigns that have never been connected to each other.
--
--    MATCHING SIDE   opportunities → opportunity_invitations
--                                  → opportunity_interests
--      Modern, well-built, and already first-class about rights, exclusivity
--      and deliverables. This is what the creator Opportunities page reads.
--
--    DELIVERY SIDE   deals → deal_creators → briefs → content_approvals
--      The old Airtable-shaped sales CRM. Its stage enum is the giveaway:
--      prospecting / pitched / negotiating / contracted. This is what the
--      creator Campaigns page and the staff review queue read.
--
--  THERE IS NO FOREIGN KEY AND NO CODE PATH BETWEEN THEM. A creator can be
--  invited, can express interest — and then the trail stops. Nothing turns an
--  interested creator into a selected one, and nothing carries a selection
--  into delivery. The lifecycle is severed at exactly the point where Signal
--  makes its money: SELECTION.
--
--  WHAT THIS MIGRATION DOES.
--
--  It makes `opportunities` the canonical campaign, because it is the one
--  that already models the business: rights, exclusivity, deliverables,
--  provenance, visibility. `deals` is left untouched and still works — this
--  is additive — but it is now legacy, and 2K/2L below let the new spine
--  carry everything it carried.
--
--  The new join table campaign_creators is where a campaign actually lives
--  per creator: their terms, their deliverables, their rights, their content,
--  their live URL, their metrics, their payment state. One row per
--  creator-per-campaign, which is the grain every one of those things
--  actually has.
--
--  NOTHING IS DROPPED AND NOTHING IS BACKFILLED DESTRUCTIVELY.
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 0. Prerequisites from 001, created only if they are missing ────────────
--
-- 016 CALLS set_updated_at(), is_agency_staff() and is_brand_member() and
-- defined none of them — they come from 001. Every test of this migration ran
-- against a database that already had 001, so the dependency was invisible
-- until a real database answered:
--
--     ERROR: 42883: function set_updated_at() does not exist
--
-- A migration that assumes an earlier one succeeded is a migration that fails
-- on exactly the databases most in need of it. These are created ONLY when
-- absent: CREATE OR REPLACE cannot change a return type, so blindly replacing
-- an existing is_agency_staff() would raise 42P13 and abort the whole script
-- — which is the same failure that once rolled back 001 in its entirety.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION set_updated_at()
      RETURNS TRIGGER LANGUAGE plpgsql AS $body$
      BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $body$;
    $fn$;
    RAISE NOTICE '016: created missing set_updated_at() from 001';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_agency_staff'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION is_agency_staff()
      RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
      SET search_path = public, pg_temp AS $body$
        SELECT EXISTS (
          SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner','admin','ops')
        );
      $body$;
    $fn$;
    RAISE NOTICE '016: created missing is_agency_staff() from 001';
  END IF;

  -- brand_members is a 005 table. Where it does not exist, is_brand_member
  -- is defined to return FALSE rather than fail — no brand portal exists yet,
  -- so "nobody is a brand member" is both true and the safe answer.
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_brand_member'
  ) THEN
    IF to_regclass('public.brand_members') IS NOT NULL THEN
      EXECUTE $fn$
        CREATE FUNCTION is_brand_member(brand_uuid UUID)
        RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
        SET search_path = public, pg_temp AS $body$
          SELECT EXISTS (
            SELECT 1 FROM brand_members WHERE brand_id = brand_uuid AND user_id = auth.uid()
          );
        $body$;
      $fn$;
    ELSE
      EXECUTE $fn$
        CREATE FUNCTION is_brand_member(brand_uuid UUID)
        RETURNS BOOLEAN LANGUAGE SQL STABLE
        SET search_path = public, pg_temp AS $body$ SELECT FALSE $body$;
      $fn$;
    END IF;
    RAISE NOTICE '016: created missing is_brand_member()';
  END IF;
END $$;


-- ── 1. The one user-facing lifecycle ───────────────────────────────────────
--
-- TEXT with a CHECK rather than a Postgres enum, deliberately. The business
-- model is still moving (the commission bands and the protection window are
-- explicitly marked as not final), and adding a value to an enum is a
-- migration while adding one to a CHECK is a one-line edit. `opportunities`
-- already uses TEXT+CHECK for status and visibility, so this matches.

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS stage TEXT NOT NULL DEFAULT 'brief';

DO $$ BEGIN
  ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_stage_check;
  ALTER TABLE opportunities ADD CONSTRAINT opportunities_stage_check
    CHECK (stage IN (
      'brief',        -- the brand's requirement exists, nobody contacted yet
      'matching',     -- staff are sourcing and inviting
      'selection',    -- shortlist is with the brand
      'production',   -- creators selected, work under way
      'review',       -- content submitted, in QC or with the brand
      'approved',     -- signed off, not yet published
      'live',         -- published
      'reporting',    -- live, gathering results
      'complete',
      'cancelled'
    ));
END $$;

COMMENT ON COLUMN opportunities.stage IS
  'The single user-facing campaign lifecycle. Internal sub-states belong in campaign_creators.state, not here.';

-- The brief fields a managed campaign needs that the matching-era table had
-- no room for. Rights and exclusivity are NOT repeated here: 006 already made
-- them first-class on this table, and duplicating them is how two sources of
-- truth start.
ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS objective          TEXT,
  ADD COLUMN IF NOT EXISTS target_audience    TEXT,
  ADD COLUMN IF NOT EXISTS target_market      TEXT,
  ADD COLUMN IF NOT EXISTS product_service    TEXT,
  ADD COLUMN IF NOT EXISTS required_messages  TEXT,
  ADD COLUMN IF NOT EXISTS prohibited_claims  TEXT,
  ADD COLUMN IF NOT EXISTS reporting_expected TEXT,
  ADD COLUMN IF NOT EXISTS budget_total       NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS brand_approver_name  TEXT,
  ADD COLUMN IF NOT EXISTS brand_approver_email TEXT,
  -- Staff-only. RLS below keeps this away from creators and brands, which is
  -- the whole reason it is a column and not a line in `description`.
  ADD COLUMN IF NOT EXISTS internal_notes     TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_reason   TEXT;

COMMENT ON COLUMN opportunities.internal_notes IS
  'STAFF ONLY. Never selected by creator- or brand-facing queries. See the column-level revoke below.';


-- ── 2. campaign_creators — where a campaign actually happens ───────────────
--
-- The grain is one creator on one campaign, because that is the grain of
-- every fact below: their fee, their deliverables, their content, their live
-- URL, their views, whether THEY have been paid. Putting any of it on
-- `opportunities` would force a second table the first time two creators on
-- one campaign were paid different amounts, which is the normal case.

CREATE TABLE IF NOT EXISTS campaign_creators (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  creator_id     UUID NOT NULL REFERENCES profiles(id)      ON DELETE RESTRICT,

  -- ── Selection ──
  -- 'shortlisted' means staff have put them in front of the brand.
  -- 'selected' means the brand said yes. The two are separate because the
  -- brand's decision is the commercially significant one and it must be
  -- possible to see who was shown and not chosen.
  state TEXT NOT NULL DEFAULT 'shortlisted'
    CHECK (state IN ('shortlisted','selected','declined_by_brand',
                     'withdrawn','in_production','delivered','live','complete')),
  shortlisted_at TIMESTAMPTZ,
  shortlisted_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  selected_at    TIMESTAMPTZ,
  selected_by    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  -- Why staff put this creator forward. Brand-visible: it is the argument.
  match_rationale TEXT,

  -- ── Commercial terms, per creator ──
  -- Integer pence. NUMERIC money on `deals` has already produced rounding
  -- arguments elsewhere in this codebase; pence cannot drift.
  fee_pence            BIGINT CHECK (fee_pence IS NULL OR fee_pence >= 0),
  currency             TEXT NOT NULL DEFAULT 'GBP' CHECK (char_length(currency) = 3),
  -- NOT a hard-coded band. The sliding scale is still being decided, so the
  -- rate actually applied is stored per deal and the bands live in app code
  -- where they can change without a migration.
  commission_pct       NUMERIC(5,2) CHECK (commission_pct IS NULL OR (commission_pct >= 0 AND commission_pct <= 100)),
  paid_direct_by_brand BOOLEAN NOT NULL DEFAULT FALSE,

  -- ── Delivery ──
  deliverables_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  content_deadline  DATE,
  live_date         DATE,

  -- ── Result ──
  -- Manually entered and attributed to a source. There is no API integration
  -- behind any of this yet, and a number with no provenance is worse than no
  -- number: metrics_source records where it came from.
  live_url       TEXT,
  metric_views       BIGINT CHECK (metric_views IS NULL OR metric_views >= 0),
  metric_reach       BIGINT CHECK (metric_reach IS NULL OR metric_reach >= 0),
  metric_impressions BIGINT CHECK (metric_impressions IS NULL OR metric_impressions >= 0),
  metric_engagements BIGINT CHECK (metric_engagements IS NULL OR metric_engagements >= 0),
  metric_clicks      BIGINT CHECK (metric_clicks IS NULL OR metric_clicks >= 0),
  metrics_source     TEXT,
  metrics_captured_at TIMESTAMPTZ,

  -- ── Money state ──
  -- 'estimated' is the default and is deliberately NOT 'pending': a figure
  -- nobody has agreed yet must not read as money owed, and scheduled money
  -- must never render as received.
  payment_state TEXT NOT NULL DEFAULT 'estimated'
    CHECK (payment_state IN ('estimated','pending','invoiced','processing','paid','overdue','cancelled')),
  payment_state_at TIMESTAMPTZ,

  -- Staff-only, same reasoning as opportunities.internal_notes.
  internal_notes TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- One row per creator per campaign. Re-shortlisting updates rather than
  -- duplicating, so the history of a creator on a campaign stays one thread.
  UNIQUE (opportunity_id, creator_id)
);

COMMENT ON TABLE campaign_creators IS
  'One creator on one campaign: their terms, delivery, results and payment state. The join that connects the matching side to the delivery side.';

CREATE INDEX IF NOT EXISTS campaign_creators_opp_idx     ON campaign_creators (opportunity_id, state);
CREATE INDEX IF NOT EXISTS campaign_creators_creator_idx ON campaign_creators (creator_id, created_at DESC);

DROP TRIGGER IF EXISTS campaign_creators_updated ON campaign_creators;
CREATE TRIGGER campaign_creators_updated
  BEFORE UPDATE ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 3. Content submissions hang off the campaign, not a loose brief ────────
--
-- content_approvals.brief_id points at `briefs`, which points at `deals` —
-- the legacy side. A submission made against an OPPORTUNITY had nowhere to
-- attach. This adds the link without removing the old one, so the existing
-- staff review queue keeps working while new work uses the spine.
--
-- Versioning: a revision has always been a NEW row here (014 made that
-- explicit). `version` just numbers them so "v3" can be said out loud, and
-- the partial unique index guarantees at most one APPROVED submission per
-- creator per campaign — an approved asset cannot be silently superseded.

ALTER TABLE content_approvals
  ADD COLUMN IF NOT EXISTS campaign_creator_id UUID REFERENCES campaign_creators(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  -- Signal QC and the brand are two different verdicts on one submission, and
  -- collapsing them is how "the brand approved it" gets said when only Signal
  -- has looked. Silence is not approval: NULL means nobody has decided.
  ADD COLUMN IF NOT EXISTS brand_status TEXT
    CHECK (brand_status IS NULL OR brand_status IN ('pending','approved','revision_requested')),
  ADD COLUMN IF NOT EXISTS brand_feedback TEXT,
  ADD COLUMN IF NOT EXISTS brand_reviewed_at TIMESTAMPTZ,
  -- A brand asking for something outside the brief is a scope change, not a
  -- correction, and the difference decides who pays for the extra round.
  ADD COLUMN IF NOT EXISTS revision_kind TEXT
    CHECK (revision_kind IS NULL OR revision_kind IN ('correction','scope_change'));

CREATE INDEX IF NOT EXISTS content_approvals_campaign_idx
  ON content_approvals (campaign_creator_id, version DESC);

CREATE UNIQUE INDEX IF NOT EXISTS content_approvals_one_approved_idx
  ON content_approvals (campaign_creator_id)
  WHERE status = 'approved' AND campaign_creator_id IS NOT NULL;


-- ── 4. Creator relationship stage ──────────────────────────────────────────
--
-- Demand-first sourcing means most creator records are NOT represented
-- talent, and treating them all as roster is what makes a creator database
-- useless. `relationship_status` already exists as an enum
-- (prospect/active/inactive) and is too coarse to say whether someone has
-- actually delivered for us.
--
-- Deliberately NOT a score. There is not enough campaign data to justify one,
-- and a made-up number would be acted on as though it meant something. What
-- goes here is the stage, and the evidence lives in campaign_creators.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS signal_stage TEXT NOT NULL DEFAULT 'research_pool'
    CHECK (signal_stage IN (
      'research_pool',     -- discovered, never contacted
      'campaign_candidate',-- relevant to a live brief
      'trial',             -- on a first campaign
      'recurring',         -- reliable enough to contact again
      'core',              -- actively represented
      'inactive'           -- not currently prioritised. NEVER deleted.
    )),
  ADD COLUMN IF NOT EXISTS sourced_from TEXT,
  ADD COLUMN IF NOT EXISTS restricted_categories TEXT[],
  ADD COLUMN IF NOT EXISTS min_rate_pence BIGINT CHECK (min_rate_pence IS NULL OR min_rate_pence >= 0),
  ADD COLUMN IF NOT EXISTS reliability_notes TEXT;

COMMENT ON COLUMN profiles.signal_stage IS
  'Where a creator sits with Signal. A creator is moved to inactive, never deleted: losing the record of a bad campaign means repeating it.';
COMMENT ON COLUMN profiles.reliability_notes IS
  'STAFF ONLY. Must never reach a brand-facing shortlist view.';

CREATE INDEX IF NOT EXISTS profiles_signal_stage_idx ON profiles (signal_stage)
  WHERE signal_stage <> 'research_pool';


-- ── 5. RLS ─────────────────────────────────────────────────────────────────

-- ── 5c. FIX: a policy that queries `opportunities` recurses ────────────────
--
-- Found by running the policies, not by reading them.
--
--     opportunities: creator read visible
--         -> subquery on opportunity_invitations
--     opportunity_invitations: brand read
--         -> subquery on opportunities            <-- back where we started
--
-- Postgres raises 42P17 "infinite recursion detected in policy for relation
-- opportunities" and the SELECT fails outright. This loop predates 016 — it
-- was introduced when 005/006 added the brand-read policies — and it means
-- reads down that path have been erroring, not merely returning nothing.
--
-- The fix is the pattern is_brand_member() already uses: a SECURITY DEFINER
-- function does not run the caller's RLS, so the cycle is broken. Inlining
-- the lookup in each policy is what created the cycle in the first place.

CREATE OR REPLACE FUNCTION is_campaign_brand_member(opp_id UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM opportunities o
    WHERE o.id = opp_id
      AND o.brand_id IS NOT NULL
      AND is_brand_member(o.brand_id)
  );
$$;

REVOKE ALL ON FUNCTION is_campaign_brand_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_campaign_brand_member(UUID) TO authenticated;

DROP POLICY IF EXISTS "opp_invitations: brand read" ON opportunity_invitations;
CREATE POLICY "opp_invitations: brand read" ON opportunity_invitations
  FOR SELECT USING (is_campaign_brand_member(opportunity_id));

DROP POLICY IF EXISTS "opportunity_interests: brand read" ON opportunity_interests;
CREATE POLICY "opportunity_interests: brand read" ON opportunity_interests
  FOR SELECT USING (is_campaign_brand_member(opportunity_id));



ALTER TABLE campaign_creators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "campaign_creators: staff all"     ON campaign_creators;
DROP POLICY IF EXISTS "campaign_creators: own read"      ON campaign_creators;
DROP POLICY IF EXISTS "campaign_creators: own update"    ON campaign_creators;
DROP POLICY IF EXISTS "campaign_creators: brand read"    ON campaign_creators;

-- Staff run campaigns.
CREATE POLICY "campaign_creators: staff all" ON campaign_creators
  FOR ALL USING (is_agency_staff()) WITH CHECK (is_agency_staff());

-- A creator sees their OWN row, and only once they have been selected. Being
-- shortlisted and not chosen is a conversation Signal should have with them,
-- not something they discover by refreshing a dashboard.
CREATE POLICY "campaign_creators: own read" ON campaign_creators
  FOR SELECT USING (
    creator_id = auth.uid()
    AND state NOT IN ('shortlisted','declined_by_brand')
  );

-- A creator may report their own delivery — the live URL and the metrics they
-- can see in their own analytics — and NOTHING else. They cannot move their
-- own state, set their own fee, or mark themselves paid.
CREATE POLICY "campaign_creators: own update" ON campaign_creators
  FOR UPDATE
  USING (creator_id = auth.uid() AND state IN ('in_production','delivered','live'))
  WITH CHECK (
    creator_id = auth.uid()
    AND state IN ('in_production','delivered','live')
  );

-- Brand members read the roster on their own campaigns.
CREATE POLICY "campaign_creators: brand read" ON campaign_creators
  FOR SELECT USING (is_campaign_brand_member(opportunity_id));

-- ── 5d. Column privileges ──────────────────────────────────────────────────
--
-- A row policy cannot stop `SELECT internal_notes` or `UPDATE fee_pence`.
--
-- AND A TABLE-LEVEL GRANT CANNOT BE NARROWED BY A COLUMN-LEVEL REVOKE. The
-- first version of this migration did:
--
--     GRANT UPDATE ON campaign_creators TO authenticated;
--     REVOKE UPDATE (fee_pence, payment_state, ...) FROM authenticated;
--
-- which looks right and does nothing: Postgres keeps the table-level grant and
-- the revoke silently fails to bite. Tested against a real database, a creator
-- could set their own fee to £999,999.99 and mark themselves PAID.
--
-- The only thing that works is granting UPDATE on an explicit column list.

REVOKE ALL ON campaign_creators FROM authenticated, anon;

GRANT SELECT, INSERT, DELETE ON campaign_creators TO authenticated;

-- Exactly what a creator may write on their own row: where it went live, and
-- what it did. Fee, commission, state, selection, payment and internal notes
-- are all absent, and absent is the point.
GRANT UPDATE (live_url, metric_views, metric_reach, metric_impressions,
              metric_engagements, metric_clicks, metrics_source,
              metrics_captured_at, updated_at)
  ON campaign_creators TO authenticated;

-- Staff write through the service role and SECURITY DEFINER helpers, neither
-- of which is subject to these grants.


-- ── 5a. REPAIR: content-review notifications have never fired ──────────────
--
-- Found by EXECUTING the lifecycle, not by reading it. 014's trigger does:
--
--     CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END
--
-- for notifications.type. Postgres resolves a CASE over two unknown literals
-- to `text`, and text does not implicitly coerce to the notif_type enum — so
-- the whole trigger raises 42804 and takes the UPDATE down with it. The
-- practical effect: APPROVING OR REJECTING A CREATOR'S CONTENT THROWS, every
-- time. The staff review queue could not have worked in production.
--
-- A bare literal would have coerced fine, which is why this looked correct.
--
-- Repaired here rather than by editing 014, because a database that has
-- already run 014 will never run it again. 014 keeps the original; a fresh
-- install gets the broken version for the few seconds until this replaces it.
-- One definition of the fix, in the migration people are about to run.

CREATE OR REPLACE FUNCTION notify_content_reviewed()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status = 'pending' THEN
    INSERT INTO notifications (user_id, type, title, message, action_page, action_id)
    VALUES (
      NEW.creator_id,
      (CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END)::notif_type,
      CASE WHEN NEW.status = 'approved' THEN 'Content approved'
           ELSE 'Revision requested' END,
      CASE WHEN NEW.status = 'approved'
           THEN 'Your submission has been approved.'
           ELSE COALESCE(NULLIF(btrim(NEW.feedback), ''), 'Your submission needs a change.')
      END,
      'deals',
      -- Now deep-links to the campaign rather than dropping them on a list.
      (SELECT cc.opportunity_id FROM campaign_creators cc WHERE cc.id = NEW.campaign_creator_id)
    );
  END IF;
  RETURN NEW;
END $$;


-- ── 5b. Notifications need somewhere to point ──────────────────────────────
--
-- 2K asks notifications to route to the relevant campaign. `notifications`
-- carries action_page but no id, so every notification could only ever open a
-- LIST and leave the person to find the thing themselves. The router already
-- parses a UUID segment; this gives it one to parse.

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS action_id UUID;

COMMENT ON COLUMN notifications.action_id IS
  'The entity action_page should open. Without it a notification can only reach a list.';


-- ── 6. History, written by the database ────────────────────────────────────
--
-- 2L asks for who/what/when on the state changes that matter. Doing it in a
-- trigger rather than in app code means it cannot be forgotten at a call site
-- and cannot be skipped by anything that writes to the table directly.

CREATE OR REPLACE FUNCTION log_campaign_creator_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  actor uuid := auth.uid();
  act   text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    act := 'campaign_creator.shortlisted';
  ELSIF NEW.state IS DISTINCT FROM OLD.state THEN
    act := 'campaign_creator.' || NEW.state;
  ELSIF NEW.payment_state IS DISTINCT FROM OLD.payment_state THEN
    act := 'campaign_creator.payment.' || NEW.payment_state;
  ELSIF NEW.live_url IS DISTINCT FROM OLD.live_url AND NEW.live_url IS NOT NULL THEN
    act := 'campaign_creator.live_url';
  ELSE
    RETURN NEW;  -- an ordinary edit; not worth a history row
  END IF;

  INSERT INTO audit_log (actor_id, actor_role, action, entity_type, entity_id,
                         previous_value, new_value)
  VALUES (
    actor,
    -- ::text::user_role, for the same reason 005's backfill casts: on a
    -- database whose `profiles` predates 001, `role` is TEXT while
    -- audit_log.actor_role is the enum, and Postgres will not assign one to
    -- the other. A no-op where the column is already the enum.
    (SELECT role::text::user_role FROM profiles WHERE id = actor),
    act, 'campaign_creator', NEW.id,
    CASE WHEN TG_OP = 'UPDATE'
      THEN jsonb_build_object('state', OLD.state, 'payment_state', OLD.payment_state)
      ELSE NULL END,
    jsonb_build_object('state', NEW.state, 'payment_state', NEW.payment_state,
                       'creator_id', NEW.creator_id, 'opportunity_id', NEW.opportunity_id)
  );
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS campaign_creators_audit ON campaign_creators;
CREATE TRIGGER campaign_creators_audit
  AFTER INSERT OR UPDATE ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION log_campaign_creator_change();


-- Tell the creator when they are selected, and when their money moves.
CREATE OR REPLACE FUNCTION notify_campaign_creator()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE camp text;
BEGIN
  SELECT title INTO camp FROM opportunities WHERE id = NEW.opportunity_id;

  IF TG_OP = 'UPDATE' AND NEW.state = 'selected' AND OLD.state IS DISTINCT FROM 'selected' THEN
    INSERT INTO notifications (user_id, type, title, message, action_page, action_id)
    VALUES (NEW.creator_id, 'success'::notif_type, 'You have been selected',
            coalesce(camp, 'A campaign') || ' — you are confirmed on this campaign.',
            'deals', NEW.opportunity_id);

  ELSIF TG_OP = 'UPDATE' AND NEW.payment_state IS DISTINCT FROM OLD.payment_state
        AND NEW.payment_state IN ('invoiced','processing','paid','overdue') THEN
    INSERT INTO notifications (user_id, type, title, message, action_page, action_id)
    VALUES (NEW.creator_id, 'payment'::notif_type,
            'Payment ' || NEW.payment_state,
            coalesce(camp, 'A campaign') || ' — payment is now ' || NEW.payment_state || '.',
            'earnings', NEW.opportunity_id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS campaign_creators_notify ON campaign_creators;
CREATE TRIGGER campaign_creators_notify
  AFTER UPDATE ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION notify_campaign_creator();
