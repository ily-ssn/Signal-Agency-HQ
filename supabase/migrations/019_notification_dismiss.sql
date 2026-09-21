-- ═══════════════════════════════════════════════════════════════════════════
--  019 — Let people delete their own notifications
--        (idempotent — safe to re-run)
--
--  `notifications` had policies for SELECT, INSERT and UPDATE and none for
--  DELETE, so "Dismiss" and "Clear read" could never remove anything. RLS
--  refuses a DELETE by returning ZERO ROWS AFFECTED rather than raising, so
--  the call looked successful, the row vanished from the local array, and it
--  came straight back on the next refresh.
--
--  Scoped to the owner. A notification is addressed to one person and nobody
--  else has any business removing it — including staff, who have no DELETE
--  policy here either. If a staff member needs to withdraw something they
--  sent, that is a different feature with a different audit trail.
-- ═══════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "notifications: own delete" ON notifications;

CREATE POLICY "notifications: own delete" ON notifications
  FOR DELETE USING (user_id = auth.uid());
