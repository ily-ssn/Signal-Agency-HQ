#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
#  Events → notifications (migration 042): each event reaches the right
#  person, exactly once, however many times it is triggered. Test fixtures
#  only, against a throwaway Postgres built from every migration.
#
#  Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/events.sh
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=events_$$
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
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/ev_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/ev_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "DELETE FROM notifications;
  INSERT INTO opportunities (id, brand_name, title, deadline) VALUES ('$O', 'Fixture Brand', 'Spring Launch', CURRENT_DATE + 30);
  DELETE FROM pending_registrations WHERE user_id='$B';
  INSERT INTO pending_registrations(user_id,email,full_name,display_name,status,signal_need) VALUES ('$B','b@example.invalid','Creator B','Bee','draft','Help landing my first brand deals.');" >/dev/null

q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true);
    SELECT set_config('request.jwt.claim.role', '$1', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2|$1)$" | head -1; }
n() { psql -d "$DB" -tA -c "SELECT count(*) FROM notifications WHERE ($1) AND COALESCE(dedupe_key,'') NOT LIKE 'opp_published:%'"; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }

echo "applications"
q authenticated $B "UPDATE pending_registrations SET status='pending', adult_confirmed_at=now(), submitted_at=now() WHERE user_id='$B'" >/dev/null
expect "staff hear about a new application" "$(n "user_id='$S' AND action_page='registrations'")" "1"
expect "the creator does not get a staff alert" "$(n "user_id='$B'")" "0"
psql -q -d "$DB" -c "UPDATE pending_registrations SET status='needs_more_info' WHERE user_id='$B'" >/dev/null
q authenticated $B "UPDATE pending_registrations SET status='pending', submitted_at=now() + interval '1 minute' WHERE user_id='$B'" >/dev/null
expect "a resubmission is announced as an update" "$(n "user_id='$S' AND title LIKE 'Bee updated their application'")" "1"
psql -q -d "$DB" -c "UPDATE pending_registrations SET status='needs_more_info' WHERE user_id='$B'" >/dev/null
q authenticated $B "UPDATE pending_registrations SET status='pending' WHERE user_id='$B'" >/dev/null
expect "replaying the same submission does not notify again" "$(n "user_id='$S' AND action_page='registrations'")" "2"

echo "evidence"
q authenticated $A "SELECT set_my_metrics('[{\"platform\":\"instagram\",\"metric\":\"followers\",\"value_num\":78000},{\"platform\":\"instagram\",\"metric\":\"engagement_rate\",\"value_num\":2.4}]'::jsonb)" >/dev/null
q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('creator-evidence','$A/e1.png','$A')" >/dev/null
EV=$(q authenticated $A "SELECT submit_metric_evidence('instagram', ARRAY['followers','engagement_rate'], '$A/e1.png', 'e1.png', 'image/png', 10, NULL)")
expect "staff hear evidence arrived, linked to the creator" "$(n "user_id='$S' AND action_page='roster' AND action_id='$A'")" "1"
for m in followers engagement_rate; do
  q authenticated $S "SELECT review_metric((SELECT id FROM creator_metrics WHERE creator_id='$A' AND metric='$m'),'verify',NULL,NULL,'$EV',NULL,NULL)" >/dev/null
done
q authenticated $S "SELECT review_evidence('$EV','accept',NULL)" >/dev/null
q authenticated $S "SELECT review_evidence('$EV','accept',NULL)" >/dev/null
expect "the creator gets ONE 'verified' notice for two figures and a repeated click" "$(n "user_id='$A' AND action_page='media-kit'")" "1"
q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('creator-evidence','$A/e2.png','$A')" >/dev/null
q authenticated $A "SELECT set_my_metrics('[{\"platform\":\"instagram\",\"metric\":\"avg_views\",\"value_num\":20000},{\"platform\":\"instagram\",\"metric\":\"avg_reach\",\"value_num\":90000}]'::jsonb)" >/dev/null
EV2=$(q authenticated $A "SELECT submit_metric_evidence('instagram', ARRAY['avg_views','avg_reach'], '$A/e2.png', 'e2.png', 'image/png', 10, NULL)")
q authenticated $S "SELECT review_evidence('$EV2','reject','Cropped screenshot')" >/dev/null
expect "a rejection is ONE notice with the reason, not one per figure" "$(n "user_id='$A' AND action_page='profile' AND message='Cropped screenshot'")" "1"
q authenticated $S "SELECT review_metric((SELECT id FROM creator_metrics WHERE creator_id='$A' AND metric='followers'),'needs_update',NULL,NULL,NULL,'Please refresh this',NULL)" >/dev/null
expect "a single figure flagged tells the creator" "$(n "user_id='$A' AND message='Please refresh this'")" "1"

