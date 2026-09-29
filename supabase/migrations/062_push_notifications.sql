-- ═══════════════════════════════════════════════════════════════════════════
--  062 — Notifications that actually reach people (idempotent, additive)
--
--  THE BUG. "Allow notifications" asked the browser for permission and then
--  did nothing — the code said "Actual VAPID subscription would happen
--  here". Nobody has ever received a push notification from Signal.
--
--  1. push_subscriptions — one row per device that said yes. Each person
--     sees and removes only their own.
--  2. push_outbox — every new in-app notification is queued for each of the
--     recipient's devices, by the DATABASE, so every event is covered no
--     matter which screen caused it (same design as email_outbox, 043).
--     /api/push/dispatch sends what is queued; claim_pushes() uses SKIP
--     LOCKED so two dispatchers never send the same one.
--  3. New opportunities: when a campaign is published to the roster, every
--     approved creator gets "New opportunity: …" (in-app, and push). Before
--     this only personally-invited creators heard anything.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint   TEXT        NOT NULL UNIQUE CHECK (endpoint ~ '^https://' AND length(endpoint) <= 1000),
  p256dh     TEXT        NOT NULL CHECK (length(p256dh) <= 200),
  auth       TEXT        NOT NULL CHECK (length(auth) <= 100),
  user_agent TEXT        CHECK (user_agent IS NULL OR length(user_agent) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_ok_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions (user_id);
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON push_subscriptions FROM anon, PUBLIC;
GRANT SELECT, INSERT, DELETE ON push_subscriptions TO authenticated;
DROP POLICY IF EXISTS "push: own devices" ON push_subscriptions;
CREATE POLICY "push: own devices" ON push_subscriptions FOR ALL
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- Register (or re-register) this device. An endpoint belongs to one browser;
-- if someone else signs in on it, it moves to them.
CREATE OR REPLACE FUNCTION save_push_subscription(p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_ua TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  ON CONFLICT (endpoint) DO UPDATE SET user_id = auth.uid(), p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, created_at = now();
END $$;
REVOKE ALL ON FUNCTION save_push_subscription(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION save_push_subscription(TEXT, TEXT, TEXT, TEXT) TO authenticated;

CREATE TABLE IF NOT EXISTS push_outbox (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID        NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  notification_id UUID        NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  status          TEXT        NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'dead')),
  attempts        INT         NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at         TIMESTAMPTZ,
  UNIQUE (subscription_id, notification_id)
);
CREATE INDEX IF NOT EXISTS push_outbox_due_idx ON push_outbox (next_attempt_at) WHERE status IN ('queued', 'failed');
ALTER TABLE push_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON push_outbox FROM anon, authenticated, PUBLIC; -- the server (service role) only

CREATE OR REPLACE FUNCTION queue_push_for_notification() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO push_outbox (subscription_id, notification_id)
  SELECT s.id, NEW.id FROM push_subscriptions s WHERE s.user_id = NEW.user_id
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS queue_push ON notifications;
CREATE TRIGGER queue_push AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION queue_push_for_notification();

-- Take up to p_limit due pushes, with everything needed to send them.
CREATE OR REPLACE FUNCTION claim_pushes(p_limit INT DEFAULT 50)
RETURNS TABLE (id UUID, endpoint TEXT, p256dh TEXT, auth TEXT, title TEXT, message TEXT, action_page TEXT, action_id UUID, notification_id UUID)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT o.id FROM push_outbox o
     WHERE o.status IN ('queued', 'failed') AND o.next_attempt_at <= now()
     ORDER BY o.created_at LIMIT GREATEST(1, LEAST(p_limit, 200))
     FOR UPDATE SKIP LOCKED
  ), took AS (
    UPDATE push_outbox o SET status = 'sending', attempts = o.attempts + 1
      FROM due WHERE o.id = due.id RETURNING o.id, o.subscription_id, o.notification_id
  )
  SELECT t.id, s.endpoint, s.p256dh, s.auth, n.title, n.message, n.action_page, n.action_id, n.id
    FROM took t JOIN push_subscriptions s ON s.id = t.subscription_id JOIN notifications n ON n.id = t.notification_id;
END $$;

