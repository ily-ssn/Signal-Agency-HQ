#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
#  Email outbox (migration 043): events queue an email exactly once, to the
#  right address; nobody can read the outbox through the API; claims never
#  overlap; failures retry and then stop. Test fixtures only.
#
#  Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/email_outbox.sh
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=outbox_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
O=00000000-0000-4000-a000-0000000000f1
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/eo_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/eo_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "UPDATE profiles SET email='a@example.invalid' WHERE id='$A';
  INSERT INTO opportunities (id, brand_name, title, deadline) VALUES ('$O', 'Fixture Brand', 'Spring Launch', CURRENT_DATE + 30);
  DELETE FROM pending_registrations WHERE user_id='$B';
  INSERT INTO pending_registrations(user_id,email,full_name,display_name,status,signal_need) VALUES ('$B','b@example.invalid','Creator B','Bee Bee','draft','Help landing my first brand deals.');
  DELETE FROM email_outbox;" >/dev/null

q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true);
    SELECT set_config('request.jwt.claim.role', '$1', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2|$1)$" | head -1; }
e() { psql -d "$DB" -tA -c "$1"; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }

echo "application emails"
q authenticated $B "UPDATE pending_registrations SET status='pending', adult_confirmed_at=now(), submitted_at=now() WHERE user_id='$B'" >/dev/null
expect "submitting queues 'application received' to the applicant" "$(e "SELECT template||'/'||to_email||'/'||(vars->>'name') FROM email_outbox")" "application_received/b@example.invalid/Bee"
e "UPDATE pending_registrations SET status='needs_more_info', info_requested='Add your TikTok' WHERE user_id='$B'" >/dev/null
expect "more information queues the request text" "$(e "SELECT vars->>'request' FROM email_outbox WHERE template='info_requested'")" "Add your TikTok"
e "UPDATE pending_registrations SET status='approved' WHERE user_id='$B'; UPDATE profiles SET approval_status='approved' WHERE id='$B'" >/dev/null
expect "approval queues ONE email, even when both application and profile are approved" "$(e "SELECT count(*) FROM email_outbox WHERE template='creator_approved'")" "1"

echo "campaign emails"
e "INSERT INTO opportunity_invitations (opportunity_id, creator_id) VALUES ('$O','$A')" >/dev/null
expect "an invitation queues one email with the campaign and its id" "$(e "SELECT (vars->>'campaign')||'/'||(vars->>'id') FROM email_outbox WHERE template='campaign_invite'")" "Spring Launch/$O"
e "INSERT INTO campaign_creators (opportunity_id, creator_id) VALUES ('$O','$A')" >/dev/null
e "UPDATE campaign_creators SET state='selected' WHERE creator_id='$A'" >/dev/null
e "UPDATE campaign_creators SET state='selected' WHERE creator_id='$A'" >/dev/null
expect "confirmation emails once, however often the row is saved" "$(e "SELECT count(*) FROM email_outbox WHERE template='campaign_confirmed'")" "1"

echo "privacy and access"
refused "a creator cannot read the outbox"   "$(q authenticated $A "SELECT count(*) FROM email_outbox")"
refused "anon cannot read the outbox"        "$(q anon '' "SELECT count(*) FROM email_outbox")"
refused "a signed-in user cannot claim emails" "$(q authenticated $A "SELECT count(*) FROM claim_emails(5)")"
refused "a signed-in user cannot queue email"  "$(q authenticated $A "SELECT enqueue_email('creator_approved','$A','x@example.invalid','{}','k')")"
expect "staff see delivery state without addresses" "$(q authenticated $S "SELECT count(*) FROM email_outbox_status")" "$(e "SELECT count(*) FROM email_outbox")"
expect "…and the status view has no address column" "$(e "SELECT count(*) FROM information_schema.columns WHERE table_name='email_outbox_status' AND column_name IN ('to_email','vars')")" "0"

echo "dispatch"
N=$(e "SELECT count(*) FROM email_outbox")
expect "the server claims every queued email" "$(q service_role '' "SELECT count(*) FROM claim_emails(50)")" "$N"
expect "a second claim straight after gets nothing (no double send)" "$(q service_role '' "SELECT count(*) FROM claim_emails(50)")" "0"
ID=$(e "SELECT id FROM email_outbox ORDER BY created_at LIMIT 1")
q service_role '' "SELECT mark_email('$ID', true, 'res_1', NULL)" >/dev/null
expect "a sent email is recorded" "$(e "SELECT status||'/'||provider_id FROM email_outbox WHERE id='$ID'")" "sent/res_1"
ID2=$(e "SELECT id FROM email_outbox WHERE status='sending' LIMIT 1")
q service_role '' "SELECT mark_email('$ID2', false, NULL, 'resend 500')" >/dev/null
expect "a failure waits before retrying" "$(e "SELECT status||'/'||(next_attempt_at > now())::text FROM email_outbox WHERE id='$ID2'")" "failed/true"
e "UPDATE email_outbox SET attempts=5 WHERE id='$ID2'" >/dev/null
q service_role '' "SELECT mark_email('$ID2', false, NULL, 'resend 500')" >/dev/null
expect "after five tries it stops, and says so" "$(e "SELECT status FROM email_outbox WHERE id='$ID2'")" "dead"

echo
if [ "$FAILS" -eq 0 ]; then echo "email outbox: all checks passed"; exit 0
else echo "email outbox: $FAILS check(s) FAILED"; exit 1; fi
