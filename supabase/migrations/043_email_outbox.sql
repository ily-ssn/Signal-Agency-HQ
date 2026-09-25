-- ═══════════════════════════════════════════════════════════════════════════
--  043 — Transactional email through an outbox (idempotent — safe to re-run)
--
--  WHY. Emails were sent by the BROWSER after a staff click: a decision made
--  any other way sent nothing, a double-click could send twice, and the
--  recipient was chosen client-side. Now the event itself queues the email,
--  in the same transaction as the change, and the server sends it.
--
--    state change → trigger → email_outbox row (unique dedupe_key)
--                → /api/email/dispatch claims it → Resend (idempotency key)
--                → sent | failed (retried with back-off, at most 5 tries)
--
--  Exactly once: the unique key stops the same event queuing twice; the
--  claim uses SKIP LOCKED so two dispatchers never take the same row; and
--  Resend's idempotency key covers a crash between sending and recording.
--
--  WHO CAN SEE IT. Nobody through the API — the table holds addresses. The
--  server reads it with the service role; staff see delivery state through
--  email_outbox_status (no addresses, no bodies).
--
--  WHAT EMAILS (events where someone reasonably needs an external alert —
--  not every notification):
--    application received · approved · more information needed · declined
--    invited to a campaign · confirmed on a campaign · revision requested ·
--    content approved · analytics verified / needs updating · payment paid
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS email_outbox (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  template        TEXT        NOT NULL,
  to_user         UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  to_email        TEXT        NOT NULL CHECK (to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  vars            JSONB       NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key      TEXT        NOT NULL UNIQUE,
  status          TEXT        NOT NULL DEFAULT 'queued'
                              CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'dead')),
  attempts        INTEGER     NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_at      TIMESTAMPTZ,
  sent_at         TIMESTAMPTZ,
  provider_id     TEXT,
  last_error      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_outbox_due ON email_outbox (next_attempt_at) WHERE status IN ('queued', 'failed', 'sending');

ALTER TABLE email_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON email_outbox FROM anon, authenticated, PUBLIC;

-- Staff can see that an email went, without seeing where or what.
DROP VIEW IF EXISTS email_outbox_status;
CREATE VIEW email_outbox_status AS
  SELECT id, template, to_user, status, attempts, created_at, sent_at, last_error
  FROM email_outbox WHERE is_agency_staff();
REVOKE ALL ON email_outbox_status FROM anon, PUBLIC;
GRANT SELECT ON email_outbox_status TO authenticated;