-- p_gone: the push service said this device no longer exists (404/410) —
-- forget the device rather than retrying it for ever.
CREATE OR REPLACE FUNCTION mark_push(p_id UUID, p_ok BOOLEAN, p_gone BOOLEAN DEFAULT FALSE, p_error TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sub UUID; tries INT;
BEGIN
  SELECT subscription_id, attempts INTO sub, tries FROM push_outbox WHERE id = p_id;
  IF p_gone THEN DELETE FROM push_subscriptions WHERE id = sub; RETURN; END IF;
  IF p_ok THEN
    UPDATE push_outbox SET status = 'sent', sent_at = now(), last_error = NULL WHERE id = p_id;
    UPDATE push_subscriptions SET last_ok_at = now() WHERE id = sub;
  ELSE
    UPDATE push_outbox SET status = CASE WHEN tries >= 5 THEN 'dead' ELSE 'failed' END,
      last_error = left(p_error, 300), next_attempt_at = now() + (interval '1 minute' * power(2, tries))
    WHERE id = p_id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION claim_pushes(INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mark_push(UUID, BOOLEAN, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION queue_push_for_notification() FROM PUBLIC, anon, authenticated;

-- ── New opportunity → every approved creator hears about it ──────────────
-- Only roster-wide campaigns (invited/private ones already notify the people
-- invited). Once per campaign per creator, however often it is re-published.
CREATE OR REPLACE FUNCTION ev_opportunity_published() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c UUID;
BEGIN
  IF NEW.status <> 'published' OR COALESCE(NEW.visibility, 'roster') NOT IN ('roster', 'matched') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'published' AND COALESCE(OLD.visibility, 'roster') IN ('roster', 'matched') THEN RETURN NEW; END IF;
  FOR c IN SELECT id FROM profiles WHERE role = 'creator' AND approval_status = 'approved' LOOP
    PERFORM signal_notify(c, 'deal', left('New opportunity: ' || COALESCE(NEW.brand_name || ' — ', '') || NEW.title, 140),
      'A new campaign is open to you. Take a look and say if you''re interested.',
      'View opportunity', 'opportunities', NEW.id, 'opp_published:' || NEW.id);
  END LOOP;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_opportunity_published ON opportunities;
CREATE TRIGGER ev_opportunity_published AFTER INSERT OR UPDATE OF status, visibility ON opportunities
  FOR EACH ROW EXECUTE FUNCTION ev_opportunity_published();
REVOKE ALL ON FUNCTION ev_opportunity_published() FROM PUBLIC, anon, authenticated;

-- Campaigns already open when this runs (e.g. DORSYA): tell creators once.
-- The dedupe key means re-running this file never notifies twice.
DO $$
DECLARE o RECORD; c UUID;
BEGIN
  FOR o IN SELECT id, title, brand_name FROM opportunities
            WHERE status = 'published' AND COALESCE(visibility, 'roster') IN ('roster', 'matched')
              AND (deadline IS NULL OR deadline >= CURRENT_DATE) AND created_at > now() - interval '60 days' LOOP
    FOR c IN SELECT id FROM profiles WHERE role = 'creator' AND approval_status = 'approved' LOOP
      PERFORM signal_notify(c, 'deal', left('New opportunity: ' || COALESCE(o.brand_name || ' — ', '') || o.title, 140),
        'A new campaign is open to you. Take a look and say if you''re interested.',
        'View opportunity', 'opportunities', o.id, 'opp_published:' || o.id);
    END LOOP;
  END LOOP;
END $$;

-- ── Send at once, not at the next nudge ──────────────────────────────────
-- If the pg_net extension is on and app_config holds the dispatch address
-- and secret, the database calls /api/push/dispatch the moment pushes are
-- queued. Without it, pushes still go out whenever the app nudges the
-- dispatcher (after actions) and on the daily run.
--   INSERT INTO app_config VALUES
--     ('push_dispatch_url', 'https://withsignal.agency/api/push/dispatch'),
--     ('push_dispatch_secret', '<the PUSH_DISPATCH_SECRET set in Vercel>')
--   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
CREATE TABLE IF NOT EXISTS app_config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_config FROM anon, authenticated, PUBLIC;

CREATE OR REPLACE FUNCTION kick_push_dispatch() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u TEXT; k TEXT;
BEGIN
  IF to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NULL THEN RETURN NULL; END IF;
  SELECT value INTO u FROM app_config WHERE key = 'push_dispatch_url';
  SELECT value INTO k FROM app_config WHERE key = 'push_dispatch_secret';
  IF u IS NULL OR k IS NULL THEN RETURN NULL; END IF;
  EXECUTE 'SELECT net.http_post(url := $1, body := ''{}''::jsonb, headers := $2)'
    USING u, jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', k);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL; -- never let a delivery nudge break the notification itself
END $$;
DROP TRIGGER IF EXISTS kick_push ON push_outbox;
CREATE TRIGGER kick_push AFTER INSERT ON push_outbox FOR EACH STATEMENT EXECUTE FUNCTION kick_push_dispatch();
REVOKE ALL ON FUNCTION kick_push_dispatch() FROM PUBLIC, anon, authenticated;
