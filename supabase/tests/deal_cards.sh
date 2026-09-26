#!/usr/bin/env bash
# Migration 048: Deal Cards and the public track record. Test fixtures only.
# Usage:  PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/deal_cards.sh
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=deals_$$
A=00000000-0000-4000-a000-00000000000a
B=00000000-0000-4000-a000-00000000000b
S=00000000-0000-4000-a000-00000000005f
TOK=tok_0123456789abcdefghijklmnopqrstuvwxyz
FAILS=0
psql -q -c "CREATE DATABASE $DB" postgres
trap 'psql -q -c "DROP DATABASE IF EXISTS $DB" postgres >/dev/null 2>&1' EXIT
psql -q -d "$DB" -f supabase/tests/prelude.sql >/dev/null 2>&1
psql -q -d "$DB" -f supabase/tests/supabase_defaults.sql
psql -q -d "$DB" -c 'CREATE PUBLICATION supabase_realtime;' >/dev/null 2>&1
for f in supabase/migrations/0*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>/tmp/dc_err.txt || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/dc_err.txt; exit 1; }
done
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/fixtures_view_access.sql >/dev/null
psql -q -d "$DB" -c "UPDATE profiles SET email='a@example.invalid' WHERE id='$A'; DELETE FROM email_outbox; DELETE FROM notifications;" >/dev/null
e() { psql -d "$DB" -tA -c "$1"; }
q() { psql -d "$DB" -tA -c "BEGIN; SET LOCAL ROLE $1; SELECT set_config('request.jwt.claim.sub', '$2', true); $3; COMMIT;" 2>&1 | grep -vE "^(BEGIN|SET|COMMIT|$2)$" | head -1; }
expect()  { if [ "$2" = "$3" ]; then echo "  PASS $1"; else echo "  FAIL $1 — got [$2] want [$3]"; FAILS=$((FAILS+1)); fi; }
refused() { case "$2" in *ERROR*|*denied*) echo "  PASS $1";; *) echo "  FAIL $1 — got [$2]"; FAILS=$((FAILS+1));; esac; }
TERMS="{\"deliverables\":[{\"kind\":\"tiktok_video\",\"qty\":2},{\"kind\":\"instagram_story\",\"qty\":3}],\"fee_pence\":150000,\"currency\":\"GBP\",\"usage_organic\":true,\"usage_paid\":false,\"usage_months\":6,\"exclusivity_category\":\"Skincare\",\"exclusivity_days\":30,\"revisions\":1,\"deadline\":\"$(date -d '+30 days' +%F)\",\"payment_days\":14}"

echo "proposing"
refused "anon cannot create a card directly" "$(q anon '' "SELECT deal_card_create('creator-a','Glow','Jo Doe','jo@glow.example','Summer Skin','$TERMS','$TOK')")"
refused "nor can a signed-in user" "$(q authenticated $B "SELECT deal_card_create('creator-a','Glow','Jo Doe','jo@glow.example','Summer Skin','$TERMS','$TOK')")"
CARD=$(e "SET ROLE service_role; SELECT deal_card_create('creator-a','Glow Beauty','Jo Doe','Jo@Glow.example','Summer Skin Launch','$TERMS','$TOK')" | tail -1)
expect "the server can create one" "$(e "SELECT status||'/'||turn||'/'||version FROM deal_cards WHERE id='$CARD'")" "proposed/creator/1"
expect "only the hash of the link is on the card" "$(e "SELECT brand_token_hash <> '$TOK' AND length(brand_token_hash)=64 FROM deal_cards WHERE id='$CARD'")" "t"
expect "the creator is notified"  "$(e "SELECT count(*) FROM notifications WHERE user_id='$A' AND action_page='proposals'")" "1"
expect "staff are notified"       "$(e "SELECT count(*) FROM notifications WHERE user_id='$S' AND action_page='deal-cards'")" "1"
expect "the brand is emailed their private link" "$(e "SELECT vars->>'token' FROM email_outbox WHERE template='deal_brand_update' AND to_email='jo@glow.example'")" "$TOK"
refused "invalid terms are refused" "$(e "SET ROLE service_role; SELECT deal_card_create('creator-a','X','Y','y@x.example','T','{\"deliverables\":[],\"fee_pence\":1}','${TOK}2')" 2>&1)"
refused "a creator who is not approved cannot be proposed to" "$(e "UPDATE profiles SET approval_status='pending' WHERE id='$B'; SET ROLE service_role; SELECT deal_card_create('creator-b','X','Y','y@x.example','T','$TERMS','${TOK}3')" 2>&1)"

