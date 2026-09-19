-- ═══════════════════════════════════════════════════════════════════════════
--  005 — Creator Command Center foundation  (idempotent — safe to re-run)
--
--  Additive only. No destructive changes.
--
--  1. Stored currency on money-bearing entities (no more implicit GBP)
--  2. Opportunity provenance + lifecycle (ONE canonical entity for
--     creator / brand / Signal-team views — no per-role copies)
--  3. opportunity_invitations  (visibility = 'invited' support)
--  4. brand_members            (foundation for future Brand Portal users)
--  5. audit_log                (auditable staff/brand actions)
--  6. Visibility-aware RLS for opportunities (replaces read-all policy)
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 0. Preconditions ─────────────────────────────────────────────────────────
-- This migration builds on 001 (tables, enums, RLS helpers). If 001 has not
-- been applied, fail immediately with a readable message rather than a
-- confusing "type does not exist" error partway through.

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.opportunities') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_agency_staff') THEN
    RAISE EXCEPTION
      'Migration 001_initial_schema.sql has not been applied. Run 001, 002, 003 and 004 first, then re-run this file.';
  END IF;
END $$;

-- Self-heal the enum: present in 001, but recreate it if a partial run left
-- it missing, so this migration is safe to re-run in any order after 001.
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('owner','admin','ops','creator');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 1. Currency ──────────────────────────────────────────────────────────────
-- ISO-4217 code stored per record. Existing rows were priced in GBP.

ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'GBP'
    CHECK (char_length(currency) = 3);

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'GBP'
    CHECK (char_length(currency) = 3);

