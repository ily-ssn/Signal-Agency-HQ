#!/usr/bin/env bash
# Migration 052: creators see who answered (photo, name, title) and nothing else;
# staff can delete application rows that have no account.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=faces_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/sf_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/sf_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
e() { psql -d "$DB" -tA -c "$1"; }
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" \
  | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$1$" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }

e "UPDATE profiles SET full_name='Shayne Lewis', avatar_url='https://x.test/s.jpg' WHERE id='$S'" >/dev/null
e "INSERT INTO comms_messages (thread_id, sender_id, recipient_id, body) VALUES
   ('$A', '$A', '$S', 'Hi'), ('$A', '$S', '$A', 'Hello, how can I help?'), ('$A', '$A', '$S', 'Payment question')" >/dev/null

expect "the creator sees who answered, with the default title" "$(as $A "SELECT name || '|' || avatar_url || '|' || title FROM support_staff_cards('$A')")" "Shayne Lewis|https://x.test/s.jpg|Manager"
expect "…and never themselves (only staff)" "$(as $A "SELECT count(*) FROM support_staff_cards('$A')")" "1"
expect "another creator cannot read someone else's thread" "$(as $B "SELECT count(*) FROM support_staff_cards('$A')")" "0"
e "UPDATE profiles SET staff_title='Head of Talent' WHERE id='$S'" >/dev/null
expect "a set title replaces the default" "$(as $A "SELECT title FROM support_staff_cards('$A')")" "Head of Talent"
expect "staff can set their own title" "$(as $S "UPDATE profiles SET staff_title='Manager' WHERE id='$S' RETURNING staff_title")" "Manager"
expect "anon cannot call it" "$(psql -d "$DB" -tA -c "SET ROLE anon; SELECT count(*) FROM support_staff_cards('$A')" 2>&1 | grep -c 'permission denied')" "1"

e "INSERT INTO pending_registrations (id, email, full_name, status) VALUES
   ('00000000-0000-4000-a000-0000000000f1', 'old@test.invalid', 'Old Row', 'rejected')" >/dev/null
e "INSERT INTO pending_registrations (id, user_id, email, full_name, status) VALUES
   ('00000000-0000-4000-a000-0000000000f2', '$B', 'creator-b@test.invalid', 'Creator B', 'pending')
   ON CONFLICT DO NOTHING" >/dev/null
expect "a creator cannot delete an application" "$(as $A "SELECT staff_delete_orphan_application('00000000-0000-4000-a000-0000000000f1')" | grep -c 'Only Signal staff')" "1"
expect "staff cannot use it on a row WITH an account" "$(as $S "SELECT staff_delete_orphan_application('00000000-0000-4000-a000-0000000000f2')")" "f"
expect "staff delete an orphan row" "$(as $S "SELECT staff_delete_orphan_application('00000000-0000-4000-a000-0000000000f1')")" "t"
expect "…and it is gone" "$(e "SELECT count(*) FROM pending_registrations WHERE id='00000000-0000-4000-a000-0000000000f1'")" "0"
echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
