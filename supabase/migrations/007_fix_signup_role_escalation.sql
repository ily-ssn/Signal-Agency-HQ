-- ═══════════════════════════════════════════════════════════════════════════
--  007 — Close the signup role-escalation hole   (idempotent — safe to re-run)
--
--  VULNERABILITY
--  -------------
--  handle_new_user() in 001 (and still in 003) set the new profile's role from
--  the signup payload:
--
--      COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'creator')
--
--  raw_user_meta_data is CLIENT-CONTROLLED. Anyone could self-assign any role
--  at signup:
--
--      supabase.auth.signUp({ email, password,
--        options: { data: { role: 'owner' } } })
--
--  …and land a profile row with role 'owner' — full agency access: every
--  creator's deals, every brand, the audit log. 003 fixed the approval_status
--  bypass but left this intact.
--
--  A second problem observed on the live database: the trigger on auth.users
--  may point at a DIFFERENT function than the one 003 replaced, so redefining
--  handle_new_user() alone did not change live behaviour. This migration
--  therefore rebinds the trigger and removes competing ones.
--
--  FIX
--  ---
--  1. Role is never read from signup metadata. Every self-signup is a
--     'creator' and 'pending' — full stop. Staff are promoted deliberately,
--     by an existing admin, after the account exists.
--  2. Any other trigger on auth.users is dropped, so a legacy one cannot keep
--     writing elevated roles.
--  3. A report of accounts that may have been created through the hole.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The secured trigger function ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, email, role, approval_status)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'username',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1)
    ),
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1),
      'Signal User'
    ),
    COALESCE(NEW.raw_user_meta_data->>'email', NEW.email, ''),
    -- HARD-CODED. Never read the role from the signup payload: it is supplied
    -- by whoever called signUp() and cannot be trusted. Promotion to staff is
    -- a deliberate, separate act by an existing admin.
    'creator',
    -- Every self-signup waits for review, regardless of what was submitted.
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

-- ── 2. Make sure OUR trigger is the only one on auth.users ──────────────────
-- A legacy trigger bound to a different function would otherwise keep
-- creating elevated profiles no matter how handle_new_user() is defined.

DO $$
DECLARE
  trg RECORD;
BEGIN
  FOR trg IN
    SELECT t.tgname, p.proname
    FROM pg_trigger t
    JOIN pg_class   c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_proc    p ON p.oid = t.tgfoid
    WHERE n.nspname = 'auth'
      AND c.relname = 'users'
      AND NOT t.tgisinternal
  LOOP
    IF trg.tgname <> 'on_auth_user_created' OR trg.proname <> 'handle_new_user' THEN
      RAISE NOTICE 'Removing trigger %s on auth.users (was calling %s)', trg.tgname, trg.proname;
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON auth.users', trg.tgname);
    END IF;
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── 3. Defence in depth: a creator cannot elevate their own role ────────────
-- RLS already limits which ROWS a user may update; this stops a creator
-- changing their own role or approval_status COLUMNS on the row they own.
-- Staff updates go through the "profiles: admin update any" policy and are
-- unaffected.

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
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
      RAISE EXCEPTION 'You cannot change your own approval status.';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS profiles_block_self_escalation ON profiles;
CREATE TRIGGER profiles_block_self_escalation
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION prevent_self_privilege_escalation();

-- ── 4. Report: accounts that may have come through the hole ─────────────────
-- Deliberately a REPORT, not an automatic demotion — demoting every
-- unapproved non-creator would also strip legitimately seeded staff. Review
-- this list and demote what you do not recognise (statement below).

SELECT
  id, email, role, approval_status, approved_at, joined_at,
  CASE
    WHEN role <> 'creator' AND approved_at IS NULL
      THEN 'REVIEW — elevated role with no recorded approval'
    ELSE 'ok'
  END AS assessment
FROM profiles
WHERE role <> 'creator'
ORDER BY approved_at NULLS FIRST, joined_at;

-- To return a specific account to an unprivileged, pending state:
--
--   UPDATE profiles
--   SET role = 'creator', approval_status = 'pending',
--       approved_at = NULL, approved_by = NULL
--   WHERE email = 'someone@example.com';
--
-- To promote a genuine staff member (do this deliberately, per person):
--
--   UPDATE profiles
--   SET role = 'admin', approval_status = 'approved', approved_at = now()
--   WHERE email = 'someone@example.com';
