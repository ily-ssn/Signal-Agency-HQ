-- ═══════════════════════════════════════════════════════════════════════════
--  048 — Deal Cards and the creator track record (idempotent — safe to re-run)
--
--  A DEAL CARD is one partnership as one object. A brand opens it from a
--  creator's kit with structured terms (deliverables, fee, usage, exclusivity,
--  revisions, deadline, payment days). The two sides accept, counter or
--  decline — a counter changes fields, not prose, so every version can be
--  compared with the last. When both agree, the SAME card becomes the
--  campaign placement (opportunity + campaign_creators), so contracting,
--  content, payment and the Airtable sync all continue from it.
--
--  Agreeing on a card is agreement in principle. It does not create a legal
--  contract: the placement starts with agreement_state 'not_sent', and
--  Signal's existing agreement step follows as it does for every campaign.
--
--  Brands have no accounts. They act through a private link: a random token
--  shown to them once (in their email), stored here only as a SHA-256 hash.
--  Creators act on their own cards; Signal staff can act on any card on the
--  creator's side (recorded as 'signal').
--
--  THE TRACK RECORD (public_track_record) is what completed cards and
--  campaigns add to a creator's public kit: counts only, no brand names or
--  fees — the first page of the creator's "passport".
-- ═══════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS deal_cards (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id          UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  brand_company       TEXT        NOT NULL CHECK (char_length(brand_company) BETWEEN 1 AND 160),
  brand_contact       TEXT        NOT NULL CHECK (char_length(brand_contact) BETWEEN 1 AND 120),
  brand_email         TEXT        NOT NULL CHECK (brand_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  title               TEXT        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  status              TEXT        NOT NULL DEFAULT 'proposed'
                                  CHECK (status IN ('proposed', 'countered', 'agreed', 'declined', 'withdrawn')),
  -- Whose move it is. NULL once the card is closed.
  turn                TEXT        CHECK (turn IN ('creator', 'brand')),
  version             INTEGER     NOT NULL DEFAULT 1,
  terms               JSONB       NOT NULL,
  brand_token_hash    TEXT        NOT NULL UNIQUE,
  opportunity_id      UUID        REFERENCES opportunities(id) ON DELETE SET NULL,
  campaign_creator_id UUID        REFERENCES campaign_creators(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at           TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS deal_cards_creator ON deal_cards (creator_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS deal_cards_open ON deal_cards (turn) WHERE turn IS NOT NULL;

CREATE TABLE IF NOT EXISTS deal_card_events (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id    UUID        NOT NULL REFERENCES deal_cards(id) ON DELETE CASCADE,
  version    INTEGER     NOT NULL,
  action     TEXT        NOT NULL CHECK (action IN ('proposed', 'countered', 'accepted', 'declined', 'withdrawn')),
  party      TEXT        NOT NULL CHECK (party IN ('brand', 'creator', 'signal')),
  actor_id   UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  terms      JSONB,
  note       TEXT        CHECK (note IS NULL OR char_length(note) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS deal_card_events_card ON deal_card_events (card_id, created_at);

-- The brand's private link, kept only so emails about the card can carry it
-- (the brand has no account to log into). No grants at all: only the
-- email-building functions below read it, and lookups use the hash.
CREATE TABLE IF NOT EXISTS deal_card_links (
  card_id UUID PRIMARY KEY REFERENCES deal_cards(id) ON DELETE CASCADE,
  token   TEXT NOT NULL
);
ALTER TABLE deal_card_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON deal_card_links FROM anon, authenticated, PUBLIC;

-- Nobody reads or writes these tables directly: every path is a function
-- below, so the brand's email and token hash can never be selected.
ALTER TABLE deal_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE deal_card_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON deal_cards, deal_card_events FROM anon, authenticated, PUBLIC;

-- ── Terms: one validated shape ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION deal_terms_clean(p JSONB)
RETURNS JSONB LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE
  kinds CONSTANT TEXT[] := ARRAY['tiktok_video', 'instagram_reel', 'instagram_post', 'instagram_story',
                                 'youtube_video', 'youtube_short', 'ugc_video', 'event_appearance'];
  d JSONB; items JSONB := '[]'::jsonb; seen TEXT[] := '{}';
  fee BIGINT; months INT; excl_days INT; revs INT; pay_days INT; dl DATE;
  cat TEXT; notes TEXT; ccy TEXT;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'Terms are missing.'; END IF;
  IF jsonb_typeof(p -> 'deliverables') <> 'array' OR jsonb_array_length(p -> 'deliverables') = 0 THEN
    RAISE EXCEPTION 'Add at least one deliverable.';
  END IF;
  FOR d IN SELECT * FROM jsonb_array_elements(p -> 'deliverables') LOOP
    IF NOT (d ->> 'kind' = ANY (kinds)) THEN RAISE EXCEPTION 'Unknown deliverable: %', d ->> 'kind'; END IF;
    IF (d ->> 'kind') = ANY (seen) THEN RAISE EXCEPTION 'Each deliverable type once, with a quantity.'; END IF;
    IF (d ->> 'qty') !~ '^\d+$' OR (d ->> 'qty')::int NOT BETWEEN 1 AND 20 THEN
      RAISE EXCEPTION 'Deliverable quantities are between 1 and 20.';
    END IF;
    seen := seen || (d ->> 'kind');
    items := items || jsonb_build_object('kind', d ->> 'kind', 'qty', (d ->> 'qty')::int);
  END LOOP;
  IF jsonb_array_length(items) > 8 THEN RAISE EXCEPTION 'Too many deliverable lines.'; END IF;

  IF (p ->> 'fee_pence') !~ '^\d+$' THEN RAISE EXCEPTION 'The fee must be a whole amount.'; END IF;
  fee := (p ->> 'fee_pence')::bigint;
  IF fee < 5000 OR fee > 100000000 THEN RAISE EXCEPTION 'The fee must be between 50 and 1,000,000.'; END IF;
  ccy := COALESCE(p ->> 'currency', 'GBP');
  IF ccy NOT IN ('GBP', 'EUR', 'USD') THEN RAISE EXCEPTION 'Currency must be GBP, EUR or USD.'; END IF;

  months := COALESCE(NULLIF(p ->> 'usage_months', ''), '0')::int;
  IF months NOT BETWEEN 0 AND 60 THEN RAISE EXCEPTION 'Usage is between 0 and 60 months.'; END IF;
  excl_days := COALESCE(NULLIF(p ->> 'exclusivity_days', ''), '0')::int;
  IF excl_days NOT BETWEEN 0 AND 365 THEN RAISE EXCEPTION 'Exclusivity is between 0 and 365 days.'; END IF;
  cat := NULLIF(left(trim(COALESCE(p ->> 'exclusivity_category', '')), 60), '');
  IF excl_days > 0 AND cat IS NULL THEN RAISE EXCEPTION 'Name the category the exclusivity covers.'; END IF;
  revs := COALESCE(NULLIF(p ->> 'revisions', ''), '1')::int;
  IF revs NOT BETWEEN 0 AND 5 THEN RAISE EXCEPTION 'Revision rounds are between 0 and 5.'; END IF;
  pay_days := COALESCE(NULLIF(p ->> 'payment_days', ''), '30')::int;
  IF pay_days NOT BETWEEN 0 AND 120 THEN RAISE EXCEPTION 'Payment terms are between 0 and 120 days.'; END IF;
  BEGIN dl := (p ->> 'deadline')::date; EXCEPTION WHEN others THEN RAISE EXCEPTION 'Choose a deadline.'; END;
  IF dl IS NULL THEN RAISE EXCEPTION 'Choose a deadline.'; END IF;
  notes := NULLIF(left(trim(COALESCE(p ->> 'notes', '')), 2000), '');

  RETURN jsonb_build_object(
    'deliverables', items, 'fee_pence', fee, 'currency', ccy,
    'usage_organic', COALESCE((p ->> 'usage_organic')::boolean, true),
    'usage_paid', COALESCE((p ->> 'usage_paid')::boolean, false),
    'usage_months', months,
    'exclusivity_category', CASE WHEN excl_days > 0 THEN cat END,
    'exclusivity_days', excl_days,
    'revisions', revs, 'deadline', dl::text, 'payment_days', pay_days, 'notes', notes);
END $$;

-- ── What each side may see ──────────────────────────────────────────────────
-- Brand view: the card and its history, never actor ids or the token hash.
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
    'created_at', c.created_at, 'updated_at', c.updated_at, 'closed_at', c.closed_at,
    'events', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'version', e.version, 'action', e.action, 'party', e.party, 'terms', e.terms, 'note', e.note, 'at', e.created_at,
        'by', CASE WHEN p_staff THEN (SELECT full_name FROM profiles WHERE id = e.actor_id) END)
        ORDER BY e.created_at) FROM deal_card_events e WHERE e.card_id = c.id), '[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION deal_card_json(deal_cards, BOOLEAN) FROM PUBLIC, anon, authenticated;

-- ── When both sides agree: the card becomes the campaign ────────────────────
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
END $$;
REVOKE ALL ON FUNCTION deal_card_activate(UUID) FROM PUBLIC, anon, authenticated;

-- One place that moves a card, records the event and tells the right people.
CREATE OR REPLACE FUNCTION deal_card_apply(c deal_cards, p_version INT, p_action TEXT, p_terms JSONB, p_note TEXT,
                                           p_party TEXT, p_actor UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE side TEXT := CASE WHEN p_party = 'brand' THEN 'brand' ELSE 'creator' END;
        clean JSONB; nv INT; first_name TEXT;
BEGIN
  IF c.turn IS NULL THEN RAISE EXCEPTION 'This proposal is already closed.'; END IF;
  -- Someone else moved first: answer against the latest version, not a stale one.
  IF p_version IS DISTINCT FROM c.version THEN
    RAISE EXCEPTION 'This proposal changed while you were looking. Reload to see the latest version.' USING ERRCODE = '40001';
  END IF;
  IF p_action IN ('accept', 'counter') AND c.turn <> side THEN
    RAISE EXCEPTION 'It is the other side''s turn to respond.';
  END IF;
  IF p_action = 'withdraw' AND side <> 'brand' THEN RAISE EXCEPTION 'Only the brand can withdraw a proposal.'; END IF;
  p_note := NULLIF(left(trim(COALESCE(p_note, '')), 1000), '');
  SELECT split_part(full_name, ' ', 1) INTO first_name FROM profiles WHERE id = c.creator_id;

  IF p_action = 'counter' THEN
    clean := deal_terms_clean(p_terms);
    IF clean = c.terms THEN RAISE EXCEPTION 'Change at least one term to counter, or accept as it is.'; END IF;
    nv := c.version + 1;
    UPDATE deal_cards SET terms = clean, version = nv, status = 'countered',
           turn = CASE WHEN side = 'brand' THEN 'creator' ELSE 'brand' END, updated_at = now() WHERE id = c.id;
    INSERT INTO deal_card_events (card_id, version, action, party, actor_id, terms, note)
      VALUES (c.id, nv, 'countered', p_party, p_actor, clean, p_note);
  ELSIF p_action = 'accept' THEN
    UPDATE deal_cards SET status = 'agreed', turn = NULL, updated_at = now(), closed_at = now() WHERE id = c.id;
    INSERT INTO deal_card_events (card_id, version, action, party, actor_id, note) VALUES (c.id, c.version, 'accepted', p_party, p_actor, p_note);
    PERFORM deal_card_activate(c.id);
  ELSIF p_action IN ('decline', 'withdraw') THEN
    UPDATE deal_cards SET status = CASE WHEN p_action = 'withdraw' THEN 'withdrawn' ELSE 'declined' END,
           turn = NULL, updated_at = now(), closed_at = now() WHERE id = c.id;
    INSERT INTO deal_card_events (card_id, version, action, party, actor_id, note)
      VALUES (c.id, c.version, CASE WHEN p_action = 'withdraw' THEN 'withdrawn' ELSE 'declined' END, p_party, p_actor, p_note);
  ELSE
    RAISE EXCEPTION 'Unknown response.';
  END IF;

  -- Tell the other side. Keys carry the version so each move notifies once.
  IF side = 'brand' THEN
    PERFORM signal_notify(c.creator_id, 'deal',
      CASE p_action WHEN 'counter' THEN c.brand_company || ' sent a counter-proposal'
                    WHEN 'accept' THEN c.brand_company || ' accepted — it''s agreed'
                    ELSE c.brand_company || ' closed their proposal' END,
      c.title, 'Open', 'proposals', c.id, 'deal:' || c.id || ':' || p_action || ':' || c.version);
    PERFORM enqueue_email('deal_creator_update', c.creator_id, (SELECT email FROM profiles WHERE id = c.creator_id),
      jsonb_build_object('name', first_name, 'company', c.brand_company, 'title', c.title, 'action', p_action),
      'deal_creator:' || c.id || ':' || p_action || ':' || c.version);
  ELSE
    PERFORM enqueue_email('deal_brand_update', NULL, c.brand_email,
      jsonb_build_object('contact', split_part(c.brand_contact, ' ', 1), 'creator', first_name, 'title', c.title,
                         'action', p_action, 'token', (SELECT token FROM deal_card_links WHERE card_id = c.id)),
      'deal_brand:' || c.id || ':' || p_action || ':' || c.version);
  END IF;
  PERFORM signal_notify_staff('deal',
    CASE p_action WHEN 'accept' THEN 'Deal agreed: ' || c.brand_company || ' × ' || first_name
                  WHEN 'counter' THEN 'Counter on ' || c.brand_company || ' × ' || first_name
                  ELSE 'Deal closed: ' || c.brand_company || ' × ' || first_name END,
    c.title, 'Open', 'deal-cards', c.id, 'deal_staff:' || c.id || ':' || p_action || ':' || c.version);

  SELECT * INTO c FROM deal_cards WHERE id = c.id;
  RETURN deal_card_json(c, false);
END $$;
REVOKE ALL ON FUNCTION deal_card_apply(deal_cards, INT, TEXT, JSONB, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- ── Brand side: created by the server, then used through the private link ──
-- Server only (service role): it rate-limits, checks the honeypot and mints
-- the token, then emails the link. The token itself is never stored.
CREATE OR REPLACE FUNCTION deal_card_create(p_username TEXT, p_company TEXT, p_contact TEXT, p_email TEXT,
                                            p_title TEXT, p_terms JSONB, p_token TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE cr profiles; clean JSONB; cid UUID; open_n INT;
BEGIN
  SELECT * INTO cr FROM profiles WHERE lower(username) = lower(trim(p_username)) AND role = 'creator' AND approval_status = 'approved';
  IF cr.id IS NULL THEN RAISE EXCEPTION 'That creator is not taking proposals through Signal.'; END IF;
  IF p_token !~ '^[A-Za-z0-9_-]{32,128}$' THEN RAISE EXCEPTION 'Bad token.'; END IF;
  clean := deal_terms_clean(p_terms);
  IF (clean ->> 'deadline')::date < current_date THEN RAISE EXCEPTION 'The deadline has already passed.'; END IF;
  SELECT count(*) INTO open_n FROM deal_cards WHERE creator_id = cr.id AND lower(brand_email) = lower(trim(p_email)) AND turn IS NOT NULL;
  IF open_n >= 3 THEN RAISE EXCEPTION 'You already have open proposals with this creator. Use their links to continue.'; END IF;

  INSERT INTO deal_cards (creator_id, brand_company, brand_contact, brand_email, title, terms, turn, brand_token_hash)
  VALUES (cr.id, left(trim(p_company), 160), left(trim(p_contact), 120), lower(trim(p_email)), left(trim(p_title), 160),
          clean, 'creator', encode(digest(p_token, 'sha256'), 'hex'))
  RETURNING id INTO cid;
  INSERT INTO deal_card_events (card_id, version, action, party, terms) VALUES (cid, 1, 'proposed', 'brand', clean);
  INSERT INTO deal_card_links (card_id, token) VALUES (cid, p_token);

  -- The brand's copy, with their private link: the only way back in.
  PERFORM enqueue_email('deal_brand_update', NULL, lower(trim(p_email)),
    jsonb_build_object('contact', split_part(trim(p_contact), ' ', 1), 'creator', split_part(cr.full_name, ' ', 1),
                       'title', left(trim(p_title), 160), 'action', 'sent', 'token', p_token),
    'deal_brand:' || cid || ':sent');

  PERFORM signal_notify(cr.id, 'deal', 'New proposal from ' || left(trim(p_company), 80), left(trim(p_title), 140),
    'Open', 'proposals', cid, 'deal:' || cid || ':proposed');
  PERFORM enqueue_email('deal_creator_update', cr.id, cr.email,
    jsonb_build_object('name', split_part(cr.full_name, ' ', 1), 'company', left(trim(p_company), 160), 'title', left(trim(p_title), 160), 'action', 'propose'),
    'deal_creator:' || cid || ':propose');
  PERFORM signal_notify_staff('deal', 'New proposal: ' || left(trim(p_company), 60) || ' × ' || split_part(cr.full_name, ' ', 1),
    left(trim(p_title), 140), 'Open', 'deal-cards', cid, 'deal_staff:' || cid || ':proposed');
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION deal_card_create(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION deal_card_create(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO service_role;

-- The link is the credential: 32+ random characters, compared by hash.
CREATE OR REPLACE FUNCTION deal_card_brand_get(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
DECLARE c deal_cards;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,128}$' THEN RETURN NULL; END IF;
  SELECT * INTO c FROM deal_cards WHERE brand_token_hash = encode(digest(p_token, 'sha256'), 'hex');
  IF c.id IS NULL THEN RETURN NULL; END IF;
  RETURN deal_card_json(c, false);
END $$;

CREATE OR REPLACE FUNCTION deal_card_brand_respond(p_token TEXT, p_version INT, p_action TEXT, p_terms JSONB, p_note TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c deal_cards;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,128}$' THEN RAISE EXCEPTION 'That link is not valid.'; END IF;
  SELECT * INTO c FROM deal_cards WHERE brand_token_hash = encode(digest(p_token, 'sha256'), 'hex') FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'That link is not valid.'; END IF;
  RETURN deal_card_apply(c, p_version, p_action, p_terms, p_note, 'brand', NULL);
END $$;
REVOKE ALL ON FUNCTION deal_card_brand_get(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION deal_card_brand_respond(TEXT, INT, TEXT, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION deal_card_brand_get(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION deal_card_brand_respond(TEXT, INT, TEXT, JSONB, TEXT) TO anon, authenticated;

-- ── Creator and Signal side ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION deal_card_list()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
DECLARE staff BOOLEAN := is_agency_staff();
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to see proposals.' USING ERRCODE = '42501'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(deal_card_json(c, staff) ORDER BY (c.turn IS NULL), c.updated_at DESC)
                     FROM deal_cards c WHERE staff OR c.creator_id = auth.uid()), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION deal_card_respond(p_card UUID, p_version INT, p_action TEXT, p_terms JSONB, p_note TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c deal_cards; staff BOOLEAN := is_agency_staff();
BEGIN
  SELECT * INTO c FROM deal_cards WHERE id = p_card FOR UPDATE;
  IF c.id IS NULL OR NOT (staff OR c.creator_id = auth.uid()) THEN
    RAISE EXCEPTION 'That proposal is not yours.' USING ERRCODE = '42501';
  END IF;
  RETURN deal_card_apply(c, p_version, p_action, p_terms, p_note,
                         CASE WHEN c.creator_id = auth.uid() THEN 'creator' ELSE 'signal' END, auth.uid());
END $$;
REVOKE ALL ON FUNCTION deal_card_list() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION deal_card_respond(UUID, INT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION deal_card_list() TO authenticated;
GRANT EXECUTE ON FUNCTION deal_card_respond(UUID, INT, TEXT, JSONB, TEXT) TO authenticated;

-- Deal emails are part of doing business: always sent, like decisions.
CREATE OR REPLACE FUNCTION email_category(p_template TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_template = 'campaign_invite' THEN 'opportunities'
    WHEN p_template IN ('campaign_confirmed', 'revision_requested', 'content_approved') THEN 'campaigns'
    WHEN p_template IN ('analytics_verified', 'analytics_needs_update') THEN 'analytics'
    ELSE NULL  -- essential: always sent (decisions, payments, deal cards)
  END
$$;

-- ── The track record: what finished work adds to the public kit ─────────────
CREATE OR REPLACE FUNCTION public_track_record(p_username TEXT)
RETURNS JSONB LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  WITH cr AS (
    SELECT id, created_at FROM profiles
     WHERE lower(username) = lower(trim(p_username)) AND role = 'creator' AND approval_status = 'approved'
  ), work AS (
    SELECT cc.state, o.brand_name, o.category
      FROM campaign_creators cc JOIN opportunities o ON o.id = cc.opportunity_id
     WHERE cc.creator_id = (SELECT id FROM cr)
       AND cc.state IN ('selected', 'in_production', 'delivered', 'live', 'complete')
  )
  SELECT CASE WHEN (SELECT id FROM cr) IS NULL THEN NULL ELSE jsonb_build_object(
    'completed',   (SELECT count(*) FROM work WHERE state IN ('delivered', 'live', 'complete')),
    'active',      (SELECT count(*) FROM work WHERE state IN ('selected', 'in_production')),
    'brands',      (SELECT count(DISTINCT lower(brand_name)) FROM work),
    'rehired',     (SELECT count(*) FROM (SELECT lower(brand_name) FROM work GROUP BY 1 HAVING count(*) > 1) r),
    'deal_cards',  (SELECT count(*) FROM deal_cards WHERE creator_id = (SELECT id FROM cr) AND status = 'agreed'),
    'member_since', (SELECT extract(year FROM created_at)::int FROM cr)
  ) END;
$$;
REVOKE ALL ON FUNCTION public_track_record(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_track_record(TEXT) TO anon, authenticated;

-- ── Queue count: proposals waiting on the creator side ──────────────────────
CREATE OR REPLACE FUNCTION staff_queue_counts()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
DECLARE r JSONB; pay JSONB := NULL;
BEGIN
  IF NOT is_agency_staff() THEN RAISE EXCEPTION 'Only Signal staff can see the queues.' USING ERRCODE = '42501'; END IF;
  IF to_regclass('public.creator_payouts') IS NOT NULL THEN
    EXECUTE $q$
      SELECT jsonb_build_object(
        'n',       count(*),
        'overdue', count(*) FILTER (WHERE due_on < current_date),
        'undated', count(*) FILTER (WHERE due_on IS NULL),
        'next_due', min(due_on) FILTER (WHERE due_on >= current_date),
        'oldest',  min(created_at))
      FROM creator_payouts WHERE status IN ('owed', 'scheduled', 'failed')
    $q$ INTO pay;
  END IF;
  SELECT jsonb_build_object(
    'registrations', (SELECT jsonb_build_object('n', count(*), 'oldest', min(COALESCE(submitted_at, created_at)))
                        FROM pending_registrations WHERE status = 'pending'),
    'approval',      (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM content_approvals WHERE status = 'pending'),
    'growth-inbox',  (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM growth_requests WHERE status IN ('open', 'in_progress')),
    'comms',         (SELECT jsonb_build_object('n', count(DISTINCT thread_id), 'oldest', min(created_at))
                        FROM comms_messages WHERE sender_id = thread_id AND NOT is_read),
    'bugs',          (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM bug_reports WHERE status = 'new'),
    'roster',        (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM creator_evidence WHERE status = 'submitted'),
    'payouts',       pay,
    'email',         (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM email_outbox WHERE status IN ('failed', 'dead')),
    'airtable',      (SELECT jsonb_build_object('n', count(*), 'oldest', min(created_at))
                        FROM airtable_sync WHERE status = 'dead'),
    'deal-cards',    (SELECT jsonb_build_object('n', count(*), 'oldest', min(updated_at))
                        FROM deal_cards WHERE turn = 'creator'),
    'stale_figures', (SELECT jsonb_build_object('n', count(*))
                        FROM (SELECT m.creator_id FROM creator_metrics m
                                JOIN profiles p ON p.id = m.creator_id
                               WHERE p.role = 'creator' AND p.approval_status = 'approved'
                               GROUP BY m.creator_id
                              HAVING max(COALESCE(m.as_of::timestamptz, m.updated_at)) < now() - interval '90 days') s)
  ) INTO r;
  RETURN jsonb_strip_nulls(r);
END $$;
REVOKE ALL ON FUNCTION staff_queue_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_queue_counts() TO authenticated;
