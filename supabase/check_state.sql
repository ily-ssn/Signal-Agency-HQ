-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — database state check
--
--  Paste the whole thing into the Supabase SQL Editor and hit Run. It changes
--  nothing. It reports which migrations have actually landed, so you know
--  exactly what to run next.
--
--  WHY THIS WAS REWRITTEN. The previous version ended with
--  `SELECT ... FROM profiles`, which Postgres resolves at PARSE time. On a
--  database where 001 had not applied there is no `profiles` table, so the
--  whole script aborted with "relation public.profiles does not exist" and
--  printed nothing — it failed in precisely the situation it exists to
--  diagnose. Everything below reads the system catalogues only (pg_type,
--  pg_proc, information_schema, to_regclass), which are always present, so it
--  is safe against a completely empty database. It also only covered 001,
--  002, 005 and 006; there are fifteen migrations.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Which migrations have landed ────────────────────────────────────────

SELECT '001 base schema' AS migration,
       CASE WHEN to_regclass('public.profiles') IS NOT NULL
             AND EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
                         WHERE n.nspname = 'public' AND t.typname = 'user_role')
            THEN 'applied' ELSE 'MISSING — everything else depends on this' END AS status
UNION ALL SELECT '002 approval workflow',
       CASE WHEN to_regclass('public.pending_registrations') IS NOT NULL THEN 'applied' ELSE 'missing' END
UNION ALL SELECT '003 fix auth bypass',
       CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                         WHERE n.nspname = 'public' AND p.proname = 'handle_new_user')
            THEN 'applied (or superseded by 007)' ELSE 'missing' END
UNION ALL SELECT '004 notifications',
       CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                         WHERE n.nspname = 'public' AND p.proname = 'notify_creator_approved')
            THEN 'applied' ELSE 'missing' END
UNION ALL SELECT '005 command center',
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                         WHERE table_schema='public' AND table_name='opportunities' AND column_name='visibility')
            THEN 'applied' ELSE 'missing' END
UNION ALL SELECT '006 creator opportunities',
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                         WHERE table_schema='public' AND table_name='opportunities' AND column_name='deliverables_json')
            THEN 'applied' ELSE 'missing' END
UNION ALL SELECT '007 role escalation fix',
       CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                         WHERE n.nspname = 'public' AND p.proname = 'prevent_self_privilege_escalation')
            THEN 'applied' ELSE 'MISSING — security fix' END
UNION ALL SELECT '008 invite codes',
       CASE WHEN to_regclass('public.invite_codes') IS NOT NULL
            THEN 'applied (retired by 012 — codes are no longer used)' ELSE 'missing (fine, 012 retires it)' END
UNION ALL SELECT '009 table grants',
       'cannot be detected — re-run it, it is idempotent'
UNION ALL SELECT '010 registration access',
       CASE WHEN EXISTS (SELECT 1 FROM pg_policies
                         WHERE schemaname='public' AND tablename='pending_registrations')
            THEN 'applied' ELSE 'missing' END
UNION ALL SELECT '011 profile links',
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                         WHERE table_schema='public' AND table_name='profiles' AND column_name='website_url')
            THEN 'applied' ELSE 'missing — Settings social fields cannot save' END
UNION ALL SELECT '012 support + team',
       CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                         WHERE n.nspname = 'public' AND p.proname = 'remove_team_member')
            THEN 'applied' ELSE 'missing — Support messaging and team removal are dead' END
UNION ALL SELECT '013 security hardening',
       CASE WHEN EXISTS (
              SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname='public' AND p.prosecdef
                AND p.proname = 'handle_new_user'
                AND array_to_string(coalesce(p.proconfig, '{}'), ',') LIKE '%search_path%')
            THEN 'applied' ELSE 'MISSING — SECURITY DEFINER search_path not pinned' END
UNION ALL SELECT '014 content review',
       CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                         WHERE n.nspname = 'public' AND p.proname = 'notify_content_reviewed')
            THEN 'applied' ELSE 'MISSING — a creator can self-approve their own content' END
UNION ALL SELECT '015 onboarding answers',
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                         WHERE table_schema='public' AND table_name='profiles' AND column_name='content_types')
            THEN 'applied' ELSE 'missing — onboarding career answers are discarded' END;

-- ── 2. The helper functions, and what they actually return ─────────────────
--
-- THIS IS WHAT ONCE BROKE THE WHOLE CHAIN, and the history is worth keeping.
-- 001 declares current_user_role() RETURNS user_role. Where a legacy
-- definition returning `text` was already present, CREATE OR REPLACE cannot
-- change a return type, so 001 aborted with 42P13. The SQL Editor runs a
-- pasted script as ONE transaction, so the whole of 001 rolled back —
-- including the CREATE TYPE user_role at the top. That is why the next thing
-- run failed with 42704 "type user_role does not exist": 001 had left nothing
-- behind at all. Two errors, one cause.
--
-- 001 now drops any mismatched helper itself before redefining it, so this is
-- self-healing and fix_legacy_helpers.sql is no longer needed. `returns`
-- below should read user_role / boolean / trigger. Anything else is a
-- legacy definition that survived.

SELECT p.oid::regprocedure                        AS function_signature,
       pg_catalog.format_type(p.prorettype, NULL) AS returns,
       p.prosecdef                                AS security_definer,
       CASE WHEN NOT p.prosecdef THEN '(not SECURITY DEFINER — 013 leaves it alone)'
            ELSE coalesce(array_to_string(p.proconfig, ', '), 'search_path NOT PINNED — re-run 013')
       END AS config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('current_user_role','is_agency_staff','is_manager_of',
                    'is_brand_member','set_updated_at','handle_new_user',
                    'is_staff_profile','remove_team_member')
ORDER BY p.proname;

-- ── 3. Is your own account staff? ──────────────────────────────────────────
--
-- Deliberately NOT a plain `SELECT ... FROM profiles`: that is what made the
-- old version of this file unrunnable on an empty database. The dynamic form
-- resolves the table at EXECUTE time, so it simply reports the absence.

DO $$
DECLARE msg text;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE NOTICE 'profiles does not exist yet — apply 001 first.';
  ELSE
    EXECUTE $q$
      SELECT coalesce(string_agg(email || ' (' || role || ')', ', '), 'NOBODY is staff')
      -- 'staff' is NOT a member of the user_role enum (owner/admin/ops/creator),
      -- and comparing an enum against a label it does not have is an ERROR, not
      -- an empty result. The app only ever sends the three real ones.
      FROM profiles WHERE role IN ('owner','admin','ops')
    $q$ INTO msg;
    RAISE NOTICE 'Staff accounts: %', msg;
  END IF;
END $$;
