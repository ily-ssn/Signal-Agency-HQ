-- ═══════════════════════════════════════════════════════════════════════════
--  027 — A declined creator can apply again
--        (idempotent — safe to re-run)
--
--  THE CONTRADICTION. The decline email says, in Signal's own words:
--
--      "This is about fit right now, not about the quality of your work, and
--       it is not permanent — you're welcome to apply again as your channels
--       grow or your focus shifts."
--
--  The software did not allow it. A declined account landed on "Not approved
--  — reach out to our team" with no route forward, and approval_status could
--  not be changed by the person it described (007 refuses that, correctly).
--  So the only way back in was to email Shayne and have him edit a row by
--  hand. We were promising something the product could not do.
--
--  WHY A FUNCTION. The applicant genuinely must not set their own
--  approval_status — that is the hole 007 closed and it stays closed. This is
--  a narrow, checked exception: your own row, only from 'rejected', only back
--  to 'pending', and it keeps the history rather than erasing the decision.
--
--  NO COOLDOWN, DELIBERATELY. A creator who reapplies the same day with the
--  same thin application gets declined again in the ten seconds it takes to
--  read it, and the manager can see it is a repeat because the internal notes
--  and the previous review_notes are both still there. A timer would mostly
--  punish the honest case — somebody who was declined, went away, doubled
--  their following and came back.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE pending_registrations
  ADD COLUMN IF NOT EXISTS reapply_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_declined_at TIMESTAMPTZ;

COMMENT ON COLUMN pending_registrations.reapply_count IS
  'How many times this person has come back after a decline. Shown to the '
  'reviewer as context, never used to block automatically.';

-- ── The trigger has to know this transition is legitimate ─────────────────
--
-- reapply_to_signal is SECURITY DEFINER, which changes the EXECUTING role but
-- NOT auth.uid() — so prevent_self_privilege_escalation (007) still sees a
-- non-staff user changing their own approval_status, and refuses. My first
-- version of this migration was blocked by my own guard, which is the guard
-- doing its job.
--
-- Rather than smuggle a flag past it, the one legitimate self-transition is
-- named in the trigger itself: rejected -> pending. That is safe by
-- construction — `pending` grants nothing. It is the state every applicant
-- starts in, and it still takes a manager to move it to `approved`. Every
-- other self-change of role or approval_status is refused exactly as before.

CREATE OR REPLACE FUNCTION prevent_self_privilege_escalation()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Only constrain a user editing their OWN row who is not staff.
  IF auth.uid() IS NOT NULL
     AND NEW.id = auth.uid()
     AND NOT EXISTS (
       SELECT 1 FROM profiles
       WHERE id = auth.uid() AND role IN ('owner','admin','ops')
     )
  THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'You cannot change your own role.';
    END IF;
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status
       -- The single exception: reopening a declined application. Going back
       -- to the queue is not an escalation, and the decline email promises
       -- it in writing.
       AND NOT (OLD.approval_status = 'rejected' AND NEW.approval_status = 'pending')
    THEN
      RAISE EXCEPTION 'You cannot change your own approval status.';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION reapply_to_signal()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status TEXT;
  v_reg    UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;

  SELECT approval_status INTO v_status FROM profiles WHERE id = auth.uid();
  SELECT id INTO v_reg FROM pending_registrations WHERE user_id = auth.uid();

  -- EITHER side being declined counts.
  --
  -- The profile and the application can disagree — a status reset by hand
  -- touches one and not the other, and the result is a genuinely stuck
  -- account: the profile says pending so the form renders, the application
  -- says rejected so the own-update policy refuses every save, and the
  -- person gets a form that cannot be saved with no way out of it. Treating
  -- either as grounds to reopen makes this the button that unsticks it.
  IF v_status IS DISTINCT FROM 'rejected'
     AND NOT EXISTS (SELECT 1 FROM pending_registrations
                      WHERE id = v_reg AND status = 'rejected')
  THEN
    RAISE EXCEPTION 'Only a declined application can be reopened.';
  END IF;

  -- Guarded: the trigger permits rejected -> pending only, so do not touch a
  -- profile that is already pending.
  IF v_status = 'rejected' THEN
    UPDATE profiles SET approval_status = 'pending' WHERE id = auth.uid();
  END IF;
  IF v_reg IS NOT NULL THEN
    UPDATE pending_registrations SET
      status           = 'draft',
      reapply_count    = reapply_count + 1,
      last_declined_at = COALESCE(reviewed_at, NOW()),
      -- The previous decision stays in internal_notes as history. What is
      -- cleared is only what is SHOWN to the applicant, so they are not
      -- reading last time's decline while writing this time's application.
      review_notes     = NULL,
      info_requested   = NULL,
      info_requested_at = NULL,
      submitted_at     = NULL,
      internal_notes   = COALESCE(internal_notes || E'\n\n', '')
                         || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
                         || ' — reopened by the applicant after a decline'
    WHERE id = v_reg;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION reapply_to_signal() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION reapply_to_signal() TO authenticated;

-- These two are staff CONTEXT rather than secrets — an applicant plainly
-- knows they reapplied — so they are withheld for tidiness, not safety.
--
-- Worth knowing: 025 grants from the catalog minus a denylist of
-- ['internal_notes'], so re-running 025 AFTER this would hand these two back.
-- That is deliberately not defended against. internal_notes is the column
-- that actually matters and 025 always withholds it; building shared
-- denylist machinery to protect a counter would be more moving parts than
-- the thing it protects.
REVOKE SELECT (reapply_count, last_declined_at) ON pending_registrations FROM authenticated;
