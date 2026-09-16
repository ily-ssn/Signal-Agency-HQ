-- ═══════════════════════════════════════════════════════════════════════════
--  010 — Make creator self-registration work   (standalone, idempotent)
--
--  Registration fails at "save your registration" when the profiles table is
--  missing either half of the permission stack:
--
--      GRANT  — may `authenticated` INSERT/UPDATE profiles at all?
--      POLICY — which rows may it write?
--
--  Both are needed. 001 created the read/update policies, 003 added the
--  self-insert policy and 009 restores the grants — but if those files have
--  not been applied, a new creator cannot save their own profile row.
--
--  This file sets up exactly what self-registration needs, and nothing more.
--  It requires no other migration.
--
--  SECURITY: the insert policy is deliberately narrow. A creator may create
--  ONLY their own row, ONLY as role 'creator', and ONLY as 'pending'. They
--  cannot self-assign staff or self-approve, which is the same guarantee
--  migration 007 enforces at the trigger level.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION
      'The profiles table does not exist. Run 001_initial_schema.sql first.';
  END IF;
END $$;

-- ── 1. Row level security must be ON before granting anything ───────────────

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- ── 2. Table privileges (the layer that produces "permission denied") ───────

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

-- ── 3. The policies self-registration depends on ────────────────────────────

DROP POLICY IF EXISTS "profiles: own read"   ON profiles;
DROP POLICY IF EXISTS "profiles: own update" ON profiles;
DROP POLICY IF EXISTS "profiles: self insert" ON profiles;

CREATE POLICY "profiles: own read" ON profiles
  FOR SELECT USING (id = auth.uid());

CREATE POLICY "profiles: own update" ON profiles
  FOR UPDATE USING (id = auth.uid());

-- Narrow on purpose: own row, creator role, pending status only.
CREATE POLICY "profiles: self insert" ON profiles
  FOR INSERT WITH CHECK (
    id = auth.uid()
    AND role = 'creator'
    AND approval_status = 'pending'
  );

-- ── 4. The approvals queue the registration also writes to ──────────────────

DO $$
BEGIN
  IF to_regclass('public.pending_registrations') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE pending_registrations ENABLE ROW LEVEL SECURITY';
    EXECUTE 'GRANT SELECT, INSERT ON public.pending_registrations TO authenticated';

    EXECUTE 'DROP POLICY IF EXISTS "reg: own insert" ON pending_registrations';
    EXECUTE 'DROP POLICY IF EXISTS "reg: own read"   ON pending_registrations';
    EXECUTE 'CREATE POLICY "reg: own insert" ON pending_registrations
               FOR INSERT WITH CHECK (user_id = auth.uid())';
    EXECUTE 'CREATE POLICY "reg: own read" ON pending_registrations
               FOR SELECT USING (user_id = auth.uid())';

    -- Staff need to see the queue to approve anyone
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_agency_staff') THEN
      EXECUTE 'DROP POLICY IF EXISTS "reg: staff manage" ON pending_registrations';
      EXECUTE 'CREATE POLICY "reg: staff manage" ON pending_registrations
                 FOR ALL USING (is_agency_staff())';
      EXECUTE 'GRANT UPDATE ON public.pending_registrations TO authenticated';
    ELSE
      RAISE NOTICE 'is_agency_staff() not found — staff policy on pending_registrations skipped (run 001).';
    END IF;
  ELSE
    RAISE NOTICE 'pending_registrations not found — skipped (run 002). Registration still works.';
  END IF;
END $$;

-- ── 5. Report ───────────────────────────────────────────────────────────────

SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_on,
  has_table_privilege('authenticated', c.oid, 'SELECT') AS can_select,
  has_table_privilege('authenticated', c.oid, 'INSERT') AS can_insert,
  has_table_privilege('authenticated', c.oid, 'UPDATE') AS can_update,
  (SELECT count(*) FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('profiles', 'pending_registrations');
-- Expect profiles: rls_on true, all three privileges true, policies >= 3.
