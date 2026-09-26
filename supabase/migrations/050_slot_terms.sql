-- ═══════════════════════════════════════════════════════════════════════════
--  050 — Slots describe the opportunity; the Deal Card sets the price
--         (idempotent — safe to re-run)
--
--  049 let a creator publish a price on each open slot. Early on that turns
--  creators into a price list ("Thursday TikTok — £1,400") and anchors every
--  negotiation before usage, exclusivity, paid media or production have been
--  discussed. So:
--
--    · public:  date, platform/format, concept, CATEGORY, forecast range,
--               partner availability, and COMMERCIAL FORMAT (what kind of
--               partnership fits: dedicated, integrated, product placement,
--               or open to discuss)
--    · private: an optional indicative "from" rate, for the creator and
--               Signal only — never on the kit, never pre-filled for a brand
--    · the actual commercial terms are agreed on the Deal Card.
--
--  Bookable public pricing can return later as a deliberate experiment.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE content_slots ADD COLUMN IF NOT EXISTS category TEXT
  CHECK (category IS NULL OR char_length(category) BETWEEN 2 AND 40);
ALTER TABLE content_slots ADD COLUMN IF NOT EXISTS commercial_format TEXT NOT NULL DEFAULT 'open'
  CHECK (commercial_format IN ('dedicated', 'integrated', 'product_placement', 'open'));
COMMENT ON COLUMN content_slots.price_pence IS
  'Indicative "from" rate. PRIVATE to the creator and Signal staff: never returned to brands. Terms are agreed on the Deal Card.';

-- One way in: the 049 signature is replaced, not overloaded.
DROP FUNCTION IF EXISTS slot_save(UUID, TEXT, DATE, TEXT, INT, INT, BOOLEAN, BIGINT, TEXT);
CREATE OR REPLACE FUNCTION slot_save(p_id UUID, p_format TEXT, p_goes_live_on DATE, p_concept TEXT,
                                     p_low INT, p_high INT, p_open BOOLEAN, p_price BIGINT, p_currency TEXT,
                                     p_category TEXT DEFAULT NULL, p_commercial TEXT DEFAULT 'open')
RETURNS content_slots LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s content_slots; me profiles; cat TEXT := NULLIF(left(trim(COALESCE(p_category, '')), 40), '');
BEGIN
  SELECT * INTO me FROM profiles WHERE id = auth.uid();
  IF me.id IS NULL OR me.role <> 'creator' OR me.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved creators can plan slots.' USING ERRCODE = '42501';
  END IF;
  IF p_low IS NULL OR p_high IS NULL OR p_low < 0 OR p_high < p_low THEN
    RAISE EXCEPTION 'The forecast is a range: a low and a high number of views.';
  END IF;
  IF p_high > p_low * 10 + 1000 THEN RAISE EXCEPTION 'That range is too wide to mean anything. Narrow it.'; END IF;
  IF p_price IS NOT NULL AND p_price NOT BETWEEN 5000 AND 100000000 THEN
    RAISE EXCEPTION 'The indicative rate must be between 50 and 1,000,000.';
  END IF;
  IF COALESCE(p_commercial, 'open') NOT IN ('dedicated', 'integrated', 'product_placement', 'open') THEN
    RAISE EXCEPTION 'Unknown commercial format.';
  END IF;

  IF p_id IS NULL THEN
    IF p_goes_live_on IS NULL OR p_goes_live_on <= current_date THEN
      RAISE EXCEPTION 'A slot is declared before it happens: choose a date from tomorrow.';
    END IF;
    INSERT INTO content_slots (creator_id, format, goes_live_on, concept, forecast_low, forecast_high,
                               open_to_partner, price_pence, currency, category, commercial_format)
    VALUES (me.id, p_format, p_goes_live_on, trim(p_concept), p_low, p_high, COALESCE(p_open, true),
            p_price, COALESCE(p_currency, 'GBP'), cat, COALESCE(p_commercial, 'open'))
    RETURNING * INTO s;
    RETURN s;
  END IF;

  SELECT * INTO s FROM content_slots WHERE id = p_id AND creator_id = me.id FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'That slot is not yours.' USING ERRCODE = '42501'; END IF;
  IF s.status <> 'planned' THEN RAISE EXCEPTION 'A booked or posted slot can no longer be changed.'; END IF;
  IF s.goes_live_on <= current_date THEN RAISE EXCEPTION 'This slot''s date has arrived; its forecast is locked.'; END IF;
  IF p_goes_live_on IS NULL OR p_goes_live_on <= current_date THEN RAISE EXCEPTION 'Choose a date from tomorrow.'; END IF;
  UPDATE content_slots SET format = p_format, goes_live_on = p_goes_live_on, concept = trim(p_concept),
         forecast_low = p_low, forecast_high = p_high, open_to_partner = COALESCE(p_open, true),
         price_pence = p_price, currency = COALESCE(p_currency, 'GBP'), category = cat,
         commercial_format = COALESCE(p_commercial, 'open'), updated_at = now()
   WHERE id = s.id RETURNING * INTO s;
  RETURN s;
