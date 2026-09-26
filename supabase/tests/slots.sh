#!/usr/bin/env bash
# Migration 049: Slots, their link to Deal Cards, and forecast accuracy. Test fixtures only.
# Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/slots.sh
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=slots_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/sl_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/sl_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "UPDATE profiles SET email='a@example.invalid' WHERE id='$A'; DELETE FROM email_outbox; DELETE FROM notifications;" >/dev/null
e() { psql -d "$DB" -tA -c "$1" | tail -1; }
q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2)$" | head -1; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }
D() { date -d "$1" +%F; }
SAVE="slot_save(NULL, 'tiktok_video', '$(D '+14 days')', 'What I actually spend in a week', 180000, 260000, true, 140000, 'GBP', 'Money', 'integrated')"
TERMS="{\"deliverables\":[{\"kind\":\"tiktok_video\",\"qty\":1}],\"fee_pence\":140000,\"currency\":\"GBP\",\"usage_organic\":true,\"usage_paid\":false,\"usage_months\":3,\"exclusivity_days\":0,\"revisions\":1,\"deadline\":\"$(D '+14 days')\",\"payment_days\":30}"

echo "declaring"
SL=$(q authenticated $A "SELECT (${SAVE}).id")
expect  "a creator declares a slot with a forecast" "$(e "SELECT status||'/'||forecast_low||'-'||forecast_high FROM content_slots WHERE id='$SL'")" "planned/180000-260000"
refused "a slot must be in the future" "$(q authenticated $A "SELECT slot_save(NULL, 'tiktok_video', '$(D 'today')', 'Today', 100, 200, true, NULL, 'GBP')")"
refused "a forecast must be a sensible range" "$(q authenticated $A "SELECT slot_save(NULL, 'tiktok_video', '$(D '+3 days')', 'Wide', 100, 900000, true, NULL, 'GBP')")"
refused "staff cannot declare slots for a creator" "$(q authenticated $S "SELECT ${SAVE}")"
refused "nobody writes the table directly" "$(q authenticated $A "UPDATE content_slots SET forecast_high = 999999 WHERE id='$SL'")"
expect  "another creator cannot see it" "$(q authenticated $B "SELECT count(*) FROM content_slots")" "0"
expect  "brands see what the slot is: forecast, category, partnership fit" "$(q anon '' "SELECT (public_open_slots('creator-a')->0->>'forecast_low')||'/'||(public_open_slots('creator-a')->0->>'category')||'/'||(public_open_slots('creator-a')->0->>'commercial_format')")" "180000/Money/integrated"
expect  "…and never the creator's private rate" "$(q anon '' "SELECT (public_open_slots('creator-a')->0) ? 'price_pence'")" "f"
expect  "the creator keeps their indicative rate" "$(e "SELECT price_pence FROM content_slots WHERE id='$SL'")" "140000"

echo "booking through a Deal Card"
C1=$(e "SET ROLE service_role; SELECT deal_card_create('creator-a','Glow','Jo','jo@glow.example','Book: spend week','$TERMS','tok_slot_one_0123456789abcdefghijklmn','$SL')")
C2=$(e "SET ROLE service_role; SELECT deal_card_create('creator-a','Rival','Max','max@rival.example','Same slot please','$TERMS','tok_slot_two_0123456789abcdefghijklmn','$SL')")
expect  "two brands can ask for the same slot" "$(e "SELECT count(*) FROM deal_cards WHERE slot_id='$SL' AND turn='creator'")" "2"
expect  "the card says which slot it is for" "$(q anon '' "SELECT deal_card_brand_get('tok_slot_one_0123456789abcdefghijklmn')->'slot'->>'concept'")" "What I actually spend in a week"
expect  "the brand's card has no indicative rate" "$(q anon '' "SELECT deal_card_brand_get('tok_slot_one_0123456789abcdefghijklmn')->'slot'->>'indicative_pence' IS NULL")" "t"
expect  "Signal's view of the card shows it, to steer the negotiation" "$(q authenticated $S "SELECT deal_card_list()->0->'slot'->>'indicative_pence'")" "140000"
q authenticated $A "SELECT deal_card_respond('$C1', 1, 'accept', NULL, NULL)" >/dev/null
expect  "agreeing one books the slot" "$(e "SELECT status||'/'||(deal_card_id='$C1') FROM content_slots WHERE id='$SL'")" "booked/true"
expect  "…and closes the other proposal" "$(e "SELECT status FROM deal_cards WHERE id='$C2'")" "declined"
expect  "…telling that brand why" "$(e "SELECT count(*) FROM email_outbox WHERE to_email='max@rival.example' AND dedupe_key LIKE '%slot_closed'")" "1"
expect  "a booked slot is no longer offered" "$(q anon '' "SELECT jsonb_array_length(public_open_slots('creator-a'))")" "0"
refused "a booked slot cannot be booked again" "$(e "SET ROLE service_role; SELECT deal_card_create('creator-a','Late','Lu','lu@late.example','Too late','$TERMS','tok_slot_three_123456789abcdefghijklm','$SL')" 2>&1)"
refused "…or its forecast changed" "$(q authenticated $A "SELECT slot_save('$SL', 'tiktok_video', '$(D '+14 days')', 'Changed', 1, 2, true, NULL, 'GBP')")"
refused "…or cancelled by the creator" "$(q authenticated $A "SELECT slot_cancel('$SL')")"