echo "opportunities and campaigns"
psql -q -d "$DB" -c "INSERT INTO opportunity_invitations (opportunity_id, creator_id) VALUES ('$O', '$A')" >/dev/null
expect "an invitation tells the creator and links to that opportunity" "$(n "user_id='$A' AND action_page='opportunities' AND action_id='$O'")" "1"
psql -q -d "$DB" -c "INSERT INTO opportunity_invitations (opportunity_id, creator_id) VALUES ('$O', '$A')" >/dev/null 2>&1
expect "a duplicate invitation is refused and notifies nobody again" "$(n "user_id='$A' AND action_page='opportunities'")" "1"
q authenticated $A "INSERT INTO opportunity_interests (opportunity_id, creator_id, status) VALUES ('$O', '$A', 'interested')" >/dev/null
expect "staff hear the creator is interested" "$(n "user_id='$S' AND title LIKE '%is interested in Spring Launch'")" "1"
psql -q -d "$DB" -c "INSERT INTO campaign_creators (opportunity_id, creator_id) VALUES ('$O', '$A')" >/dev/null 2>/tmp/ev_cc.txt || tail -1 /tmp/ev_cc.txt
expect "being put forward tells the creator" "$(n "user_id='$A' AND action_page='deals' AND title LIKE '%put forward%'")" "1"

echo "validation and access"
refused "gender over 100% is refused by the database" "$(q authenticated $A "SELECT set_my_metrics(jsonb_build_array(jsonb_build_object('platform','instagram','metric','audience_gender','value_text','{\"women\":80,\"men\":40}')))")"
refused "free-text gender is refused" "$(q authenticated $A "SELECT set_my_metrics(jsonb_build_array(jsonb_build_object('platform','instagram','metric','audience_gender','value_text','mostly women')))")"
# Re-running RUN_NEXT replays 041's backfill with the shape check already in
# place; legacy free-text audience must not abort it (it did once).
psql -q -d "$DB" -c "UPDATE profiles SET audience_gender_split='72% women', audience_countries=ARRAY['UK'] WHERE id='$B'" >/dev/null
expect "re-running 041 over legacy audience text succeeds" \
  "$(psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/migrations/041_creator_metric_verification.sql >/dev/null 2>&1 && echo ok)" "ok"
expect "…and leaves the shape check switched on" "$(psql -d "$DB" -tA -c "SELECT tgenabled FROM pg_trigger WHERE tgname='check_metric_shape'")" "O"
expect "a valid split is accepted" "$(q authenticated $A "SELECT set_my_metrics(jsonb_build_array(jsonb_build_object('platform','instagram','metric','audience_gender','value_text','{\"women\":64,\"men\":34}')))")" "1"
refused "a made-up country code is refused" "$(q authenticated $A "SELECT set_my_metrics(jsonb_build_array(jsonb_build_object('platform','instagram','metric','audience_countries','value_text','[{\"c\":\"England\"}]')))")"
expect "canonical countries are accepted" "$(q authenticated $A "SELECT set_my_metrics(jsonb_build_array(jsonb_build_object('platform','instagram','metric','audience_countries','value_text','[{\"c\":\"GB\",\"p\":58}]')))")" "1"
refused "a creator cannot raise notifications directly" "$(q authenticated $A "SELECT signal_notify('$B','info','x','x',NULL,NULL,NULL,'x')")"

echo "a refused notification never blocks the action (067)"
O2=00000000-0000-4000-a000-0000000000f2
psql -q -d "$DB" -c "INSERT INTO opportunities (id, brand_name, title, deadline) VALUES ('$O2', 'Fixture Brand', 'Autumn Drop', CURRENT_DATE + 30);
  ALTER TABLE notifications ADD CONSTRAINT hostile_type_check CHECK (type::text <> 'deal') NOT VALID;" >/dev/null
q authenticated $A "INSERT INTO opportunity_interests (opportunity_id, creator_id, status) VALUES ('$O2', '$A', 'interested')" >/dev/null
expect "the interest is saved even though its alert was refused" "$(psql -d "$DB" -tA -c "SELECT count(*) FROM opportunity_interests WHERE opportunity_id='$O2' AND creator_id='$A'")" "1"
expect "the refusal is recorded for staff" "$(psql -d "$DB" -tA -c "SELECT count(*) > 0 FROM notification_failures WHERE error LIKE '%hostile_type_check%'")" "t"
expect "a creator cannot read the failure log" "$(q authenticated $A "SELECT count(*) FROM notification_failures")" "0"
psql -q -d "$DB" -c "ALTER TABLE notifications DROP CONSTRAINT hostile_type_check" >/dev/null

echo
if [ "$FAILS" -eq 0 ]; then echo "events: all checks passed"; exit 0
else echo "events: $FAILS check(s) FAILED"; exit 1; fi
