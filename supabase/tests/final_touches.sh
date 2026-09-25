#!/usr/bin/env bash
# Final touches (migration 045): public rates, email preferences, weekly digest.
# Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/final_touches.sh
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=final_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
O=00000000-0000-4000-a000-0000000000f1
O2=00000000-0000-4000-a000-0000000000f2
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/ft_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/ft_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "UPDATE profiles SET email='a@example.invalid', media_kit='{\"rates\":{\"reel\":1200},\"show\":{\"instagram\":true}}' WHERE id='$A';
  UPDATE profiles SET email='b@example.invalid', approval_status='pending', media_kit='{\"rates\":{\"reel\":900}}' WHERE id='$B';
  INSERT INTO opportunities (id, brand_name, title, deadline) VALUES ('$O','F','One',CURRENT_DATE+30), ('$O2','F','Two',CURRENT_DATE+30);
  DELETE FROM email_outbox; DELETE FROM notifications;" >/dev/null
q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2)$" | head -1; }
e() { psql -d "$DB" -tA -c "$1"; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }

echo "public rates"
expect "an approved creator's own rates are public"      "$(q anon '' "SELECT public_media_kit_rates('creator-a')->>'reel'")" "1200"
expect "…and only the rates, not the rest of media_kit"  "$(q anon '' "SELECT public_media_kit_rates('creator-a') ? 'show'")" "f"
expect "a pending creator's rates are not"               "$(q anon '' "SELECT public_media_kit_rates('creator-b') IS NULL")" "t"

echo "email preferences"
expect "only known categories and booleans are stored" "$(q authenticated $A "SELECT set_my_email_prefs('{\"opportunities\":false,\"campaigns\":\"no\",\"hack\":true}'::jsonb)::text")" '{"opportunities": false}'
e "INSERT INTO opportunity_invitations (opportunity_id, creator_id) VALUES ('$O','$A')" >/dev/null
expect "an opted-out category is not emailed"          "$(e "SELECT count(*) FROM email_outbox WHERE template='campaign_invite'")" "0"
expect "…but the in-app notification still arrives"    "$(e "SELECT count(*) FROM notifications WHERE user_id='$A' AND action_page='opportunities'")" "1"
e "INSERT INTO campaign_creators (opportunity_id, creator_id) VALUES ('$O2','$A'); UPDATE campaign_creators SET payment_state='paid' WHERE opportunity_id='$O2'" >/dev/null 2>&1
q authenticated $A "SELECT set_my_email_prefs('{\"opportunities\":false,\"campaigns\":false,\"analytics\":false}'::jsonb)" >/dev/null
e "UPDATE campaign_creators SET payment_state='invoiced' WHERE opportunity_id='$O2'; UPDATE campaign_creators SET payment_state='paid' WHERE opportunity_id='$O2'" >/dev/null 2>&1
expect "payments always email, whatever the preferences" "$(e "SELECT count(*) >= 1 FROM email_outbox WHERE template='payment_paid'")" "t"
refused "nobody else's preferences can be set"          "$(q anon '' "SELECT set_my_email_prefs('{}'::jsonb)")"

echo "weekly digest"
refused "only the server can queue it"                  "$(q authenticated $A "SELECT queue_staff_digest()")"
q service_role '' "SELECT queue_staff_digest()" >/dev/null
q service_role '' "SELECT queue_staff_digest()" >/dev/null
expect "one digest per staff member per week, however often it runs" "$(e "SELECT count(*) FROM email_outbox WHERE template='staff_digest'")" "$(e "SELECT count(*) FROM profiles WHERE role IN ('owner','admin','ops') AND email IS NOT NULL")"

echo
if [ "$FAILS" -eq 0 ]; then echo "final touches: all checks passed"; exit 0
else echo "final touches: $FAILS check(s) FAILED"; exit 1; fi
