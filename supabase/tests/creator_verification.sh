#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
#  Creator metric verification (migration 041): creator A, creator B, staff
#  and anon, against a throwaway Postgres built from every migration.
#  Test fixtures only.
#
#  Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/creator_verification.sh
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=verify_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
# Everything up to 040, then fixtures (so the 041 backfill has data), then 041.
for f in supabase/migrations/0*.sql; do
  [[ "$(basename "$f")" > "041" ]] && continue   # 041 onwards run after the fixtures
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/cv_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/cv_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "UPDATE profiles SET tiktok_followers=51200, audience_gender_split='72% women' WHERE id='$B'" >/dev/null
for f in supabase/migrations/0*.sql; do
  [[ "$(basename "$f")" > "041" ]] || continue
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/cv_err.txt || { echo "FAILED: $f"; tail -3 /tmp/cv_err.txt; exit 1; }
done

q() { # role user sql
  psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1;
    SELECT set_config('request.jwt.claim.sub', '$2', true);
    SELECT set_config('request.jwt.claim.role', '$1', true); $3; COMMIT;" 2>&1 \
    | grep -vE "^(BEGIN|SET|COMMIT|ROLLBACK|$2|$1)$" | head -1
}
sql() { psql -d "$DB" -tA -c "$1" 2>&1 | head -1; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*|*violates*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2], expected refusal"; FAILS=$((FAILS+1));; esac; }

echo "backfill"
expect "existing TikTok followers came across as creator-provided" \
  "$(sql "SELECT value_num::int||'/'||source||'/'||status FROM creator_metrics WHERE creator_id='$B' AND platform='tiktok' AND metric='followers'")" "51200/creator/unverified"
expect "existing audience text came across" "$(sql "SELECT value_text FROM creator_metrics WHERE creator_id='$B' AND metric='audience_gender'")" "72% women"

echo "creator A enters figures"
q authenticated $A "SELECT set_my_metrics('[{\"platform\":\"instagram\",\"metric\":\"followers\",\"value_num\":78000},{\"platform\":\"instagram\",\"metric\":\"engagement_rate\",\"value_num\":2.37}]'::jsonb)" >/dev/null
q authenticated $A "SELECT set_my_metrics(jsonb_build_array(jsonb_build_object('platform','instagram','metric','audience_gender','value_text','{\"women\":64,\"men\":34}')))" >/dev/null
expect "stored as creator-provided, unverified" "$(sql "SELECT source||'/'||status FROM creator_metrics WHERE creator_id='$A' AND platform='instagram' AND metric='followers'")" "creator/unverified"
expect "legacy profile column kept in step" "$(sql "SELECT instagram_followers FROM profiles WHERE id='$A'")" "78000"
refused "A cannot write the table directly" "$(q authenticated $A "UPDATE creator_metrics SET status='verified' WHERE creator_id='$A'")"
refused "A cannot verify their own figure" "$(q authenticated $A "SELECT review_metric((SELECT id FROM creator_metrics WHERE creator_id='$A' AND metric='followers'),'verify',NULL,NULL,NULL,NULL,NULL)")"

echo "evidence and privacy"
expect "A uploads into own evidence folder" "$(q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('creator-evidence','$A/ig-insights.png','$A') RETURNING 'ok'")" "ok"
refused "A cannot upload into B's folder" "$(q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('creator-evidence','$B/x.png','$A')")"
refused "A cannot submit a file that is not theirs" "$(q authenticated $A "SELECT submit_metric_evidence('instagram', ARRAY['followers'], '$B/x.png', 'x.png', 'image/png', 100, NULL)")"
refused "evidence needs the figure entered first" "$(q authenticated $A "SELECT submit_metric_evidence('tiktok', ARRAY['followers'], '$A/ig-insights.png', 'x.png', 'image/png', 100, NULL)")"
EV=$(q authenticated $A "SELECT submit_metric_evidence('instagram', ARRAY['followers','engagement_rate'], '$A/ig-insights.png', 'ig-insights.png', 'image/png', 1234, 'Last 30 days')")
expect "covered figures are now waiting for review" "$(sql "SELECT string_agg(status, ',' ORDER BY metric) FROM creator_metrics WHERE creator_id='$A' AND metric IN ('followers','engagement_rate')")" "pending,pending"
expect "B cannot see A's evidence rows"  "$(q authenticated $B "SELECT count(*) FROM creator_evidence WHERE creator_id='$A'")" "0"
expect "B cannot see A's figures"        "$(q authenticated $B "SELECT count(*) FROM creator_metrics WHERE creator_id='$A'")" "0"
expect "B cannot see A's evidence file"  "$(q authenticated $B "SELECT count(*) FROM storage.objects WHERE bucket_id='creator-evidence' AND name LIKE '$A/%'")" "0"
refused "anon cannot read evidence rows" "$(q anon '' "SELECT count(*) FROM creator_evidence")"
expect "anon cannot see evidence files"  "$(q anon '' "SELECT count(*) FROM storage.objects WHERE bucket_id='creator-evidence'")" "0"
expect "staff can see the evidence file (for a signed URL)" "$(q authenticated $S "SELECT count(*) FROM storage.objects WHERE bucket_id='creator-evidence' AND name LIKE '$A/%'")" "1"
expect "the bucket is private" "$(sql "SELECT public FROM storage.buckets WHERE id='creator-evidence'")" "f"