END $$;
REVOKE ALL ON FUNCTION slot_save(UUID, TEXT, DATE, TEXT, INT, INT, BOOLEAN, BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION slot_save(UUID, TEXT, DATE, TEXT, INT, INT, BOOLEAN, BIGINT, TEXT, TEXT, TEXT) TO authenticated;

-- Brands see what the slot IS, never what the creator privately charges.
CREATE OR REPLACE FUNCTION public_open_slots(p_username TEXT)
RETURNS JSONB LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', s.id, 'format', s.format, 'platform', slot_platform(s.format), 'goes_live_on', s.goes_live_on,
           'concept', s.concept, 'category', s.category, 'commercial_format', s.commercial_format,
           'forecast_low', s.forecast_low, 'forecast_high', s.forecast_high) ORDER BY s.goes_live_on), '[]'::jsonb)
    FROM content_slots s JOIN profiles p ON p.id = s.creator_id
   WHERE lower(p.username) = lower(trim(p_username)) AND p.role = 'creator' AND p.approval_status = 'approved'
     AND s.status = 'planned' AND s.open_to_partner AND s.goes_live_on > current_date
     AND s.goes_live_on <= current_date + 120;
$$;
REVOKE ALL ON FUNCTION public_open_slots(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_open_slots(TEXT) TO anon, authenticated;

-- The card shows the slot's description too (still no rate).
CREATE OR REPLACE FUNCTION deal_card_json(c deal_cards, p_staff BOOLEAN)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'title', c.title, 'status', c.status, 'turn', c.turn, 'version', c.version,
    'terms', c.terms, 'brand_company', c.brand_company, 'brand_contact', c.brand_contact,
    'brand_email', CASE WHEN p_staff THEN c.brand_email END,
    'creator', (SELECT jsonb_build_object('name', p.full_name, 'username', p.username, 'avatar_url', p.avatar_url)
                  FROM profiles p WHERE p.id = c.creator_id),
    'creator_id', CASE WHEN p_staff THEN c.creator_id END,
    'campaign_creator_id', c.campaign_creator_id,
    'slot', (SELECT jsonb_build_object('id', s.id, 'format', s.format, 'goes_live_on', s.goes_live_on, 'concept', s.concept,
                                       'category', s.category, 'commercial_format', s.commercial_format,
                                       'forecast_low', s.forecast_low, 'forecast_high', s.forecast_high, 'status', s.status,
                                       -- The indicative rate helps Signal steer a negotiation; the brand never sees it.
                                       'indicative_pence', CASE WHEN p_staff THEN s.price_pence END)
               FROM content_slots s WHERE s.id = c.slot_id),
    'created_at', c.created_at, 'updated_at', c.updated_at, 'closed_at', c.closed_at,
    'events', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'version', e.version, 'action', e.action, 'party', e.party, 'terms', e.terms, 'note', e.note, 'at', e.created_at,
        'by', CASE WHEN p_staff THEN (SELECT full_name FROM profiles WHERE id = e.actor_id) END)
        ORDER BY e.created_at) FROM deal_card_events e WHERE e.card_id = c.id), '[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION deal_card_json(deal_cards, BOOLEAN) FROM PUBLIC, anon, authenticated;
