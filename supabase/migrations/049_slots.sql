-- ═══════════════════════════════════════════════════════════════════════════
--  049 — Slots: a creator's future content, forecast and bookable
--         (idempotent — safe to re-run)
--
--  A SLOT is a dated piece of upcoming content with a forecast:
--      "Thu 14 Nov · TikTok · 'What I actually spend in a week' ·
--       forecast 180–260k views · open to a partner · £1,400"
--
--  Lifecycle:  planned ──(a Deal Card on it is agreed)──▶ booked
--              planned/booked ──(link added after the date)──▶ posted
--              posted ──(views 7+ days after going live)──▶ measured
--              planned ──▶ cancelled (only if nobody booked it)
--
--  It connects the other two pieces:
--    · Deal Cards (048): a brand books an open slot from the kit. The card
--      carries slot_id; when it is agreed the slot is booked, and any other
--      open proposals for the same slot are closed ("slot booked").
--    · The track record: forecast vs actual becomes forecast accuracy —
--      how often a creator's measured slots land inside their own range.
--      Figures entered by the creator are labelled as such; Signal can
--      verify them, and the public record says how many were verified.
--
--  Integrity: the forecast cannot be changed once the slot is booked or its
--  date has arrived, so accuracy is always measured against what was said
--  BEFORE the post. Measurement waits until 7 days after going live, so
--  every slot is compared at the same age.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS content_slots (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id      UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  format          TEXT        NOT NULL CHECK (format IN ('tiktok_video', 'instagram_reel', 'instagram_post',
                                                         'instagram_story', 'youtube_video', 'youtube_short')),
  goes_live_on    DATE        NOT NULL,
  concept         TEXT        NOT NULL CHECK (char_length(concept) BETWEEN 3 AND 140),
  forecast_low    INTEGER     NOT NULL CHECK (forecast_low >= 0),
  forecast_high   INTEGER     NOT NULL,
  open_to_partner BOOLEAN     NOT NULL DEFAULT TRUE,
  price_pence     BIGINT      CHECK (price_pence IS NULL OR price_pence BETWEEN 5000 AND 100000000),
  currency        TEXT        NOT NULL DEFAULT 'GBP' CHECK (currency IN ('GBP', 'EUR', 'USD')),
  status          TEXT        NOT NULL DEFAULT 'planned'
                              CHECK (status IN ('planned', 'booked', 'posted', 'measured', 'cancelled')),
  deal_card_id    UUID        REFERENCES deal_cards(id) ON DELETE SET NULL,
  post_url        TEXT        CHECK (post_url IS NULL OR post_url ~ '^https://'),
  actual_views    INTEGER     CHECK (actual_views IS NULL OR actual_views >= 0),
  actual_source   TEXT        CHECK (actual_source IN ('creator', 'signal')),
  measured_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT content_slots_range CHECK (forecast_high >= forecast_low AND forecast_high <= forecast_low * 10 + 1000)
);
CREATE INDEX IF NOT EXISTS content_slots_creator ON content_slots (creator_id, goes_live_on);
CREATE INDEX IF NOT EXISTS content_slots_open ON content_slots (goes_live_on) WHERE status = 'planned' AND open_to_partner;

ALTER TABLE content_slots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON content_slots FROM anon, authenticated, PUBLIC;
GRANT SELECT ON content_slots TO authenticated;
DROP POLICY IF EXISTS "slots: own or staff read" ON content_slots;
CREATE POLICY "slots: own or staff read" ON content_slots FOR SELECT
  USING (creator_id = auth.uid() OR is_agency_staff());

ALTER TABLE deal_cards ADD COLUMN IF NOT EXISTS slot_id UUID REFERENCES content_slots(id) ON DELETE SET NULL;

