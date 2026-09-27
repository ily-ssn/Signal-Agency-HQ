#!/usr/bin/env bash
# Migration 059: staff message each other. The team thread is every staff
# member's; a DM is only its two people's; creators see none of it.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=teamchat_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
T=00000000-0000-4000-a000-00000000005e   # second staff member
U=00000000-0000-4000-a000-00000000005d   # third staff member
DM="dm:$T:$S"                             # sorted: ...5e < ...5f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/tc_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/tc_err.txt; exit 1; }; done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -v ON_ERROR_STOP=1 >/dev/null <<SQL
INSERT INTO auth.users (id, email) VALUES ('$T','staff2@test.invalid'), ('$U','staff3@test.invalid') ON CONFLICT DO NOTHING;
UPDATE profiles SET role='admin', approval_status='approved', full_name='Staff Two' WHERE id='$T';
UPDATE profiles SET role='ops', approval_status='approved', full_name='Staff Three' WHERE id='$U';
SQL
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$1$" | head -1; }
send() { as "$1" "INSERT INTO team_messages (thread, sender_id, body) VALUES ('$2', '$1', 'hi') RETURNING 'sent'" | grep -c sent; }
count() { as "$1" "SELECT count(*) FROM team_messages WHERE thread = '$2'"; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
expect "staff post to the whole team"               "$(send $S team)" "1"
expect "staff DM a colleague"                        "$(send $S $DM)" "1"
expect "the colleague reads the DM"                  "$(count $T $DM)" "1"
expect "the colleague replies"                       "$(send $T $DM)" "1"
expect "a third staff member cannot read their DM"   "$(count $U $DM)" "0"
expect "…or write into it"                           "$(send $U $DM)" "0"
expect "everyone on staff reads the team thread"     "$(count $U team)" "1"
expect "a creator cannot read the team thread"       "$(count $A team)" "0"
expect "a creator cannot post to it"                 "$(send $A team)" "0"
expect "a DM to a creator is refused"                "$(send $S "dm:$A:$S")" "0"
expect "nobody posts as someone else"                "$(as $S "INSERT INTO team_messages (thread, sender_id, body) VALUES ('team', '$T', 'x') RETURNING 'sent'" | grep -c sent)" "0"
expect "unsorted DM ids are refused"                 "$(send $S "dm:$S:$T")" "0"
expect "read marks are your own"                     "$(as $S "INSERT INTO team_reads (user_id, thread) VALUES ('$S', 'team') RETURNING 'ok'" | grep -c ok)" "1"
expect "…not someone else's"                         "$(as $S "INSERT INTO team_reads (user_id, thread) VALUES ('$T', 'team') RETURNING 'ok'" | grep -c ok)" "0"
echo; [ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
