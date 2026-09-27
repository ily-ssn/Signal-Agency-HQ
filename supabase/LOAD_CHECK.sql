-- ═══════════════════════════════════════════════════════════════════════════
--  LOAD_CHECK.sql — READ ONLY. Changes nothing.
--
--  Run in the Supabase SQL editor when things feel slow (or right after), and
--  send the results back. It answers: how many connections, from what, doing
--  what; what's waiting on a lock; and which queries cost the most.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Connections: how many, and in what state (the plan's limit is shown too)
SELECT (SELECT setting FROM pg_settings WHERE name = 'max_connections') AS max_connections,
       count(*) AS in_use,
       count(*) FILTER (WHERE state = 'active') AS active,
       count(*) FILTER (WHERE state = 'idle in transaction') AS stuck_in_transaction
  FROM pg_stat_activity;

SELECT coalesce(nullif(application_name, ''), usename) AS who, state, count(*)
  FROM pg_stat_activity GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 15;

-- 2. Anything running longer than 5 seconds, or waiting on a lock
SELECT pid, now() - query_start AS running_for, wait_event_type, wait_event, state, left(query, 160) AS query
  FROM pg_stat_activity
 WHERE state <> 'idle' AND (now() - query_start > interval '5 seconds' OR wait_event_type = 'Lock')
 ORDER BY running_for DESC NULLS LAST;

-- 3. The most expensive queries since stats were last reset
--    (needs the pg_stat_statements extension — on by default in Supabase)
SELECT calls, round(total_exec_time::numeric) AS total_ms, round(mean_exec_time::numeric, 1) AS avg_ms,
       left(regexp_replace(query, '\s+', ' ', 'g'), 180) AS query
  FROM pg_stat_statements
 ORDER BY total_exec_time DESC LIMIT 15;

-- 4. Row-level security still evaluated per row (056 should make this 0)
SELECT count(*) AS per_row_policies
  FROM pg_policies
 WHERE schemaname = 'public'
   AND (qual ~ '(?<!SELECT )auth\.uid\(\)' OR with_check ~ '(?<!SELECT )auth\.uid\(\)' OR qual ~ '(?<!SELECT )is_agency_staff\(\)');
