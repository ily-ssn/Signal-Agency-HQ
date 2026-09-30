-- ═══════════════════════════════════════════════════════════════════════════
--  069 — Staff can fill in a creator's kit figures (idempotent)
--
--  For creators who can't manage the media kit setup: the team uploads the
--  creator's own media kit, reviews what was read from it, and saves.
--
--  The figures are the CREATOR'S claim, taken from their own document, so
--  they are recorded exactly as if the creator had typed them: unverified.
--  staff_record_metric (061) is for figures Signal has checked; this is not
--  that. A figure Signal has already VERIFIED is never overwritten here — the
--  team re-checks it through the verification flow instead.
--
--  Owner/admin only, matching who may edit another person's profile (001).
--  Every change is logged with who made it.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION staff_set_creator_metrics(p_creator UUID, p_items JSONB)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me UUID := auth.uid();
  it JSONB;
  v_platform TEXT; v_metric TEXT; v_num NUMERIC; v_text TEXT;
  cur creator_metrics%ROWTYPE;
  changed INTEGER := 0;
BEGIN
  IF me IS NULL OR current_user_role() NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only an owner or admin can change a creator''s figures.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_creator AND role = 'creator') THEN
    RAISE EXCEPTION 'No such creator.';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) > 40 THEN
    RAISE EXCEPTION 'Send a list of at most 40 figures.';
  END IF;

  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_platform := it->>'platform';
    v_metric   := it->>'metric';
    v_num      := NULLIF(it->>'value_num', '')::NUMERIC;
    v_text     := NULLIF(trim(COALESCE(it->>'value_text', '')), '');
    IF v_num IS NULL AND v_text IS NULL THEN CONTINUE; END IF;   -- blank: leave what's there
    IF v_num IS NOT NULL AND (v_num < 0 OR v_num > 1e10) THEN RAISE EXCEPTION 'That number is out of range.'; END IF;
    IF v_metric = 'engagement_rate' AND v_num > 100 THEN RAISE EXCEPTION 'Engagement is a percentage.'; END IF;

    SELECT * INTO cur FROM creator_metrics WHERE creator_id = p_creator AND platform = v_platform AND metric = v_metric;
    IF FOUND AND cur.value_num IS NOT DISTINCT FROM v_num AND cur.value_text IS NOT DISTINCT FROM v_text THEN
      CONTINUE;  -- unchanged
    END IF;
    IF FOUND AND cur.status = 'verified' THEN
      CONTINUE;  -- Signal checked this one; don't replace a checked figure with a claim
    END IF;

    INSERT INTO creator_metrics (creator_id, platform, metric, value_num, value_text, source, status, as_of, updated_at)
    VALUES (p_creator, v_platform, v_metric, v_num, v_text, 'creator', 'unverified', CURRENT_DATE, NOW())
    ON CONFLICT (creator_id, platform, metric) DO UPDATE
      SET value_num = EXCLUDED.value_num, value_text = EXCLUDED.value_text,
          source = 'creator', status = 'unverified', as_of = CURRENT_DATE,
          verified_at = NULL, verified_by = NULL, verified_evidence_id = NULL,
          review_note = NULL, updated_at = NOW()
    RETURNING * INTO cur;

    INSERT INTO creator_metric_log (creator_id, metric_id, action, actor, value_num, value_text, note)
    VALUES (p_creator, cur.id, 'staff_entered', me, v_num, v_text, 'From the creator''s own media kit');
    PERFORM sync_profile_metric(p_creator, v_platform, v_metric, v_num);
    changed := changed + 1;
  END LOOP;
  RETURN changed;
END $$;
REVOKE ALL ON FUNCTION staff_set_creator_metrics(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_set_creator_metrics(UUID, JSONB) TO authenticated;
