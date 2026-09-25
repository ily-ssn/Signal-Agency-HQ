#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
#  Who can read what through a database view — anon, creator A, creator B,
#  staff — against a throwaway Postgres built from every migration.
#
#  WHY IT EXISTS. creator_roster, pipeline_summary and
#  unread_notification_counts were owner-rights views: they bypassed row
#  level security and were readable by anyone, including signed-out visitors
#  and other creators. Fixed in migration 038. This is the proof, and the
#  guard against it coming back.
#
#  WHY IT APPLIES SUPABASE'S DEFAULTS. A real Supabase project grants new
#  public relations to anon by default. A local mirror without that is MORE
#  restrictive than production — which is exactly why earlier local testing
#  never caught this. supabase_defaults.sql restores the real behaviour.
#
#  Test fixtures only. Never point this at a production database.
#
#  Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/view_access.sh
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail
cd "$(dirname "$0")/../.."

DB=view_access_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
FAILS=0

psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT

psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/va_err.txt \
    || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/va_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql

# Run one statement as a role and (optionally) a user; print the first result.
q() {
  psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1;
    SELECT set_config('request.jwt.claim.sub', '$2', true); $3; ROLLBACK;" 2>&1 \
    | grep -vE "^(BEGIN|SET|ROLLBACK|$2)$" | head -1
}
expect() { # name got want
  if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi
}
refused() { # name got
  case "$2" in *"permission denied"*) echo "  PASS $1";;
    *) echo "  FAIL $1 — got [$2], expected permission denied"; FAILS=$((FAILS+1));; esac
}

echo "anon — forbidden"
for v in creator_roster pipeline_summary unread_notification_counts \
         staff_applications staff_campaign_creators staff_campaigns \
         my_application open_opportunities opportunity_feed; do
  refused "anon cannot read $v" "$(q anon '' "SELECT count(*) FROM $v")"
done

echo "anon — permitted"
expect "anon reads an approved creator's public media kit" \
  "$(q anon '' "SELECT count(*) FROM public_media_kit('creator-a')")" "1"

echo "creator A"
expect "A sees own roster row"       "$(q authenticated $A "SELECT count(*) FROM creator_roster WHERE id='$A'")" "1"
expect "A cannot see B's roster row" "$(q authenticated $A "SELECT count(*) FROM creator_roster WHERE id='$B'")" "0"
expect "A cannot see B's health"     "$(q authenticated $A "SELECT count(*) FROM creator_roster WHERE health_score=42")" "0"
expect "A sees own deal"             "$(q authenticated $A "SELECT count(*) FROM pipeline_summary WHERE title='A-only deal'")" "1"
expect "A sees own unread count"     "$(q authenticated $A "SELECT count(*) FROM unread_notification_counts WHERE user_id='$A'")" "1"
expect "A cannot see B's unread"     "$(q authenticated $A "SELECT count(*) FROM unread_notification_counts WHERE user_id='$B'")" "0"

echo "creator B"
expect "B cannot see A's deal"       "$(q authenticated $B "SELECT count(*) FROM pipeline_summary WHERE title='A-only deal'")" "0"
expect "B cannot see A's location"   "$(q authenticated $B "SELECT count(*) FROM creator_roster WHERE location='Private A'")" "0"
# The IDOR: the app passes a client-supplied creator id to pipeline_summary.
expect "B passing A's id gets nothing" "$(q authenticated $B "SELECT count(*) FROM pipeline_summary WHERE '$A'=ANY(creator_ids)")" "0"
expect "B cannot read staff_campaigns" "$(q authenticated $B "SELECT count(*) FROM staff_campaigns")" "0"

echo "staff — permitted"
expect "staff sees every creator"    "$(q authenticated $S "SELECT count(*) FROM creator_roster")" "2"
expect "staff sees every deal"       "$(q authenticated $S "SELECT count(*) FROM pipeline_summary")" "1"
expect "staff reads staff_campaigns" "$(q authenticated $S "SELECT count(*) >= 0 FROM staff_campaigns")" "t"

echo
if [ "$FAILS" -eq 0 ]; then echo "view access: all checks passed"; exit 0
else echo "view access: $FAILS check(s) FAILED"; exit 1; fi
