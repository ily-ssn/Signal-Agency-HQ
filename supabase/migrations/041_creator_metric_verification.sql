-- ═══════════════════════════════════════════════════════════════════════════
--  041 — Creator metrics with provenance, private evidence, Signal review
--        (idempotent — safe to re-run)
--
--  WHY. A creator's follower count, engagement or audience split was a
--  number they typed into their profile, and everything downstream treated
--  it as fact. Signal needs to know — and eventually tell a brand — which
--  figures it has actually checked. That is a property of each FIGURE, not
--  of the creator: Instagram followers can be verified while audience gender
--  is still only what the creator said.
--
--  WHAT.
--    creator_metrics         one row per (creator, platform, metric): the
--                            value, where it came from (creator / public /
--                            signal), its review status, when and by whom it
--                            was verified, and the evidence used. `as_of` and
--                            `verified_at` are dates, never a permanent
--                            truth: the app treats old verifications as due a
--                            refresh rather than assuming they still hold.
--    creator_evidence        screenshots/PDFs a creator submits. Kept after
--                            rejection (status, not deletion) so the history
--                            of what was checked stays readable.
--    creator_metric_log      who did what to which figure, and when.
--    storage creator-evidence  PRIVATE bucket. Creators write only into their
--                            own <uid>/ folder; staff read through short-lived
--                            signed URLs. No public URL exists for any file.
--
--  WHO CAN DO WHAT. Nothing writes these tables directly. Creators go
--  through set_my_metrics / submit_metric_evidence, which can never mark
--  anything verified; staff go through review_metric / review_evidence. A
--  creator changing a value always drops its verification — a verified
--  78,700 that is edited to 95,000 is not a verified 95,000.
--
--  BRANDS. public_media_kit_metrics returns values and a verification STATE
--  for approved creators only. It never returns evidence, file paths, notes
--  or reviewer identities.
--
--  COMPATIBILITY. profiles.instagram_followers / tiktok_followers /
--  youtube_subscribers / engagement_rate stay, and are kept in step, because
--  the roster, matching and the kit editor read them. Existing figures are
--  copied in as creator-provided, unverified. Nothing is deleted.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Tables ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS creator_metrics (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id           UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform             TEXT        NOT NULL CHECK (platform IN ('instagram', 'tiktok', 'youtube', 'all')),
  metric               TEXT        NOT NULL CHECK (metric IN (
                          'followers', 'engagement_rate', 'avg_views', 'avg_reach', 'avg_shorts_views',
                          'audience_gender', 'audience_age', 'audience_countries')),
  value_num            NUMERIC,
  value_text           TEXT        CHECK (value_text IS NULL OR length(value_text) <= 300),
  source               TEXT        NOT NULL DEFAULT 'creator' CHECK (source IN ('creator', 'public', 'signal')),
  status               TEXT        NOT NULL DEFAULT 'unverified'
                                   CHECK (status IN ('unverified', 'pending', 'verified', 'needs_update')),
  as_of                DATE,
  verified_at          TIMESTAMPTZ,
  verified_by          UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  verified_evidence_id UUID,
  review_note          TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (creator_id, platform, metric)
);

