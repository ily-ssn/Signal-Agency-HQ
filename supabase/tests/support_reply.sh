#!/usr/bin/env bash
# Migration 060: a creator can reply in Support. The recipient is chosen by
# the database (creators can't read staff profiles), preferring whoever on
# staff last wrote in their thread.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=supportreply_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
T=00000000-0000-4000-a000-00000000005e
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/sr_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/sr_err.txt; exit 1; }; done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -v ON_ERROR_STOP=1 >/dev/null <<SQL
INSERT INTO auth.users (id, email) VALUES ('$T','staff2@test.invalid') ON CONFLICT DO NOTHING;
UPDATE profiles SET role='owner', approval_status='approved', full_name='Owner' WHERE id='$T';
SQL
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^$1$" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
expect "a creator still can't read staff profiles"      "$(as $A "SELECT count(*) FROM profiles WHERE role IN ('owner','admin','ops')")" "0"
expect "with no conversation yet, it goes to the owner"  "$(as $A "SELECT support_recipient()")" "$T"
psql -q -d "$DB" -c "INSERT INTO comms_messages (thread_id, sender_id, recipient_id, body) VALUES ('$A','$S','$A','Welcome!')"
expect "a reply goes to whoever on staff wrote last"     "$(as $A "SELECT support_recipient()")" "$S"
expect "and the creator's message saves"                 "$(as $A "INSERT INTO comms_messages (thread_id, sender_id, recipient_id, body) VALUES ('$A','$A',support_recipient(),'Hi thanks') RETURNING 'sent'")" "sent"
expect "the anonymous public gets nothing"               "$(printf "SET ROLE anon; SELECT support_recipient();" | psql -d "$DB" -tA 2>&1 | grep -c 'permission denied')" "1"
echo; [ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
