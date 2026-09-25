-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — which migrations are actually in THIS database (016 → 047)
--
--  READ ONLY. Changes nothing. Paste into the Supabase SQL editor, run, and
--  send back the result table. Uses the system catalogues only, so it works
--  whatever state the database is in.
--
--  Each row checks one object that only that migration creates. Migrations
--  with no distinctive object (017, 019, 030, 038, 039 — grants and
--  policies) are left out rather than guessed at.
--
--  The last rows describe the money tables and what 022 depends on, so the
--  decision to run APPLY_022_MONEY.sql is made on facts.
-- ═══════════════════════════════════════════════════════════════════════════
WITH checks(migration, what, present) AS (VALUES
  ('016', 'table campaign_creators',                to_regclass('public.campaign_creators') IS NOT NULL),
  ('016', 'campaign_creators.fee_pence',            EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='campaign_creators' AND column_name='fee_pence')),
  ('018', 'profiles.niches',                        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='niches')),
  ('020', 'profiles.banner_url',                    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='banner_url')),
  ('021', 'table campaign_share_links',             to_regclass('public.campaign_share_links') IS NOT NULL),
  ('022', 'table invoices',                         to_regclass('public.invoices') IS NOT NULL),
  ('022', 'table invoice_lines',                    to_regclass('public.invoice_lines') IS NOT NULL),
  ('022', 'table creator_payouts',                  to_regclass('public.creator_payouts') IS NOT NULL),
  ('022', 'function record_payout',                 EXISTS (SELECT 1 FROM pg_proc WHERE proname='record_payout')),
  ('022', 'function set_deal_state',                EXISTS (SELECT 1 FROM pg_proc WHERE proname='set_deal_state')),
  ('023', 'pending_registrations.legal_name',       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pending_registrations' AND column_name='legal_name')),
  ('024', 'function profiles_niche_invariant',      EXISTS (SELECT 1 FROM pg_proc WHERE proname='profiles_niche_invariant')),
  ('025', 'view staff_applications',                to_regclass('public.staff_applications') IS NOT NULL),
  ('026', 'pending_registrations.activated_at',     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pending_registrations' AND column_name='activated_at')),
  ('027', 'pending_registrations.reapply_count',    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pending_registrations' AND column_name='reapply_count')),
  ('028', 'function ensure_application_for_user',   EXISTS (SELECT 1 FROM pg_proc WHERE proname='ensure_application_for_user')),
  ('029', 'function staff_reset_application',       EXISTS (SELECT 1 FROM pg_proc WHERE proname='staff_reset_application')),
  ('031', 'view staff_campaigns',                   to_regclass('public.staff_campaigns') IS NOT NULL),
  ('032', 'table bug_reports',                      to_regclass('public.bug_reports') IS NOT NULL),
  ('033', 'table reserved_handles',                 to_regclass('public.reserved_handles') IS NOT NULL),
  ('034', 'profiles.media_kit',                     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='media_kit')),
  ('035', 'function allocate_username',             EXISTS (SELECT 1 FROM pg_proc WHERE proname='allocate_username')),
  ('036', 'profiles.membership',                    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='membership')),
  ('037', 'profiles.airtable_creator_record_id',    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='airtable_creator_record_id')),
  ('040', 'pending_registrations.adult_confirmed_at', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pending_registrations' AND column_name='adult_confirmed_at')),
  ('041', 'table creator_metrics',                  to_regclass('public.creator_metrics') IS NOT NULL),
  ('042', 'function signal_notify',                 EXISTS (SELECT 1 FROM pg_proc WHERE proname='signal_notify')),
  ('043', 'table email_outbox',                     to_regclass('public.email_outbox') IS NOT NULL),
  ('044', 'table airtable_invites',                 to_regclass('public.airtable_invites') IS NOT NULL),
  ('045', 'profiles.email_prefs',                   EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='email_prefs')),
  ('046', 'table saved_replies',                    to_regclass('public.saved_replies') IS NOT NULL),
  ('047', 'table airtable_sync',                    to_regclass('public.airtable_sync') IS NOT NULL)
)
SELECT migration, what, CASE WHEN present THEN 'present' ELSE 'MISSING' END AS state
FROM checks
UNION ALL
-- Anything that already carries a 022 name, with its argument list, so a
-- conflicting hand-made version would show here.
SELECT '022?', 'existing function ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', 'present'
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('recalc_invoice_total', 'issue_invoice', 'record_payout', 'set_payout_status',
      'set_deal_state', 'set_deal_terms', 'set_deal_payment_state', 'set_deal_state_by_id')
ORDER BY 1, 2;
