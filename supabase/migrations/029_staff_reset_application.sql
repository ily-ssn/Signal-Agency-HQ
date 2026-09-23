-- ═══════════════════════════════════════════════════════════════════════════
--  029 — Staff can put an application back in the queue, or remove it
--        (idempotent — safe to re-run)
--
--  WHY. A decided application cannot be edited by the person who submitted
--  it (023, correctly — you should not be able to rewrite an application
--  after it has been judged). 027 gave a DECLINED creator a way back. It did
--  not cover an APPROVED one, or the everyday case of a manager who simply
--  wants somebody to start again: a test account, a duplicate, an application
--  filled in wrongly, somebody who asked to redo it.
--
--  Until now the only route was editing rows by hand in the SQL editor, which
--  is how two accounts in testing ended up half-reset — profile saying one
--  thing and application saying another, which is its own stuck state.
--
--  TWO ACTIONS, because they are different intentions:
--
--    reset  — put it back to a draft they can edit and resubmit. The normal
--             one. Keeps every internal note, so the history of what was
--             decided and why survives.
--
--    delete — remove the application entirely. For a row that should not
--             exist at all: a test, a duplicate, a mistake. The PROFILE and
--             the account are untouched; they simply become someone with no
--             application, and the next thing they see is a blank one.
--
--  Reset is the one to reach for. Delete is offered because "this row should
--  never have existed" is a real situation and editing rows by hand is worse.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION staff_reset_application(p_user UUID, p_reason TEXT DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_reg UUID;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can reset an application.';
  END IF;

  SELECT id INTO v_reg FROM pending_registrations WHERE user_id = p_user;
  IF v_reg IS NULL THEN RAISE EXCEPTION 'That creator has no application.'; END IF;

  -- BOTH sides, together. Resetting one and not the other is exactly how an
  -- account becomes unusable: the profile decides whether the form renders,
  -- the application decides whether it can be saved, and a disagreement
  -- between them shows a form that refuses every write.
  UPDATE profiles SET approval_status = 'pending' WHERE id = p_user;

  UPDATE pending_registrations SET
    status            = 'draft',
    submitted_at      = NULL,
    -- Cleared because they are messages about a decision that no longer
    -- stands. The decision itself stays in internal_notes.
    review_notes      = NULL,
    info_requested    = NULL,
    info_requested_at = NULL,
    reviewed_at       = NULL,
    reviewed_by       = NULL,
    -- So a later approval copies the application onto the profile again
    -- rather than treating it as already activated (026).
    activated_at      = NULL,
    internal_notes    = COALESCE(internal_notes || E'\n\n', '')
                        || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
                        || ' — reset to a draft by staff'
                        || COALESCE(': ' || NULLIF(trim(p_reason), ''), '')
  WHERE id = v_reg;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION staff_reset_application(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_reset_application(UUID, TEXT) TO authenticated;


CREATE OR REPLACE FUNCTION staff_delete_application(p_user UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can delete an application.';
  END IF;

  -- The account survives. Deleting the profile would orphan campaigns,
  -- payouts and content that reference it, and none of that is what
  -- "remove this application" means.
  UPDATE profiles SET approval_status = 'pending' WHERE id = p_user;

  DELETE FROM pending_registrations WHERE user_id = p_user;
  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION staff_delete_application(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_delete_application(UUID) TO authenticated;
