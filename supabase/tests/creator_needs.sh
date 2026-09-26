#!/usr/bin/env bash
# Migration 055: what a creator needs from Signal — required on submit, carried
# into the profile on approval, the team's side staff-only, old data untouched.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=needs_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
# Everything up to 054 first, with an application already submitted — then 055.
for f in supabase/migrations/0*.sql; do
  case "$f" in *055_*) continue;; esac
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/cn_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/cn_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
e() { psql -d "$DB" -tA -c "$1"; }
e "UPDATE profiles SET approval_status='pending' WHERE id='$B';
   INSERT INTO pending_registrations (user_id, email, full_name, status, submitted_at) VALUES ('$B','b@test.invalid','Old Applicant','pending', now())" >/dev/null
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/migrations/055_creator_needs.sql >/dev/null 2>/tmp/cn_err.txt || { echo "055 FAILED"; cat /tmp/cn_err.txt; exit 1; }
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/migrations/055_creator_needs.sql >/dev/null 2>/tmp/cn_err.txt || { echo "055 NOT RE-RUNNABLE"; cat /tmp/cn_err.txt; exit 1; }
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\nSELECT set_config('request.jwt.claim.role', 'authenticated', true);\n%s;\nCOMMIT;\n" "$1" "$2" \
  | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$1$\|^authenticated$" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }

expect "an application submitted before 055 is untouched" "$(e "SELECT status || '|' || coalesce(signal_need,'none') || '|' || cardinality(support_interests) FROM pending_registrations WHERE user_id='$B'")" "pending|none|0"

# A new applicant, A
e "UPDATE profiles SET approval_status='pending' WHERE id='$A';
   DELETE FROM pending_registrations WHERE user_id='$A';
   INSERT INTO pending_registrations (user_id, email, full_name, status, adult_confirmed_at) VALUES ('$A','a@test.invalid','Ada','draft', now())" >/dev/null
expect "a draft saves without the answer" "$(as $A "UPDATE pending_registrations SET support_interests='{brand_deals,engagement}' WHERE user_id='$A' RETURNING cardinality(support_interests)")" "2"
expect "submitting without it is refused (server-side)" "$(as $A "UPDATE pending_registrations SET status='pending' WHERE user_id='$A'" | grep -c 'signal_need')" "1"
expect "an unknown interest is refused" "$(as $A "UPDATE pending_registrations SET support_interests='{free_money}' WHERE user_id='$A'" | grep -c 'needs_check')" "1"
expect "a duplicate interest is refused" "$(as $A "UPDATE pending_registrations SET support_interests='{engagement,engagement}' WHERE user_id='$A'" | grep -c 'needs_check')" "1"
as $A "UPDATE pending_registrations SET signal_need='  I need help improving engagement and landing fashion brand deals.  ', support_interests='{brand_deals,engagement,other}' WHERE user_id='$A'" >/dev/null
expect "Other without words is refused on submit" "$(as $A "UPDATE pending_registrations SET status='pending' WHERE user_id='$A'" | grep -c 'support_other')" "1"
as $A "UPDATE pending_registrations SET support_other='Help with a podcast' WHERE user_id='$A'" >/dev/null
expect "with the answer, it submits" "$(as $A "UPDATE pending_registrations SET status='pending' WHERE user_id='$A' RETURNING status")" "pending"
expect "the answer is stored trimmed" "$(e "SELECT signal_need FROM pending_registrations WHERE user_id='$A'")" "I need help improving engagement and landing fashion brand deals."
expect "the applicant reads it back through my_application" "$(as $A "SELECT support_other FROM my_application")" "Help with a podcast"
expect "staff see it in the inbox" "$(as $S "SELECT cardinality(support_interests) FROM staff_applications WHERE user_id='$A'")" "3"
as $A "UPDATE pending_registrations SET support_interests='{brand_deals}' WHERE user_id='$A'" >/dev/null
expect "un-ticking Other clears its text" "$(e "SELECT coalesce(support_other,'cleared') FROM pending_registrations WHERE user_id='$A'")" "cleared"

# Approval (as the RPC does it) copies into the profile
ID=$(e "SELECT id FROM pending_registrations WHERE user_id='$A'")
as $S "SELECT approve_application('$ID', NULL)" >/dev/null
expect "approval copies the need into their profile" "$(e "SELECT signal_need FROM profiles WHERE id='$A'")" "I need help improving engagement and landing fashion brand deals."
expect "…and the interests" "$(e "SELECT array_to_string(support_interests, ',') FROM profiles WHERE id='$A'")" "brand_deals"
expect "the creator can update it from their profile" "$(as $A "UPDATE profiles SET signal_need='Mostly brand deals now.', support_interests='{brand_deals,negotiation}' WHERE id='$A' RETURNING cardinality(support_interests)")" "2"
expect "…and when is recorded" "$(e "SELECT signal_need_updated_at IS NOT NULL FROM profiles WHERE id='$A'")" "t"

# The team's side
expect "staff write the working summary" "$(as $S "INSERT INTO creator_support (creator_id, goal, pain_point, focus) VALUES ('$A', 'Land first fashion deal', 'Low engagement', 'Hooks and posting rhythm') RETURNING focus")" "Hooks and posting rhythm"
expect "…stamped with who" "$(e "SELECT updated_by = '$S' FROM creator_support WHERE creator_id='$A'")" "t"
expect "the creator cannot read it" "$(as $A "SELECT count(*) FROM creator_support")" "0"
expect "or write it" "$(as $A "INSERT INTO creator_support (creator_id, focus) VALUES ('$A','x')" | grep -c 'row-level security')" "1"
expect "old creators with nothing degrade to empty" "$(e "SELECT coalesce(signal_need,'none') || '|' || cardinality(support_interests) FROM profiles WHERE id='$B'")" "none|0"
echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
