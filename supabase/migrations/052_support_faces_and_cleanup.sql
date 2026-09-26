-- ═══════════════════════════════════════════════════════════════════════════
--  052 — Who answered, and clearing out old applications (idempotent)
--
--  1. A creator's support thread said "Signal Support" on every reply. Staff
--     now have photos, so a creator should see WHO answered: their photo,
--     their name, and their Signal title ("Manager" unless they set one).
--     Creators cannot read staff profiles (RLS: own row only), so this is a
--     narrow SECURITY DEFINER read: the staff who wrote in THIS thread, and
--     only name, photo and title. Never another creator, never an email.
--
--  2. An application row with no account behind it (created before sign-up
--     was required) could not be opened, so it could never be deleted. Staff
--     can now delete exactly those rows by id.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS staff_title TEXT;
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_staff_title_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_staff_title_check
  CHECK (staff_title IS NULL OR char_length(staff_title) BETWEEN 2 AND 40);
COMMENT ON COLUMN profiles.staff_title IS
  'Staff only: the title creators see beside replies, e.g. "Manager". NULL shows "Manager".';

CREATE OR REPLACE FUNCTION support_staff_cards(p_thread UUID)
RETURNS TABLE (id UUID, name TEXT, avatar_url TEXT, title TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT p.id, COALESCE(NULLIF(trim(p.full_name), ''), 'Signal'), p.avatar_url,
         COALESCE(NULLIF(trim(p.staff_title), ''), 'Manager')
    FROM profiles p
   WHERE p.role IN ('owner', 'admin', 'ops')
     AND (auth.uid() = p_thread OR is_agency_staff())
     AND p.id IN (SELECT DISTINCT m.sender_id FROM comms_messages m WHERE m.thread_id = p_thread);
$$;
REVOKE ALL ON FUNCTION support_staff_cards(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION support_staff_cards(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION staff_delete_orphan_application(p_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can delete an application.' USING ERRCODE = '42501';
  END IF;
  -- Only rows with no account. An application WITH an account goes through
  -- staff_delete_application or deleting the account, which keep their guards.
  DELETE FROM pending_registrations WHERE id = p_id AND user_id IS NULL;
  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END $$;
REVOKE ALL ON FUNCTION staff_delete_orphan_application(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_delete_orphan_application(UUID) TO authenticated;
