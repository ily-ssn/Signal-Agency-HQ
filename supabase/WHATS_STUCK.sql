-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — what is holding the database up? READ ONLY. Changes nothing.
--
--  Paste into a NEW SQL Editor tab and run. It lists every query that is
--  running or waiting right now, longest first, and what each is waiting on.
--
--  If a row is the migration (its query starts with "-- ═══" and mentions
--  "Signal — every migration" or "Signal — migration 022") and has been
--  running for more than a minute, stop it with the line at the bottom,
--  using that row's pid. The migration is one transaction: stopping it
--  rolls ALL of it back — nothing is half-applied — and sign-ins recover
--  within seconds.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT pid,
       state,
       now() - query_start                AS running_for,
       wait_event_type || ':' || wait_event AS waiting_on,
       pg_blocking_pids(pid)              AS blocked_by,
       left(regexp_replace(query, '\s+', ' ', 'g'), 110) AS query
  FROM pg_stat_activity
 WHERE datname = current_database()
   AND pid <> pg_backend_pid()
   AND state <> 'idle'
 ORDER BY query_start;

-- To stop one (replace 12345 with the pid from above), run this on its own:
--   SELECT pg_cancel_backend(12345);
-- If it is still listed a few seconds later:
--   SELECT pg_terminate_backend(12345);
