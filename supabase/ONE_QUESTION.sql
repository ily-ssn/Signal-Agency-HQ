-- Paste this into the Supabase SQL editor, run it, and send me the row.
-- It changes nothing. It answers, in one line, what is actually true.

SELECT
  has_column_privilege('authenticated','pending_registrations','email','UPDATE')       AS m030_email_writable,
  has_column_privilege('authenticated','pending_registrations','display_name','UPDATE') AS base_writable,
  has_column_privilege('authenticated','pending_registrations','user_id','INSERT')      AS can_create_row,
  to_regclass('public.staff_campaigns') IS NOT NULL                                     AS m031_views_exist,
  (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname='public'
      AND p.proname IN ('reapply_to_signal','ensure_application_for_user',
                        'staff_reset_application','staff_delete_application',
                        'is_approved_creator'))                                         AS m027_031_functions_of_5,
  (SELECT count(*) FROM pending_registrations)                                          AS applications,
  (SELECT count(*) FROM profiles WHERE role = 'creator')                                AS creators;

-- If `m030_email_writable` is false, RUN_NEXT.sql did not take — most likely
-- it failed partway and rolled itself back, and the SQL editor would have
-- shown an error in red. That error is the thing to send me.
