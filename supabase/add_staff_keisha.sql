-- ═══════════════════════════════════════════════════════════════════════════
--  Give Keisha the same access as the founder.
--  Run in the Supabase SQL editor. Idempotent — safe to run twice.
--
--  RUN THIS SECOND. The account has to exist in Authentication first:
--    Supabase → Authentication → Users → Add user
--    → her email, her password, tick "Auto Confirm User"
--
--  WHY IT HAS TO BE TWO STEPS. Self-signup can never produce a staff account
--  (007): the role is ignored on the way in, so every new account is a
--  pending creator whatever the signup payload says. Staff are promoted
--  deliberately, afterwards, which is this script.
--
--  WHY THIS IS NOT BLOCKED BY THE ESCALATION TRIGGER. That trigger only
--  constrains somebody editing their OWN row (it tests auth.uid()). The SQL
--  editor has no auth.uid(), so it runs as the database owner and the guard
--  correctly stays out of the way.
--
--  'owner' is the founder role — the same as yours, including adding and
--  removing team members. For a manager instead (everything except team
--  changes), replace both 'owner' below with 'admin'.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  v_id    UUID;
  v_email TEXT := 'keishachibata2@gmail.com';
BEGIN
  SELECT id INTO v_id FROM auth.users WHERE lower(email) = v_email;

  IF v_id IS NULL THEN
    RAISE EXCEPTION
      'There is no account for % yet. Create it first: Authentication → Users → Add user (tick Auto Confirm), then run this again.',
      v_email;
  END IF;

  INSERT INTO profiles (id, username, full_name, email, role, approval_status)
  VALUES (v_id, 'keisha', 'Keisha Chibata', v_email, 'owner', 'approved')
  ON CONFLICT (id) DO UPDATE SET
    role            = 'owner',
    approval_status = 'approved',
    email           = COALESCE(profiles.email, EXCLUDED.email),
    -- The signup trigger names the profile after the email local-part, so
    -- without this she appears in Team and on every note as
    -- "keishachibata2". Only replaced when it is still that default.
    full_name       = CASE WHEN profiles.full_name IN ('keishachibata2', '', 'Creator')
                             OR profiles.full_name IS NULL
                           THEN 'Keisha Chibata' ELSE profiles.full_name END;

  RAISE NOTICE 'Keisha is staff: % (owner, approved)', v_id;
END $$;

-- What the app will read when she signs in.
SELECT p.email, p.role, p.approval_status, p.full_name
  FROM profiles p
 WHERE lower(p.email) = 'keishachibata2@gmail.com';
