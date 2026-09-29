#!/usr/bin/env bash
# Migration 061: staff verify creators without waiting for a submission, the
# method is recorded and limited to what it can prove, and the checklist is
# staff-only.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=verifchecks_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/vc_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/vc_err.txt; exit 1; }; done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "DELETE FROM creator_metrics WHERE creator_id='$A'"
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^$1$" | head -1; }
ok() { as $S "$1" | grep -qv "ERROR" && echo yes || echo no; }
err() { as $S "$1" | grep -o "$2" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
expect "staff verify followers from the public page, with nothing submitted" \
  "$(ok "SELECT staff_record_metric('$A','instagram','followers',182000,NULL,'public_profile','matches profile')")" "yes"
expect "it is stored as verified, by that method, from a public source" \
  "$(as $S "SELECT status||'/'||method||'/'||source FROM creator_metrics WHERE creator_id='$A' AND metric='followers'")" "verified/public_profile/public"
expect "a public page can't prove engagement rate" \
  "$(err "SELECT staff_record_metric('$A','instagram','engagement_rate',4.2,NULL,'public_profile')" 'only shows followers')" "only shows followers"
expect "a public page can't prove Instagram reach either" \
  "$(err "SELECT staff_record_metric('$A','instagram','avg_reach',30000,NULL,'public_profile')" 'only shows followers')" "only shows followers"
expect "but TikTok views are public" \
  "$(ok "SELECT staff_record_metric('$A','tiktok','avg_views',55000,NULL,'public_profile')")" "yes"
expect "a live check can verify engagement" \
  "$(ok "SELECT staff_record_metric('$A','instagram','engagement_rate',4.2,NULL,'live_check','shown on call')")" "yes"
expect "'from their analytics' needs the actual evidence" \
  "$(err "SELECT staff_record_metric('$A','instagram','avg_reach',30000,NULL,'insights_evidence')" 'Attach the screenshot')" "Attach the screenshot"
expect "'connected account' can't be claimed by hand" \
  "$(err "SELECT staff_record_metric('$A','instagram','followers',1,NULL,'connected_account')" 'Choose how you checked')" "Choose how you checked"
expect "a creator can't verify themselves" \
  "$(as $A "SELECT staff_record_metric('$A','instagram','followers',9999999,NULL,'public_profile')" | grep -o 'Only Signal staff')" "Only Signal staff"
expect "every check is logged" \
  "$(psql -d "$DB" -tA -c "SELECT count(*) FROM creator_metric_log WHERE creator_id='$A' AND action LIKE 'staff_record_%'")" "3"
expect "brands see how it was verified" \
  "$(printf "SET ROLE anon; SELECT method FROM public_media_kit_metrics('creator-a') WHERE metric='followers';" | psql -d "$DB" -tA | tail -1)" "public_profile"
expect "checklist: staff record a pass" \
  "$(ok "SELECT set_creator_check('$A','identity','pass')")" "yes"
expect "checklist: a concern needs a note" \
  "$(err "SELECT set_creator_check('$A','comments_genuine','concern')" 'Say what you found')" "Say what you found"
expect "checklist: with a note it saves, dated and attributed" \
  "$(ok "SELECT set_creator_check('$A','comments_genuine','concern','lots of emoji-only comments')")" "yes"
expect "checklist: who checked is recorded" \
  "$(as $S "SELECT checked_by = '$S' FROM creator_checks WHERE creator_id='$A' AND item='identity'")" "t"
expect "checklist: creators can't read it" \
  "$(as $A "SELECT count(*) FROM creator_checks")" "0"
expect "checklist: creators can't write it" \
  "$(as $A "SELECT set_creator_check('$A','identity','pass')" | grep -o 'Only Signal staff')" "Only Signal staff"
expect "checklist: unknown items are refused" \
  "$(err "SELECT set_creator_check('$A','vibes','pass')" 'violates check')" "violates check"
echo; [ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
