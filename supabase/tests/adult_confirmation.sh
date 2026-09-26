#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
#  18+ confirmation on application submit (migration 040) — against a
#  throwaway Postgres built from every migration. Test fixtures only.
#
#  Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/adult_confirmation.sh
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=adult_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
N=00000000-0000-4000-a000-0000000000cc
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/ac_err.txt \
    || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/ac_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
# Two creators with no application yet, for the staff and server paths.
N2=00000000-0000-4000-a000-0000000000cd
psql -q -d "$DB" -c "INSERT INTO auth.users(id,email) VALUES ('$N','n@example.invalid'),('$N2','n2@example.invalid') ON CONFLICT DO NOTHING;
  UPDATE profiles SET role='creator', approval_status='pending' WHERE id IN ('$N','$N2');
  DELETE FROM pending_registrations WHERE user_id IN ('$N','$N2');" >/dev/null
# Creator A has a draft application.
psql -q -d "$DB" -c "DELETE FROM pending_registrations WHERE user_id='$A';
  INSERT INTO pending_registrations(user_id,email,full_name,status,signal_need) VALUES ('$A','a@example.invalid','A','draft','Help landing my first brand deals.')"

q() { # role user sql — as that user, with the JWT role claim Supabase sets
  psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1;
    SELECT set_config('request.jwt.claim.sub', '$2', true);
    SELECT set_config('request.jwt.claim.role', '$1', true); $3; ROLLBACK;" 2>&1 \
    | grep -vE "^(BEGIN|SET|ROLLBACK|$2|$1)$" | head -1
}
ok()      { case "$2" in *ERROR*) echo "  FAIL $1 — $2"; FAILS=$((FAILS+1));; *) echo "  PASS $1";; esac; }
refused() { case "$2" in *confirm_adult*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }

echo "applicant"
ok      "saves a draft without the tick"      "$(q authenticated $A "UPDATE pending_registrations SET bio='x' WHERE user_id='$A'")"
refused "cannot submit without confirming 18+" "$(q authenticated $A "UPDATE pending_registrations SET status='pending' WHERE user_id='$A'")"
ok      "submits once confirmed"              "$(q authenticated $A "UPDATE pending_registrations SET status='pending', adult_confirmed_at=now() WHERE user_id='$A'")"
echo "not applicant submissions"
ok      "staff can materialise a pending application" "$(q authenticated $S "SELECT ensure_application_for_user('$N')")"
ok      "the server (service role) can too"   "$(q service_role '' "INSERT INTO pending_registrations(user_id,email,full_name,status) VALUES ('$N2','n2@example.invalid','N','pending')")"
psql -q -d "$DB" -c "UPDATE pending_registrations SET status='pending' WHERE user_id='$A'"
ok      "an existing pending row can still be edited" "$(q authenticated $A "UPDATE pending_registrations SET bio='y' WHERE user_id='$A'")"

echo
if [ "$FAILS" -eq 0 ]; then echo "adult confirmation: all checks passed"; exit 0
else echo "adult confirmation: $FAILS check(s) FAILED"; exit 1; fi
