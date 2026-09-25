-- ═══════════════════════════════════════════════════════════════════════════
--  042 — Events that tell people things (idempotent — safe to re-run)
--
--  WHY. Signal had a notification centre, a bell, realtime delivery — and
--  almost nothing that created a notification. An application arrived and
--  nobody was told; evidence was reviewed and the creator had to go looking.
--
--  HOW. Notifications are raised by the DATABASE, on the state change
--  itself, not by whichever screen happened to make it. So they fire however
--  the change was made (UI, SQL editor, a future automation), they fire
--  exactly once per event — every one carries a dedupe_key under a unique
--  index — and a retried or double-clicked action cannot notify twice.
--
--  EVENT                                   WHO HEARS          OPENS
--  application submitted / resubmitted     staff              Applications
--  analytics evidence submitted            staff              Roster
--  evidence accepted / rejected / more     the creator        Media Kit / Profile
--  one figure verified or flagged          the creator        Profile
--  content submitted                       staff              Content approval
--  invited to an opportunity               the creator        that opportunity
--  interested / declined an opportunity    staff              Campaigns
--  put forward for a campaign              the creator        Campaigns
--  a growth question answered              the creator        Growth
--
--  Already raised by earlier migrations and left as they are: approval
--  (004), content reviewed (014/016), selected and payment state (016), bug
--  reports (032).
--
--  NOT HERE: email. Emails go through the server (Resend) where the
--  template lives; see api/server.ts.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dedupe_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedupe
  ON notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- ── The two ways to tell someone ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION signal_notify(
  p_user UUID, p_type TEXT, p_title TEXT, p_message TEXT,
  p_label TEXT, p_page TEXT, p_id UUID, p_key TEXT
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_user IS NULL THEN RETURN; END IF;
  INSERT INTO notifications (user_id, type, title, message, action_label, action_page, action_id, dedupe_key)
  VALUES (p_user, p_type::notif_type, left(p_title, 140), left(p_message, 500), p_label, p_page, p_id, p_key)
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION signal_notify_staff(
  p_type TEXT, p_title TEXT, p_message TEXT, p_label TEXT, p_page TEXT, p_id UUID, p_key TEXT
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s UUID;
BEGIN
  FOR s IN SELECT id FROM profiles WHERE role IN ('owner', 'admin', 'ops') LOOP
    PERFORM signal_notify(s, p_type, p_title, p_message, p_label, p_page, p_id, p_key);
  END LOOP;
END $$;

-- Internal only: triggers call these; nobody else should.
REVOKE ALL ON FUNCTION signal_notify(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION signal_notify_staff(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- ── Applications ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION ev_application_submitted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE who TEXT := COALESCE(NULLIF(NEW.display_name, ''), NULLIF(NEW.full_name, ''), 'A creator');
BEGIN
  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'pending')
     -- Only the applicant's own submission; staff-created rows are not news.
     AND COALESCE(auth.role(), '') = 'authenticated' AND NOT is_agency_staff() THEN
    PERFORM signal_notify_staff('info',
      CASE WHEN TG_OP = 'UPDATE' AND OLD.status = 'needs_more_info' THEN who || ' updated their application'
           ELSE 'New application from ' || who END,
      'Ready for review.', 'Review', 'registrations', NEW.id,
      -- One per SUBMISSION: a real resubmission carries a new submitted_at;
      -- a replay or retry of the same one does not.
      'app-submitted:' || NEW.id || ':' || COALESCE(NEW.submitted_at::text, NOW()::date::text));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_application_submitted ON pending_registrations;
CREATE TRIGGER ev_application_submitted AFTER INSERT OR UPDATE OF status ON pending_registrations
  FOR EACH ROW EXECUTE FUNCTION ev_application_submitted();

-- ── Analytics evidence ──────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION ev_evidence() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE who TEXT; plat TEXT := initcap(NEW.platform);
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT COALESCE(NULLIF(full_name, ''), 'A creator') INTO who FROM profiles WHERE id = NEW.creator_id;
    PERFORM signal_notify_staff('info', who || ' sent ' || plat || ' analytics to verify',
      array_length(NEW.metric_keys, 1) || ' figure(s) waiting for review.', 'Review', 'roster', NEW.creator_id,
      'evidence:' || NEW.id);
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND OLD.status = 'submitted' THEN
    IF NEW.status = 'accepted' THEN
      PERFORM signal_notify(NEW.creator_id, 'success', 'Your ' || plat || ' analytics are verified',
        'Signal checked them, and your media kit now shows them as verified.', 'View media kit', 'media-kit', NULL,
        'evidence-review:' || NEW.id);
    ELSE
      PERFORM signal_notify(NEW.creator_id, 'warning',
        CASE WHEN NEW.status = 'rejected' THEN 'Signal couldn''t use your ' || plat || ' screenshot'
             ELSE 'Signal needs a bit more for your ' || plat || ' analytics' END,
        COALESCE(NEW.review_note, 'Open your analytics to see what''s needed.'), 'Update analytics', 'profile', NULL,
        'evidence-review:' || NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_evidence ON creator_evidence;
CREATE TRIGGER ev_evidence AFTER INSERT OR UPDATE OF status ON creator_evidence
  FOR EACH ROW EXECUTE FUNCTION ev_evidence();

-- A single figure decided outside an evidence review (the evidence trigger
-- above already speaks for figures it covered).
CREATE OR REPLACE FUNCTION ev_metric_reviewed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF current_setting('signal.in_evidence_review', true) = 'on' THEN RETURN NEW; END IF;
  IF NEW.status = 'verified' AND OLD.status IS DISTINCT FROM 'verified' AND NEW.verified_evidence_id IS NULL THEN
    PERFORM signal_notify(NEW.creator_id, 'success', 'A figure on your profile was verified',
      'Signal checked it and your media kit shows it as verified.', 'View media kit', 'media-kit', NULL,
      'metric-verified:' || NEW.id || ':' || NOW()::date);
  ELSIF NEW.status = 'needs_update' AND OLD.status IS DISTINCT FROM 'needs_update' THEN
    PERFORM signal_notify(NEW.creator_id, 'warning', 'Signal asked you to update a figure',
      COALESCE(NEW.review_note, 'Open your analytics to see which one.'), 'Update analytics', 'profile', NULL,
      'metric-update:' || NEW.id || ':' || NOW()::date);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_metric_reviewed ON creator_metrics;
CREATE TRIGGER ev_metric_reviewed AFTER UPDATE OF status ON creator_metrics
  FOR EACH ROW EXECUTE FUNCTION ev_metric_reviewed();

-- review_evidence (041), unchanged except that it marks the transaction so
-- the per-figure trigger stays quiet: one rejection, one notification.
CREATE OR REPLACE FUNCTION review_evidence(p_evidence UUID, p_action TEXT, p_note TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev creator_evidence%ROWTYPE;
  v_status TEXT;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can review evidence.'; END IF;
  SELECT * INTO ev FROM creator_evidence WHERE id = p_evidence FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such evidence.'; END IF;
  -- Already decided: a second click or a retry is a no-op, not a second decision.
  IF ev.status <> 'submitted' THEN RETURN; END IF;

  v_status := CASE p_action WHEN 'accept' THEN 'accepted' WHEN 'reject' THEN 'rejected'
                            WHEN 'request_info' THEN 'info_requested' END;
  IF v_status IS NULL THEN RAISE EXCEPTION 'Unknown action.'; END IF;
  IF v_status <> 'accepted' AND NULLIF(trim(p_note), '') IS NULL THEN
    RAISE EXCEPTION 'Tell the creator why, so they can fix it.';
  END IF;

  PERFORM set_config('signal.in_evidence_review', 'on', true);
  UPDATE creator_evidence SET status = v_status, reviewed_by = auth.uid(), reviewed_at = NOW(),
         review_note = NULLIF(trim(p_note), '')
   WHERE id = p_evidence;
  IF v_status <> 'accepted' THEN
    UPDATE creator_metrics SET status = 'needs_update', review_note = trim(p_note), updated_at = NOW()
     WHERE creator_id = ev.creator_id AND platform = ev.platform
       AND metric = ANY (ev.metric_keys) AND status = 'pending';
  END IF;
  PERFORM set_config('signal.in_evidence_review', 'off', true);

  INSERT INTO creator_metric_log (creator_id, evidence_id, action, actor, note)
  VALUES (ev.creator_id, ev.id, 'evidence_' || v_status, auth.uid(), NULLIF(trim(p_note), ''));
END $$;

-- Evidence verification of each figure (review_metric with p_evidence) is
-- also quiet per figure; the accept above speaks once for all of them.

-- ── Structured audience values: the server checks the shape too ───────────

CREATE OR REPLACE FUNCTION check_metric_shape() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE j JSONB; total NUMERIC := 0; e JSONB;
BEGIN
  IF NEW.value_text IS NULL OR (TG_OP = 'UPDATE' AND NEW.value_text IS NOT DISTINCT FROM OLD.value_text) THEN
    RETURN NEW;
  END IF;
  -- Checks what PEOPLE send (through the app, with a signed-in session).
  -- A migration or the SQL editor copying historical values has no session
  -- and is not second-guessed: old free text stays readable as written.
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NEW.metric = 'audience_gender' THEN
    BEGIN j := NEW.value_text::jsonb; EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Audience gender must be entered as percentages.' USING ERRCODE = 'check_violation'; END;
    IF jsonb_typeof(j) <> 'object' THEN RAISE EXCEPTION 'Audience gender must be entered as percentages.' USING ERRCODE = 'check_violation'; END IF;
    SELECT COALESCE(sum((v)::numeric), 0) INTO total FROM jsonb_each_text(j) AS x(k, v)
      WHERE k IN ('women', 'men', 'other') AND v IS NOT NULL AND v <> 'null';
    IF EXISTS (SELECT 1 FROM jsonb_each_text(j) AS x(k, v) WHERE k IN ('women','men','other') AND v <> 'null' AND (v::numeric < 0 OR v::numeric > 100))
       OR total > 100.5 THEN
      RAISE EXCEPTION 'Audience gender percentages can''t add up to more than 100%%.' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.metric = 'audience_countries' THEN
    BEGIN j := NEW.value_text::jsonb; EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Choose countries from the list.' USING ERRCODE = 'check_violation'; END;
    IF jsonb_typeof(j) <> 'array' OR jsonb_array_length(j) > 5 THEN
      RAISE EXCEPTION 'Choose up to five countries from the list.' USING ERRCODE = 'check_violation';
    END IF;
    FOR e IN SELECT * FROM jsonb_array_elements(j) LOOP
      IF COALESCE(e->>'c', '') !~ '^[A-Z]{2}$' THEN RAISE EXCEPTION 'Choose countries from the list.' USING ERRCODE = 'check_violation'; END IF;
      IF e ? 'p' AND jsonb_typeof(e->'p') = 'number' THEN
        IF (e->>'p')::numeric < 0 OR (e->>'p')::numeric > 100 THEN RAISE EXCEPTION 'Each country share is between 0 and 100%%.' USING ERRCODE = 'check_violation'; END IF;
        total := total + (e->>'p')::numeric;
      END IF;
    END LOOP;
    IF total > 100.5 THEN RAISE EXCEPTION 'Country shares can''t add up to more than 100%%.' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS check_metric_shape ON creator_metrics;
CREATE TRIGGER check_metric_shape BEFORE INSERT OR UPDATE OF value_text ON creator_metrics
  FOR EACH ROW EXECUTE FUNCTION check_metric_shape();

-- ── Content, opportunities, campaigns, growth ──────────────────────────────

CREATE OR REPLACE FUNCTION ev_content_submitted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE who TEXT;
BEGIN
  IF NEW.status = 'pending' THEN
    SELECT COALESCE(NULLIF(full_name, ''), 'A creator') INTO who FROM profiles WHERE id = NEW.creator_id;
    PERFORM signal_notify_staff('content', who || ' submitted content', 'Waiting for review.', 'Review', 'approval', NEW.id,
      'content-submitted:' || NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_content_submitted ON content_approvals;
CREATE TRIGGER ev_content_submitted AFTER INSERT ON content_approvals
  FOR EACH ROW EXECUTE FUNCTION ev_content_submitted();

CREATE OR REPLACE FUNCTION ev_invited() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE t TEXT;
BEGIN
  SELECT title INTO t FROM opportunities WHERE id = NEW.opportunity_id;
  PERFORM signal_notify(NEW.creator_id, 'deal', 'You''ve been invited to ' || COALESCE(t, 'a new campaign'),
    'Signal thinks this one fits you. Have a look and tell us if you''re interested.', 'View opportunity',
    'opportunities', NEW.opportunity_id, 'invited:' || NEW.opportunity_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_invited ON opportunity_invitations;
CREATE TRIGGER ev_invited AFTER INSERT ON opportunity_invitations
  FOR EACH ROW EXECUTE FUNCTION ev_invited();

CREATE OR REPLACE FUNCTION ev_interest() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE t TEXT; who TEXT;
BEGIN
  IF NEW.status IN ('interested', 'declined') AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    SELECT title INTO t FROM opportunities WHERE id = NEW.opportunity_id;
    SELECT COALESCE(NULLIF(full_name, ''), 'A creator') INTO who FROM profiles WHERE id = NEW.creator_id;
    PERFORM signal_notify_staff(CASE WHEN NEW.status = 'interested' THEN 'deal' ELSE 'info' END,
      who || CASE WHEN NEW.status = 'interested' THEN ' is interested in ' ELSE ' passed on ' END || COALESCE(t, 'an opportunity'),
      CASE WHEN NEW.status = 'declined' THEN 'Their reason is on the opportunity.' ELSE 'Ready to consider for the shortlist.' END,
      'Open', 'campaigns', NEW.opportunity_id,
      'interest:' || NEW.opportunity_id || ':' || NEW.creator_id || ':' || NEW.status);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_interest ON opportunity_interests;
CREATE TRIGGER ev_interest AFTER INSERT OR UPDATE OF status ON opportunity_interests
  FOR EACH ROW EXECUTE FUNCTION ev_interest();

CREATE OR REPLACE FUNCTION ev_shortlisted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE t TEXT;
BEGIN
  IF NEW.state = 'shortlisted' THEN
    SELECT title INTO t FROM opportunities WHERE id = NEW.opportunity_id;
    PERFORM signal_notify(NEW.creator_id, 'deal', 'You''ve been put forward for ' || COALESCE(t, 'a campaign'),
      'Nothing is confirmed yet — we''ll tell you as soon as the brand decides.', 'View campaign', 'deals',
      NEW.opportunity_id, 'shortlisted:' || NEW.opportunity_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_shortlisted ON campaign_creators;
CREATE TRIGGER ev_shortlisted AFTER INSERT ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION ev_shortlisted();

CREATE OR REPLACE FUNCTION ev_growth_answered() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.response IS NOT NULL AND NEW.response IS DISTINCT FROM OLD.response THEN
    PERFORM signal_notify(NEW.creator_id, 'growth', 'Signal answered your request',
      left(NEW.response, 200), 'Read it', 'growth', NEW.id, 'growth-answer:' || NEW.id || ':' || md5(NEW.response));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ev_growth_answered ON growth_requests;
CREATE TRIGGER ev_growth_answered AFTER UPDATE OF response ON growth_requests
  FOR EACH ROW EXECUTE FUNCTION ev_growth_answered();

DO $$ BEGIN RAISE NOTICE 'events: 9 kinds of change now notify the right people, once'; END $$;
