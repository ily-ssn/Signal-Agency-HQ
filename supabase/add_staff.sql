-- ═══════════════════════════════════════════════════════════════════════════
--  Make somebody Signal staff.  (idempotent — safe to re-run)
--
--  RUN THIS BEFORE DEPLOYING THE BUILD THAT REMOVES THE EMAIL ALLOWLIST.
--
--  App.tsx used to carry two email addresses that were handed admin in the
--  BROWSER. That was never real access — is_agency_staff() reads `profiles`,
--  so the portal opened and then refused every action — but it was the thing
--  standing between those two accounts and the sign-in screen. With it gone,
--  staff comes from the database and nowhere else, which is the point.
--
--  The check at the bottom refuses to let you deploy into a lockout: it fails
--  loudly if the founders do not have staff rows once this has run.
--
--  TO ADD SOMEBODY ELSE: their auth account has to exist first
--  (Supabase → Authentication → Users → Add user, tick Auto Confirm), then
--  add a row to the VALUES list below and run this again.
--
--  ROLES: 'owner' is Founder — everything, including adding and removing
--  team members. 'admin' is Manager — everything else. 'ops' is Coordinator.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  r        RECORD;
  v_id     UUID;
  missing  TEXT[] := '{}';
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      -- email                            role      display name
      ('craigh859@gmail.com',             'owner',  'Craig'),
      ('shayne@luxenovastudios.com',      'owner',  'Shayne'),
      ('keishachibata2@gmail.com',        'owner',  'Keisha Chibata'),
      -- Google sign-in works for any of these the moment the row exists:
      -- the portal checks the PROFILE's role, not how they signed in.
      ('eirine@withsignal.agency',        'admin',  'Eirine')
    ) AS t(email, role, full_name)
  LOOP
    SELECT id INTO v_id FROM auth.users WHERE lower(email) = lower(r.email);

    IF v_id IS NULL THEN
      -- Not fatal on its own: somebody on the list may not have signed up
      -- yet. Collected and reported at the end so you see all of them at
      -- once rather than one per run.
      missing := missing || r.email;
      CONTINUE;
    END IF;

    INSERT INTO profiles (id, username, full_name, email, role, approval_status)
    VALUES (v_id, split_part(r.email, '@', 1), r.full_name, r.email,
            r.role::user_role, 'approved')
    ON CONFLICT (id) DO UPDATE SET
      role            = EXCLUDED.role,
      approval_status = 'approved',
      email           = COALESCE(profiles.email, EXCLUDED.email),
      -- The signup trigger names a profile after the email local-part, so
      -- without this they appear everywhere as "craigh859".
      full_name       = CASE
                          WHEN profiles.full_name IS NULL
                            OR profiles.full_name = ''
                            OR profiles.full_name = split_part(r.email, '@', 1)
                          THEN EXCLUDED.full_name
                          ELSE profiles.full_name
                        END;

    RAISE NOTICE '% is %', r.email, r.role;
  END LOOP;

  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE NOTICE 'No auth account yet for: % — create it under Authentication → Users, then run this again.', missing;
  END IF;
END $$;

-- ── The lockout guard ───────────────────────────────────────────────────────
-- If nobody is staff, the agency portal has no way in at all once the
-- allowlist is gone. Better to fail here than to find out after deploying.
DO $$
DECLARE n INT;
BEGIN
  SELECT count(*) INTO n FROM profiles WHERE role IN ('owner', 'admin', 'ops');
  IF n = 0 THEN
    RAISE EXCEPTION
      'No staff accounts exist. Do NOT deploy the build without the email allowlist — nobody would be able to reach the agency portal.';
  END IF;
  RAISE NOTICE '% staff account(s) — safe to deploy.', n;
END $$;

SELECT email, role, approval_status, full_name
  FROM profiles
 WHERE role IN ('owner', 'admin', 'ops')
 ORDER BY role, email;
