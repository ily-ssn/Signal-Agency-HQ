#!/usr/bin/env bash
# Migration 058: who may join the private Realtime channels.
#   staff-presence       agency staff only
#   typing:<creator id>  agency staff, and that one creator
# Realtime Authorization evaluates these policies on realtime.messages with
# realtime.topic() set to the channel. The scratch database has no realtime
# schema, so a minimal stand-in (same names and shape) is created first.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=livepresence_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
psql -q -d "$DB" -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
CREATE SCHEMA realtime;
CREATE TABLE realtime.messages (id BIGSERIAL PRIMARY KEY, topic TEXT NOT NULL, extension TEXT NOT NULL DEFAULT 'broadcast', payload JSONB);
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION realtime.topic() RETURNS TEXT LANGUAGE sql STABLE AS $$ SELECT current_setting('realtime.topic', true) $$;
GRANT USAGE ON SCHEMA realtime TO authenticated;
GRANT SELECT, INSERT ON realtime.messages TO authenticated;
GRANT USAGE ON SEQUENCE realtime.messages_id_seq TO authenticated;
GRANT EXECUTE ON FUNCTION realtime.topic() TO authenticated;
SQL
for f in supabase/migrations/0*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/lp_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/lp_err.txt; exit 1; }; done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "INSERT INTO realtime.messages (topic) VALUES ('staff-presence'), ('typing:$A'), ('typing:$B')"
# who: user id; topic: channel; sql
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\nSELECT set_config('realtime.topic', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" "$3" | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$1$\|^$2$" | head -1; }
can_read() { as "$1" "$2" "SELECT count(*) FROM realtime.messages WHERE topic = realtime.topic()"; }
can_send() { as "$1" "$2" "INSERT INTO realtime.messages (topic) VALUES (realtime.topic()) RETURNING 'sent'" | grep -c sent; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
expect "staff see the team channel"                 "$(can_read $S staff-presence)" "1"
expect "staff can announce on it"                   "$(can_send $S staff-presence)" "1"
expect "a creator cannot see the team channel"      "$(can_read $A staff-presence)" "0"
expect "a creator cannot post on the team channel"  "$(can_send $A staff-presence)" "0"
expect "a creator sees typing in their own thread"  "$(can_read $A typing:$A)" "1"
expect "a creator can type in their own thread"     "$(can_send $A typing:$A)" "1"
expect "a creator cannot watch another's thread"    "$(can_read $A typing:$B)" "0"
expect "a creator cannot type into another's thread" "$(can_send $A typing:$B)" "0"
expect "staff see typing in any creator's thread"   "$(can_read $S typing:$B)" "1"
expect "another topic is closed to everyone"        "$(can_read $S secret-room)" "0"
echo; [ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
