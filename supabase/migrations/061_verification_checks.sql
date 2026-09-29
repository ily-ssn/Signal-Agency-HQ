-- ═══════════════════════════════════════════════════════════════════════════
--  061 — Verify a creator without waiting for them (idempotent, additive)
--
--  THE FLAWS THIS FIXES
--   1. Staff could only verify figures a creator had typed in themselves. A
--      creator who never submitted anything could never be verified, even
--      when staff could plainly see their public profile.
--   2. "Verified" didn't say HOW. A glance at a public page and a checked
--      Insights screenshot produced the same badge for brands.
--
--  WHAT IT ADDS
--   · creator_metrics.method — how a figure was verified:
--       public_profile     staff looked at the public page (followers, and
--                          public views only — nothing else is visible there)
--       insights_evidence  the creator's own analytics screenshot/recording
--       live_check         the creator showed their analytics on a call
--       connected_account  read from the platform directly (reserved for when
--                          platform access is approved; not settable by hand)
--   · staff_record_metric() — staff add or correct a figure themselves and
--     verify it, with the method, in one step. The database enforces what
--     each method can prove.
--   · creator_checks — the new-creator verification checklist (identity,
--     followers, engagement, bots, growth spikes, audience, brand safety…),
--     one row per item, staff-only, every change dated and attributed.
--   · Brand-facing kit figures now say how they were verified.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE creator_metrics ADD COLUMN IF NOT EXISTS method TEXT;
ALTER TABLE creator_metrics DROP CONSTRAINT IF EXISTS creator_metrics_method_check;
ALTER TABLE creator_metrics ADD CONSTRAINT creator_metrics_method_check CHECK (
  method IS NULL OR method IN ('public_profile', 'insights_evidence', 'live_check', 'connected_account'));

-- Figures verified before 061 against a piece of evidence: say so.
UPDATE creator_metrics SET method = 'insights_evidence'
 WHERE status = 'verified' AND method IS NULL AND verified_evidence_id IS NOT NULL;

