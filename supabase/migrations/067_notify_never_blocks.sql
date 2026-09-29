-- ═══════════════════════════════════════════════════════════════════════════
--  067 — A notification can never block the action that caused it
--
--  signal_notify() runs inside triggers on real actions: a creator pressing
--  "I'm interested", an application being submitted, a deal changing. If
--  saving the notification failed (a constraint on the live table that no
--  migration made, a type the table doesn't know), the ERROR rolled back the
--  creator's action too — "I'm interested" failed although nothing was wrong
--  with the interest itself.
--
--  Now: the notification is attempted; if it can't be saved, the action still
--  goes through, and the failure is written to notification_failures so
--  Signal can see (and fix) what was refused instead of it vanishing.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS notification_failures (
  id         BIGSERIAL   PRIMARY KEY,
  user_id    UUID,
  type       TEXT,
  title      TEXT,
  error      TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE notification_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON notification_failures FROM anon, PUBLIC;
GRANT SELECT ON notification_failures TO authenticated;
DROP POLICY IF EXISTS "notification failures: staff read" ON notification_failures;
CREATE POLICY "notification failures: staff read" ON notification_failures FOR SELECT
  USING ((SELECT is_agency_staff()));

CREATE OR REPLACE FUNCTION signal_notify(
  p_user UUID, p_type TEXT, p_title TEXT, p_message TEXT,
  p_label TEXT, p_page TEXT, p_id UUID, p_key TEXT
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE col_type TEXT;
BEGIN
  IF p_user IS NULL THEN RETURN; END IF;
  -- The column is the notif_type enum on most databases, plain text on some.
  SELECT udt_name INTO col_type FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'type';
  BEGIN
    EXECUTE format(
      'INSERT INTO notifications (user_id, type, title, message, action_label, action_page, action_id, dedupe_key)
       VALUES ($1, $2::%s, left($3, 140), left($4, 500), $5, $6, $7, $8)
       ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING',
      CASE WHEN col_type = 'notif_type' THEN 'notif_type' ELSE 'text' END)
    USING p_user, p_type, p_title, p_message, p_label, p_page, p_id, p_key;
  EXCEPTION WHEN others THEN
    -- Never take the caller's action down with us; leave a trace instead.
    BEGIN
      INSERT INTO notification_failures (user_id, type, title, error)
      VALUES (p_user, p_type, left(p_title, 140), left(SQLSTATE || ' ' || SQLERRM, 500));
    EXCEPTION WHEN others THEN NULL;
    END;
    RAISE WARNING 'signal_notify skipped (%): %', SQLSTATE, SQLERRM;
  END;
END $$;
REVOKE ALL ON FUNCTION signal_notify(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
