-- ═══════════════════════════════════════════════════════════════════════════
--  013 — Security hardening
--        (idempotent — safe to re-run)
--
--  THE FINDING
--  -----------
--  The project has 14 SECURITY DEFINER functions and almost none of them
--  pinned search_path. A SECURITY DEFINER function runs with the PRIVILEGES
--  OF ITS OWNER — here, the database owner — while resolving unqualified
--  names against the CALLER'S search_path.
--
--  So if a role that can create objects (by default, any role can create in
--  `public`) defines its own `profiles` table or its own `upper()` earlier on
--  the path, the definer function calls the attacker's object as the owner.
--  That is privilege escalation, and it is the specific thing Supabase's own
--  linter flags as `function_search_path_mutable`.
--
--  THE FIX
--  -------
--  ALTER FUNCTION ... SET search_path pins resolution at definition time,
--  regardless of what the caller has on their path. It does NOT require
--  restating any function body, so nothing about the existing logic changes
--  and there is no chance of a transcription error in security-critical code.
--
--  pg_temp is listed LAST deliberately: a temp schema that sorts ahead of
--  public is itself a shadowing vector, and naming it explicitly at the end
--  stops it being searched first.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  fn RECORD;
BEGIN
  -- Every SECURITY DEFINER function in public, including any added later
  -- that forgot the setting. Driven off the catalog rather than a hand-kept
  -- list, so this cannot fall behind the schema.
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prosecdef                                -- SECURITY DEFINER
       AND (p.proconfig IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'
            ))
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn.sig);
    RAISE NOTICE 'pinned search_path on %', fn.sig;
  END LOOP;
END $$;

-- ── Execute grants ─────────────────────────────────────────────────────────
--
-- Postgres grants EXECUTE on new functions to PUBLIC by default, which in
-- Supabase includes `anon` — the unauthenticated key that ships in the
-- browser. A SECURITY DEFINER helper callable by anon is a hole regardless of
-- what RLS says, because the function itself runs as the owner.
--
-- These are internal helpers used inside policies. Policies evaluate them as
-- part of the query, so they do not need to be callable over PostgREST at all.

REVOKE ALL ON FUNCTION is_agency_staff()            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION current_user_role()          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION is_manager_of(UUID)          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION is_staff_profile(UUID)       FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION is_agency_staff()      TO authenticated;
GRANT EXECUTE ON FUNCTION current_user_role()    TO authenticated;
GRANT EXECUTE ON FUNCTION is_manager_of(UUID)    TO authenticated;
GRANT EXECUTE ON FUNCTION is_staff_profile(UUID) TO authenticated;

-- remove_team_member is an ACTION, not a helper: it must stay callable by an
-- authenticated user, and it checks the caller's role itself.
REVOKE ALL ON FUNCTION remove_team_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION remove_team_member(UUID) TO authenticated;

-- The invite-code functions are retired with migration 012. Revoking rather
-- than dropping keeps the audit trail in invite_codes readable by staff while
-- making the entry points unreachable.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname='public' AND p.proname='validate_invite_code') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION validate_invite_code(TEXT) FROM PUBLIC, anon, authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname='public' AND p.proname='consume_invite_code') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION consume_invite_code(TEXT, TEXT) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

-- ── Nobody creates objects in public ───────────────────────────────────────
--
-- The shadowing attack above needs somewhere to put the decoy object. On
-- Postgres 14 and earlier, PUBLIC holds CREATE on the `public` schema, so any
-- authenticated user could create one. Pinning search_path already defeats
-- it; removing CREATE removes the ability to stage it at all.
--
-- Supabase's own roles are unaffected: tables are created by the migration
-- runner, which owns the schema.

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM anon, authenticated;

-- ── Leaving the team ends the session's power immediately ──────────────────
--
-- remove_team_member demotes the role, and every staff policy routes through
-- is_agency_staff(), which reads the CURRENT row — so the next query a
-- removed member makes is already unprivileged. Their JWT stays valid until
-- it expires, but it carries no role claim we trust: authorization is read
-- from the profiles table on every request, never from the token.
--
-- Stated here because it is the question anyone reviewing this will ask, and
-- the answer is a property of the design rather than something to add.

COMMENT ON FUNCTION remove_team_member(UUID) IS
  'Demotes a staff member to creator. Authorization is read from profiles on every request, so the change takes effect on the removed user''s next query — their existing JWT grants nothing by itself.';