CREATE TABLE IF NOT EXISTS creator_evidence (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id   UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform     TEXT        NOT NULL CHECK (platform IN ('instagram', 'tiktok', 'youtube', 'all')),
  metric_keys  TEXT[]      NOT NULL,
  file_path    TEXT        NOT NULL,
  file_name    TEXT,
  mime_type    TEXT,
  size_bytes   INTEGER,
  note         TEXT        CHECK (note IS NULL OR length(note) <= 1000),
  status       TEXT        NOT NULL DEFAULT 'submitted'
                           CHECK (status IN ('submitted', 'accepted', 'rejected', 'info_requested')),
  reviewed_by  UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ,
  review_note  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS creator_metric_log (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  metric_id   UUID,
  evidence_id UUID,
  action      TEXT        NOT NULL,
  actor       UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  value_num   NUMERIC,
  value_text  TEXT,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creator_metrics_creator  ON creator_metrics(creator_id);
CREATE INDEX IF NOT EXISTS idx_creator_evidence_creator ON creator_evidence(creator_id);
CREATE INDEX IF NOT EXISTS idx_creator_evidence_open    ON creator_evidence(status) WHERE status = 'submitted';
CREATE INDEX IF NOT EXISTS idx_creator_metric_log       ON creator_metric_log(creator_id, created_at DESC);

ALTER TABLE creator_metrics    ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_evidence   ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_metric_log ENABLE ROW LEVEL SECURITY;

-- Read-only from the API. Every write goes through the functions below.
REVOKE ALL ON creator_metrics, creator_evidence, creator_metric_log FROM anon, authenticated, PUBLIC;
GRANT SELECT ON creator_metrics, creator_evidence, creator_metric_log TO authenticated;

DROP POLICY IF EXISTS "metrics: own or staff read"  ON creator_metrics;
DROP POLICY IF EXISTS "evidence: own or staff read" ON creator_evidence;
DROP POLICY IF EXISTS "metric log: own or staff read" ON creator_metric_log;
CREATE POLICY "metrics: own or staff read"  ON creator_metrics
  FOR SELECT TO authenticated USING (creator_id = auth.uid() OR is_agency_staff());
CREATE POLICY "evidence: own or staff read" ON creator_evidence
  FOR SELECT TO authenticated USING (creator_id = auth.uid() OR is_agency_staff());
CREATE POLICY "metric log: own or staff read" ON creator_metric_log
  FOR SELECT TO authenticated USING (creator_id = auth.uid() OR is_agency_staff());

-- ── Private evidence bucket ─────────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('creator-evidence', 'creator-evidence', false, 10 * 1024 * 1024,
        ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'application/pdf'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "evidence files: own folder insert" ON storage.objects;
DROP POLICY IF EXISTS "evidence files: own or staff read" ON storage.objects;
-- Insert only: no update or delete for anyone through the API, so a file
-- that was reviewed is the file that stays on record.
CREATE POLICY "evidence files: own folder insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'creator-evidence' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "evidence files: own or staff read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'creator-evidence'
         AND ((storage.foldername(name))[1] = auth.uid()::text OR is_agency_staff()));

-- ── Keeping the legacy profile columns in step ──────────────────────────────

CREATE OR REPLACE FUNCTION sync_profile_metric(p_creator UUID, p_platform TEXT, p_metric TEXT, p_value NUMERIC)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_metric = 'followers' AND p_platform = 'instagram' THEN
    UPDATE profiles SET instagram_followers = COALESCE(p_value, 0)::INTEGER WHERE id = p_creator;
  ELSIF p_metric = 'followers' AND p_platform = 'tiktok' THEN
    UPDATE profiles SET tiktok_followers = COALESCE(p_value, 0)::INTEGER WHERE id = p_creator;
  ELSIF p_metric = 'followers' AND p_platform = 'youtube' THEN
    UPDATE profiles SET youtube_subscribers = COALESCE(p_value, 0)::INTEGER WHERE id = p_creator;
  ELSIF p_metric = 'engagement_rate' AND p_platform = 'all' THEN
    UPDATE profiles SET engagement_rate = p_value WHERE id = p_creator;
  END IF;
END $$;
REVOKE ALL ON FUNCTION sync_profile_metric(UUID, TEXT, TEXT, NUMERIC) FROM PUBLIC, anon, authenticated;

-- ── Creator: enter or change figures ────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_my_metrics(p_items JSONB)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me UUID := auth.uid();
  it JSONB;
  v_platform TEXT; v_metric TEXT; v_num NUMERIC; v_text TEXT;
  cur creator_metrics%ROWTYPE;
  changed INTEGER := 0;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = me AND role = 'creator') THEN
    RAISE EXCEPTION 'Only creators can set their own analytics.';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) > 40 THEN
    RAISE EXCEPTION 'Send a list of at most 40 figures.';
  END IF;

  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_platform := it->>'platform';
    v_metric   := it->>'metric';
    v_num      := NULLIF(it->>'value_num', '')::NUMERIC;
    v_text     := NULLIF(trim(COALESCE(it->>'value_text', '')), '');
    IF v_num IS NOT NULL AND (v_num < 0 OR v_num > 1e10) THEN RAISE EXCEPTION 'That number is out of range.'; END IF;
    IF v_metric = 'engagement_rate' AND v_num > 100 THEN RAISE EXCEPTION 'Engagement is a percentage.'; END IF;

    SELECT * INTO cur FROM creator_metrics WHERE creator_id = me AND platform = v_platform AND metric = v_metric;

    IF v_num IS NULL AND v_text IS NULL THEN
      -- Cleared. A verified figure is not deleted by clearing a box — it is
      -- simply no longer claimed; the row goes, the log keeps the history.
      IF FOUND THEN
        DELETE FROM creator_metrics WHERE id = cur.id;
        INSERT INTO creator_metric_log (creator_id, metric_id, action, actor)
        VALUES (me, cur.id, 'creator_cleared', me);
        PERFORM sync_profile_metric(me, v_platform, v_metric, NULL);
        changed := changed + 1;
      END IF;
      CONTINUE;
    END IF;

    IF FOUND AND cur.value_num IS NOT DISTINCT FROM v_num AND cur.value_text IS NOT DISTINCT FROM v_text THEN
      CONTINUE;  -- unchanged: verification, if any, stands
    END IF;

    INSERT INTO creator_metrics (creator_id, platform, metric, value_num, value_text, source, status, as_of, updated_at)
    VALUES (me, v_platform, v_metric, v_num, v_text, 'creator', 'unverified', CURRENT_DATE, NOW())
    ON CONFLICT (creator_id, platform, metric) DO UPDATE
      SET value_num = EXCLUDED.value_num, value_text = EXCLUDED.value_text,
          source = 'creator', status = 'unverified', as_of = CURRENT_DATE,
          verified_at = NULL, verified_by = NULL, verified_evidence_id = NULL,
          review_note = NULL, updated_at = NOW()
    RETURNING * INTO cur;

    INSERT INTO creator_metric_log (creator_id, metric_id, action, actor, value_num, value_text)
    VALUES (me, cur.id, 'creator_set', me, v_num, v_text);
    PERFORM sync_profile_metric(me, v_platform, v_metric, v_num);
    changed := changed + 1;
  END LOOP;
  RETURN changed;
