#!/usr/bin/env bash
# Migration 054: the Playbook is staff-only; owner/admin write; gaps are recorded.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=playbook_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
O=00000000-0000-4000-a000-0000000000f5
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/pb_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/pb_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "INSERT INTO auth.users (id, email) VALUES ('$O', 'ops@test.invalid') ON CONFLICT DO NOTHING; UPDATE profiles SET role='ops', approval_status='approved' WHERE id='$O';" >/dev/null
e() { psql -d "$DB" -tA -c "$1"; }
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" \
  | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$1$" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }

expect "seeded with headings and questions, no answers" "$(e "SELECT count(*) || '/' || count(*) FILTER (WHERE body = '') FROM playbook_entries")" "12/12"
expect "staff can read it" "$(as $O "SELECT count(*) FROM playbook_entries")" "12"
expect "creators cannot" "$(as $A "SELECT count(*) FROM playbook_entries")" "0"
expect "an admin can write a section" "$(as $S "UPDATE playbook_entries SET body='Say yes when…' WHERE slug='applications' RETURNING length(body)")" "13"
expect "…and it records who and when" "$(e "SELECT updated_by = '$S' FROM playbook_entries WHERE slug='applications'")" "t"
expect "ops staff cannot edit it" "$(as $O "UPDATE playbook_entries SET body='x' WHERE slug='voice' RETURNING 1" | grep -c '^1$')" "0"
expect "staff can log an unanswered question" "$(as $O "INSERT INTO playbook_questions (question, asked_by) VALUES ('What about perpetual usage?', '$O') RETURNING 1")" "1"
expect "…not in someone else's name" "$(as $O "INSERT INTO playbook_questions (question, asked_by) VALUES ('x y z', '$S')" | grep -c 'row-level security')" "1"
expect "creators cannot log or read questions" "$(as $A "SELECT count(*) FROM playbook_questions")" "0"
expect "an editor marks it answered" "$(as $S "UPDATE playbook_questions SET answered = true RETURNING answered")" "t"
echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
