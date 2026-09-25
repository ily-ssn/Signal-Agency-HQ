#!/usr/bin/env bash
# Admin touches (migration 046): queue counts, the staff audit trail, the
# creator timeline, saved replies, presence and email resend. Staff only,
# every one of them. Test fixtures only.
# Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/admin_touches.sh
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=admin_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
S2=00000000-0000-4000-a000-00000000005e
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/adm_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/adm_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "INSERT INTO auth.users (id, email) VALUES ('$S2', 'staff2@test.invalid') ON CONFLICT DO NOTHING;
  UPDATE profiles SET role='ops', approval_status='approved', full_name='Second Staff' WHERE id='$S2';
  DELETE FROM pending_registrations WHERE user_id='$B';
  INSERT INTO pending_registrations(user_id,email,full_name,status,submitted_at) VALUES ('$B','b@example.invalid','Creator B','pending', now() - interval '3 days');
  DELETE FROM email_outbox; DELETE FROM audit_log;
  INSERT INTO email_outbox (id, template, to_user, to_email, dedupe_key, status, attempts, last_error) VALUES
    ('00000000-0000-4000-a000-0000000000e1','creator_approved','$B','b@example.invalid','t:1','dead',5,'bounced'),
    ('00000000-0000-4000-a000-0000000000e2','creator_approved','$A','a@example.invalid','t:2','sent',1,NULL);" >/dev/null
q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2)$" | head -1; }
e() { psql -d "$DB" -tA -c "$1"; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }

echo "queue counts"
expect  "staff see the waiting application"   "$(q authenticated $S "SELECT staff_queue_counts()->'registrations'->>'n'")" "1"
expect  "…and how long it has waited"         "$(q authenticated $S "SELECT (staff_queue_counts()->'registrations'->>'oldest')::timestamptz < now() - interval '2 days'")" "t"
expect  "a dead email is counted"             "$(q authenticated $S "SELECT staff_queue_counts()->'email'->>'n'")" "1"
refused "a creator cannot read the queues"    "$(q authenticated $A "SELECT staff_queue_counts()")"
refused "nor can anyone signed out"           "$(q anon '' "SELECT staff_queue_counts()")"

echo "audit trail"
q authenticated $S "SELECT review_application((SELECT id FROM pending_registrations WHERE user_id='$B'), 'rejected', 'Not a fit yet')" >/dev/null
expect "a staff decision is recorded with who made it" \
  "$(e "SELECT action||'/'||actor_id||'/'||subject_id FROM audit_log WHERE entity_type='application'")" "application.status.rejected/$S/$B"
expect "…with what changed"   "$(e "SELECT previous_value->>'status'||'>'||(new_value->>'status') FROM audit_log WHERE entity_type='application'")" "pending>rejected"
N0=$(e "SELECT count(*) FROM audit_log")
e "BEGIN; SELECT set_config('request.jwt.claim.sub', '$S', true); UPDATE pending_registrations SET full_name='Creator B' WHERE user_id='$B'; COMMIT;" >/dev/null
expect "an unwatched column is not recorded" "$(e "SELECT count(*) FROM audit_log")" "$N0"
q authenticated $A "UPDATE profiles SET bio='hello' , membership=membership WHERE id='$A'" >/dev/null
expect "a creator's own edit is not a staff decision" "$(e "SELECT count(*) FROM audit_log")" "$N0"
refused "creators cannot forge an audit row for someone else" \
  "$(q authenticated $A "INSERT INTO audit_log (actor_id, action, entity_type) VALUES ('$S','x','y')")"

echo "creator timeline"
expect  "staff see submission and decision, newest first" \
  "$(q authenticated $S "SELECT string_agg(kind||':'||COALESCE(actor,'-'), ',' ORDER BY at DESC) FROM creator_timeline('$B') WHERE kind LIKE 'application%'")" \
  "application.status.rejected:Staff,application.submitted:-"
expect  "emails to the creator appear" "$(q authenticated $S "SELECT count(*) FROM creator_timeline('$B') WHERE kind='email.dead'")" "1"
refused "a creator cannot read another's timeline" "$(q authenticated $A "SELECT count(*) FROM creator_timeline('$B')")"

echo "saved replies"
q authenticated $S "INSERT INTO saved_replies (title, body) VALUES ('Need handle', 'Could you add your Instagram handle?')" >/dev/null
expect  "staff can save a reply, signed as theirs" "$(e "SELECT created_by = '$S' FROM saved_replies")" "t"
expect  "…the whole team sees it"    "$(q authenticated $S2 "SELECT count(*) FROM saved_replies")" "1"
expect  "creators see none"          "$(q authenticated $A "SELECT count(*) FROM saved_replies")" "0"
refused "creators cannot add one"    "$(q authenticated $A "INSERT INTO saved_replies (title, body) VALUES ('x','y')")"

echo "presence"
q authenticated $S "SELECT count(*) FROM touch_presence('registrations', 'app-1')" >/dev/null
expect  "a colleague sees who is on the same record" "$(q authenticated $S2 "SELECT full_name||'@'||record_id FROM touch_presence('registrations', 'app-1')")" "Staff@app-1"
expect  "you are not shown to yourself" "$(q authenticated $S "SELECT count(*) FROM touch_presence('registrations', 'app-1') WHERE user_id='$S'")" "0"
e "UPDATE staff_presence SET seen_at = now() - interval '5 minutes' WHERE user_id='$S'" >/dev/null
expect  "someone gone quiet drops off" "$(q authenticated $S2 "SELECT count(*) FROM touch_presence('registrations', 'app-1')")" "0"
refused "creators cannot join"         "$(q authenticated $A "SELECT * FROM touch_presence('registrations', NULL)")"
refused "nor read the table directly"  "$(q authenticated $A "SELECT count(*) FROM staff_presence")"

echo "email delivery"
expect  "staff see who an email was for, by name" "$(q authenticated $S "SELECT to_name FROM email_outbox_status WHERE status='dead'")" "Creator B"
expect  "…never the address" "$(q authenticated $S "SELECT count(*) FROM information_schema.columns WHERE table_name='email_outbox_status' AND column_name='to_email'")" "0"
expect  "creators see no delivery log" "$(q authenticated $A "SELECT count(*) FROM email_outbox_status")" "0"
expect  "a dead email can be resent"   "$(q authenticated $S "SELECT staff_resend_email('00000000-0000-4000-a000-0000000000e1')")" "t"
expect  "…it is queued again, attempts reset" "$(e "SELECT status||'/'||attempts FROM email_outbox WHERE dedupe_key='t:1'")" "queued/0"
expect  "…and the resend is on the record" "$(e "SELECT count(*) FROM audit_log WHERE action='email.resent' AND subject_id='$B'")" "1"
expect  "a sent email is not sent twice" "$(q authenticated $S "SELECT staff_resend_email('00000000-0000-4000-a000-0000000000e2')")" "f"
refused "creators cannot resend"        "$(q authenticated $A "SELECT staff_resend_email('00000000-0000-4000-a000-0000000000e1')")"

echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
