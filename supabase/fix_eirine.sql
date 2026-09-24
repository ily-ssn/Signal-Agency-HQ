-- ═══════════════════════════════════════════════════════════════════════════
--  Eirine is landing on the creator dashboard instead of the admin one.
--  (idempotent — safe to re-run)
--
--  WHY IT HAPPENS. Staff is not a property of the login. The app decides
--  which dashboard to show from ONE thing — `profiles.role` — and the signup
--  trigger hard-codes every new account to:
--
--      role = 'creator', approval_status = 'pending'
--
--  That is deliberate and should not change: the role arrives from whoever
--  called signUp(), so trusting it would let anybody sign themselves up as an
--  owner. Promotion to staff is a separate, deliberate act.
--
--  So when Eirine signed in with Google, her auth account was created, the
--  trigger made her a pending creator, and the app did exactly what it was
--  told. Nothing is broken — the promotion step has not been run yet.
--
--  THE ORDER THAT MATTERS: her auth account only exists once she has signed
--  in at least once. Running this before her first sign-in does nothing (it
--  will say so). She has signed in, so it will work now.
--
--  Run this, then have her SIGN OUT AND BACK IN — the app reads the profile
--  when the session starts, so an open tab keeps the old role until it does.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  v_id     UUID;
  v_handle TEXT;
  v_before TEXT;
BEGIN
  SELECT id INTO v_id FROM auth.users
   WHERE lower(email) = lower('eirine@withsignal.agency');

  IF v_id IS NULL THEN
    RAISE EXCEPTION
      'No auth account for eirine@withsignal.agency yet. She needs to sign in with Google once first — that is what creates it — then run this again.';
  END IF;

  SELECT role::text INTO v_before FROM profiles WHERE id = v_id;

  -- 033 put a UNIQUE index on lower(username), so a handle that is already
  -- taken has to be stepped around rather than crashing the promotion.
  v_handle := 'eirine';
  IF EXISTS (SELECT 1 FROM profiles p
              WHERE lower(p.username) = v_handle AND p.id <> v_id) THEN
    v_handle := v_handle || '-' || substr(v_id::text, 1, 4);
  END IF;

  INSERT INTO profiles (id, username, full_name, email, role, approval_status)
  VALUES (v_id, v_handle, 'Eirine', 'eirine@withsignal.agency', 'admin', 'approved')
  ON CONFLICT (id) DO UPDATE SET
    role            = 'admin',
    approval_status = 'approved',
    email           = COALESCE(profiles.email, EXCLUDED.email),
    -- The trigger names a profile after the email local-part, so without this
    -- she appears everywhere as "eirine" in lower case.
    full_name       = CASE
                        WHEN profiles.full_name IS NULL
                          OR profiles.full_name = ''
                          OR profiles.full_name = 'eirine'
                        THEN 'Eirine'
                        ELSE profiles.full_name
                      END;

  RAISE NOTICE 'eirine@withsignal.agency: % -> admin (Manager)', COALESCE(v_before, 'no profile');
END $$;

-- ── Prove it, the same way the app asks ─────────────────────────────────────
DO $$
DECLARE r TEXT;
BEGIN
  SELECT role::text INTO r FROM profiles
   WHERE lower(email) = lower('eirine@withsignal.agency');

  -- This is literally the check App.tsx makes: isCreator(user) sends you to
  -- the creator dashboard, anything else sends you to the agency one.
  IF r IS NULL OR r = 'creator' THEN
    RAISE EXCEPTION 'Still reads as %, so she would still land on the creator side.', COALESCE(r, 'nothing');
  END IF;

  RAISE NOTICE 'She now reads as % — the agency dashboard. Have her sign out and back in.', r;
END $$;

SELECT email, role, approval_status, full_name, username
  FROM profiles
 WHERE role IN ('owner', 'admin', 'ops')
 ORDER BY role, email;
