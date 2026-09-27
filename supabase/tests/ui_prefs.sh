#!/usr/bin/env bash
# Migrations 057/058: a person's settings — only a colour, a font id and one of the twelve language codes can be stored.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=uiprefs_$$
A=00000000-0000-4000-a000-00000000000a
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/ui_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/ui_err.txt; exit 1; }; done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
as() { printf "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '%s', true);\n%s;\nCOMMIT;\n" "$1" "$2" | psql -d "$DB" -tA 2>&1 | grep -v "^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$1$" | head -1; }
expect() { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
expect "a creator saves their look" "$(as $A "UPDATE profiles SET ui_prefs='{\"accent\":\"#ff7a59\",\"font\":\"dm-sans\"}' WHERE id='$A' RETURNING ui_prefs->>'font'")" "dm-sans"
expect "reset to Signal's look" "$(as $A "UPDATE profiles SET ui_prefs='{\"accent\":null,\"font\":null}' WHERE id='$A' RETURNING 1")" "1"
expect "a non-colour is refused" "$(as $A "UPDATE profiles SET ui_prefs='{\"accent\":\"red;}body{display:none\"}' WHERE id='$A'" | grep -c 'ui_prefs_check')" "1"
expect "an odd font id is refused" "$(as $A "UPDATE profiles SET ui_prefs='{\"font\":\"Comic Sans; x\"}' WHERE id='$A'" | grep -c 'ui_prefs_check')" "1"
expect "no other keys can be stored" "$(as $A "UPDATE profiles SET ui_prefs='{\"css\":\"*{}\"}' WHERE id='$A'" | grep -c 'ui_prefs_check')" "1"
expect "a creator saves their language (058)" "$(as $A "UPDATE profiles SET ui_prefs='{\"font\":\"inter\",\"lang\":\"ar\"}' WHERE id='$A' RETURNING ui_prefs->>'lang'")" "ar"
expect "a language outside the twelve is refused" "$(as $A "UPDATE profiles SET ui_prefs='{\"lang\":\"xx\"}' WHERE id='$A'" | grep -c 'ui_prefs_check')" "1"
echo; [ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