echo "measuring"
refused "no link before it goes live" "$(q authenticated $A "SELECT slot_measure('$SL', 'https://www.tiktok.com/@a/video/1', NULL)")"
e "UPDATE content_slots SET goes_live_on = CURRENT_DATE - 3 WHERE id='$SL'" >/dev/null
expect  "after it goes live, the link is added" "$(q authenticated $A "SELECT (slot_measure('$SL', 'https://www.tiktok.com/@a/video/1', NULL)).status")" "posted"
refused "views wait until 7 days old" "$(q authenticated $A "SELECT slot_measure('$SL', 'https://www.tiktok.com/@a/video/1', 210000)")"
e "UPDATE content_slots SET goes_live_on = CURRENT_DATE - 8 WHERE id='$SL'" >/dev/null
expect  "at 7 days the creator records the views" "$(q authenticated $A "SELECT (slot_measure('$SL', 'https://www.tiktok.com/@a/video/1', 210000)).actual_source")" "creator"
refused "a creator cannot verify their own figure" "$(q authenticated $A "SELECT slot_verify('$SL', 999999)")"
expect  "Signal verifies it against analytics" "$(q authenticated $S "SELECT (slot_verify('$SL', 214000)).actual_source")" "signal"
expect  "…and the creator is told" "$(e "SELECT count(*) FROM notifications WHERE user_id='$A' AND action_page='slots'")" "1"

echo "forecast accuracy on the passport"
S2=$(q authenticated $A "SELECT (slot_save(NULL, 'instagram_reel', '$(D '+5 days')', 'Morning routine', 20000, 30000, false, NULL, 'GBP')).id")
e "UPDATE content_slots SET goes_live_on = CURRENT_DATE - 10 WHERE id='$S2'" >/dev/null
q authenticated $A "SELECT slot_measure('$S2', 'https://www.instagram.com/p/x', 45000)" >/dev/null
expect  "the record counts measured, in range, above and verified" \
  "$(q anon '' "SELECT (public_track_record('creator-a')->'forecasts')::text")" '{"above": 1, "below": 0, "in_range": 1, "measured": 2, "verified": 1}'
expect  "a private (not open) slot never appears to brands" "$(q anon '' "SELECT jsonb_array_length(public_open_slots('creator-a'))")" "0"

echo "cancelling an unbooked slot"
S3=$(q authenticated $A "SELECT (slot_save(NULL, 'youtube_short', '$(D '+20 days')', 'Q&A', 5000, 9000, true, 60000, 'GBP')).id")
C3=$(e "SET ROLE service_role; SELECT deal_card_create('creator-a','Brand3','Ann','ann@b3.example','Q&A slot','$TERMS','tok_slot_four_123456789abcdefghijklmn','$S3')")
q authenticated $A "SELECT slot_cancel('$S3')" >/dev/null
expect  "cancelling closes proposals on it" "$(e "SELECT status FROM deal_cards WHERE id='$C3'")" "declined"
expect  "staff see the roster's inventory with names" "$(q authenticated $S "SELECT count(*) FROM jsonb_array_elements(slot_inventory()) x WHERE x->>'creator_name' = 'Creator A'")" "2"
refused "creators cannot read the inventory" "$(q authenticated $A "SELECT slot_inventory()")"

echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
