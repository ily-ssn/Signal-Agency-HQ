#!/usr/bin/env bash
# Migration 053: welcome once per account (from the approving manager), the
# creator can see campaigns they are on, personal to-dos, and one calendar.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=welcal_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
O=00000000-0000-4000-a000-0000000000c1
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/wc_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/wc_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
e() { psql -d "$DB" -tA -c "$1"; }
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" \
  | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$1$" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }

# ── Welcome ──
e "UPDATE profiles SET welcomed_at = NULL WHERE id='$A'; UPDATE profiles SET full_name='Shayne Lewis', avatar_url='https://x.test/s.jpg' WHERE id='$S';
   INSERT INTO pending_registrations (user_id, email, full_name, status, reviewed_by, reviewed_at)
   VALUES ('$A','creator-a@test.invalid','Creator A','approved','$S', now()) ON CONFLICT (user_id) DO UPDATE SET status='approved', reviewed_by='$S'" >/dev/null
expect "the creator is welcomed by the manager who approved them" "$(as $A "SELECT approver_name || '|' || approver_title FROM my_welcome()")" "Shayne Lewis|Manager"
expect "someone with no approved application gets no one" "$(as $B "SELECT count(*) FROM my_welcome()")" "0"
as $A "SELECT mark_welcomed()" >/dev/null
expect "seen once, recorded on the account" "$(e "SELECT welcomed_at IS NOT NULL FROM profiles WHERE id='$A'")" "t"
e "UPDATE profiles SET approval_status='pending' WHERE id='$A'" >/dev/null
expect "a reset clears it, so the next approval welcomes again" "$(e "SELECT welcomed_at IS NULL FROM profiles WHERE id='$A'")" "t"
e "UPDATE profiles SET approval_status='approved' WHERE id='$A'" >/dev/null
expect "creator A cannot mark someone else welcomed" "$(as $A "SELECT mark_welcomed()" >/dev/null; e "SELECT welcomed_at IS NULL FROM profiles WHERE id='$B'")" "$(e "SELECT welcomed_at IS NULL FROM profiles WHERE id='$B'")"

# ── A private (Deal Card) campaign the creator is on ──
e "INSERT INTO opportunities (id, brand_name, title, deadline, status, visibility, campaign_start, campaign_end)
   VALUES ('$O','Glow Co','Spring Serum', CURRENT_DATE + 20, 'published', 'private', CURRENT_DATE + 2, CURRENT_DATE + 12);
   INSERT INTO campaign_creators (opportunity_id, creator_id, state, content_deadline, live_date)
   VALUES ('$O','$A','shortlisted', CURRENT_DATE + 5, CURRENT_DATE + 7)" >/dev/null
expect "shortlisted: still hidden" "$(as $A "SELECT count(*) FROM opportunities WHERE id='$O'")" "0"
e "UPDATE campaign_creators SET state='selected' WHERE creator_id='$A'" >/dev/null
expect "on it: the creator can read their own campaign" "$(as $A "SELECT count(*) FROM opportunities WHERE id='$O'")" "1"
expect "another creator still cannot" "$(as $B "SELECT count(*) FROM opportunities WHERE id='$O'")" "0"

# ── Calendar ──
e "INSERT INTO content_slots (creator_id, format, goes_live_on, concept, forecast_low, forecast_high, status)
   VALUES ('$A','tiktok_video', CURRENT_DATE + 9, 'Morning routine', 1000, 3000, 'booked'),
          ('$B','tiktok_video', CURRENT_DATE + 9, 'Gym diary', 1000, 3000, 'planned')" >/dev/null
expect "the creator sees their window, deadline, go-live and booked slot" \
  "$(as $A "SELECT string_agg(kind, ',' ORDER BY kind) FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 30)")" "campaign,content_due,goes_live,slot_booked"
expect "…and never another creator's" "$(as $A "SELECT count(*) FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 30, '$B')")" "4"
expect "the campaign window books those days" "$(as $A "SELECT booked FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 30) WHERE kind='campaign'")" "t"
expect "staff see everyone" "$(as $S "SELECT count(DISTINCT creator_id) FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 30)")" "2"
expect "staff can narrow to one creator" "$(as $S "SELECT count(*) FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 30, '$B')")" "1"
expect "an open slot is a plan, not a booking" "$(as $S "SELECT booked FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 30, '$B')")" "f"
expect "a runaway range is refused" "$(as $S "SELECT count(*) FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 900)" | grep -c 'at most a year')" "1"
expect "anon cannot read the calendar" "$(psql -d "$DB" -tA -c "SET ROLE anon; SELECT count(*) FROM signal_calendar(CURRENT_DATE, CURRENT_DATE + 3)" 2>&1 | grep -c 'permission denied')" "1"

# ── To-dos ──
as $A "INSERT INTO todos (body, due_on) VALUES ('Film the serum unboxing', CURRENT_DATE)" >/dev/null
expect "a creator adds a to-do for themselves" "$(e "SELECT count(*) FROM todos WHERE user_id='$A'")" "1"
expect "nobody else can read it" "$(as $B "SELECT count(*) FROM todos")" "0"
expect "or write one in someone else's name" "$(as $B "INSERT INTO todos (user_id, body) VALUES ('$A', 'x')" | grep -c 'row-level security')" "1"
echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
