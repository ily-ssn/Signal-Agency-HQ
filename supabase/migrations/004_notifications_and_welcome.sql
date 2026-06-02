-- ── Migration 004: Notifications RLS + welcome trigger ──────────────────────

-- Allow creators to insert notifications for themselves (e.g. welcome message)
DROP POLICY IF EXISTS "notif: own insert" ON notifications;
CREATE POLICY "notif: own insert" ON notifications
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Allow users to read their own notifications
DROP POLICY IF EXISTS "notif: own read" ON notifications;
CREATE POLICY "notif: own read" ON notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Allow users to mark their own notifications as read
DROP POLICY IF EXISTS "notif: own update" ON notifications;
CREATE POLICY "notif: own update" ON notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Auto-insert a welcome notification when a creator's approval_status → 'approved'
CREATE OR REPLACE FUNCTION notify_creator_approved()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  -- Only fire when approval_status transitions from non-approved to approved
  IF OLD.approval_status IS DISTINCT FROM 'approved' AND NEW.approval_status = 'approved' THEN
    INSERT INTO notifications (user_id, type, title, message, is_read)
    VALUES (
      NEW.id,
      'info',
      'Welcome to Signal!',
      'You''re in. We''ll keep you updated on deals, training, and opportunities right here.',
      false
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_creator_approved ON profiles;
CREATE TRIGGER trg_notify_creator_approved
  AFTER UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION notify_creator_approved();
