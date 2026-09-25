#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
#  Who can write where in the avatars bucket — against a throwaway Postgres
#  built from every migration (039 is the one under test).
#
#  Storage enforces bucket access through RLS on storage.objects with the
#  caller's JWT, so these inserts, as `authenticated` with a user id, are the
#  same decision a real upload meets. The size and MIME limits are enforced
#  by the Storage service from storage.buckets, so those are checked as
#  configuration, not by uploading.
#
#  Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/avatar_storage.sh
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail
cd "$(dirname "$0")/../.."

DB=avatar_storage_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
FAILS=0

psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
if [ "${WITHOUT_039:-}" = 1 ]; then
  # The state production is in today if the dashboard policy is the common one.
  psql -q -d "$DB" -c "INSERT INTO storage.buckets(id,name,public) VALUES ('avatars','avatars',true);
    CREATE POLICY \"Authenticated can upload\" ON storage.objects FOR ALL TO authenticated
      USING (bucket_id = 'avatars') WITH CHECK (bucket_id = 'avatars');"
fi
for f in supabase/migrations/0*.sql; do
  [ "${WITHOUT_039:-}" = 1 ] && [[ "$f" == *039_* ]] && continue
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/as_err.txt \
    || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/as_err.txt; exit 1; }
done
# Creator B already has an avatar.
psql -q -d "$DB" -c "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('avatars','$B/avatar-1.jpg','$B')"

q() { # role user sql
  psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1;
    SELECT set_config('request.jwt.claim.sub', '$2', true); $3; ROLLBACK;" 2>&1 \
    | grep -vE "^(BEGIN|SET|ROLLBACK|$2)$" | head -1
}
ok()      { case "$2" in *ERROR*|*denied*|*violates*) echo "  FAIL $1 — $2"; FAILS=$((FAILS+1));; *) echo "  PASS $1";; esac; }
refused() { case "$2" in *"row-level security"*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2], expected refusal"; FAILS=$((FAILS+1));; esac; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }

echo "creator A"
ok      "A uploads into A/ (as the app does)" "$(q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('avatars','$A/avatar-2.jpg','$A')")"
refused "A cannot upload into B/"             "$(q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('avatars','$B/avatar-9.jpg','$A')")"
refused "A cannot upload to the bucket root"  "$(q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('avatars','evil.svg','$A')")"
expect  "A cannot overwrite B's avatar"       "$(q authenticated $A "WITH u AS (UPDATE storage.objects SET owner='$A' WHERE name='$B/avatar-1.jpg' RETURNING 1) SELECT count(*) FROM u")" "0"
expect  "A cannot delete B's avatar"          "$(q authenticated $A "WITH d AS (DELETE FROM storage.objects WHERE name='$B/avatar-1.jpg' RETURNING 1) SELECT count(*) FROM d")" "0"
echo "creator B"
expect  "B can replace own avatar (upsert)"   "$(q authenticated $B "WITH u AS (UPDATE storage.objects SET owner='$B' WHERE name='$B/avatar-1.jpg' RETURNING 1) SELECT count(*) FROM u")" "1"
refused "B cannot move own file into A/"      "$(q authenticated $B "UPDATE storage.objects SET name='$A/x.jpg' WHERE name='$B/avatar-1.jpg'")"
echo "anon"
expect  "anon cannot list the bucket (public URLs need no policy)" "$(q anon '' "SELECT count(*) FROM storage.objects WHERE bucket_id='avatars'")" "0"
expect  "A cannot list B's files"             "$(q authenticated $A "SELECT count(*) FROM storage.objects WHERE name LIKE '$B/%'")" "0"
expect  "B can see own file (needed for upsert)" "$(q authenticated $B "SELECT count(*) FROM storage.objects WHERE name LIKE '$B/%'")" "1"
refused "anon cannot upload"                  "$(q anon '' "INSERT INTO storage.objects(bucket_id,name) VALUES ('avatars','x/y.jpg')")"
echo "bucket limits"
expect  "4 MB limit"      "$(psql -d "$DB" -tA -c "SELECT file_size_limit FROM storage.buckets WHERE id='avatars'")" "4194304"
expect  "no SVG allowed"  "$(psql -d "$DB" -tA -c "SELECT COALESCE('image/svg+xml' = ANY(allowed_mime_types), true) FROM storage.buckets WHERE id='avatars'")" "f"

echo
if [ "$FAILS" -eq 0 ]; then echo "avatar storage: all checks passed"; exit 0
else echo "avatar storage: $FAILS check(s) FAILED"; exit 1; fi
