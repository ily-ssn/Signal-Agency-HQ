-- ═══════════════════════════════════════════════════════════════════════════
--  040 — Applicants confirm they are 18 or over (idempotent — safe to re-run)
--
--  Signal is for people aged 18 or over; the Privacy Policy and Terms say
--  so. The application form now asks for that confirmation and records WHEN
--  it was given, like terms_accepted_at and review_consent_at.
--
--  WHY THE DATABASE CHECKS IT TOO. The form writes straight to
--  pending_registrations with the applicant's own session, so a tick box
--  alone is a suggestion: anyone can send the same UPDATE without it. This
--  trigger refuses an applicant's SUBMISSION (the move into 'pending')
--  unless adult_confirmed_at is set.
--
--  WHAT IT DOES NOT TOUCH. Drafts save without it — the box is on the last
--  step. Rows staff create (ensure_application_for_user, run as a staff
--  member) and rows the server creates with the service role ("added by
--  Signal, not applied for") are not applicant submissions and are left
--  alone. Existing applications are untouched: the check fires only on the
--  transition into 'pending', never on an update to a row already there.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE pending_registrations
  ADD COLUMN IF NOT EXISTS adult_confirmed_at TIMESTAMPTZ;

COMMENT ON COLUMN pending_registrations.adult_confirmed_at IS
  'When the applicant confirmed they are 18 or over. Required to submit.';

-- 025 granted SELECT and INSERT on every column that existed then; a new
-- column is in neither. UPDATE is column-scoped since 023.
GRANT SELECT (adult_confirmed_at), INSERT (adult_confirmed_at) ON pending_registrations TO authenticated;
GRANT UPDATE (adult_confirmed_at) ON pending_registrations TO authenticated;

CREATE OR REPLACE FUNCTION require_adult_confirmation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'pending'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'pending')
     AND NEW.adult_confirmed_at IS NULL
     -- Only the applicant's own submission. Staff and the service role
     -- create 'pending' rows for people who never filled in the form.
     AND COALESCE(auth.role(), '') = 'authenticated'
     AND NOT is_agency_staff()
  THEN
    RAISE EXCEPTION 'confirm_adult: confirm you are 18 or over to submit your application.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS require_adult_confirmation ON pending_registrations;
CREATE TRIGGER require_adult_confirmation
  BEFORE INSERT OR UPDATE OF status ON pending_registrations
  FOR EACH ROW EXECUTE FUNCTION require_adult_confirmation();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'require_adult_confirmation') THEN
    RAISE EXCEPTION 'The 18+ check did not install.';
  END IF;
  RAISE NOTICE 'applications: submitting now requires confirming 18 or over';
END $$;
