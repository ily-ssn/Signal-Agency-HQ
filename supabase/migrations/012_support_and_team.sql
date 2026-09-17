-- ═══════════════════════════════════════════════════════════════════════════
--  012 — Support messaging, team removal, and dropping invite codes
--        (idempotent — safe to re-run)
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Is a given profile staff? ───────────────────────────────────────────
-- is_agency_staff() answers for the CALLER. Checking the RECIPIENT needs its
-- own function, and it must be SECURITY DEFINER: a creator cannot read another
-- profile's role under RLS, so a policy written as a subquery on profiles
-- would silently evaluate false and block every message.

CREATE OR REPLACE FUNCTION is_staff_profile(profile_uuid UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = profile_uuid AND role IN ('owner','admin','ops')
  );
$$;

REVOKE ALL ON FUNCTION is_staff_profile(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_staff_profile(UUID) TO authenticated;

-- ── 2. Creators may only message Support ───────────────────────────────────
--
-- The previous INSERT policy checked only `sender_id = auth.uid()`, so any
-- creator could message ANY other creator by supplying their id — the roster
-- was a directory. Signal's model is creator ↔ Support, so a creator may only
-- send TO staff. Staff may send to anyone.

ALTER TABLE comms_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comms: authenticated send" ON comms_messages;
DROP POLICY IF EXISTS "comms: send to support"    ON comms_messages;

CREATE POLICY "comms: send to support" ON comms_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND (is_agency_staff() OR is_staff_profile(recipient_id))
  );

-- Marking a message read is the only update a participant needs. Without
-- this there was no UPDATE policy at all, so "mark as read" silently failed.
DROP POLICY IF EXISTS "comms: participant update" ON comms_messages;
CREATE POLICY "comms: participant update" ON comms_messages FOR UPDATE
  USING (recipient_id = auth.uid() OR is_agency_staff())
  WITH CHECK (recipient_id = auth.uid() OR is_agency_staff());

-- Nobody edits history. Deletion is staff-only and deliberate.
DROP POLICY IF EXISTS "comms: staff delete" ON comms_messages;
CREATE POLICY "comms: staff delete" ON comms_messages FOR DELETE
  USING (is_agency_staff());

-- One thread per creator, so a conversation is found by whose it is rather
-- than by scanning for a shared thread_id.
CREATE INDEX IF NOT EXISTS comms_thread_created_idx
  ON comms_messages (thread_id, created_at DESC);

-- ── 3. Team membership ─────────────────────────────────────────────────────
--
-- Removing someone from the team is a ROLE CHANGE, not a delete: their
-- messages, approvals and audit rows must survive, or the history of who
-- approved whom disappears with them. Demoting to 'creator' revokes every
-- staff policy at once, because they all route through is_agency_staff().
--
-- Only an owner may do it, and only to someone who is not themselves — an
-- owner locking themselves out leaves nobody able to administer anything.

CREATE OR REPLACE FUNCTION remove_team_member(target_uuid UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  caller_role TEXT;
  target_role TEXT;
BEGIN
  SELECT role INTO caller_role FROM profiles WHERE id = auth.uid();
  IF caller_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only an owner can remove a team member';
  END IF;

  IF target_uuid = auth.uid() THEN
    RAISE EXCEPTION 'You cannot remove yourself';
  END IF;

  SELECT role INTO target_role FROM profiles WHERE id = target_uuid;
  IF target_role IS NULL THEN
    RAISE EXCEPTION 'No such profile';
  END IF;
  IF target_role = 'owner' THEN
    RAISE EXCEPTION 'An owner cannot be removed by another owner';
  END IF;

  UPDATE profiles
     SET role = 'creator', access_level = 'creator', manager_id = NULL
   WHERE id = target_uuid;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION remove_team_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION remove_team_member(UUID) TO authenticated;

-- ── 4. Invite codes are gone ───────────────────────────────────────────────
--
-- Registration is gated by approve/reject instead. The codes added a second
-- gate in front of the first: a creator needed a code to create an account
-- AND an approval to use it, and the code was the half that produced support
-- tickets ("it says invalid") without adding a decision anyone was making.
--
-- Approval is the real control and it happens after the fact, so removing
-- codes widens who can CREATE a pending account, not who can access anything.
-- Every row stays behind RLS and approval_status until a human says yes.
--
-- The table is left in place rather than dropped: it holds a record of who
-- was invited, and dropping it would lose that for no gain. It is simply no
-- longer consulted.

COMMENT ON TABLE invite_codes IS
  'Retired in migration 012. Registration is gated by approval, not codes. Kept for history; not read by the application.';