-- ── 2. Opportunity provenance + lifecycle ────────────────────────────────────
-- created_by (uuid) already exists from 001. These columns let the UI show
-- "Posted by Shane · Signal Agency · on behalf of Nike" from real
-- relationships, and let brand/creator/staff surfaces share one entity.

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS created_by_role user_role,
  ADD COLUMN IF NOT EXISTS created_on_behalf_of_brand_id UUID
    REFERENCES brands(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft','published','closed','archived')),
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'roster'
    CHECK (visibility IN ('roster','matched','invited','private')),
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS campaign_start DATE,
  ADD COLUMN IF NOT EXISTS campaign_end   DATE;

-- Backfill provenance + published_at for pre-existing rows
-- ::text::user_role, not a bare assignment. On a database whose `profiles`
-- predates 001, `role` is TEXT while this column is the enum, and Postgres
-- will not assign one to the other:
--
--     ERROR: column "created_by_role" is of type user_role but expression is
--            of type text
--
-- The round trip is a no-op where the column is already the enum, so this is
-- correct in both cases.
UPDATE opportunities o
SET created_by_role = p.role::text::user_role
FROM profiles p
WHERE o.created_by = p.id AND o.created_by_role IS NULL;

UPDATE opportunities
SET published_at = created_at
WHERE published_at IS NULL AND status = 'published';

-- updated_at trigger was missing on opportunities in 001
DROP TRIGGER IF EXISTS opportunities_updated_at ON opportunities;
CREATE TRIGGER opportunities_updated_at
  BEFORE UPDATE ON opportunities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS opportunities_feed_idx
  ON opportunities(status, visibility, deadline);
CREATE INDEX IF NOT EXISTS opportunities_brand_idx
  ON opportunities(brand_id);

-- ── 3. opportunity_invitations ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS opportunity_invitations (
  opportunity_id UUID        NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  creator_id     UUID        NOT NULL REFERENCES profiles(id)      ON DELETE CASCADE,
  invited_by     UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  message        TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (opportunity_id, creator_id)
);

CREATE INDEX IF NOT EXISTS opp_invitations_creator_idx
  ON opportunity_invitations(creator_id, created_at DESC);

-- ── 4. brand_members ─────────────────────────────────────────────────────────
-- Foundation for future Brand Portal users. A brand user is an auth user
-- linked to a brand here. No brand UI ships in this phase; the RLS below
-- already honours membership so the future portal consumes the same rows.

CREATE TABLE IF NOT EXISTS brand_members (
  user_id     UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  brand_id    UUID        NOT NULL REFERENCES brands(id)   ON DELETE CASCADE,
  member_role TEXT        NOT NULL DEFAULT 'member'
    CHECK (member_role IN ('owner','manager','member')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, brand_id)
);

CREATE OR REPLACE FUNCTION is_brand_member(brand_uuid UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM brand_members
    WHERE brand_id = brand_uuid AND user_id = auth.uid()
  );
$$;

ALTER TABLE brand_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brand_members: staff all" ON brand_members;
DROP POLICY IF EXISTS "brand_members: own read"  ON brand_members;

CREATE POLICY "brand_members: staff all" ON brand_members FOR ALL
  USING (is_agency_staff());
CREATE POLICY "brand_members: own read"  ON brand_members FOR SELECT
  USING (user_id = auth.uid());

-- ── 5. audit_log ─────────────────────────────────────────────────────────────
-- Append-only. Actors insert their own entries; only staff read; nobody
-- updates or deletes through the API (no policies for those verbs).

CREATE TABLE IF NOT EXISTS audit_log (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id       UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  actor_role     user_role,
  action         TEXT        NOT NULL,          -- e.g. 'opportunity.create'
  entity_type    TEXT        NOT NULL,          -- e.g. 'opportunity'
  entity_id      UUID,
  previous_value JSONB,
  new_value      JSONB,
  reason         TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON audit_log(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx  ON audit_log(actor_id, created_at DESC);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit: staff read" ON audit_log;
DROP POLICY IF EXISTS "audit: own insert" ON audit_log;

CREATE POLICY "audit: staff read" ON audit_log FOR SELECT
  USING (is_agency_staff());
CREATE POLICY "audit: own insert" ON audit_log FOR INSERT
  WITH CHECK (actor_id = auth.uid());

-- ── 6. Visibility-aware opportunity RLS ──────────────────────────────────────
-- Replaces the 001 policy that let every authenticated user read every
-- opportunity. Creators now only see published opportunities they are
-- eligible for; brand members see and manage their own brand's rows;
-- staff keep full access. ('matched' currently behaves like 'roster' —
-- the matching engine lands with the Opportunities stage.)

DROP POLICY IF EXISTS "opportunities: auth read"           ON opportunities;
DROP POLICY IF EXISTS "opportunities: staff write"         ON opportunities;
DROP POLICY IF EXISTS "opportunities: staff all"           ON opportunities;
DROP POLICY IF EXISTS "opportunities: creator read visible" ON opportunities;
DROP POLICY IF EXISTS "opportunities: brand read own"       ON opportunities;
DROP POLICY IF EXISTS "opportunities: brand insert own"     ON opportunities;
DROP POLICY IF EXISTS "opportunities: brand update own"     ON opportunities;

CREATE POLICY "opportunities: staff all" ON opportunities FOR ALL
  USING (is_agency_staff());

CREATE POLICY "opportunities: creator read visible" ON opportunities FOR SELECT
  USING (
    current_user_role() = 'creator'
    AND status = 'published'
    AND (
      visibility IN ('roster','matched')
      OR (
        visibility = 'invited'
        AND EXISTS (
          SELECT 1 FROM opportunity_invitations i
          WHERE i.opportunity_id = opportunities.id
            AND i.creator_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "opportunities: brand read own" ON opportunities FOR SELECT
  USING (is_brand_member(brand_id));

CREATE POLICY "opportunities: brand insert own" ON opportunities FOR INSERT
  WITH CHECK (is_brand_member(brand_id) AND created_by = auth.uid());

CREATE POLICY "opportunities: brand update own" ON opportunities FOR UPDATE
  USING (is_brand_member(brand_id));

-- invitations RLS
ALTER TABLE opportunity_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "opp_invitations: staff all"    ON opportunity_invitations;
DROP POLICY IF EXISTS "opp_invitations: creator read" ON opportunity_invitations;
DROP POLICY IF EXISTS "opp_invitations: brand read"   ON opportunity_invitations;

CREATE POLICY "opp_invitations: staff all" ON opportunity_invitations FOR ALL
  USING (is_agency_staff());
CREATE POLICY "opp_invitations: creator read" ON opportunity_invitations FOR SELECT
  USING (creator_id = auth.uid());
CREATE POLICY "opp_invitations: brand read" ON opportunity_invitations FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM opportunities o
    WHERE o.id = opportunity_id AND is_brand_member(o.brand_id)
  ));

-- ── 7. Poster display name (provenance rendering) ────────────────────────────
-- Creators cannot read other profiles (by design). This definer function
-- exposes ONLY the display name so opportunity cards can render
-- "Posted by <name>" from the real created_by relationship.

CREATE OR REPLACE FUNCTION public_display_name(uid UUID)
RETURNS TEXT LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT full_name FROM profiles WHERE id = uid;
$$;

REVOKE ALL ON FUNCTION public_display_name(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public_display_name(UUID) TO authenticated;

-- Same idea for brand display fields: creators cannot read the brands table
-- (staff-only RLS), but a brand's public name/logo are safe to render.
CREATE OR REPLACE FUNCTION public_brand_name(bid UUID)
RETURNS TEXT LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT name FROM brands WHERE id = bid;
$$;

CREATE OR REPLACE FUNCTION public_brand_logo(bid UUID)
RETURNS TEXT LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT logo_url FROM brands WHERE id = bid;
$$;

REVOKE ALL ON FUNCTION public_brand_name(UUID) FROM anon;
REVOKE ALL ON FUNCTION public_brand_logo(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public_brand_name(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public_brand_logo(UUID) TO authenticated;

-- Provenance-enriched projection. security_invoker keeps the caller's RLS
-- in force on the underlying opportunities table; display fields come from
-- the narrow definer functions above.
-- DROP-then-CREATE, not CREATE OR REPLACE. A replace can only APPEND
-- columns to a view; when a later migration adds a column to a base table
-- that this selects with *, the new column lands mid-list and Postgres
-- refuses with 'cannot change name of view column'. A view holds no data,
-- so dropping it costs nothing.
DROP VIEW IF EXISTS opportunity_feed CASCADE;
CREATE VIEW opportunity_feed
WITH (security_invoker = true) AS
SELECT
  o.*,
  public_display_name(o.created_by)                    AS posted_by_name,
  public_brand_name(o.created_on_behalf_of_brand_id)   AS on_behalf_of_brand_name,
  public_brand_logo(o.brand_id)                        AS brand_logo_url
FROM opportunities o;

-- ── 8. Realtime ──────────────────────────────────────────────────────────────

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE opportunities;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
