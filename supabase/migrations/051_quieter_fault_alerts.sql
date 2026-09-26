-- ═══════════════════════════════════════════════════════════════════════════
--  051 — One alert per fault, not one per occurrence (idempotent)
--
--  Every bug report notified every admin. One creator hitting the same fault
--  five times (a stale page after a deploy, retried) put five identical
--  "Signal crashed for a creator" notifications in every admin's bell.
--
--  Now: every report is still STORED (the Bugs page keeps the full picture),
--  but staff are notified once per distinct fault per day. "Distinct" is the
--  kind plus the message with URLs, build hashes and long numbers removed —
--  so the same fault on two deploys is the same fault.
-- ═══════════════════════════════════════════════════════════════════════════

-- The fault's fingerprint: stable across builds and users.
CREATE OR REPLACE FUNCTION fault_fingerprint(p_kind TEXT, p_message TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT md5(COALESCE(p_kind, '') || ':' || lower(
    regexp_replace(regexp_replace(regexp_replace(left(COALESCE(p_message, ''), 400),
      'https?://\S+', '', 'g'),          -- URLs (asset paths change every deploy)
      '[A-Za-z0-9_-]*-[A-Za-z0-9_]{8}\.(js|css)', '', 'g'),  -- hashed chunk names
      '\d{4,}', '#', 'g')))              -- ids, timestamps, counts
$$;

CREATE OR REPLACE FUNCTION report_bug(
  p_kind            TEXT,
  p_message         TEXT,
  p_stack           TEXT DEFAULT NULL,
  p_component_stack TEXT DEFAULT NULL,
  p_url             TEXT DEFAULT NULL,
  p_user_agent      TEXT DEFAULT NULL,
  p_note            TEXT DEFAULT NULL,
  p_context         JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id    UUID;
  v_email TEXT;
  v_role  TEXT;
  v_who   TEXT;
  v_kind  TEXT := COALESCE(NULLIF(trim(p_kind), ''), 'crash');
  v_recent INT;
BEGIN
  IF v_kind NOT IN ('crash', 'error', 'feedback') THEN v_kind := 'crash'; END IF;

  IF auth.uid() IS NOT NULL THEN
    SELECT email, role::text INTO v_email, v_role FROM profiles WHERE id = auth.uid();
  END IF;

  -- A crash loop can fire this on every render (032's guard, unchanged).
  SELECT count(*) INTO v_recent
    FROM bug_reports
   WHERE created_at > NOW() - INTERVAL '5 minutes'
     AND (
       (auth.uid() IS NOT NULL AND user_id = auth.uid())
       OR (auth.uid() IS NULL AND user_id IS NULL AND message = left(COALESCE(p_message, ''), 2000))
     );
  IF v_recent >= 5 THEN
    RETURN NULL;
  END IF;

  INSERT INTO bug_reports (
    user_id, user_email, user_role, kind, message, stack, component_stack,
    url, user_agent, note, context
  )
  VALUES (
    auth.uid(), v_email, v_role, v_kind,
    left(COALESCE(NULLIF(trim(p_message), ''), 'No message'), 2000),
    left(p_stack, 8000), left(p_component_stack, 8000),
    left(p_url, 500), left(p_user_agent, 500), left(p_note, 4000),
    COALESCE(p_context, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  v_who := COALESCE(NULLIF(v_email, ''), 'Someone signed out');

  -- Once per fault per day per staff member. Feedback always notifies: a
  -- person wrote it, and two people writing the same words is two people.
  INSERT INTO notifications (user_id, title, message, type, subtype, priority, action_label, action_page, metadata, dedupe_key)
  SELECT
    p.id,
    CASE v_kind
      WHEN 'feedback' THEN 'Feedback from a creator'
      WHEN 'error'    THEN 'Something failed for a creator'
      ELSE 'Signal crashed for a creator'
    END,
    v_who || ' — ' || left(COALESCE(p_message, ''), 160),
    'warning'::notif_type,
    'bug_report',
    CASE WHEN v_kind = 'crash' THEN 'urgent'::priority_level ELSE 'high'::priority_level END,
    'Read the report',
    'bugs',
    jsonb_build_object('bug_report_id', v_id, 'kind', v_kind),
    CASE WHEN v_kind = 'feedback' THEN NULL
         ELSE 'fault:' || fault_fingerprint(v_kind, p_message) || ':' || current_date END
  FROM profiles p
  WHERE p.role IN ('owner', 'admin', 'ops')
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION report_bug(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION report_bug(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated, anon;
