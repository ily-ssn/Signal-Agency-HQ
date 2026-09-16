-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — database state check
--
--  Paste this into the Supabase SQL Editor and hit Run. It changes nothing;
--  it just reports which migrations have actually been applied, so you know
--  exactly what to run next.
-- ═══════════════════════════════════════════════════════════════════════════

SELECT
  '001 — base schema' AS migration,
  CASE WHEN EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role')
    THEN 'applied' ELSE 'MISSING — run 001_initial_schema.sql first' END AS status,
  concat_ws(', ',
    CASE WHEN NOT EXISTS (SELECT 1 FROM pg_type  WHERE typname = 'user_role')      THEN 'type user_role' END,
    CASE WHEN NOT EXISTS (SELECT 1 FROM pg_proc  WHERE proname = 'set_updated_at') THEN 'fn set_updated_at' END,
    CASE WHEN NOT EXISTS (SELECT 1 FROM pg_proc  WHERE proname = 'is_agency_staff')THEN 'fn is_agency_staff' END,
    CASE WHEN to_regclass('public.profiles')      IS NULL THEN 'table profiles' END,
    CASE WHEN to_regclass('public.brands')        IS NULL THEN 'table brands' END,
    CASE WHEN to_regclass('public.opportunities') IS NULL THEN 'table opportunities' END
  ) AS missing_pieces

UNION ALL SELECT
  '002 — approval workflow',
  CASE WHEN to_regclass('public.pending_registrations') IS NOT NULL
    THEN 'applied' ELSE 'MISSING — run 002_approval_workflow.sql' END,
  CASE WHEN to_regclass('public.pending_registrations') IS NULL
    THEN 'table pending_registrations' ELSE '' END

UNION ALL SELECT
  '005 — command center',
  CASE WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'opportunities' AND column_name = 'visibility')
    THEN 'applied' ELSE 'not yet — run 005_creator_command_center.sql' END,
  concat_ws(', ',
    CASE WHEN to_regclass('public.audit_log')     IS NULL THEN 'table audit_log' END,
    CASE WHEN to_regclass('public.brand_members') IS NULL THEN 'table brand_members' END,
    CASE WHEN to_regclass('public.opportunity_invitations') IS NULL THEN 'table opportunity_invitations' END
  )

UNION ALL SELECT
  '006 — creator opportunities',
  CASE WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'opportunity_interests' AND column_name = 'status')
    THEN 'applied' ELSE 'not yet — run 006_creator_opportunities.sql' END,
  CASE WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'opportunities' AND column_name = 'deliverables_json')
    THEN '' ELSE 'column opportunities.deliverables_json' END;

-- Bonus: is your own account actually staff? (empty result = not staff)
SELECT id, email, role, approval_status
FROM profiles
WHERE role IN ('owner','admin','ops');

-- What shape are the RLS helpers and the role column actually in?
-- current_user_role should return user_role; is_agency_staff/is_manager_of
-- should return boolean. Anything else means a legacy definition is present
-- and 001 will replace it.
SELECT
  p.oid::regprocedure                        AS function_signature,
  pg_catalog.format_type(p.prorettype, NULL) AS returns
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('current_user_role','is_agency_staff','is_manager_of',
                    'is_brand_member','set_updated_at','handle_new_user')
ORDER BY p.proname;

SELECT
  column_name,
  data_type,
  udt_name AS underlying_type   -- 'user_role' when the enum is in use
FROM information_schema.columns
WHERE table_name = 'profiles' AND column_name IN ('role','approval_status');

