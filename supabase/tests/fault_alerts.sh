#!/usr/bin/env bash
# Migration 051: every fault is stored, but staff are alerted once per fault per day.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=faults_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/fa_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/fa_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "DELETE FROM notifications; DELETE FROM bug_reports;" >/dev/null
e() { psql -d "$DB" -tA -c "$1"; }
q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$A', true); $1; COMMIT;" >/dev/null 2>&1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
for h in C199OLAZ Zx81kQpA Qq11Ww22; do q "SELECT report_bug('crash', 'Failed to fetch dynamically imported module: https://withsignal.agency/assets/InvoiceStudio-$h.js')"; done
expect "every occurrence is stored" "$(e "SELECT count(*) FROM bug_reports")" "3"
expect "…but staff hear about the fault once" "$(e "SELECT count(*) FROM notifications WHERE user_id='$S'")" "1"
q "SELECT report_bug('error', 'AbortSignal.timeout is not a function')"
expect "a different fault is a new alert" "$(e "SELECT count(*) FROM notifications WHERE user_id='$S'")" "2"
e "UPDATE bug_reports SET created_at = now() - interval '1 hour'" >/dev/null; q "SELECT report_bug('feedback', 'The upload button does nothing')"
e "UPDATE bug_reports SET created_at = now() - interval '1 hour'" >/dev/null; q "SELECT report_bug('feedback', 'The upload button does nothing')"
expect "feedback always reaches staff (a person wrote it)" "$(e "SELECT count(*) FROM notifications WHERE user_id='$S' AND title LIKE 'Feedback%'")" "2"
echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
