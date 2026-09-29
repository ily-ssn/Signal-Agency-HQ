#!/usr/bin/env bash
# Migration 063: campaign logo + files. Creators can read the feed (every
# non-confidential column), get the logo, and see only files marked for
# them on campaigns they can see; staff alone upload and manage.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=campfiles_$$
A=00000000-0000-4000-a000-00000000000a
S=00000000-0000-4000-a000-00000000005f
O=11111111-1111-4111-a111-111111111111
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/cf_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/cf_err.txt; exit 1; }; done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "INSERT INTO opportunities (id, title, brand_name, status, visibility, deadline) VALUES ('$O','Jewellery drop','DORSYA London','published','roster', CURRENT_DATE + 30)"
LOGO="https://proj.supabase.co/storage/v1/object/public/avatars/$S/campaign-1.png"
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^$1$" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
expect "a creator can read the whole feed row (select *)" "$(as $A "SELECT count(*) FROM opportunity_feed WHERE id='$O'")" "1"
expect "…but still not the confidential columns"        "$(as $A "SELECT internal_notes FROM opportunities WHERE id='$O'" | grep -c 'permission denied')" "1"
expect "staff set the campaign logo"                    "$(as $S "SELECT set_campaign_logo('$O','$LOGO')" | grep -c ERROR)" "0"
expect "creators get it on the feed"                    "$(as $A "SELECT brand_logo_url = '$LOGO' FROM opportunity_feed WHERE id='$O'")" "t"
expect "…and on the fallback view"                      "$(as $A "SELECT campaign_logo_url = '$LOGO' FROM open_opportunities WHERE id='$O'")" "t"
expect "an outside image link is refused"               "$(as $S "SELECT set_campaign_logo('$O','https://evil.example/x.png')" | grep -c 'campaign_logo_check')" "1"
expect "a creator can't change the logo"                "$(as $A "SELECT set_campaign_logo('$O','$LOGO')" | grep -c 'Only Signal staff')" "1"
expect "staff add a file"                               "$(as $S "INSERT INTO campaign_files (opportunity_id, path, name, kind, uploaded_by) VALUES ('$O','$O/brief.pdf','Brief.pdf','brief','$S') RETURNING 'ok'")" "ok"
expect "a creator can't see an unshared file"           "$(as $A "SELECT count(*) FROM campaign_files")" "0"
psql -q -d "$DB" -c "UPDATE campaign_files SET visible_to_creators = true"
expect "…but sees it once shared"                       "$(as $A "SELECT count(*) FROM campaign_files")" "1"
expect "a creator can't add files"                      "$(as $A "INSERT INTO campaign_files (opportunity_id, path, name, uploaded_by) VALUES ('$O','$O/x.pdf','x','$A')" | grep -c 'row-level security')" "1"
psql -q -d "$DB" -c "UPDATE opportunities SET status='draft' WHERE id='$O'"
expect "a shared file disappears when the campaign isn't open to them" "$(as $A "SELECT count(*) FROM campaign_files")" "0"
# 064: deleting a campaign
P=22222222-2222-4222-a222-222222222222
psql -q -d "$DB" -c "INSERT INTO opportunities (id, title, brand_name, status, visibility, deadline) VALUES ('$P','Test','X','draft','private', CURRENT_DATE + 30)"
psql -q -d "$DB" -c "INSERT INTO campaign_creators (opportunity_id, creator_id, state) VALUES ('$P','$A','selected')" 2>/tmp/cc_err.txt || tail -2 /tmp/cc_err.txt
expect "a campaign with a selected creator can't be deleted" "$(as $S "DELETE FROM opportunities WHERE id='$P' RETURNING 'gone'" | grep -c 'Archive it instead')" "1"
psql -q -d "$DB" -c "UPDATE campaign_creators SET state='shortlisted' WHERE opportunity_id='$P'" >/dev/null 2>&1 || psql -q -d "$DB" -c "DELETE FROM campaign_creators WHERE opportunity_id='$P'"
expect "one nobody was chosen for can be" "$(as $S "DELETE FROM opportunities WHERE id='$P' RETURNING 'gone'")" "gone"
expect "a creator can't delete campaigns" "$(as $A "DELETE FROM opportunities WHERE id='$O' RETURNING 'gone'" | grep -c gone)" "0"
echo; [ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