-- What a public profile can actually show.
CREATE OR REPLACE FUNCTION metric_publicly_visible(p_platform TEXT, p_metric TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
  SELECT p_metric = 'followers'
      OR (p_metric IN ('avg_views', 'avg_shorts_views') AND p_platform IN ('tiktok', 'youtube'));
$$;

CREATE OR REPLACE FUNCTION staff_record_metric(
  p_creator UUID, p_platform TEXT, p_metric TEXT,
  p_value_num NUMERIC, p_value_text TEXT,
  p_method TEXT, p_note TEXT DEFAULT NULL, p_evidence UUID DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mid UUID;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can verify figures.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_creator AND role = 'creator') THEN
    RAISE EXCEPTION 'No such creator.';
  END IF;
  IF p_method NOT IN ('public_profile', 'insights_evidence', 'live_check') THEN
    RAISE EXCEPTION 'Choose how you checked it.';
  END IF;
  IF p_method = 'public_profile' AND NOT metric_publicly_visible(p_platform, p_metric) THEN
    RAISE EXCEPTION 'A public profile only shows followers (and views on TikTok and YouTube). Use their analytics or a live check for this one.';
  END IF;
  IF p_method = 'insights_evidence' THEN
    IF p_evidence IS NULL THEN RAISE EXCEPTION 'Attach the screenshot or recording this came from.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM creator_evidence WHERE id = p_evidence AND creator_id = p_creator) THEN
      RAISE EXCEPTION 'That evidence belongs to a different creator.';
    END IF;
  END IF;
  IF p_value_num IS NULL AND NULLIF(trim(p_value_text), '') IS NULL THEN
    RAISE EXCEPTION 'Enter the figure you checked.';
  END IF;

  INSERT INTO creator_metrics AS m (creator_id, platform, metric, value_num, value_text, source, status,
                                    as_of, verified_at, verified_by, verified_evidence_id, method, review_note)
  VALUES (p_creator, p_platform, p_metric, p_value_num, NULLIF(trim(p_value_text), ''),
          CASE WHEN p_method = 'public_profile' THEN 'public' ELSE 'signal' END, 'verified',
          CURRENT_DATE, now(), auth.uid(), p_evidence, p_method, NULLIF(trim(p_note), ''))
  ON CONFLICT (creator_id, platform, metric) DO UPDATE SET
    value_num = EXCLUDED.value_num, value_text = EXCLUDED.value_text,
    status = 'verified', as_of = CURRENT_DATE, verified_at = now(), verified_by = auth.uid(),
    verified_evidence_id = EXCLUDED.verified_evidence_id, method = EXCLUDED.method,
    review_note = EXCLUDED.review_note, updated_at = now()
  RETURNING m.id INTO mid;

  INSERT INTO creator_metric_log (creator_id, metric_id, evidence_id, action, actor, value_num, value_text, note)
  VALUES (p_creator, mid, p_evidence, 'staff_record_' || p_method, auth.uid(), p_value_num,
          NULLIF(trim(p_value_text), ''), NULLIF(trim(p_note), ''));
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION staff_record_metric(UUID, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_record_metric(UUID, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID) TO authenticated;

-- ── The verification checklist ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS creator_checks (
  creator_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  item       TEXT        NOT NULL CHECK (item IN (
               'identity', 'followers_match', 'active_account', 'engagement_plausible',
               'comments_genuine', 'no_growth_spikes', 'views_ratio', 'audience_location',
               'location_claim', 'brand_safety', 'ad_disclosure', 'past_brand_work')),
  result     TEXT        NOT NULL CHECK (result IN ('pass', 'concern', 'fail', 'na')),
  note       TEXT        CHECK (note IS NULL OR length(note) <= 1000),
  checked_by UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (creator_id, item)
);
ALTER TABLE creator_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON creator_checks FROM anon, PUBLIC;
GRANT SELECT ON creator_checks TO authenticated;
DROP POLICY IF EXISTS "checks: staff read" ON creator_checks;
CREATE POLICY "checks: staff read" ON creator_checks FOR SELECT USING ((SELECT is_agency_staff()));

-- Writes only through here, so who/when can't be forged.
CREATE OR REPLACE FUNCTION set_creator_check(p_creator UUID, p_item TEXT, p_result TEXT, p_note TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can record checks.'; END IF;
  IF p_result IN ('concern', 'fail') AND NULLIF(trim(p_note), '') IS NULL THEN
    RAISE EXCEPTION 'Say what you found.';
  END IF;
  IF p_result IS NULL THEN
    DELETE FROM creator_checks WHERE creator_id = p_creator AND item = p_item;
    RETURN;
  END IF;
  INSERT INTO creator_checks (creator_id, item, result, note, checked_by, checked_at)
  VALUES (p_creator, p_item, p_result, NULLIF(trim(p_note), ''), auth.uid(), now())
  ON CONFLICT (creator_id, item) DO UPDATE SET
    result = EXCLUDED.result, note = EXCLUDED.note, checked_by = auth.uid(), checked_at = now();
END $$;
REVOKE ALL ON FUNCTION set_creator_check(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_creator_check(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- ── Brands see how each figure was verified (never the evidence) ─────────
DROP FUNCTION IF EXISTS public_media_kit_metrics(TEXT);
CREATE FUNCTION public_media_kit_metrics(p_username TEXT)
RETURNS TABLE (platform TEXT, metric TEXT, value_num NUMERIC, value_text TEXT, state TEXT, verified_on DATE, method TEXT)
LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  SELECT m.platform, m.metric, m.value_num, m.value_text,
         CASE WHEN m.status = 'verified' THEN 'verified'
              WHEN m.source = 'public'    THEN 'public'
              ELSE 'creator' END,
         CASE WHEN m.status = 'verified' THEN m.verified_at::date END,
         CASE WHEN m.status = 'verified' THEN m.method END
  FROM creator_metrics m
  JOIN profiles p ON p.id = m.creator_id
  WHERE lower(p.username) = lower(trim(p_username))
    AND p.approval_status = 'approved'
    AND p.role = 'creator';
$$;
REVOKE ALL ON FUNCTION public_media_kit_metrics(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_media_kit_metrics(TEXT) TO anon, authenticated;