-- ── Queue ───────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION enqueue_email(p_template TEXT, p_user UUID, p_email TEXT, p_vars JSONB, p_key TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_email IS NULL OR p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN; END IF;
  INSERT INTO email_outbox (template, to_user, to_email, vars, dedupe_key)
  VALUES (p_template, p_user, lower(trim(p_email)), COALESCE(p_vars, '{}'::jsonb), p_key)
  ON CONFLICT (dedupe_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION enqueue_email(TEXT, UUID, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION first_name(p_full TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(NULLIF(split_part(trim(COALESCE(p_full, '')), ' ', 1), ''), 'there')
$$;

-- ── Server-only: claim a batch, record the outcome ──────────────────────────

CREATE OR REPLACE FUNCTION claim_emails(p_limit INTEGER DEFAULT 20)
RETURNS SETOF email_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  UPDATE email_outbox o SET status = 'sending', attempts = o.attempts + 1, claimed_at = NOW()
   WHERE o.id IN (
     SELECT id FROM email_outbox
      WHERE (status IN ('queued', 'failed') AND next_attempt_at <= NOW())
         -- A dispatcher that died mid-send: its claim expires.
         OR (status = 'sending' AND claimed_at < NOW() - INTERVAL '10 minutes')
      ORDER BY created_at
      LIMIT LEAST(GREATEST(p_limit, 1), 50)
      FOR UPDATE SKIP LOCKED)
  RETURNING o.*;
END $$;

CREATE OR REPLACE FUNCTION mark_email(p_id UUID, p_ok BOOLEAN, p_provider_id TEXT, p_error TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_ok THEN
    UPDATE email_outbox SET status = 'sent', sent_at = NOW(), provider_id = p_provider_id, last_error = NULL WHERE id = p_id;
  ELSE
    UPDATE email_outbox
       SET status = CASE WHEN attempts >= 5 THEN 'dead' ELSE 'failed' END,
           last_error = left(p_error, 300),
           next_attempt_at = NOW() + (attempts * INTERVAL '5 minutes')
     WHERE id = p_id;
  END IF;
END $$;

REVOKE ALL ON FUNCTION claim_emails(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mark_email(UUID, BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_emails(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION mark_email(UUID, BOOLEAN, TEXT, TEXT) TO service_role;

-- ── Events that email ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION mail_application() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE nm TEXT := first_name(COALESCE(NULLIF(NEW.display_name, ''), NEW.full_name));
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF NEW.status = 'pending' AND COALESCE(auth.role(), '') = 'authenticated' AND NOT is_agency_staff() THEN
    PERFORM enqueue_email('application_received', NEW.user_id, NEW.email, jsonb_build_object('name', nm),
      'application_received:' || NEW.id || ':' || COALESCE(NEW.submitted_at::text, NOW()::date::text));
  ELSIF NEW.status = 'approved' THEN
    PERFORM enqueue_email('creator_approved', NEW.user_id, NEW.email, jsonb_build_object('name', nm),
      'creator_approved:' || COALESCE(NEW.user_id::text, NEW.id::text));
  ELSIF NEW.status = 'needs_more_info' THEN
    PERFORM enqueue_email('info_requested', NEW.user_id, NEW.email,
      jsonb_build_object('name', nm, 'request', COALESCE(NEW.info_requested, '')),
      'info_requested:' || NEW.id || ':' || md5(COALESCE(NEW.info_requested, '')));
  ELSIF NEW.status = 'rejected' THEN
    PERFORM enqueue_email('application_declined', NEW.user_id, NEW.email,
      jsonb_build_object('name', nm, 'reason', COALESCE(NEW.review_notes, '')),
      'application_declined:' || NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mail_application ON pending_registrations;
CREATE TRIGGER mail_application AFTER INSERT OR UPDATE OF status ON pending_registrations
  FOR EACH ROW EXECUTE FUNCTION mail_application();

-- The legacy approval screen approves the PROFILE, sometimes with no
-- application row. Same key as above, so one approval is one email.
CREATE OR REPLACE FUNCTION mail_profile_approved() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.approval_status = 'approved' AND OLD.approval_status IS DISTINCT FROM 'approved' AND NEW.role = 'creator' THEN
    PERFORM enqueue_email('creator_approved', NEW.id, NEW.email, jsonb_build_object('name', first_name(NEW.full_name)),
      'creator_approved:' || NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mail_profile_approved ON profiles;
CREATE TRIGGER mail_profile_approved AFTER UPDATE OF approval_status ON profiles
  FOR EACH ROW EXECUTE FUNCTION mail_profile_approved();

CREATE OR REPLACE FUNCTION mail_campaign() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE p RECORD; t TEXT;
BEGIN
  SELECT email, full_name INTO p FROM profiles WHERE id = NEW.creator_id;
  SELECT title INTO t FROM opportunities WHERE id = NEW.opportunity_id;
  IF TG_TABLE_NAME = 'opportunity_invitations' THEN
    PERFORM enqueue_email('campaign_invite', NEW.creator_id, p.email,
      jsonb_build_object('name', first_name(p.full_name), 'campaign', COALESCE(t, 'a new campaign'), 'id', NEW.opportunity_id),
      'campaign_invite:' || NEW.opportunity_id || ':' || NEW.creator_id);
  ELSIF TG_OP = 'UPDATE' AND NEW.state = 'selected' AND OLD.state IS DISTINCT FROM 'selected' THEN
    PERFORM enqueue_email('campaign_confirmed', NEW.creator_id, p.email,
      jsonb_build_object('name', first_name(p.full_name), 'campaign', COALESCE(t, 'a campaign'), 'id', NEW.opportunity_id),
      'campaign_confirmed:' || NEW.opportunity_id || ':' || NEW.creator_id);
  ELSIF TG_OP = 'UPDATE' AND NEW.payment_state = 'paid' AND OLD.payment_state IS DISTINCT FROM 'paid' THEN
    PERFORM enqueue_email('payment_paid', NEW.creator_id, p.email,
      jsonb_build_object('name', first_name(p.full_name), 'campaign', COALESCE(t, 'a campaign')),
      'payment_paid:' || NEW.opportunity_id || ':' || NEW.creator_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mail_invite ON opportunity_invitations;
CREATE TRIGGER mail_invite AFTER INSERT ON opportunity_invitations FOR EACH ROW EXECUTE FUNCTION mail_campaign();
DROP TRIGGER IF EXISTS mail_campaign_creator ON campaign_creators;
CREATE TRIGGER mail_campaign_creator AFTER UPDATE ON campaign_creators FOR EACH ROW EXECUTE FUNCTION mail_campaign();

CREATE OR REPLACE FUNCTION mail_content_reviewed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE p RECORD; opp UUID; t TEXT;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status = 'pending' THEN
    SELECT email, full_name INTO p FROM profiles WHERE id = NEW.creator_id;
    SELECT cc.opportunity_id, o.title INTO opp, t
      FROM campaign_creators cc LEFT JOIN opportunities o ON o.id = cc.opportunity_id
     WHERE cc.id = NEW.campaign_creator_id;
    PERFORM enqueue_email(CASE WHEN NEW.status = 'approved' THEN 'content_approved' ELSE 'revision_requested' END,
      NEW.creator_id, p.email,
      jsonb_build_object('name', first_name(p.full_name), 'campaign', COALESCE(t, 'your campaign'), 'id', opp,
                         'feedback', COALESCE(NEW.feedback, '')),
      'content_reviewed:' || NEW.id || ':' || NEW.status);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mail_content_reviewed ON content_approvals;
CREATE TRIGGER mail_content_reviewed AFTER UPDATE OF status ON content_approvals
  FOR EACH ROW EXECUTE FUNCTION mail_content_reviewed();

CREATE OR REPLACE FUNCTION mail_evidence_reviewed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE p RECORD;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status = 'submitted' THEN
    SELECT email, full_name INTO p FROM profiles WHERE id = NEW.creator_id;
    PERFORM enqueue_email(CASE WHEN NEW.status = 'accepted' THEN 'analytics_verified' ELSE 'analytics_needs_update' END,
      NEW.creator_id, p.email,
      jsonb_build_object('name', first_name(p.full_name), 'platform', initcap(NEW.platform), 'note', COALESCE(NEW.review_note, '')),
      'evidence_review:' || NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mail_evidence_reviewed ON creator_evidence;
CREATE TRIGGER mail_evidence_reviewed AFTER UPDATE OF status ON creator_evidence
  FOR EACH ROW EXECUTE FUNCTION mail_evidence_reviewed();

DO $$
BEGIN
  IF has_table_privilege('authenticated', 'email_outbox', 'SELECT') OR has_table_privilege('anon', 'email_outbox', 'SELECT') THEN
    RAISE EXCEPTION 'The email outbox must not be readable through the API.';
  END IF;
  RAISE NOTICE 'email: events queue once; the server sends; retries with back-off';
END $$;
