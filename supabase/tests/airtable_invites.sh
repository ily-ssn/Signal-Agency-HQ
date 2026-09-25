#!/usr/bin/env bash
# Airtable invites (migration 044): staff-only visibility; "joined" is set by
# the database on the invited person's first sign-in, once. Test fixtures only.
# Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/airtable_invites.sh
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=atinv_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
REC=recABCDEFGHIJKLMN1
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/ai_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/ai_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "INSERT INTO airtable_invites (airtable_record_id, email, user_id, status, invited_at) VALUES ('$REC','a@example.invalid','$A','invited', now())" >/dev/null
q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2)$" | head -1; }
e() { psql -d "$DB" -tA -c "$1"; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }

expect  "staff can see invitations"              "$(q authenticated $S "SELECT count(*) FROM airtable_invites")" "1"
expect  "a creator cannot"                       "$(q authenticated $A "SELECT count(*) FROM airtable_invites")" "0"
refused "anon cannot"                            "$(q anon '' "SELECT count(*) FROM airtable_invites")"
refused "nobody writes it through the API"       "$(q authenticated $S "UPDATE airtable_invites SET status='joined'")"
refused "one row per Airtable record"            "$(e "INSERT INTO airtable_invites (airtable_record_id, email) VALUES ('$REC','x@example.invalid')" 2>&1)"
e "UPDATE auth.users SET last_sign_in_at = now() WHERE id='$A'" >/dev/null
expect  "first sign-in marks the invite joined"  "$(e "SELECT status||'/'||(joined_at IS NOT NULL)::text FROM airtable_invites")" "joined/true"
JA=$(e "SELECT joined_at FROM airtable_invites")
e "UPDATE auth.users SET last_sign_in_at = now() + interval '1 day' WHERE id='$A'" >/dev/null
expect  "later sign-ins do not move it"          "$(e "SELECT joined_at FROM airtable_invites")" "$JA"

echo
if [ "$FAILS" -eq 0 ]; then echo "airtable invites: all checks passed"; exit 0
else echo "airtable invites: $FAILS check(s) FAILED"; exit 1; fi
