-- ═══════════════════════════════════════════════════════════════════════════
--  017 — Grants, re-applied after every table exists
--        (idempotent — safe to re-run)
--
--  009 grants SELECT/INSERT/UPDATE/DELETE to `authenticated` on every
--  RLS-protected table, and it does that by looping over the tables that
--  exist AT THE MOMENT IT RUNS. Tables created afterwards — comms_messages
--  in 012, campaign_creators in 016 — are simply not in that loop, and a
--  table with no grant refuses every write at the GRANT layer, before any
--  RLS policy is consulted:
--
--      ERROR: 42501: permission denied for table <name>
--
--  That is a different failure from an RLS refusal and must not be confused
--  with one: RLS returning no rows means "not yours", while this means "this
--  role cannot touch this table at all".
--
--  009 also SKIPS any table whose RLS is off, deliberately — granting write
--  access to an unprotected table would expose every row in it. So a table
--  that had RLS enabled only later never got its grant either.
--
--  Running the same pass at the END fixes both cases, and costs nothing when
--  there is nothing to fix.
-- ═══════════════════════════════════════════════════════════════════════════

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
      AND c.relkind = 'r'
      -- EXCLUDED DELIBERATELY. 016 revokes the table-level grant on this one
      -- and replaces it with a column list, so a creator can report their own
      -- live URL and metrics but cannot set their own fee, move their own
      -- state, or mark themselves paid. A blanket GRANT here would hand all
      -- of that back, which is the opposite of what 016 is for.
      AND c.relname <> 'campaign_creators'
  LOOP
    IF t.relrowsecurity THEN
      EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t.relname);
      granted := granted + 1;
    ELSE
      RAISE WARNING
        '017: SKIPPED public.% — row level security is OFF. Enable RLS on it, then re-run.',
        t.relname;
      skipped := skipped + 1;
    END IF;
  END LOOP;

  RAISE NOTICE '017: granted on % RLS-protected table(s); skipped % unprotected.',
    granted, skipped;
END $$;

-- Views the app reads. security_invoker means RLS on the base tables still
-- applies, so reading a view is never broader than reading what it selects.
DO $$
DECLARE v RECORD;
BEGIN
  FOR v IN
    SELECT c.relname FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', v.relname);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Re-assert 016's column grants, in case anything above widened them.
DO $$ BEGIN
  IF to_regclass('public.campaign_creators') IS NOT NULL THEN
    REVOKE ALL ON campaign_creators FROM authenticated, anon;
    GRANT SELECT, INSERT, DELETE ON campaign_creators TO authenticated;
    GRANT UPDATE (live_url, metric_views, metric_reach, metric_impressions,
                  metric_engagements, metric_clicks, metrics_source,
                  metrics_captured_at, updated_at)
      ON campaign_creators TO authenticated;
  END IF;
END $$;
