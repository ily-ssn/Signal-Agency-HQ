#!/usr/bin/env bash
# Migration 047: Airtable write-back queue and payout due dates. Test fixtures only.
# Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/airtable_sync.sh
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=atsync_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
O=00000000-0000-4000-a000-0000000000f1
RA=recAAAAAAAAAAAAAAA1
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/ats_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/ats_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
e() { psql -d "$DB" -tA -c "$1"; }
q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2)$" | head -1; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }
e "UPDATE profiles SET airtable_creator_record_id='$RA' WHERE id='$A'; DELETE FROM pending_registrations; DELETE FROM airtable_sync;
   INSERT INTO pending_registrations (id, user_id, email, full_name, status) VALUES
     ('00000000-0000-4000-a000-0000000000a1', '$A', 'a@example.invalid', 'Creator A', 'draft'),
     ('00000000-0000-4000-a000-0000000000b1', '$B', 'b@example.invalid', 'Creator B', 'draft');" >/dev/null

echo "what is queued"
e "UPDATE pending_registrations SET status='pending', submitted_at=now(), adult_confirmed_at=now()" >/dev/null
expect "a linked creator's submission queues 'Application Submitted'" "$(e "SELECT payload->>'status'||'@'||record_id FROM airtable_sync WHERE profile_id='$A'")" "Application Submitted@$RA"
expect "an unlinked creator queues nothing (no record to write)" "$(e "SELECT count(*) FROM airtable_sync WHERE profile_id='$B'")" "0"
e "UPDATE pending_registrations SET status='pending' WHERE user_id='$A'" >/dev/null
expect "re-saving the same state does not queue twice" "$(e "SELECT count(*) FROM airtable_sync")" "1"
e "UPDATE pending_registrations SET status='needs_more_info', info_requested='Rate card please' WHERE user_id='$A'" >/dev/null
expect "an info request fills Next Action" "$(e "SELECT kind FROM airtable_sync ORDER BY created_at DESC LIMIT 1")" "creator_next_action"
e "UPDATE pending_registrations SET status='approved' WHERE user_id='$A'" >/dev/null
expect "approval queues 'Onboarded'" "$(e "SELECT count(*) FROM airtable_sync WHERE payload->>'status'='Onboarded'")" "1"
e "INSERT INTO opportunities (id, brand_name, title, deadline) VALUES ('$O','F','Spring',CURRENT_DATE+30);
   INSERT INTO campaign_creators (opportunity_id, creator_id, state) VALUES ('$O','$A','shortlisted');" >/dev/null
expect "shortlisting alone is not a status change" "$(e "SELECT count(*) FROM airtable_sync WHERE payload->>'status'='Active Campaign'")" "0"
e "UPDATE campaign_creators SET state='selected' WHERE creator_id='$A'; UPDATE campaign_creators SET state='in_production' WHERE creator_id='$A'" >/dev/null
expect "being selected queues 'Active Campaign', once per campaign" "$(e "SELECT count(*) FROM airtable_sync WHERE payload->>'status'='Active Campaign'")" "1"
e "INSERT INTO notifications (user_id, title, message, type) VALUES ('$A','x','y','info'); UPDATE notifications SET is_read=true WHERE user_id='$A'" >/dev/null
expect "app-only state (a notification read) queues nothing" "$(e "SELECT count(*) FROM airtable_sync")" "4"

echo "dispatch bookkeeping"
ID=$(e "SELECT id FROM airtable_sync WHERE payload->>'status'='Onboarded'")
expect "the server claims queued rows" "$(e "SELECT count(*) FROM claim_airtable_sync(10)")" "4"
e "SELECT mark_airtable_sync('$ID', 'failed', 'Airtable 503')" >/dev/null
expect "a failure is retried later, not lost" "$(e "SELECT status||'/'||(next_attempt_at > now()) FROM airtable_sync WHERE id='$ID'")" "failed/true"
e "UPDATE airtable_sync SET attempts=5 WHERE id='$ID'; SELECT mark_airtable_sync('$ID', 'failed', 'Airtable 503')" >/dev/null
expect "after five tries it waits for a person" "$(e "SELECT status FROM airtable_sync WHERE id='$ID'")" "dead"
expect "…and shows in the staff queue" "$(q authenticated $S "SELECT staff_queue_counts()->'airtable'->>'n'")" "1"
expect "staff can retry it" "$(q authenticated $S "SELECT staff_retry_airtable_sync('$ID')")" "t"
refused "creators cannot" "$(q authenticated $A "SELECT staff_retry_airtable_sync('$ID')")"
refused "creators cannot read the queue table" "$(q authenticated $A "SELECT count(*) FROM airtable_sync")"
expect "…and see nothing in the staff view" "$(q authenticated $A "SELECT count(*) FROM airtable_sync_status")" "0"
refused "only the server can claim" "$(q authenticated $S "SELECT count(*) FROM claim_airtable_sync(1)")"

echo "payout due dates"
e "UPDATE campaign_creators SET fee_pence=100000, commission_pct=20 WHERE creator_id='$A'" >/dev/null
PID=$(q authenticated $S "SELECT record_payout((SELECT id FROM campaign_creators WHERE creator_id='$A'))")
expect "an unpaid payout with no date is owed but never overdue" "$(q authenticated $S "SELECT (staff_queue_counts()->'payouts'->>'overdue')||'/'||(staff_queue_counts()->'payouts'->>'undated')")" "0/1"
q authenticated $S "SELECT set_payout_due('$PID', CURRENT_DATE - 1)" >/dev/null
expect "once its due date passes unpaid, it is overdue" "$(q authenticated $S "SELECT staff_queue_counts()->'payouts'->>'overdue'")" "1"
expect "…and the date change is on the record" "$(e "SELECT count(*) FROM audit_log WHERE entity_type='payout' AND new_value ? 'due_on'")" "1"
refused "creators cannot set a due date" "$(q authenticated $A "SELECT set_payout_due('$PID', CURRENT_DATE)")"

echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