echo "who can see it"
expect "the brand sees it with their link" "$(q anon '' "SELECT deal_card_brand_get('$TOK')->>'title'")" "Summer Skin Launch"
expect "a wrong link sees nothing" "$(q anon '' "SELECT deal_card_brand_get('tok_wrong0123456789abcdefghijklmnopqrstuv') IS NULL")" "t"
expect "the creator sees it, without the brand's email" "$(q authenticated $A "SELECT (deal_card_list()->0->>'title')||'/'||coalesce(deal_card_list()->0->>'brand_email','hidden')")" "Summer Skin Launch/hidden"
expect "another creator sees none" "$(q authenticated $B "SELECT jsonb_array_length(deal_card_list())")" "0"
expect "staff see it with the email" "$(q authenticated $S "SELECT deal_card_list()->0->>'brand_email'")" "jo@glow.example"
refused "nobody reads the tables directly" "$(q authenticated $S "SELECT count(*) FROM deal_cards")"
refused "…or the links" "$(q authenticated $S "SELECT count(*) FROM deal_card_links")"
refused "anon cannot list" "$(q anon '' "SELECT deal_card_list()")"

echo "negotiating"
refused "the brand cannot accept on its own proposal" "$(q anon '' "SELECT deal_card_brand_respond('$TOK', 1, 'accept', NULL, NULL)")"
refused "another creator cannot respond" "$(q authenticated $B "SELECT deal_card_respond('$CARD', 1, 'accept', NULL, NULL)")"
refused "a counter must change something" "$(q authenticated $A "SELECT deal_card_respond('$CARD', 1, 'counter', '$TERMS', NULL)")"
COUNTER=$(echo "$TERMS" | sed 's/"fee_pence":150000/"fee_pence":185000/; s/"usage_months":6/"usage_months":3/; s/"revisions":1/"revisions":2/')
expect "the creator counters with changed fields" "$(q authenticated $A "SELECT deal_card_respond('$CARD', 1, 'counter', '$COUNTER', 'Usage for 3 months')->>'turn'")" "brand"
refused "a stale version is refused (someone moved first)" "$(q authenticated $A "SELECT deal_card_respond('$CARD', 1, 'decline', NULL, NULL)")"
expect "the brand is emailed the counter with their link" "$(e "SELECT count(*) FROM email_outbox WHERE template='deal_brand_update' AND vars->>'action'='counter' AND vars->>'token'='$TOK'")" "1"
expect "both versions are kept for comparison" "$(e "SELECT string_agg(action||':'||(terms->>'fee_pence'), ',' ORDER BY created_at) FROM deal_card_events WHERE card_id='$CARD'")" "proposed:150000,countered:185000"

echo "agreeing: the card becomes the campaign"
expect "the brand accepts version 2" "$(q anon '' "SELECT deal_card_brand_respond('$TOK', 2, 'accept', NULL, NULL)->>'status'")" "agreed"
expect "a campaign placement exists, selected, at the agreed fee" "$(e "SELECT cc.state||'/'||cc.fee_pence||'/'||cc.payment_terms FROM deal_cards d JOIN campaign_creators cc ON cc.id=d.campaign_creator_id WHERE d.id='$CARD'")" "selected/185000/Net 14"
expect "…with the agreed usage and exclusivity on the campaign" "$(e "SELECT o.usage_duration||'/'||o.exclusivity_category||'/'||o.visibility FROM deal_cards d JOIN opportunities o ON o.id=d.opportunity_id WHERE d.id='$CARD'")" "3 months/Skincare/private"
expect "the creator hears it's agreed" "$(e "SELECT count(*) FROM notifications WHERE user_id='$A' AND title LIKE '%accepted%'")" "1"
refused "a closed card cannot move again" "$(q anon '' "SELECT deal_card_brand_respond('$TOK', 2, 'withdraw', NULL, NULL)")"
e "SELECT deal_card_activate('$CARD')" >/dev/null
expect "activation happens once" "$(e "SELECT count(*) FROM campaign_creators WHERE creator_id='$A' AND match_rationale LIKE 'Agreed on a Deal Card%'")" "1"

echo "track record"
expect "the kit shows agreed work as active" "$(q anon '' "SELECT (public_track_record('creator-a')->>'active')||'/'||(public_track_record('creator-a')->>'deal_cards')")" "1/1"
e "UPDATE campaign_creators SET state='complete' WHERE creator_id='$A'" >/dev/null
expect "…and as completed once done" "$(q anon '' "SELECT public_track_record('creator-a')->>'completed'")" "1"
expect "unknown creators have no record" "$(q anon '' "SELECT public_track_record('nobody') IS NULL")" "t"
expect "the queue counts proposals waiting on creators" "$(q authenticated $S "SELECT coalesce(staff_queue_counts()->'deal-cards'->>'n','0')")" "0"

echo
[ "$FAILS" -eq 0 ] && echo "ALL PASS" || { echo "$FAILS FAILED"; exit 1; }
