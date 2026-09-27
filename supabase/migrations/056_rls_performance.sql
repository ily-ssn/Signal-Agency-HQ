-- ═══════════════════════════════════════════════════════════════════════════
--  056 — Faster row-level security under load (idempotent, same permissions)
--
--  Every policy that calls auth.uid(), is_agency_staff() or current_user_role()
--  was evaluating that call once PER ROW. On a small database with many people
--  signed in, that adds up fast: a staff page listing 500 creators ran the
--  staff check 500 times per request. Wrapping each call as (SELECT …) makes
--  Postgres evaluate it once per statement instead — Supabase's own
--  recommendation (Performance Advisor: auth_rls_initplan).
--
--  Nothing about WHO can see or change WHAT changes: the expressions are
--  identical, only evaluated once. The DO block rewrites each policy in place
--  and skips any already wrapped, so it is safe to run again.
--
--  Plus indexes on the columns the busiest queries and policies filter by.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  p RECORD;
  q TEXT;
  c TEXT;
  sql TEXT;
  wrap CONSTANT TEXT[] := ARRAY['auth.uid()', 'is_agency_staff()', 'current_user_role()', 'is_approved_creator()', 'is_playbook_editor()'];
  fn TEXT;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, qual, with_check
      FROM pg_policies
     WHERE schemaname = 'public'
  LOOP
    q := p.qual; c := p.with_check;
    FOREACH fn IN ARRAY wrap LOOP
      -- Wrap bare calls only: skip ones already inside a (SELECT …).
      IF q IS NOT NULL THEN
        q := regexp_replace(q, '(?<!SELECT )' || replace(replace(fn, '(', '\('), ')', '\)'), '(SELECT ' || fn || ')', 'g');
      END IF;
      IF c IS NOT NULL THEN
        c := regexp_replace(c, '(?<!SELECT )' || replace(replace(fn, '(', '\('), ')', '\)'), '(SELECT ' || fn || ')', 'g');
      END IF;
    END LOOP;
    IF q IS DISTINCT FROM p.qual OR c IS DISTINCT FROM p.with_check THEN
      sql := format('ALTER POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
      IF q IS NOT NULL THEN sql := sql || format(' USING (%s)', q); END IF;
      IF c IS NOT NULL THEN sql := sql || format(' WITH CHECK (%s)', c); END IF;
      EXECUTE sql;
    END IF;
  END LOOP;
END $$;

-- ── Indexes on what the busiest reads filter by (IF NOT EXISTS: no-ops if present)
CREATE INDEX IF NOT EXISTS notifications_user_created_idx   ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS campaign_creators_creator_idx    ON campaign_creators (creator_id);
CREATE INDEX IF NOT EXISTS content_approvals_creator_idx    ON content_approvals (creator_id);
CREATE INDEX IF NOT EXISTS content_slots_creator_date_idx   ON content_slots (creator_id, goes_live_on);
CREATE INDEX IF NOT EXISTS growth_requests_creator_idx      ON growth_requests (creator_id);
CREATE INDEX IF NOT EXISTS creator_metrics_creator_idx      ON creator_metrics (creator_id);
CREATE INDEX IF NOT EXISTS comms_messages_sender_idx        ON comms_messages (sender_id);
CREATE INDEX IF NOT EXISTS profiles_role_idx                ON profiles (role);
CREATE INDEX IF NOT EXISTS pending_registrations_status_idx ON pending_registrations (status);