END $$;

-- ── Creator: submit evidence for figures ────────────────────────────────────

CREATE OR REPLACE FUNCTION submit_metric_evidence(
  p_platform TEXT, p_metrics TEXT[], p_path TEXT,
  p_file_name TEXT, p_mime TEXT, p_size INTEGER, p_note TEXT
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me UUID := auth.uid();
  v_id UUID;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  -- The file must be one this creator uploaded into their own folder.
  IF p_path IS NULL OR split_part(p_path, '/', 1) <> me::text OR p_path LIKE '%..%' THEN
    RAISE EXCEPTION 'That file is not yours to submit.';
  END IF;
  IF p_metrics IS NULL OR array_length(p_metrics, 1) IS NULL THEN
    RAISE EXCEPTION 'Say which figures the screenshot shows.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_metrics) m
             WHERE NOT EXISTS (SELECT 1 FROM creator_metrics
                               WHERE creator_id = me AND platform = p_platform AND metric = m)) THEN
    RAISE EXCEPTION 'Enter the figure first, then add the evidence for it.';
  END IF;

  INSERT INTO creator_evidence (creator_id, platform, metric_keys, file_path, file_name, mime_type, size_bytes, note)
  VALUES (me, p_platform, p_metrics, p_path, left(p_file_name, 200), left(p_mime, 80), p_size, NULLIF(trim(p_note), ''))
  RETURNING id INTO v_id;

  -- Waiting for review. A figure already verified stays verified until
  -- Signal looks — new evidence refreshes it, it does not demote it.
  UPDATE creator_metrics SET status = 'pending', review_note = NULL, updated_at = NOW()
   WHERE creator_id = me AND platform = p_platform AND metric = ANY (p_metrics) AND status <> 'verified';

  INSERT INTO creator_metric_log (creator_id, evidence_id, action, actor, note)
  VALUES (me, v_id, 'evidence_submitted', me, array_to_string(p_metrics, ', '));
  RETURN v_id;
END $$;

