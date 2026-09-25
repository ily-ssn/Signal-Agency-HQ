-- ═══════════════════════════════════════════════════════════════════════════
--  047 — Airtable write-back queue, payout due dates (idempotent — safe to re-run)
--
--  1. Payout due dates. Nothing recorded when a creator's payout is due —
--     campaign_creators.payment_terms is free text — so "overdue" could only
--     be an invented threshold. `due_on` is set by staff from the agreement;
--     a payout is overdue only once that date has passed unpaid. Guarded:
--     the money tables come from 022, which the live database may not have.
--
--  2. Airtable write-back. Meaningful creator state changes queue an update
--     for the linked Airtable Creator record. The queue row is written in the
--     same transaction as the change, but Airtable is called later by the
--     server: an Airtable outage never rolls back a Signal decision. Retried
--     with back-off, visible to staff, retryable by hand.
--
--     Only Creator records are written, because only the Creators table has
--     documented field ids (src/lib/crm/fields.ts) and a Signal↔Airtable
--     link (profiles.airtable_creator_record_id). Campaigns, Candidates,
--     Deals and Finance have neither — see the note at the end.
--
--  3. staff_queue_counts() no longer fails where the money tables are
--     missing, and reports payouts by due date.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Payout due dates ─────────────────────────────────────────────────────
DO $$ BEGIN
  IF to_regclass('public.creator_payouts') IS NOT NULL THEN
    ALTER TABLE creator_payouts ADD COLUMN IF NOT EXISTS due_on DATE;
    COMMENT ON COLUMN creator_payouts.due_on IS
      'When the creator is due to be paid, from their agreement. NULL = not recorded; never treated as overdue.';
    DROP TRIGGER IF EXISTS audit_payout ON creator_payouts;
    CREATE TRIGGER audit_payout AFTER UPDATE ON creator_payouts
      FOR EACH ROW EXECUTE FUNCTION audit_staff_change('payout', 'creator_id', 'status', 'due_on');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION set_payout_due(p_payout UUID, p_due DATE)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can set a payout date.' USING ERRCODE = '42501'; END IF;
  UPDATE creator_payouts SET due_on = p_due, updated_at = now() WHERE id = p_payout;
  IF NOT FOUND THEN RAISE EXCEPTION 'That payout no longer exists.'; END IF;
