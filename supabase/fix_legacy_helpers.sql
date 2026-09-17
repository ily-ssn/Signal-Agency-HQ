-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — clear legacy RLS helper functions
--
--  SUPERSEDED — you almost certainly do not need this any more.
--
--  001 now drops a mismatched helper itself, in a DO block immediately before
--  it redefines the three functions, so the failure below is self-healing.
--  This file is kept only for a database where 001 cannot be re-run at all.
--  Verified: 001 through 015 apply cleanly to an empty database with a legacy
--  text-returning current_user_role() already present.
--
--  Run this ONCE, on its own, if applying 001 fails with:
--      ERROR: 42P13: cannot change return type of existing function
--      HINT:  Use DROP FUNCTION current_user_role() first.
--
--  Cause: the database already has these helper functions with a different
--  return type (typically TEXT instead of the user_role enum), and
--  CREATE OR REPLACE cannot change a return type.
--
--  CASCADE also drops the RLS policies that reference them. That is expected
--  and safe here: 001 recreates its policies, and 005/006 recreate theirs.
--  So run this, then apply 001, 002, 003, 004, 005, 006 in order.
--
--  No table, column or row is touched — functions and policies only.
-- ═══════════════════════════════════════════════════════════════════════════

-- Show what is about to be removed (for your records)
SELECT
  p.oid::regprocedure                        AS dropping_function,
  pg_catalog.format_type(p.prorettype, NULL) AS current_return_type
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('current_user_role', 'is_agency_staff', 'is_manager_of');

DROP FUNCTION IF EXISTS public.current_user_role()       CASCADE;
DROP FUNCTION IF EXISTS public.is_agency_staff()         CASCADE;
DROP FUNCTION IF EXISTS public.is_manager_of(uuid)       CASCADE;

-- Some legacy variants took an argument — remove those too if present.
DO $$
DECLARE fn RECORD;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('current_user_role', 'is_agency_staff', 'is_manager_of')
  LOOP
    EXECUTE format('DROP FUNCTION %s CASCADE', fn.sig);
  END LOOP;
END $$;

SELECT 'Legacy helpers cleared — now run 001, then 002, 003, 004, 005, 006.' AS next_step;
