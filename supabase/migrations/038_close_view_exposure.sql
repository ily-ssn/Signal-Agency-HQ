-- ═══════════════════════════════════════════════════════════════════════════
--  038 — Close anonymous and cross-account access through database views
--        (idempotent — safe to re-run)
--
--  THE VULNERABILITY. A Postgres view runs as its OWNER unless it is created
--  WITH (security_invoker = true). An owner-rights view therefore bypasses
--  row level security on the tables it reads — RLS being enabled on
--  `profiles`, `deals` and `notifications` does nothing for a read that goes
--  through such a view.
--
--  Three views were created in 001 that way, with no filter of their own:
--
--    creator_roster              email, name, handles, location, internal
--                                tier / health score, manager, earnings
--    pipeline_summary            deal value, creator payout, brand, stage,
--                                creator ids and names
--    unread_notification_counts  user ids and unread counts
--
--  Reproduced against a mirror of the schema with Supabase's platform
--  defaults applied:
--
--    · ANON read all three (the production audit observed 8 and 7 rows).
--    · CREATOR A read creator B's private location and internal health score.
--    · CREATOR B read a deal belonging only to A — brand and value.
--
--  The audit tested anonymous access only. The cross-account leak between
--  signed-in creators is the same defect and is closed by the same change.
--
--  WHERE ANON'S GRANT CAME FROM. Not from this repository: 009 and 017 grant
--  views to `authenticated` only. A Supabase project's DEFAULT PRIVILEGES
--  grant new public relations to anon at creation, so every view inherited
--  an anon grant nobody wrote. Both 009 and 017 carry a comment asserting
--  that "security_invoker means RLS on the base tables still applies" — a
--  property these three views never had.
--
--  pipeline_summary WAS ALSO AN IDOR. The creator's Home reads it through
--  getDeals({ creatorId }), with the id supplied by the client. As an
--  owner-rights view, passing another creator's id returned their deals.
--  Under invoker security the deals policy filters by the real signed-in
--  user whatever id is passed.
--
--  THE FIX
--
--    1. The three views become security_invoker, so the base tables'
--       existing policies decide what each caller sees. Those policies were
--       checked before relying on them and are correct: creators read their
--       own profile, deals they are on and their own notifications; staff
--       read everything through is_agency_staff().
--    2. anon and PUBLIC lose SELECT on EVERY view in public. Six others were
--       anon-readable and blocked only by accident — anon happens to lack
--       EXECUTE on is_agency_staff(), so they errored rather than leaked.
--       That is not a control; it is a coincidence one grant away from a
--       leak.
--    3. The staff_* views STAY owner-rights. They exist precisely to let
--       staff read columns revoked from `authenticated` (internal notes),
--       and every one filters WHERE is_agency_staff(). Converting them would
--       break staff access to those columns. Removing anon is enough.
--    4. Future relations no longer inherit an anon grant by default, so the
--       next view created cannot silently reintroduce this.
--
--  WHAT STAYS PUBLIC. The media kit is served by public_media_kit(), a
--  SECURITY DEFINER function returning a fixed column list for approved
--  creators only. It is a function, not a view, and is untouched here —
--  its EXECUTE grant to anon is re-asserted below and checked.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Invoker security on the three leaking views ──────────────────────────
-- IF EXISTS: production may have diverged from the migration history. A
-- missing view is not a failure here; the verification below is strict.
ALTER VIEW IF EXISTS public.creator_roster             SET (security_invoker = true);
ALTER VIEW IF EXISTS public.pipeline_summary           SET (security_invoker = true);
ALTER VIEW IF EXISTS public.unread_notification_counts SET (security_invoker = true);

-- ── 2. No view in public is readable without signing in ─────────────────────
DO $$
DECLARE v RECORD;
BEGIN
  FOR v IN
    SELECT c.relname FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
  LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, PUBLIC', v.relname);
    -- Signed-in users keep SELECT: invoker views are scoped by base-table
    -- RLS, and owner-rights views are scoped by their own staff filter.
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', v.relname);
  END LOOP;
END $$;

-- ── 3. Future relations do not inherit an anon grant ────────────────────────
-- Only affects objects created AFTER this runs; existing explicit grants
-- (e.g. reserved_handles, which anon reads deliberately) are untouched. A
-- future table or view anon genuinely needs must be granted explicitly,
-- which is the point: public access becomes a decision, not a default.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

-- ── 4. The intentionally public interface keeps working ─────────────────────
GRANT EXECUTE ON FUNCTION public_media_kit(TEXT) TO anon, authenticated;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
DECLARE
  leaking TEXT;
  owner_rights_unfiltered TEXT;
BEGIN
  -- Nothing in public is anon-selectable through a view.
  SELECT string_agg(c.relname, ', ') INTO leaking
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
    AND has_table_privilege('anon', c.oid, 'SELECT');
  IF leaking IS NOT NULL THEN
    RAISE EXCEPTION 'Views still readable by anon: %', leaking;
  END IF;

  -- The three that leaked are now invoker.
  IF EXISTS (
    SELECT 1 FROM pg_class c
    WHERE c.relname IN ('creator_roster', 'pipeline_summary', 'unread_notification_counts')
      AND NOT COALESCE((SELECT option_value::boolean FROM pg_options_to_table(c.reloptions)
                        WHERE option_name = 'security_invoker'), false)
  ) THEN
    RAISE EXCEPTION 'A formerly leaking view is still owner-rights.';
  END IF;

  -- Every remaining owner-rights view must filter to staff itself — the only
  -- thing standing between it and the base tables' data.
  SELECT string_agg(c.relname, ', ') INTO owner_rights_unfiltered
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'v'
    AND NOT COALESCE((SELECT option_value::boolean FROM pg_options_to_table(c.reloptions)
                      WHERE option_name = 'security_invoker'), false)
    AND pg_get_viewdef(c.oid) NOT ILIKE '%is_agency_staff()%';
  -- If production has a view created outside the migrations (in the
  -- dashboard, say), this refuses and names it rather than half-applying.
  -- The whole script is one transaction, so nothing is changed.
  IF owner_rights_unfiltered IS NOT NULL THEN
    RAISE EXCEPTION 'Owner-rights views with no staff filter: %. Nothing was applied — send this line.', owner_rights_unfiltered;
  END IF;

  -- The public media kit still answers anonymously.
  IF NOT has_function_privilege('anon', 'public_media_kit(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'The public media kit is no longer reachable anonymously.';
  END IF;

  RAISE NOTICE 'views: none anon-readable, leaking three now invoker, owner-rights views all staff-filtered, media kit still public';
END $$;
