-- ═══════════════════════════════════════════════════════════════════════════
--  006 — Creator Opportunities (Stage 2)   (idempotent — safe to re-run)
--
--  Additive only. No column or table is dropped; no production data deleted.
--
--  Builds on 005's canonical opportunity entity (provenance + visibility).
--  There is still ONE opportunities row per campaign opportunity — creators,
--  brand members and Signal staff all read that same row through RLS.
--
--  1. Commercial detail columns on `opportunities` (category, compensation
--     type, deliverables, timeline, usage rights, exclusivity, location)
--  2. Interest state model on `opportunity_interests` (status + decline
--     reason + updated_at) — replaces "a row means interested"
--  3. RLS hardening: creators write only their own interest; staff may set
--     selection outcomes; brand members read interest for their own brand
--  4. opportunity_feed refreshed to carry the new columns
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 0. Preconditions ─────────────────────────────────────────────────────────
-- Requires 001 (base schema) and 005 (provenance + visibility). Fail early
-- with a readable message instead of a mid-file "column does not exist".

DO $$
BEGIN
  IF to_regclass('public.opportunity_interests') IS NULL THEN
    RAISE EXCEPTION
      'Migration 001_initial_schema.sql has not been applied. Run 001-004 first.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'opportunities' AND column_name = 'visibility'
  ) THEN
    RAISE EXCEPTION
      'Migration 005_creator_command_center.sql has not been applied. Run 005 before this file.';
  END IF;
END $$;

-- ── 1. Commercial detail on opportunities ────────────────────────────────────

ALTER TABLE opportunities
  -- Classification
  ADD COLUMN IF NOT EXISTS category      TEXT,   -- e.g. 'Beauty', 'Fitness'
  ADD COLUMN IF NOT EXISTS campaign_type TEXT,   -- e.g. 'UGC', 'Sponsored post', 'Ambassador'

  -- Compensation shape. pay_min/pay_max/currency already exist (001 + 005).
  -- 'tbc' is an honest state: the amount is genuinely not settled yet.
  ADD COLUMN IF NOT EXISTS compensation_type TEXT
    CHECK (compensation_type IN ('paid','gifted','paid_gifted','negotiable','tbc')),

  -- Structured deliverables: JSONB array of
  --   { "quantity": 1, "description": "Instagram Reel", "platform": "instagram" }
  -- An array (not scalar columns) because the count varies per campaign.
  ADD COLUMN IF NOT EXISTS deliverables_json JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Timeline. `deadline` (001) remains the RESPONSE deadline.
  ADD COLUMN IF NOT EXISTS content_deadline   DATE,
  ADD COLUMN IF NOT EXISTS expected_live_date DATE,
  ADD COLUMN IF NOT EXISTS location           TEXT,

  -- Usage rights — flat scalar columns rather than an opaque blob, so they
  -- stay queryable and each one is individually NULL-able ("not specified").
  ADD COLUMN IF NOT EXISTS usage_organic      BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_paid_media   BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_whitelisting BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_raw_files    BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_editing      BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_duration     TEXT,   -- e.g. '6 months'
  ADD COLUMN IF NOT EXISTS usage_territory    TEXT,   -- e.g. 'UK & Ireland'

  -- Exclusivity. All NULL = "no exclusivity specified" (never inferred).
  ADD COLUMN IF NOT EXISTS exclusivity_category  TEXT,
  ADD COLUMN IF NOT EXISTS exclusivity_duration  TEXT,
  ADD COLUMN IF NOT EXISTS exclusivity_territory TEXT;

-- Deliverables must be a JSON array, never an object or scalar
DO $$ BEGIN
  ALTER TABLE opportunities
    ADD CONSTRAINT opportunities_deliverables_is_array
    CHECK (jsonb_typeof(deliverables_json) = 'array');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 2. Interest state model ─────────────────────────────────────────────────
-- Before: the existence of a row meant "interested" and there was no way to
-- record a pass. Existing rows are backfilled to 'interested', preserving
-- their meaning exactly.

ALTER TABLE opportunity_interests
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'interested'
    CHECK (status IN ('interested','declined','selected','not_selected','withdrawn')),
  ADD COLUMN IF NOT EXISTS decline_reason TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DROP TRIGGER IF EXISTS opportunity_interests_updated_at ON opportunity_interests;
CREATE TRIGGER opportunity_interests_updated_at
  BEFORE UPDATE ON opportunity_interests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS opportunity_interests_creator_idx
  ON opportunity_interests(creator_id, status);
CREATE INDEX IF NOT EXISTS opportunity_interests_opportunity_idx
  ON opportunity_interests(opportunity_id, status);

-- NOTE: the composite PRIMARY KEY (opportunity_id, creator_id) from 001 is
-- what makes interest idempotent — an upsert can never create a second row
-- for the same creator/opportunity pair, however many times it is clicked.

-- ── 3. RLS ──────────────────────────────────────────────────────────────────
-- Creators own their interest row but must NOT be able to award themselves a
-- selection outcome. Splitting the old catch-all FOR ALL policy makes the
-- creator's writable surface explicit.

ALTER TABLE opportunity_interests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "opportunity_interests: own"           ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: staff read"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own read"      ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own insert"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own update"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own delete"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: staff all"     ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: brand read"    ON opportunity_interests;

CREATE POLICY "opportunity_interests: own read" ON opportunity_interests
  FOR SELECT USING (creator_id = auth.uid());

-- A creator may only register their own interest, only in one of the two
-- states a creator is allowed to author, and only on an opportunity they can
-- actually see (the opportunities SELECT policy decides that).
CREATE POLICY "opportunity_interests: own insert" ON opportunity_interests
  FOR INSERT WITH CHECK (
    creator_id = auth.uid()
    AND status IN ('interested','declined','withdrawn')
    AND EXISTS (SELECT 1 FROM opportunities o WHERE o.id = opportunity_id)
  );

CREATE POLICY "opportunity_interests: own update" ON opportunity_interests
  FOR UPDATE
  USING (creator_id = auth.uid())
  WITH CHECK (
    creator_id = auth.uid()
    AND status IN ('interested','declined','withdrawn')
  );

CREATE POLICY "opportunity_interests: own delete" ON opportunity_interests
  FOR DELETE USING (creator_id = auth.uid());

-- Signal staff: full operational access (recording selections, support fixes)
CREATE POLICY "opportunity_interests: staff all" ON opportunity_interests
  FOR ALL USING (is_agency_staff());

-- Brand members may read interest on their OWN brand's opportunities.
-- Foundation for the future Brand Portal; no brand UI ships in this stage.
CREATE POLICY "opportunity_interests: brand read" ON opportunity_interests
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM opportunities o
      WHERE o.id = opportunity_id AND is_brand_member(o.brand_id)
    )
  );

-- ── 4. Refresh opportunity_feed with the new columns ────────────────────────
-- security_invoker keeps the caller's RLS on the base table in force, so this
-- view never widens what a creator can read. Brand display fields still come
-- from the narrow definer functions added in 005 (creators cannot read the
-- brands table directly, and private brand contact fields are never exposed).

DROP VIEW IF EXISTS opportunity_feed;
CREATE VIEW opportunity_feed
WITH (security_invoker = true) AS
SELECT
  o.*,
  public_display_name(o.created_by)                  AS posted_by_name,
  public_brand_name(o.created_on_behalf_of_brand_id) AS on_behalf_of_brand_name,
  public_brand_logo(o.brand_id)                      AS brand_logo_url
FROM opportunities o;

-- ── 5. Realtime ─────────────────────────────────────────────────────────────

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE opportunity_interests;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
