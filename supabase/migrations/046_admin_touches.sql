-- ═══════════════════════════════════════════════════════════════════════════
--  046 — Admin dashboard touches (idempotent — safe to re-run)
--
--  1. staff_queue_counts(): every staff queue in one call — how many are
--     waiting and since when — for the sidebar badges and "Needs you today".
--  2. A staff audit trail kept by the database, not by whichever screen
--     remembered to write one: status changes on the records staff decide,
--     with who did it. Feeds "Changed by" and the creator timeline.
--  3. creator_timeline(): one creator's history across every table.
--  4. saved_replies: short, shared answers staff reuse.
--  5. staff_presence: who else on the team is looking at the same record.
--  6. staff_resend_email(): put a failed or dead email back in the queue.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Queue counts ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION staff_queue_counts()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
DECLARE r JSONB;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can see the queues.' USING ERRCODE = '42501'; END IF;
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
    'payouts',       (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM creator_payouts WHERE status IN ('owed', 'scheduled', 'failed')),
    'email',         (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM email_outbox WHERE status IN ('failed', 'dead')),
    -- Approved creators whose newest figure is more than 90 days old: a
    -- media kit quoting last season's numbers to a brand.
    'stale_figures', (SELECT jsonb_build_object('n', count(*))
                        FROM (SELECT m.creator_id FROM creator_metrics m
                                JOIN profiles p ON p.id = m.creator_id
                               WHERE p.role = 'creator' AND p.approval_status = 'approved'
                               GROUP BY m.creator_id
                              HAVING max(COALESCE(m.as_of::timestamptz, m.updated_at)) < now() - interval '90 days') s)
  ) INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION staff_queue_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_queue_counts() TO authenticated;

