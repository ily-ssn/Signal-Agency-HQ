-- ═══════════════════════════════════════════════════════════════════════════
--  060 — Creators can reply in Support again (idempotent)
--
--  THE BUG. A creator's message is addressed to a staff member. The app found
--  one by reading `profiles WHERE role IN (owner, admin, ops)` — but creators
--  may not read other people's profiles, so the lookup returned nothing and
--  every creator message failed with "That didn't send".
--
--  THE FIX. The database picks the recipient, without showing the creator any
--  profile: the staff member who last wrote in THIS creator's thread (so a
--  reply to Shayne's welcome goes to Shayne), else the owner, else any staff.
--  It returns an id only, and only to a signed-in account.
-- ═══════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION support_recipient()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT m.sender_id FROM comms_messages m
       JOIN profiles p ON p.id = m.sender_id AND p.role IN ('owner','admin','ops')
      WHERE m.thread_id = auth.uid()
      ORDER BY m.created_at DESC LIMIT 1),
    (SELECT id FROM profiles WHERE role = 'owner' ORDER BY created_at LIMIT 1),
    (SELECT id FROM profiles WHERE role IN ('admin','ops') ORDER BY created_at LIMIT 1)
  )
  WHERE auth.uid() IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION support_recipient() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION support_recipient() TO authenticated;