-- ── Staff: decide on one figure ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION review_metric(
  p_metric UUID, p_action TEXT, p_value_num NUMERIC, p_value_text TEXT,
  p_evidence UUID, p_note TEXT, p_as_of DATE
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  cur creator_metrics%ROWTYPE;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can review analytics.'; END IF;
  SELECT * INTO cur FROM creator_metrics WHERE id = p_metric FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such figure.'; END IF;
  IF p_evidence IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM creator_evidence WHERE id = p_evidence AND creator_id = cur.creator_id) THEN
    RAISE EXCEPTION 'That evidence belongs to a different creator.';
  END IF;

  IF p_action = 'verify' THEN
    UPDATE creator_metrics SET
      -- Staff may correct the figure to what the evidence actually shows.
      value_num = COALESCE(p_value_num, value_num),
      value_text = COALESCE(NULLIF(trim(p_value_text), ''), value_text),
      source = 'signal', status = 'verified',
      as_of = COALESCE(p_as_of, CURRENT_DATE),
      verified_at = NOW(), verified_by = auth.uid(), verified_evidence_id = p_evidence,
      review_note = NULLIF(trim(p_note), ''), updated_at = NOW()
    WHERE id = p_metric RETURNING * INTO cur;
    PERFORM sync_profile_metric(cur.creator_id, cur.platform, cur.metric, cur.value_num);
  ELSIF p_action = 'needs_update' THEN
    IF NULLIF(trim(p_note), '') IS NULL THEN RAISE EXCEPTION 'Say what needs updating.'; END IF;
    UPDATE creator_metrics SET status = 'needs_update', review_note = trim(p_note), updated_at = NOW()
     WHERE id = p_metric RETURNING * INTO cur;
  ELSE
    RAISE EXCEPTION 'Unknown action.';
  END IF;

  INSERT INTO creator_metric_log (creator_id, metric_id, evidence_id, action, actor, value_num, value_text, note)
  VALUES (cur.creator_id, cur.id, p_evidence, 'staff_' || p_action, auth.uid(), cur.value_num, cur.value_text, NULLIF(trim(p_note), ''));
END $$;

-- ── Staff: decide on a piece of evidence ────────────────────────────────────

