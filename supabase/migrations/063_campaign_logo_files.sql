-- ═══════════════════════════════════════════════════════════════════════════
--  063 — Campaign logo and campaign files (idempotent, additive)
--
--  · opportunities.campaign_logo_url — the campaign's own logo, shown to
--    creators on the card and page. Must be an image Signal stores (public
--    avatars bucket), never an outside link.
--  · campaign_files — briefs, moodboards, product shots, guidelines. Stored
--    in a PRIVATE bucket ('campaign-files'). Staff see everything; a file
--    marked "show creators" can be opened by a creator only while they can
--    see that campaign. Nothing is public.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS campaign_logo_url TEXT;
ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_campaign_logo_check;
ALTER TABLE opportunities ADD CONSTRAINT opportunities_campaign_logo_check CHECK (
  campaign_logo_url IS NULL
  OR (campaign_logo_url ~ '^https://[a-z0-9.-]+/storage/v1/object/public/avatars/[A-Za-z0-9/_.-]+$' AND length(campaign_logo_url) <= 500));

-- Creators may only read the columns 031 allowed one by one; a column added
-- later is unreadable to them, and a `SELECT o.*` view over it then fails
-- outright for every creator (why the opportunity page said "isn't
-- available" while the list, on its fallback, worked). Re-allow every
-- column except the three confidential ones — safe to re-run.
DO $$
DECLARE cols TEXT;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'opportunities'
     AND column_name NOT IN ('internal_notes', 'budget_total', 'brand_approver_email');
  EXECUTE format('GRANT SELECT (%s) ON opportunities TO authenticated', cols);
END $$;

-- Creators read campaigns through these views; give them the logo.
-- open_opportunities: append-only change, so CREATE OR REPLACE is safe.
CREATE OR REPLACE VIEW open_opportunities WITH (security_invoker = true) AS
  SELECT
    id, brand_id, brand_name, title, description, platform, pay_min, pay_max,
    required_niche, required_tier, deadline, spots_available, spots_taken,
    created_by, created_at, updated_at, currency, created_by_role,
    created_on_behalf_of_brand_id, status, visibility, published_at,
    campaign_start, campaign_end, category, campaign_type, compensation_type,
    deliverables_json, content_deadline, expected_live_date, location,
    usage_organic, usage_paid_media, usage_whitelisting, usage_raw_files,
    usage_editing, usage_duration, usage_territory,
    exclusivity_category, exclusivity_duration, exclusivity_territory,
    stage, objective, target_audience, target_market, product_service,
    required_messages, prohibited_claims, reporting_expected,
    brand_approver_name, cancelled_reason,
    campaign_logo_url,
    COALESCE(campaign_logo_url, public_brand_logo(brand_id)) AS brand_logo_url
  FROM opportunities;
GRANT SELECT ON open_opportunities TO authenticated;

-- opportunity_feed was `SELECT o.*`, which includes the three confidential
-- columns creators may not read — so since 031 every creator's
-- `select('*')` on it failed. The list quietly fell back to
-- open_opportunities; the opportunity PAGE had no fallback and said "isn't
-- available". Rebuilt from the readable columns only (plus the logo).
DO $$
DECLARE cols TEXT;
BEGIN
  SELECT string_agg('o.' || quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'opportunities'
     AND column_name NOT IN ('internal_notes', 'budget_total', 'brand_approver_email');
  EXECUTE 'DROP VIEW IF EXISTS opportunity_feed';
  EXECUTE format($v$
    CREATE VIEW opportunity_feed WITH (security_invoker = true) AS
    SELECT %s,
      public_display_name(o.created_by)                  AS posted_by_name,
      public_brand_name(o.created_on_behalf_of_brand_id) AS on_behalf_of_brand_name,
      COALESCE(o.campaign_logo_url, public_brand_logo(o.brand_id)) AS brand_logo_url
    FROM opportunities o
  $v$, cols);
  EXECUTE 'GRANT SELECT ON opportunity_feed TO authenticated';
END $$;

-- Staff set the logo here (column grants keep the table itself narrow).
CREATE OR REPLACE FUNCTION set_campaign_logo(p_opportunity UUID, p_url TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can change a campaign logo.'; END IF;
  UPDATE opportunities SET campaign_logo_url = NULLIF(trim(p_url), ''), updated_at = now() WHERE id = p_opportunity;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such campaign.'; END IF;
END $$;
REVOKE ALL ON FUNCTION set_campaign_logo(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_campaign_logo(UUID, TEXT) TO authenticated;

-- ── Files ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS campaign_files (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id      UUID        NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  path                TEXT        NOT NULL UNIQUE CHECK (path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,160}$'),
  name                TEXT        NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  mime_type           TEXT        CHECK (mime_type IS NULL OR length(mime_type) <= 100),
  size_bytes          BIGINT      CHECK (size_bytes IS NULL OR size_bytes BETWEEN 0 AND 26214400),
  kind                TEXT        NOT NULL DEFAULT 'other' CHECK (kind IN ('brief', 'moodboard', 'product', 'guidelines', 'other')),
  visible_to_creators BOOLEAN     NOT NULL DEFAULT FALSE,
  uploaded_by         UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS campaign_files_opp_idx ON campaign_files (opportunity_id, created_at DESC);
ALTER TABLE campaign_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON campaign_files FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON campaign_files TO authenticated;

DROP POLICY IF EXISTS "campaign files: staff all" ON campaign_files;
CREATE POLICY "campaign files: staff all" ON campaign_files FOR ALL
  USING ((SELECT is_agency_staff())) WITH CHECK ((SELECT is_agency_staff()) AND uploaded_by = (SELECT auth.uid()));
-- A creator sees a shared file only for a campaign they can see (the
-- opportunities RLS decides that, not this policy).
DROP POLICY IF EXISTS "campaign files: creators see shared" ON campaign_files;
CREATE POLICY "campaign files: creators see shared" ON campaign_files FOR SELECT
  USING (visible_to_creators AND EXISTS (SELECT 1 FROM opportunities o WHERE o.id = campaign_files.opportunity_id));

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN RAISE NOTICE '063: no storage schema here — bucket skipped'; RETURN; END IF;
  INSERT INTO storage.buckets (id, name, public, file_size_limit)
  VALUES ('campaign-files', 'campaign-files', false, 25 * 1024 * 1024)
  ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit;

  EXECUTE 'DROP POLICY IF EXISTS "campaign-files: staff write" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "campaign-files: staff delete" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "campaign-files: read" ON storage.objects';
  EXECUTE $p$CREATE POLICY "campaign-files: staff write" ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'campaign-files' AND (SELECT public.is_agency_staff()))$p$;
  EXECUTE $p$CREATE POLICY "campaign-files: staff delete" ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'campaign-files' AND (SELECT public.is_agency_staff()))$p$;
  -- Reading (signed links) follows campaign_files' own rules above.
  EXECUTE $p$CREATE POLICY "campaign-files: read" ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'campaign-files' AND EXISTS (SELECT 1 FROM public.campaign_files f WHERE f.path = storage.objects.name))$p$;
END $$;
