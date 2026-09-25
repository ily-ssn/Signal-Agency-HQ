-- ═══════════════════════════════════════════════════════════════════════════
--  045 — Final touches (idempotent — safe to re-run)
--
--  1. The creator's OWN rates reach the public media kit. They were saved to
--     profiles.media_kit but public_media_kit (021) never returned them, so
--     the kit quoted prices derived from follower count instead. Only the
--     rates leave — not the rest of media_kit.
--  2. Email preferences. Creators may switch off non-essential email by
--     category; application decisions and payments always send.
--  3. The weekly staff digest can be queued through the same outbox.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Public rates ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public_media_kit_rates(p_username TEXT)
RETURNS JSONB LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN jsonb_typeof(p.media_kit -> 'rates') = 'object' THEN p.media_kit -> 'rates' END
  FROM profiles p
  WHERE lower(p.username) = lower(trim(p_username))
    AND p.approval_status = 'approved' AND p.role = 'creator'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public_media_kit_rates(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_media_kit_rates(TEXT) TO anon, authenticated;

-- ── 2. Email preferences ────────────────────────────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_prefs JSONB NOT NULL DEFAULT '{}'::jsonb;
COMMENT ON COLUMN profiles.email_prefs IS
  'Opt-outs by category: {"opportunities":false,"campaigns":false,"analytics":false}. Absent = on. Decisions and payments always send.';

CREATE OR REPLACE FUNCTION email_category(p_template TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_template = 'campaign_invite' THEN 'opportunities'
    WHEN p_template IN ('campaign_confirmed', 'revision_requested', 'content_approved') THEN 'campaigns'
    WHEN p_template IN ('analytics_verified', 'analytics_needs_update') THEN 'analytics'
    ELSE NULL  -- essential: always sent
  END
$$;

CREATE OR REPLACE FUNCTION set_my_email_prefs(p_prefs JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE clean JSONB := '{}'::jsonb; k TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  -- Only known categories, only booleans: nothing else can be written here.
  FOREACH k IN ARRAY ARRAY['opportunities', 'campaigns', 'analytics'] LOOP
    IF jsonb_typeof(p_prefs -> k) = 'boolean' THEN clean := clean || jsonb_build_object(k, p_prefs -> k); END IF;
  END LOOP;
  UPDATE profiles SET email_prefs = clean WHERE id = auth.uid();
  RETURN clean;
END $$;
REVOKE ALL ON FUNCTION set_my_email_prefs(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_my_email_prefs(JSONB) TO authenticated;

-- enqueue_email (043), now honouring an opt-out for non-essential categories.
CREATE OR REPLACE FUNCTION enqueue_email(p_template TEXT, p_user UUID, p_email TEXT, p_vars JSONB, p_key TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE cat TEXT := email_category(p_template);
BEGIN
  IF p_email IS NULL OR p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN; END IF;
  IF cat IS NOT NULL AND p_user IS NOT NULL AND EXISTS (
       SELECT 1 FROM profiles WHERE id = p_user AND (email_prefs ->> cat) = 'false') THEN
    RETURN;  -- they asked not to get these; the in-app notification still arrives
  END IF;
  INSERT INTO email_outbox (template, to_user, to_email, vars, dedupe_key)
  VALUES (p_template, p_user, lower(trim(p_email)), COALESCE(p_vars, '{}'::jsonb), p_key)
  ON CONFLICT (dedupe_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION enqueue_email(TEXT, UUID, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;

-- ── 3. Weekly staff digest ──────────────────────────────────────────────────
-- Server-only. Queues one digest per staff member per ISO week; the outbox
-- key makes a second run in the same week a no-op.
CREATE OR REPLACE FUNCTION queue_staff_digest() RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v JSONB; s RECORD; n INTEGER := 0;
  wk TEXT := to_char(NOW(), 'IYYY-IW');
BEGIN
  v := jsonb_build_object(
    'new_applications', (SELECT count(*) FROM pending_registrations WHERE status = 'pending' AND submitted_at > NOW() - INTERVAL '7 days'),
    'waiting_applications', (SELECT count(*) FROM pending_registrations WHERE status IN ('pending', 'under_review')),
    'oldest_application_days', (SELECT COALESCE(EXTRACT(day FROM NOW() - min(submitted_at))::int, 0) FROM pending_registrations WHERE status IN ('pending', 'under_review')),
    'evidence_waiting', (SELECT count(*) FROM creator_evidence WHERE status = 'submitted'),
    'content_waiting', (SELECT count(*) FROM content_approvals WHERE status = 'pending'),
    'invites_not_joined', (SELECT count(*) FROM airtable_invites WHERE status = 'invited'),
    'week', wk);
  FOR s IN SELECT id, email, full_name FROM profiles WHERE role IN ('owner', 'admin', 'ops') AND email IS NOT NULL LOOP
    PERFORM enqueue_email('staff_digest', s.id, s.email, v || jsonb_build_object('name', first_name(s.full_name)),
      'staff_digest:' || wk || ':' || s.id);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION queue_staff_digest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION queue_staff_digest() TO service_role;

DO $$ BEGIN RAISE NOTICE 'final touches: public rates, email preferences, weekly staff digest'; END $$;