CREATE OR REPLACE FUNCTION review_evidence(p_evidence UUID, p_action TEXT, p_note TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev creator_evidence%ROWTYPE;
  v_status TEXT;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can review evidence.'; END IF;
  SELECT * INTO ev FROM creator_evidence WHERE id = p_evidence FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such evidence.'; END IF;

  v_status := CASE p_action WHEN 'accept' THEN 'accepted' WHEN 'reject' THEN 'rejected'
                            WHEN 'request_info' THEN 'info_requested' END;
  IF v_status IS NULL THEN RAISE EXCEPTION 'Unknown action.'; END IF;
  IF v_status <> 'accepted' AND NULLIF(trim(p_note), '') IS NULL THEN
    RAISE EXCEPTION 'Tell the creator why, so they can fix it.';
  END IF;

  -- Status, never deletion: rejected evidence stays on record.
  UPDATE creator_evidence SET status = v_status, reviewed_by = auth.uid(), reviewed_at = NOW(),
         review_note = NULLIF(trim(p_note), '')
   WHERE id = p_evidence;

  IF v_status <> 'accepted' THEN
    UPDATE creator_metrics SET status = 'needs_update', review_note = trim(p_note), updated_at = NOW()
     WHERE creator_id = ev.creator_id AND platform = ev.platform
       AND metric = ANY (ev.metric_keys) AND status = 'pending';
  END IF;

  INSERT INTO creator_metric_log (creator_id, evidence_id, action, actor, note)
  VALUES (ev.creator_id, ev.id, 'evidence_' || v_status, auth.uid(), NULLIF(trim(p_note), ''));
END $$;

REVOKE ALL ON FUNCTION set_my_metrics(JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION submit_metric_evidence(TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION review_metric(UUID, TEXT, NUMERIC, TEXT, UUID, TEXT, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION review_evidence(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_my_metrics(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION submit_metric_evidence(TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION review_metric(UUID, TEXT, NUMERIC, TEXT, UUID, TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION review_evidence(UUID, TEXT, TEXT) TO authenticated;

-- ── Brand-facing: figures and their state, never the evidence ──────────────

DROP FUNCTION IF EXISTS public_media_kit_metrics(TEXT); -- 061 widened it; a re-run must be able to recreate this shape
CREATE OR REPLACE FUNCTION public_media_kit_metrics(p_username TEXT)
RETURNS TABLE (platform TEXT, metric TEXT, value_num NUMERIC, value_text TEXT, state TEXT, verified_on DATE)
LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  SELECT m.platform, m.metric, m.value_num, m.value_text,
         CASE WHEN m.status = 'verified' THEN 'verified'
              WHEN m.source = 'public'    THEN 'public'
              ELSE 'creator' END,
         CASE WHEN m.status = 'verified' THEN m.verified_at::date END
  FROM creator_metrics m
  JOIN profiles p ON p.id = m.creator_id
  WHERE lower(p.username) = lower(trim(p_username))
    AND p.approval_status = 'approved'
    AND p.role = 'creator';
$$;

-- The kit's supporting details: what they make and who they have worked
-- with. Same approved-only rule as public_media_kit (021).
CREATE OR REPLACE FUNCTION public_media_kit_details(p_username TEXT)
RETURNS TABLE (content_formats TEXT[], languages TEXT[], previous_brands TEXT, youtube_handle TEXT)
LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  SELECT p.content_formats, p.languages, p.previous_brands, p.youtube_handle
  FROM profiles p
  WHERE lower(p.username) = lower(trim(p_username))
    AND p.approval_status = 'approved'
    AND p.role = 'creator'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public_media_kit_metrics(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public_media_kit_details(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_media_kit_metrics(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public_media_kit_details(TEXT) TO anon, authenticated;

-- ── Bring existing figures across, as what they are: creator-provided ──────
-- Re-runs of this file happen (RUN_NEXT). The shape check added in 042 runs
-- BEFORE the ON CONFLICT decides to skip a row, and legacy free text such as
-- "72% women" is exactly what this step preserves — so it is paused for the
-- copy and restored straight after. Historical values are kept as written.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'check_metric_shape') THEN
    ALTER TABLE creator_metrics DISABLE TRIGGER check_metric_shape;
  END IF;
END $$;

INSERT INTO creator_metrics (creator_id, platform, metric, value_num, value_text, source, status)
SELECT id, x.platform, x.metric, x.num, x.txt, 'creator', 'unverified'
FROM profiles p
CROSS JOIN LATERAL (VALUES
  ('instagram', 'followers',          NULLIF(p.instagram_followers, 0)::NUMERIC, NULL::TEXT),
  ('tiktok',    'followers',          NULLIF(p.tiktok_followers, 0)::NUMERIC,    NULL),
  ('youtube',   'followers',          NULLIF(p.youtube_subscribers, 0)::NUMERIC, NULL),
  ('all',       'engagement_rate',    NULLIF(p.engagement_rate, 0),              NULL),
  ('all',       'avg_views',          NULLIF(p.average_views, 0)::NUMERIC,       NULL),
  ('all',       'audience_gender',    NULL, NULLIF(trim(p.audience_gender_split), '')),
  ('all',       'audience_age',       NULL, NULLIF(trim(p.audience_age_range), '')),
  ('all',       'audience_countries', NULL, NULLIF(array_to_string(p.audience_countries, ', '), ''))
) AS x(platform, metric, num, txt)
WHERE p.role = 'creator' AND (x.num IS NOT NULL OR x.txt IS NOT NULL)
ON CONFLICT (creator_id, platform, metric) DO NOTHING;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'check_metric_shape') THEN
    ALTER TABLE creator_metrics ENABLE TRIGGER check_metric_shape;
  END IF;
END $$;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF (SELECT public FROM storage.buckets WHERE id = 'creator-evidence') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'The evidence bucket must be private.';
  END IF;
  IF has_table_privilege('anon', 'creator_evidence', 'SELECT')
     OR has_table_privilege('anon', 'creator_metrics', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous access to creator metrics or evidence.';
  END IF;
  IF has_table_privilege('authenticated', 'creator_metrics', 'UPDATE')
     OR has_table_privilege('authenticated', 'creator_evidence', 'INSERT') THEN
    RAISE EXCEPTION 'Direct writes must go through the review functions.';
  END IF;
  RAISE NOTICE 'creator metrics: per-figure provenance, private evidence, staff review';
END $$;
