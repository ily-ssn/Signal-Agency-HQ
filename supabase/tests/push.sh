#!/usr/bin/env bash
# Migration 062: devices subscribe, every notification is queued per device,
# the queue is server-only, dead devices are forgotten, and a newly published
# campaign notifies every approved creator once.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=push_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/push_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/push_err.txt; exit 1; }; done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^$1$" | head -1; }
q() { psql -d "$DB" -tA -c "$1"; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
as $A "SELECT save_push_subscription('https://push.example/a1','p256','authk','test')" >/dev/null
expect "a creator saves their device"                "$(q "SELECT count(*) FROM push_subscriptions WHERE user_id='$A'")" "1"
expect "they see their own devices"                  "$(as $A "SELECT count(*) FROM push_subscriptions")" "1"
expect "nobody sees anyone else's"                   "$(as $B "SELECT count(*) FROM push_subscriptions")" "0"
expect "the push queue is closed to signed-in users" "$(as $A "SELECT count(*) FROM push_outbox" | grep -c 'permission denied')" "1"
expect "…and claiming is server-only"                "$(as $A "SELECT * FROM claim_pushes(5)" | grep -c 'permission denied')" "1"
q "SELECT signal_notify('$A','info','Hello','Test','Open','home',NULL,'t1')" >/dev/null
expect "a notification queues a push for each device" "$(q "SELECT count(*) FROM push_outbox")" "1"
expect "the server claims it with what to send"      "$(q "SELECT title||'|'||endpoint FROM claim_pushes(5)")" "Hello|https://push.example/a1"
ID=$(q "SELECT id FROM push_outbox LIMIT 1")
q "SELECT mark_push('$ID', true)" >/dev/null
expect "sent is recorded"                            "$(q "SELECT status FROM push_outbox WHERE id='$ID'")" "sent"
q "SELECT signal_notify('$A','info','Again','Test','Open','home',NULL,'t2')" >/dev/null
ID2=$(q "SELECT id FROM claim_pushes(5) LIMIT 1")
q "SELECT mark_push('$ID2', false, true, 'gone')" >/dev/null
expect "a device the push service says is gone is forgotten" "$(q "SELECT count(*) FROM push_subscriptions WHERE user_id='$A'")" "0"
q "INSERT INTO opportunities (id, title, brand_name, status, visibility, deadline) VALUES ('11111111-1111-4111-a111-111111111111','Jewellery drop','DORSYA London','published','roster', CURRENT_DATE + 30)"
expect "a published campaign notifies approved creators" "$(q "SELECT count(*) FROM notifications WHERE dedupe_key='opp_published:11111111-1111-4111-a111-111111111111'")" "2"
q "UPDATE opportunities SET status='draft' WHERE id='11111111-1111-4111-a111-111111111111'; UPDATE opportunities SET status='published' WHERE id='11111111-1111-4111-a111-111111111111'"
expect "re-publishing doesn't notify twice"          "$(q "SELECT count(*) FROM notifications WHERE dedupe_key='opp_published:11111111-1111-4111-a111-111111111111'")" "2"
q "INSERT INTO opportunities (id, title, brand_name, status, visibility, deadline) VALUES ('22222222-2222-4222-a222-222222222222','Private','X','published','invited', CURRENT_DATE + 30)"
expect "invite-only campaigns don't notify everyone" "$(q "SELECT count(*) FROM notifications WHERE dedupe_key LIKE 'opp_published:2222%'")" "0"
echo; [ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