-- ── 2. Staff audit trail ────────────────────────────────────────────────────
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS subject_id UUID;
CREATE INDEX IF NOT EXISTS audit_log_subject ON audit_log (subject_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_entity  ON audit_log (entity_type, entity_id, created_at DESC);

-- TG_ARGV: [0] entity type, [1] column holding the creator, [2..] watched columns.
-- Only a signed-in staff member's change is recorded: a creator editing their
-- own draft, or a system job, is not a staff decision.
CREATE OR REPLACE FUNCTION audit_staff_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  o JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  n JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  pv JSONB := '{}'::jsonb;
  nv JSONB := '{}'::jsonb;
  col TEXT;
  i INT;
  rec JSONB := COALESCE(n, o);
  act TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT is_agency_staff() THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'UPDATE' THEN
    FOR i IN 2 .. TG_NARGS - 1 LOOP
      col := TG_ARGV[i];
      IF (o -> col) IS DISTINCT FROM (n -> col) THEN
        pv := pv || jsonb_build_object(col, o -> col);
        nv := nv || jsonb_build_object(col, n -> col);
      END IF;
    END LOOP;
    IF nv = '{}'::jsonb THEN RETURN NEW; END IF;
    act := TG_ARGV[0] || CASE WHEN nv ? 'status' THEN '.status.' || (nv ->> 'status')
                              WHEN nv ? 'approval_status' THEN '.status.' || (nv ->> 'approval_status')
                              WHEN nv ? 'state' THEN '.state.' || (nv ->> 'state')
                              ELSE '.update' END;
  ELSE
    act := TG_ARGV[0] || '.deleted';
    pv := NULL; nv := NULL;
  END IF;
  INSERT INTO audit_log (actor_id, actor_role, action, entity_type, entity_id, subject_id, previous_value, new_value)
  VALUES (auth.uid(), current_user_role(), act, TG_ARGV[0], (rec ->> 'id')::uuid,
          NULLIF(rec ->> TG_ARGV[1], '')::uuid, pv, nv);
  RETURN COALESCE(NEW, OLD);
END $$;
REVOKE ALL ON FUNCTION audit_staff_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS audit_application ON pending_registrations;
CREATE TRIGGER audit_application AFTER UPDATE OR DELETE ON pending_registrations
  FOR EACH ROW EXECUTE FUNCTION audit_staff_change('application', 'user_id', 'status', 'info_requested', 'review_notes', 'internal_notes');
DROP TRIGGER IF EXISTS audit_creator ON profiles;
CREATE TRIGGER audit_creator AFTER UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION audit_staff_change('creator', 'id', 'approval_status', 'membership', 'restricted_categories', 'min_rate_pence', 'role');
DROP TRIGGER IF EXISTS audit_content ON content_approvals;
CREATE TRIGGER audit_content AFTER UPDATE ON content_approvals
  FOR EACH ROW EXECUTE FUNCTION audit_staff_change('content', 'creator_id', 'status', 'feedback');
DROP TRIGGER IF EXISTS audit_evidence ON creator_evidence;
CREATE TRIGGER audit_evidence AFTER UPDATE ON creator_evidence
  FOR EACH ROW EXECUTE FUNCTION audit_staff_change('evidence', 'creator_id', 'status');
DROP TRIGGER IF EXISTS audit_growth ON growth_requests;
CREATE TRIGGER audit_growth AFTER UPDATE ON growth_requests
  FOR EACH ROW EXECUTE FUNCTION audit_staff_change('growth_request', 'creator_id', 'status', 'response');
-- Guarded: the live database may not have 022's money tables yet
-- (APPLY_022_MONEY.sql). 047 re-creates this once they exist.
DO $$ BEGIN
  IF to_regclass('public.creator_payouts') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS audit_payout ON creator_payouts;
    CREATE TRIGGER audit_payout AFTER UPDATE ON creator_payouts
      FOR EACH ROW EXECUTE FUNCTION audit_staff_change('payout', 'creator_id', 'status', 'due_on');
  END IF;
END $$;
DROP TRIGGER IF EXISTS audit_campaign_creator ON campaign_creators;
CREATE TRIGGER audit_campaign_creator AFTER UPDATE ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION audit_staff_change('campaign_creator', 'creator_id', 'state', 'payment_state', 'agreement_state');
DROP TRIGGER IF EXISTS audit_bug ON bug_reports;
CREATE TRIGGER audit_bug AFTER UPDATE ON bug_reports
  FOR EACH ROW EXECUTE FUNCTION audit_staff_change('bug', 'user_id', 'status');

-- ── 3. Creator timeline ─────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS creator_timeline(UUID, INTEGER);
CREATE FUNCTION creator_timeline(p_creator UUID, p_limit INTEGER DEFAULT 100)
RETURNS TABLE (at TIMESTAMPTZ, kind TEXT, detail JSONB, actor TEXT)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can read a creator''s history.' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT * FROM (
    SELECT a.created_at, a.action, jsonb_build_object('from', a.previous_value, 'to', a.new_value), p.full_name
      FROM audit_log a LEFT JOIN profiles p ON p.id = a.actor_id
     WHERE a.subject_id = p_creator OR (a.entity_type = 'profile' AND a.entity_id = p_creator)
    UNION ALL
    SELECT r.submitted_at, 'application.submitted', '{}'::jsonb, NULL
      FROM pending_registrations r WHERE r.user_id = p_creator AND r.submitted_at IS NOT NULL
    UNION ALL
    SELECT r.activated_at, 'application.activated', '{}'::jsonb, NULL
      FROM pending_registrations r WHERE r.user_id = p_creator AND r.activated_at IS NOT NULL
    UNION ALL
    SELECT c.created_at, 'content.submitted', jsonb_build_object('version', c.version), NULL
      FROM content_approvals c WHERE c.creator_id = p_creator
    UNION ALL
    SELECT e.created_at, 'evidence.submitted', jsonb_build_object('platform', e.platform), NULL
      FROM creator_evidence e WHERE e.creator_id = p_creator
    UNION ALL
    SELECT g.created_at, 'growth_request.asked', jsonb_build_object('kind', g.kind), NULL
      FROM growth_requests g WHERE g.creator_id = p_creator
    UNION ALL
    SELECT cc.created_at, 'campaign.added', jsonb_build_object('title', o.title, 'brand', o.brand_name), NULL
      FROM campaign_creators cc JOIN opportunities o ON o.id = cc.opportunity_id WHERE cc.creator_id = p_creator
    UNION ALL
    SELECT COALESCE(m.sent_at, m.created_at), 'email.' || m.status, jsonb_build_object('template', m.template), NULL
      FROM email_outbox m WHERE m.to_user = p_creator
  ) t(at, kind, detail, actor)
  WHERE t.at IS NOT NULL
  ORDER BY t.at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 500);