echo "staff verifies"
FID=$(sql "SELECT id FROM creator_metrics WHERE creator_id='$A' AND metric='followers'")
q authenticated $S "SELECT review_metric('$FID','verify',78700,NULL,'$EV','Matches Insights',NULL)" >/dev/null
expect "figure is Signal-verified, corrected to what the evidence shows" \
  "$(sql "SELECT value_num::int||'/'||source||'/'||status FROM creator_metrics WHERE id='$FID'")" "78700/signal/verified"
expect "who, when and which evidence are recorded" \
  "$(sql "SELECT (verified_by='$S')::text||'/'||(verified_at IS NOT NULL)::text||'/'||(verified_evidence_id='$EV')::text FROM creator_metrics WHERE id='$FID'")" "true/true/true"
q authenticated $S "SELECT review_evidence('$EV','accept',NULL)" >/dev/null
expect "evidence accepted" "$(sql "SELECT status FROM creator_evidence WHERE id='$EV'")" "accepted"
expect "A sees the verified state"  "$(q authenticated $A "SELECT status FROM creator_metrics WHERE id='$FID'")" "verified"
expect "brand-facing kit says verified, with the date" \
  "$(q anon '' "SELECT state||'/'||(verified_on = CURRENT_DATE)::text FROM public_media_kit_metrics('creator-a') WHERE platform='instagram' AND metric='followers'")" "verified/true"
expect "brand-facing kit says creator-provided for unchecked figures" \
  "$(q anon '' "SELECT state FROM public_media_kit_metrics('creator-a') WHERE metric='audience_gender'")" "creator"
expect "kit exposes no evidence, path or reviewer" \
  "$(sql "SELECT string_agg(a, ',') FROM (SELECT unnest(proargnames) a FROM pg_proc WHERE proname='public_media_kit_metrics') x WHERE a ~ 'path|evidence|note|verified_by|file'")" ""

echo "editing a verified figure"
q authenticated $A "SELECT set_my_metrics('[{\"platform\":\"instagram\",\"metric\":\"followers\",\"value_num\":95000}]'::jsonb)" >/dev/null
expect "a changed figure loses its verification" "$(sql "SELECT source||'/'||status||'/'||coalesce(verified_at::text,'none') FROM creator_metrics WHERE id='$FID'")" "creator/unverified/none"
expect "the kit stops calling it verified" "$(q anon '' "SELECT state FROM public_media_kit_metrics('creator-a') WHERE platform='instagram' AND metric='followers'")" "creator"

echo "rejection and requests"
q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('creator-evidence','$A/blurry.png','$A')" >/dev/null
EV2=$(q authenticated $A "SELECT submit_metric_evidence('instagram', ARRAY['audience_gender'], '$A/blurry.png', 'blurry.png', 'image/png', 99, NULL)")
refused "rejecting needs a reason" "$(q authenticated $S "SELECT review_evidence('$EV2','reject','')")"
q authenticated $S "SELECT review_evidence('$EV2','reject','Screenshot is cropped — include the whole Audience tab')" >/dev/null
expect "rejected evidence is kept, not deleted" "$(sql "SELECT status FROM creator_evidence WHERE id='$EV2'")" "rejected"
expect "its figure now needs updating, with the reason" \
  "$(sql "SELECT status||'/'||(review_note LIKE 'Screenshot is cropped%')::text FROM creator_metrics WHERE creator_id='$A' AND metric='audience_gender'")" "needs_update/true"
q authenticated $A "INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('creator-evidence','$A/eng.png','$A')" >/dev/null
EV3=$(q authenticated $A "SELECT submit_metric_evidence('instagram', ARRAY['engagement_rate'], '$A/eng.png', 'eng.png', 'image/png', 99, NULL)")
q authenticated $S "SELECT review_evidence('$EV3','request_info','Please add the last 30 days view')" >/dev/null
expect "more information can be requested" "$(sql "SELECT status FROM creator_evidence WHERE id='$EV3'")" "info_requested"
expect "every action is in the log" "$(sql "SELECT count(*) >= 8 FROM creator_metric_log WHERE creator_id='$A'")" "t"

echo "approved creators only"
psql -q -d "$DB" -c "UPDATE profiles SET approval_status='pending' WHERE id='$B'" >/dev/null
expect "a pending creator has no public figures" "$(q anon '' "SELECT count(*) FROM public_media_kit_metrics('creator-b')")" "0"

echo
if [ "$FAILS" -eq 0 ]; then echo "creator verification: all checks passed"; exit 0
else echo "creator verification: $FAILS check(s) FAILED"; exit 1; fi