END $$;
REVOKE ALL ON FUNCTION set_payout_due(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_payout_due(UUID, DATE) TO authenticated;

-- ── 2. Airtable write-back queue ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS airtable_sync (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- creator_status : move the Creator record's Status forward to payload.status
  -- creator_next_action : fill Next Action (only if empty) with payload.text
  -- signal_status  : write payload.value to the owner-named AIRTABLE_SIGNAL_STATUS_FIELD
  kind            TEXT        NOT NULL CHECK (kind IN ('creator_status', 'creator_next_action', 'signal_status')),
  profile_id      UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  record_id       TEXT        NOT NULL CHECK (record_id ~ '^rec[A-Za-z0-9]{14,}$'),
  payload         JSONB       NOT NULL DEFAULT '{}'::jsonb,
  reason          TEXT        NOT NULL,
  dedupe_key      TEXT        NOT NULL UNIQUE,
  status          TEXT        NOT NULL DEFAULT 'queued'
                              CHECK (status IN ('queued', 'sending', 'done', 'skipped', 'failed', 'dead')),
  attempts        INTEGER     NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_at      TIMESTAMPTZ,
  result          TEXT,
  last_error      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  done_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS airtable_sync_due ON airtable_sync (next_attempt_at) WHERE status IN ('queued', 'failed', 'sending');
ALTER TABLE airtable_sync ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON airtable_sync FROM anon, authenticated, PUBLIC;

DROP VIEW IF EXISTS airtable_sync_status;
CREATE VIEW airtable_sync_status AS
  SELECT s.id, s.kind, s.profile_id, p.full_name AS creator_name, s.payload, s.reason, s.status,
         s.attempts, s.result, s.last_error, s.created_at, s.done_at
  FROM airtable_sync s LEFT JOIN profiles p ON p.id = s.profile_id
  WHERE is_agency_staff();
REVOKE ALL ON airtable_sync_status FROM anon, PUBLIC;
GRANT SELECT ON airtable_sync_status TO authenticated;

-- Queue an update for a creator's linked Airtable record. Unlinked creators
-- are simply not synced: there is no record to write to.
CREATE OR REPLACE FUNCTION enqueue_airtable(p_kind TEXT, p_profile UUID, p_payload JSONB, p_reason TEXT, p_key TEXT, p_record TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE rec TEXT := p_record;
BEGIN
  IF rec IS NULL AND p_profile IS NOT NULL THEN
    SELECT airtable_creator_record_id INTO rec FROM profiles WHERE id = p_profile;
  END IF;
  IF rec IS NULL THEN RETURN; END IF;
  INSERT INTO airtable_sync (kind, profile_id, record_id, payload, reason, dedupe_key)
  VALUES (p_kind, p_profile, rec, p_payload, p_reason, p_key)
  ON CONFLICT (dedupe_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION enqueue_airtable(TEXT, UUID, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- Applications: submitted, approved, declined, more information requested.
CREATE OR REPLACE FUNCTION sync_application() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.user_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.submitted_at IS NOT DISTINCT FROM OLD.submitted_at THEN RETURN NEW; END IF;
  IF NEW.status = 'pending' AND NEW.submitted_at IS NOT NULL THEN
    PERFORM enqueue_airtable('creator_status', NEW.user_id, jsonb_build_object('status', 'Application Submitted'),
      'Application submitted in Signal', 'app_submitted:' || NEW.id || ':' || NEW.submitted_at::text);
  ELSIF NEW.status = 'approved' THEN
    PERFORM enqueue_airtable('creator_status', NEW.user_id, jsonb_build_object('status', 'Onboarded'),
      'Application approved in Signal', 'app_approved:' || NEW.user_id);
  ELSIF NEW.status = 'rejected' THEN
    PERFORM enqueue_airtable('creator_status', NEW.user_id, jsonb_build_object('status', 'Rejected'),
      'Application declined in Signal', 'app_rejected:' || NEW.id || ':' || COALESCE(NEW.submitted_at::text, ''));
  ELSIF NEW.status = 'needs_more_info' THEN
    PERFORM enqueue_airtable('creator_next_action', NEW.user_id,
      jsonb_build_object('text', 'Waiting on creator: more information requested in Signal'),
      'More information requested in Signal', 'app_info:' || NEW.id || ':' || md5(COALESCE(NEW.info_requested, '')));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sync_application ON pending_registrations;
CREATE TRIGGER sync_application AFTER INSERT OR UPDATE OF status, submitted_at ON pending_registrations
  FOR EACH ROW EXECUTE FUNCTION sync_application();

-- Campaigns: a creator chosen for, or working on, a campaign is active.
CREATE OR REPLACE FUNCTION sync_campaign_creator() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.state IS NOT DISTINCT FROM OLD.state THEN RETURN NEW; END IF;
  IF NEW.state IN ('selected', 'in_production', 'delivered', 'live') THEN
    PERFORM enqueue_airtable('creator_status', NEW.creator_id, jsonb_build_object('status', 'Active Campaign'),
      'On a campaign in Signal', 'cc_active:' || NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sync_campaign_creator ON campaign_creators;
CREATE TRIGGER sync_campaign_creator AFTER INSERT OR UPDATE OF state ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION sync_campaign_creator();

-- Invited creators who sign in: the owner-named Signal status field.
CREATE OR REPLACE FUNCTION sync_invite_joined() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'joined' AND OLD.status IS DISTINCT FROM 'joined' THEN
    PERFORM enqueue_airtable('signal_status', NEW.user_id, jsonb_build_object('value', 'On Signal'),
      'Joined Signal', 'invite_joined:' || NEW.airtable_record_id, NEW.airtable_record_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sync_invite_joined ON airtable_invites;
CREATE TRIGGER sync_invite_joined AFTER UPDATE OF status ON airtable_invites
  FOR EACH ROW EXECUTE FUNCTION sync_invite_joined();

-- Server-side dispatch (service role only), mirroring the email outbox.
CREATE OR REPLACE FUNCTION claim_airtable_sync(p_limit INTEGER DEFAULT 20)
RETURNS SETOF airtable_sync LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  UPDATE airtable_sync s SET status = 'sending', attempts = s.attempts + 1, claimed_at = NOW()
   WHERE s.id IN (
     SELECT id FROM airtable_sync
      WHERE (status IN ('queued', 'failed') AND next_attempt_at <= NOW())
         OR (status = 'sending' AND claimed_at < NOW() - INTERVAL '10 minutes')
      ORDER BY created_at
      LIMIT LEAST(GREATEST(p_limit, 1), 50)
      FOR UPDATE SKIP LOCKED)
  RETURNING s.*;
END $$;

CREATE OR REPLACE FUNCTION mark_airtable_sync(p_id UUID, p_outcome TEXT, p_note TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_outcome IN ('done', 'skipped') THEN
    UPDATE airtable_sync SET status = p_outcome, result = left(p_note, 300), last_error = NULL, done_at = NOW() WHERE id = p_id;
  ELSE
    -- 1, 4, 16, 64 minutes, then stop and wait for a person.
    UPDATE airtable_sync
       SET status = CASE WHEN attempts >= 5 THEN 'dead' ELSE 'failed' END,
           last_error = left(p_note, 300),
           next_attempt_at = NOW() + (power(4, LEAST(attempts - 1, 4)) || ' minutes')::interval
     WHERE id = p_id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION claim_airtable_sync(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mark_airtable_sync(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_airtable_sync(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION mark_airtable_sync(UUID, TEXT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION staff_retry_airtable_sync(p_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE hit UUID;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can retry an Airtable update.' USING ERRCODE = '42501'; END IF;
  UPDATE airtable_sync SET status = 'queued', attempts = 0, next_attempt_at = now(), claimed_at = NULL, last_error = NULL
   WHERE id = p_id AND status IN ('failed', 'dead') RETURNING id INTO hit;
  RETURN hit IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION staff_retry_airtable_sync(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_retry_airtable_sync(UUID) TO authenticated;

-- ── 3. Queue counts, tolerant of missing money tables ───────────────────────
CREATE OR REPLACE FUNCTION staff_queue_counts()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
DECLARE r JSONB; pay JSONB := NULL;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can see the queues.' USING ERRCODE = '42501'; END IF;
  IF to_regclass('public.creator_payouts') IS NOT NULL THEN
    -- Overdue only against a recorded due date; unpaid without one is counted separately.
    EXECUTE $q$
      SELECT jsonb_build_object(
        'n',       count(*),
        'overdue', count(*) FILTER (WHERE due_on < current_date),
        'undated', count(*) FILTER (WHERE due_on IS NULL),
        'next_due', min(due_on) FILTER (WHERE due_on >= current_date),
        'oldest',  min(created_at))
      FROM creator_payouts WHERE status IN ('owed', 'scheduled', 'failed')
    $q$ INTO pay;
  END IF;
  SELECT jsonb_build_object(
    'registrations', (SELECT jsonb_build_object('n', count(*), 'oldest', min(COALESCE(submitted_at, created_at)))
                        FROM pending_registrations WHERE status = 'pending'),
    'approval',      (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM content_approvals WHERE status = 'pending'),
    'growth-inbox',  (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM growth_requests WHERE status IN ('open', 'in_progress')),
    'comms',         (SELECT jsonb_build_object('n', count(DISTINCT thread_id), 'oldest', min(created_at))
                        FROM comms_messages WHERE sender_id = thread_id AND NOT is_read),
    'bugs',          (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM bug_reports WHERE status = 'new'),
    'roster',        (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM creator_evidence WHERE status = 'submitted'),
    'payouts',       pay,
    'email',         (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM email_outbox WHERE status IN ('failed', 'dead')),
    'airtable',      (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM airtable_sync WHERE status = 'dead'),
    'stale_figures', (SELECT jsonb_build_object('n', count(*))
                        FROM (SELECT m.creator_id FROM creator_metrics m
                                JOIN profiles p ON p.id = m.creator_id
                               WHERE p.role = 'creator' AND p.approval_status = 'approved'
                               GROUP BY m.creator_id
                              HAVING max(COALESCE(m.as_of::timestamptz, m.updated_at)) < now() - interval '90 days') s)
  ) INTO r;
  RETURN jsonb_strip_nulls(r);
END $$;
REVOKE ALL ON FUNCTION staff_queue_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_queue_counts() TO authenticated;

-- ── Not synced, deliberately ────────────────────────────────────────────────
--  Campaigns, Campaign Candidates, Deals and Finance: no documented field ids
--  and no Signal↔Airtable record link. Each needs (a) a link column on the
--  Signal side (opportunities / campaign_creators / creator_payouts) and
--  (b) the Airtable field id and option names for its status. Until both
--  exist, writing there would mean guessing at the owner's schema.
--  App-only state (notification reads, presence, preferences, analytics)
--  is never synced.
