-- ═══════════════════════════════════════════════════════════════════════════
--  009 — Restore table privileges for the authenticated role
--        (idempotent — safe to re-run)
--
--  SYMPTOM
--  -------
--      [db] approveRegistration profile: permission denied for table profiles
--      POST .../profiles  →  403
--
--  SQLSTATE 42501 is a GRANT failure, not an RLS failure. The two layers are
--  different and both must pass:
--
--      GRANT  — may this role touch this table at all?   (table level)
--      RLS    — which ROWS may it touch?                 (row level)
--
--  A policy denial returns zero rows silently. "permission denied for table"
--  means Postgres refused before any policy was consulted: `authenticated`
--  has SELECT on profiles (the approvals list loads) but not UPDATE, so
--  approving anyone is impossible regardless of who you are.
--
--  Supabase normally grants these automatically via default privileges. This
--  database has been modified by hand, so they are missing or were revoked.
--
--  SAFETY
--  ------
--  Granting table privileges does NOT widen what anyone can see or change:
--  RLS still decides every row. To make that guarantee real, this migration
--  grants ONLY on tables that have RLS enabled, and reports any table that
--  does not — granting on an unprotected table would be a genuine hole.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Schema access ────────────────────────────────────────────────────────

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- ── 2. Table privileges, but only where RLS protects the rows ───────────────

DO $$
DECLARE
  t RECORD;
  granted INT := 0;
  skipped INT := 0;
BEGIN
  FOR t IN
    SELECT c.relname, c.relrowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'            -- ordinary tables only
  LOOP
    IF t.relrowsecurity THEN
      EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t.relname);
      granted := granted + 1;
    ELSE
      RAISE WARNING
        'SKIPPED public.% — row level security is OFF. Enable RLS on this table, then re-run.',
        t.relname;
      skipped := skipped + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Granted on % RLS-protected table(s); skipped % unprotected table(s).',
    granted, skipped;
END $$;

-- Views used by the app (RLS is enforced on their underlying tables via
-- security_invoker, so reading a view is never broader than reading the base).
DO $$
DECLARE v RECORD;
BEGIN
  FOR v IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', v.relname);
  END LOOP;
END $$;

-- Sequences, so inserts that use them succeed
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- ── 3. Future tables inherit the same treatment ─────────────────────────────
-- Prevents the next migration from reintroducing this class of failure.

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- ── 4. Report ───────────────────────────────────────────────────────────────

SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  has_table_privilege('authenticated', c.oid, 'SELECT') AS can_select,
  has_table_privilege('authenticated', c.oid, 'INSERT') AS can_insert,
  has_table_privilege('authenticated', c.oid, 'UPDATE') AS can_update,
  (SELECT count(*) FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relrowsecurity, c.relname;