END $$;
REVOKE ALL ON FUNCTION creator_timeline(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION creator_timeline(UUID, INTEGER) TO authenticated;

-- ── 4. Saved replies ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS saved_replies (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  body       TEXT        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_by UUID        REFERENCES profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE saved_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON saved_replies FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_replies TO authenticated;
DROP POLICY IF EXISTS "saved replies: staff" ON saved_replies;
CREATE POLICY "saved replies: staff" ON saved_replies FOR ALL
  USING (is_agency_staff()) WITH CHECK (is_agency_staff());

-- ── 5. Presence ─────────────────────────────────────────────────────────────
-- A heartbeat, not a websocket channel: a public Realtime channel would let
-- anyone holding the anon key watch which records staff have open.
CREATE TABLE IF NOT EXISTS staff_presence (
  user_id   UUID        PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  page      TEXT        NOT NULL,
  record_id TEXT,
  seen_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE staff_presence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON staff_presence FROM anon, authenticated, PUBLIC;

-- Record where I am; return who else has been here in the last 90 seconds.
DROP FUNCTION IF EXISTS touch_presence(TEXT, TEXT);
CREATE FUNCTION touch_presence(p_page TEXT, p_record TEXT DEFAULT NULL)
RETURNS TABLE (user_id UUID, full_name TEXT, page TEXT, record_id TEXT, seen_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff.' USING ERRCODE = '42501'; END IF;
  IF p_page IS NOT NULL THEN
    INSERT INTO staff_presence AS s (user_id, page, record_id, seen_at)
    VALUES (auth.uid(), left(p_page, 60), left(p_record, 80), now())
    ON CONFLICT ON CONSTRAINT staff_presence_pkey DO UPDATE SET page = EXCLUDED.page, record_id = EXCLUDED.record_id, seen_at = now();
  ELSE
    DELETE FROM staff_presence s WHERE s.user_id = auth.uid();
  END IF;
  RETURN QUERY
    SELECT s.user_id, p.full_name, s.page, s.record_id, s.seen_at
      FROM staff_presence s JOIN profiles p ON p.id = s.user_id
     WHERE s.user_id <> auth.uid() AND s.seen_at > now() - interval '90 seconds'
     ORDER BY p.full_name;
END $$;
REVOKE ALL ON FUNCTION touch_presence(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION touch_presence(TEXT, TEXT) TO authenticated;

-- ── 6. Email delivery ───────────────────────────────────────────────────────
-- The status view (043) gains the recipient's name, never the address.
DROP VIEW IF EXISTS email_outbox_status;
CREATE VIEW email_outbox_status AS
  SELECT m.id, m.template, m.to_user, m.status, m.attempts, m.created_at, m.sent_at, m.last_error,
         p.full_name AS to_name
  FROM email_outbox m LEFT JOIN profiles p ON p.id = m.to_user
  WHERE is_agency_staff();
REVOKE ALL ON email_outbox_status FROM anon, PUBLIC;
GRANT SELECT ON email_outbox_status TO authenticated;

CREATE OR REPLACE FUNCTION staff_resend_email(p_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE hit UUID;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can resend email.' USING ERRCODE = '42501'; END IF;
  UPDATE email_outbox SET status = 'queued', attempts = 0, next_attempt_at = now(), claimed_at = NULL, last_error = NULL
   WHERE id = p_id AND status IN ('failed', 'dead')
  RETURNING id INTO hit;
  IF hit IS NULL THEN RETURN FALSE; END IF;
  INSERT INTO audit_log (actor_id, actor_role, action, entity_type, entity_id, subject_id)
  SELECT auth.uid(), current_user_role(), 'email.resent', 'email', p_id, to_user FROM email_outbox WHERE id = p_id;
  RETURN TRUE;
END $$;
REVOKE ALL ON FUNCTION staff_resend_email(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_resend_email(UUID) TO authenticated;