-- Which platform a format posts to.
CREATE OR REPLACE FUNCTION slot_platform(p_format TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_format LIKE 'tiktok%' THEN 'tiktok' WHEN p_format LIKE 'instagram%' THEN 'instagram' ELSE 'youtube' END
$$;

-- ── Creator: declare, change, cancel, measure ───────────────────────────────
CREATE OR REPLACE FUNCTION slot_save(p_id UUID, p_format TEXT, p_goes_live_on DATE, p_concept TEXT,
                                     p_low INT, p_high INT, p_open BOOLEAN, p_price BIGINT, p_currency TEXT)
RETURNS content_slots LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s content_slots; me profiles;
BEGIN
  SELECT * INTO me FROM profiles WHERE id = auth.uid();
  IF me.id IS NULL OR me.role <> 'creator' OR me.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved creators can plan slots.' USING ERRCODE = '42501';
  END IF;
  IF p_low IS NULL OR p_high IS NULL OR p_low < 0 OR p_high < p_low THEN
    RAISE EXCEPTION 'The forecast is a range: a low and a high number of views.';
  END IF;
  IF p_high > p_low * 10 + 1000 THEN RAISE EXCEPTION 'That range is too wide to mean anything. Narrow it.'; END IF;
  IF COALESCE(p_open, true) AND p_price IS NOT NULL AND p_price NOT BETWEEN 5000 AND 100000000 THEN
    RAISE EXCEPTION 'The price must be between 50 and 1,000,000.';
  END IF;

  IF p_id IS NULL THEN
    IF p_goes_live_on IS NULL OR p_goes_live_on <= current_date THEN
      RAISE EXCEPTION 'A slot is declared before it happens: choose a date from tomorrow.';
    END IF;
    INSERT INTO content_slots (creator_id, format, goes_live_on, concept, forecast_low, forecast_high,
                               open_to_partner, price_pence, currency)
    VALUES (me.id, p_format, p_goes_live_on, trim(p_concept), p_low, p_high, COALESCE(p_open, true),
            CASE WHEN COALESCE(p_open, true) THEN p_price END, COALESCE(p_currency, 'GBP'))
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
         price_pence = CASE WHEN COALESCE(p_open, true) THEN p_price END, currency = COALESCE(p_currency, 'GBP'),
         updated_at = now()
   WHERE id = s.id RETURNING * INTO s;
  RETURN s;
END $$;

CREATE OR REPLACE FUNCTION slot_cancel(p_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s content_slots;
BEGIN
  SELECT * INTO s FROM content_slots WHERE id = p_id AND (creator_id = auth.uid() OR is_agency_staff()) FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'That slot is not yours.' USING ERRCODE = '42501'; END IF;
  IF s.status <> 'planned' THEN RAISE EXCEPTION 'A booked slot can only be cancelled through Signal.'; END IF;
  UPDATE content_slots SET status = 'cancelled', updated_at = now() WHERE id = s.id;
  -- Open proposals for it are closed, and the brands told.
  PERFORM slot_close_proposals(s.id, NULL, 'The creator cancelled this slot.');
END $$;

-- After the date: the link. From 7 days after: the views.
CREATE OR REPLACE FUNCTION slot_measure(p_id UUID, p_url TEXT, p_views INT)
RETURNS content_slots LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s content_slots;
BEGIN
  SELECT * INTO s FROM content_slots WHERE id = p_id AND creator_id = auth.uid() FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'That slot is not yours.' USING ERRCODE = '42501'; END IF;
  IF s.status NOT IN ('planned', 'booked', 'posted') THEN RAISE EXCEPTION 'This slot is already measured or cancelled.'; END IF;
  IF s.goes_live_on > current_date THEN RAISE EXCEPTION 'Add the link once it has gone live.'; END IF;
  IF p_url IS NULL OR p_url !~ '^https://' THEN RAISE EXCEPTION 'Paste the post''s https link.'; END IF;
  IF p_views IS NOT NULL THEN
    IF current_date < s.goes_live_on + 7 THEN
      RAISE EXCEPTION 'Views are compared at 7 days old. Come back on %.', to_char(s.goes_live_on + 7, 'FMDD Mon');
    END IF;
    IF p_views < 0 THEN RAISE EXCEPTION 'Views cannot be negative.'; END IF;
  END IF;
  UPDATE content_slots SET post_url = p_url,
         actual_views = COALESCE(p_views, actual_views),
         actual_source = CASE WHEN p_views IS NOT NULL THEN 'creator' ELSE actual_source END,
         measured_at = CASE WHEN p_views IS NOT NULL THEN now() ELSE measured_at END,
         status = CASE WHEN p_views IS NOT NULL THEN 'measured' ELSE 'posted' END,
         updated_at = now()
   WHERE id = s.id RETURNING * INTO s;
  RETURN s;
END $$;

-- Signal checks the number against the creator's own analytics.
CREATE OR REPLACE FUNCTION slot_verify(p_id UUID, p_views INT)
RETURNS content_slots LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s content_slots;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff verify slots.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO s FROM content_slots WHERE id = p_id FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No such slot.'; END IF;
  IF s.post_url IS NULL THEN RAISE EXCEPTION 'There is no post to verify yet.'; END IF;
  IF current_date < s.goes_live_on + 7 THEN RAISE EXCEPTION 'Verify at 7 days old, from %.', to_char(s.goes_live_on + 7, 'FMDD Mon'); END IF;
  IF p_views IS NULL OR p_views < 0 THEN RAISE EXCEPTION 'Enter the verified views.'; END IF;
  UPDATE content_slots SET actual_views = p_views, actual_source = 'signal', measured_at = now(),
         status = 'measured', updated_at = now()
   WHERE id = s.id RETURNING * INTO s;
  PERFORM signal_notify(s.creator_id, 'success', 'Slot verified by Signal', left(s.concept, 140),
    'Open', 'slots', s.id, 'slot_verified:' || s.id);
  RETURN s;
END $$;

REVOKE ALL ON FUNCTION slot_save(UUID, TEXT, DATE, TEXT, INT, INT, BOOLEAN, BIGINT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION slot_cancel(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION slot_measure(UUID, TEXT, INT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION slot_verify(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION slot_save(UUID, TEXT, DATE, TEXT, INT, INT, BOOLEAN, BIGINT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION slot_cancel(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION slot_measure(UUID, TEXT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION slot_verify(UUID, INT) TO authenticated;

-- ── Connecting to Deal Cards ────────────────────────────────────────────────
-- Close every other open proposal on a slot (it was booked, or cancelled).
CREATE OR REPLACE FUNCTION slot_close_proposals(p_slot UUID, p_except UUID, p_reason TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c deal_cards; first_name TEXT;
BEGIN
  FOR c IN SELECT * FROM deal_cards WHERE slot_id = p_slot AND turn IS NOT NULL AND id IS DISTINCT FROM p_except FOR UPDATE LOOP
    UPDATE deal_cards SET status = 'declined', turn = NULL, updated_at = now(), closed_at = now() WHERE id = c.id;
    INSERT INTO deal_card_events (card_id, version, action, party, note) VALUES (c.id, c.version, 'declined', 'signal', p_reason);
    SELECT split_part(full_name, ' ', 1) INTO first_name FROM profiles WHERE id = c.creator_id;
    PERFORM enqueue_email('deal_brand_update', NULL, c.brand_email,
      jsonb_build_object('contact', split_part(c.brand_contact, ' ', 1), 'creator', first_name, 'title', c.title,
                         'action', 'decline', 'token', (SELECT token FROM deal_card_links WHERE card_id = c.id)),
      'deal_brand:' || c.id || ':slot_closed');
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION slot_close_proposals(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- 048's activation, plus: a card on a slot books the slot.
CREATE OR REPLACE FUNCTION deal_card_activate(p_card UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c deal_cards; t JSONB; opp UUID; cc UUID; labels JSONB;
BEGIN
  SELECT * INTO c FROM deal_cards WHERE id = p_card FOR UPDATE;
  IF c.campaign_creator_id IS NOT NULL THEN RETURN; END IF;   -- once only
  t := c.terms;
  SELECT jsonb_agg(jsonb_build_object('label', replace(initcap(replace(x ->> 'kind', '_', ' ')), 'Ugc', 'UGC'),
                                      'type', x ->> 'kind', 'quantity', (x ->> 'qty')::int))
    INTO labels FROM jsonb_array_elements(t -> 'deliverables') x;

  INSERT INTO opportunities (brand_name, title, description, deadline, status, visibility, stage,
                             compensation_type, currency, pay_min, pay_max, budget_total, deliverables_json,
                             content_deadline, usage_organic, usage_paid_media, usage_duration,
                             exclusivity_category, exclusivity_duration)
  VALUES (c.brand_company, c.title, t ->> 'notes', (t ->> 'deadline')::date, 'published', 'private', 'production',
          'paid', t ->> 'currency', (t ->> 'fee_pence')::numeric / 100, (t ->> 'fee_pence')::numeric / 100,
          (t ->> 'fee_pence')::numeric / 100, labels, (t ->> 'deadline')::date,
          (t ->> 'usage_organic')::boolean, (t ->> 'usage_paid')::boolean,
          CASE WHEN (t ->> 'usage_months')::int > 0 THEN (t ->> 'usage_months') || ' months' END,
          t ->> 'exclusivity_category',
          CASE WHEN (t ->> 'exclusivity_days')::int > 0 THEN (t ->> 'exclusivity_days') || ' days' END)
  RETURNING id INTO opp;

  INSERT INTO campaign_creators (opportunity_id, creator_id, state, selected_at, fee_pence, currency,
                                 deliverables_json, content_deadline, payment_terms, match_rationale)
  VALUES (opp, c.creator_id, 'selected', now(), (t ->> 'fee_pence')::bigint, t ->> 'currency',
          labels, (t ->> 'deadline')::date, 'Net ' || (t ->> 'payment_days'),
          'Agreed on a Deal Card (version ' || c.version || ')')
  RETURNING id INTO cc;

  UPDATE deal_cards SET opportunity_id = opp, campaign_creator_id = cc WHERE id = c.id;

  IF c.slot_id IS NOT NULL THEN
    UPDATE content_slots SET status = 'booked', deal_card_id = c.id, updated_at = now()
     WHERE id = c.slot_id AND status = 'planned';
    PERFORM slot_close_proposals(c.slot_id, c.id, 'This slot has been booked by another brand.');
  END IF;
END $$;
REVOKE ALL ON FUNCTION deal_card_activate(UUID) FROM PUBLIC, anon, authenticated;

-- 048's create, plus an optional slot. The old 7-argument version is
-- replaced, not overloaded, so there is one way in.
DROP FUNCTION IF EXISTS deal_card_create(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT);
CREATE OR REPLACE FUNCTION deal_card_create(p_username TEXT, p_company TEXT, p_contact TEXT, p_email TEXT,
                                            p_title TEXT, p_terms JSONB, p_token TEXT, p_slot UUID DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE cr profiles; clean JSONB; cid UUID; open_n INT; sl content_slots;
BEGIN
  SELECT * INTO cr FROM profiles WHERE lower(username) = lower(trim(p_username)) AND role = 'creator' AND approval_status = 'approved';
  IF cr.id IS NULL THEN RAISE EXCEPTION 'That creator is not taking proposals through Signal.'; END IF;
  IF p_token !~ '^[A-Za-z0-9_-]{32,128}$' THEN RAISE EXCEPTION 'Bad token.'; END IF;
  clean := deal_terms_clean(p_terms);
  IF (clean ->> 'deadline')::date < current_date THEN RAISE EXCEPTION 'The deadline has already passed.'; END IF;
  IF p_slot IS NOT NULL THEN
    SELECT * INTO sl FROM content_slots WHERE id = p_slot AND creator_id = cr.id;
    IF sl.id IS NULL OR sl.status <> 'planned' OR NOT sl.open_to_partner OR sl.goes_live_on <= current_date THEN
      RAISE EXCEPTION 'That slot is no longer open.';
    END IF;
  END IF;
  SELECT count(*) INTO open_n FROM deal_cards WHERE creator_id = cr.id AND lower(brand_email) = lower(trim(p_email)) AND turn IS NOT NULL;
  IF open_n >= 3 THEN RAISE EXCEPTION 'You already have open proposals with this creator. Use their links to continue.'; END IF;

  INSERT INTO deal_cards (creator_id, brand_company, brand_contact, brand_email, title, terms, turn, brand_token_hash, slot_id)
  VALUES (cr.id, left(trim(p_company), 160), left(trim(p_contact), 120), lower(trim(p_email)), left(trim(p_title), 160),
          clean, 'creator', encode(digest(p_token, 'sha256'), 'hex'), p_slot)
  RETURNING id INTO cid;
  INSERT INTO deal_card_events (card_id, version, action, party, terms) VALUES (cid, 1, 'proposed', 'brand', clean);
  INSERT INTO deal_card_links (card_id, token) VALUES (cid, p_token);

  PERFORM enqueue_email('deal_brand_update', NULL, lower(trim(p_email)),
    jsonb_build_object('contact', split_part(trim(p_contact), ' ', 1), 'creator', split_part(cr.full_name, ' ', 1),
                       'title', left(trim(p_title), 160), 'action', 'sent', 'token', p_token),
    'deal_brand:' || cid || ':sent');
  PERFORM signal_notify(cr.id, 'deal',
    CASE WHEN p_slot IS NULL THEN 'New proposal from ' ELSE 'Slot booking request from ' END || left(trim(p_company), 80),
    left(trim(p_title), 140), 'Open', 'proposals', cid, 'deal:' || cid || ':proposed');
  PERFORM enqueue_email('deal_creator_update', cr.id, cr.email,
    jsonb_build_object('name', split_part(cr.full_name, ' ', 1), 'company', left(trim(p_company), 160), 'title', left(trim(p_title), 160), 'action', 'propose'),
    'deal_creator:' || cid || ':propose');
  PERFORM signal_notify_staff('deal', 'New proposal: ' || left(trim(p_company), 60) || ' × ' || split_part(cr.full_name, ' ', 1),
    left(trim(p_title), 140), 'Open', 'deal-cards', cid, 'deal_staff:' || cid || ':proposed');
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION deal_card_create(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION deal_card_create(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, UUID) TO service_role;

-- The card JSON now says which slot it is for.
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
                                       'forecast_low', s.forecast_low, 'forecast_high', s.forecast_high, 'status', s.status)
               FROM content_slots s WHERE s.id = c.slot_id),
    'created_at', c.created_at, 'updated_at', c.updated_at, 'closed_at', c.closed_at,
    'events', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'version', e.version, 'action', e.action, 'party', e.party, 'terms', e.terms, 'note', e.note, 'at', e.created_at,
        'by', CASE WHEN p_staff THEN (SELECT full_name FROM profiles WHERE id = e.actor_id) END)
        ORDER BY e.created_at) FROM deal_card_events e WHERE e.card_id = c.id), '[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION deal_card_json(deal_cards, BOOLEAN) FROM PUBLIC, anon, authenticated;

-- ── Public: open slots and forecast accuracy ────────────────────────────────
CREATE OR REPLACE FUNCTION public_open_slots(p_username TEXT)
RETURNS JSONB LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', s.id, 'format', s.format, 'platform', slot_platform(s.format), 'goes_live_on', s.goes_live_on,
           'concept', s.concept, 'forecast_low', s.forecast_low, 'forecast_high', s.forecast_high,
           'price_pence', s.price_pence, 'currency', s.currency) ORDER BY s.goes_live_on), '[]'::jsonb)
    FROM content_slots s JOIN profiles p ON p.id = s.creator_id
   WHERE lower(p.username) = lower(trim(p_username)) AND p.role = 'creator' AND p.approval_status = 'approved'
     AND s.status = 'planned' AND s.open_to_partner AND s.goes_live_on > current_date
     AND s.goes_live_on <= current_date + 120;
$$;
REVOKE ALL ON FUNCTION public_open_slots(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_open_slots(TEXT) TO anon, authenticated;

-- 048's track record, plus forecast accuracy from measured slots.
CREATE OR REPLACE FUNCTION public_track_record(p_username TEXT)
RETURNS JSONB LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  WITH cr AS (
    SELECT id, created_at FROM profiles
     WHERE lower(username) = lower(trim(p_username)) AND role = 'creator' AND approval_status = 'approved'
  ), work AS (
    SELECT cc.state, o.brand_name
      FROM campaign_creators cc JOIN opportunities o ON o.id = cc.opportunity_id
     WHERE cc.creator_id = (SELECT id FROM cr)
       AND cc.state IN ('selected', 'in_production', 'delivered', 'live', 'complete')
  ), m AS (
    SELECT actual_views, forecast_low, forecast_high, actual_source FROM content_slots
     WHERE creator_id = (SELECT id FROM cr) AND status = 'measured' AND actual_views IS NOT NULL
  )
  SELECT CASE WHEN (SELECT id FROM cr) IS NULL THEN NULL ELSE jsonb_build_object(
    'completed',   (SELECT count(*) FROM work WHERE state IN ('delivered', 'live', 'complete')),
    'active',      (SELECT count(*) FROM work WHERE state IN ('selected', 'in_production')),
    'brands',      (SELECT count(DISTINCT lower(brand_name)) FROM work),
    'rehired',     (SELECT count(*) FROM (SELECT lower(brand_name) FROM work GROUP BY 1 HAVING count(*) > 1) r),
    'deal_cards',  (SELECT count(*) FROM deal_cards WHERE creator_id = (SELECT id FROM cr) AND status = 'agreed'),
    'member_since', (SELECT extract(year FROM created_at)::int FROM cr),
    'forecasts', jsonb_build_object(
      'measured', (SELECT count(*) FROM m),
      'in_range', (SELECT count(*) FROM m WHERE actual_views BETWEEN forecast_low AND forecast_high),
      'above',    (SELECT count(*) FROM m WHERE actual_views > forecast_high),
      'below',    (SELECT count(*) FROM m WHERE actual_views < forecast_low),
      'verified', (SELECT count(*) FROM m WHERE actual_source = 'signal'))
  ) END;
$$;
REVOKE ALL ON FUNCTION public_track_record(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_track_record(TEXT) TO anon, authenticated;

-- ── Signal: the roster's inventory ──────────────────────────────────────────
-- Every slot in the window, with its creator. Staff read content_slots
-- directly too (policy above); this adds names and any proposal on it.
CREATE OR REPLACE FUNCTION slot_inventory(p_days INT DEFAULT 56)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff.' USING ERRCODE = '42501'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(to_jsonb(s) || jsonb_build_object(
            'creator_name', p.full_name, 'username', p.username,
            'proposals', (SELECT count(*) FROM deal_cards d WHERE d.slot_id = s.id AND d.turn IS NOT NULL))
          ORDER BY s.goes_live_on)
     FROM content_slots s JOIN profiles p ON p.id = s.creator_id
    WHERE s.status <> 'cancelled'
      AND (s.goes_live_on BETWEEN current_date - 30 AND current_date + LEAST(GREATEST(p_days, 7), 180)
           OR s.status = 'posted')), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION slot_inventory(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION slot_inventory(INT) TO authenticated;
