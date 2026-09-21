-- ═══════════════════════════════════════════════════════════════════════════
--  022 — The money layer
--        (idempotent — safe to re-run)
--
--  WHAT WAS WRONG. `campaign_creators.fee_pence` is READ in five places —
--  MyDeals, MyEarnings, Campaigns — and written by NOTHING. There was no
--  field anywhere in the product to type a fee into. So:
--
--    - fee_pence was NULL on every creator on every campaign, permanently
--    - selectCreator derives commission_pct FROM the fee, so with no fee the
--      commission was never set either
--    - src/lib/commission.ts — the sliding bands, 13 passing tests, the whole
--      thing Signal earns from — had never run on real data and could not
--    - MyEarnings showed £0 to every creator, for ever
--    - setPaymentState marched a payment from "estimated" to "paid" on a deal
--      that had no amount
--
--  The campaign spine worked end to end and then stopped dead at the point
--  where Signal gets paid.
--
--  WHAT THIS ADDS. Two tables, because they answer two different questions:
--
--    invoices        what the BRAND owes Signal
--    creator_payouts what SIGNAL owes the CREATOR
--
--  They are not two views of one number. Signal's commission is the gap
--  between them, and a brand can pay a creator directly (paid_direct_by_brand)
--  in which case an invoice covers only the commission.
--
--  ON AIRTABLE. InvoiceStudio's header says finance lives in Airtable and
--  warns against "a second, fake ledger". That warning was about invoices
--  invented from demo fixtures. This is different — these rows are generated
--  from real campaign fees — but the overlap is real and deliberate, and if
--  Airtable stays the book of record then `invoices` here is the issuance
--  log, not the accounts.
--
--  MONEY IS INTEGER PENCE THROUGHOUT. No floats anywhere near a total.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Invoices: what the brand owes ──────────────────────────────────────────

CREATE TABLE IF NOT EXISTS invoices (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Assigned when the invoice is ISSUED, not when the draft is created, so a
  -- discarded draft does not burn a number and leave a hole in the sequence.
  invoice_number  TEXT        UNIQUE,
  opportunity_id  UUID        REFERENCES opportunities(id) ON DELETE SET NULL,
  brand_id        UUID        REFERENCES brands(id) ON DELETE SET NULL,
  -- Denormalised on purpose: an invoice is a historical document. If a brand
  -- is later renamed, an invoice already sent must still say what it said.
  bill_to         TEXT        NOT NULL,
  bill_to_address TEXT,
  status          TEXT        NOT NULL DEFAULT 'draft'
                              CHECK (status IN ('draft','issued','paid','void')),
  currency        CHAR(3)     NOT NULL DEFAULT 'GBP',
  subtotal_pence  BIGINT      NOT NULL DEFAULT 0 CHECK (subtotal_pence >= 0),
  -- Signed: a discount is negative, a surcharge positive.
  adjustment_pence BIGINT     NOT NULL DEFAULT 0,
  adjustment_label TEXT,
  -- Stored, not computed on read. The total that was SENT is a fact about a
  -- document; recomputing it later from lines that may have been edited would
  -- quietly rewrite history.
  total_pence     BIGINT      NOT NULL DEFAULT 0,
  notes           TEXT,
  issue_date      DATE,
  due_date        DATE,
  issued_at       TIMESTAMPTZ,
  paid_at         TIMESTAMPTZ,
  voided_at       TIMESTAMPTZ,
  void_reason     TEXT,
  created_by      UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id          UUID        NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  -- Which creator's work this line is for, when it is for one. Nullable
  -- because a line can be a management fee or an expense.
  campaign_creator_id UUID        REFERENCES campaign_creators(id) ON DELETE SET NULL,
  description         TEXT        NOT NULL,
  -- NUMERIC, not INTEGER: half-days and partial usage periods are real.
  quantity            NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_pence          BIGINT      NOT NULL DEFAULT 0 CHECK (unit_pence >= 0),
  position            INTEGER     NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Payouts: what Signal owes the creator ──────────────────────────────────

CREATE TABLE IF NOT EXISTS creator_payouts (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_creator_id UUID        NOT NULL REFERENCES campaign_creators(id) ON DELETE CASCADE,
  creator_id          UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  -- The three numbers are all stored rather than derived.
  --
  -- WHY. commission.ts computes the split from a fee and a rate, and the rate
  -- is agreed PER DEAL. If a creator later moves into a different band, or
  -- the bands themselves change, recomputing an old payout would silently
  -- restate what somebody was already paid. These are a receipt.
  gross_fee_pence     BIGINT      NOT NULL CHECK (gross_fee_pence >= 0),
  commission_pct      NUMERIC(5,2) NOT NULL CHECK (commission_pct >= 0 AND commission_pct <= 100),
  commission_pence    BIGINT      NOT NULL CHECK (commission_pence >= 0),
  net_pence           BIGINT      NOT NULL CHECK (net_pence >= 0),
  currency            CHAR(3)     NOT NULL DEFAULT 'GBP',
  status              TEXT        NOT NULL DEFAULT 'owed'
                                  CHECK (status IN ('owed','scheduled','sent','failed','cancelled')),
  -- A bank reference or similar, so a creator asking "did it go?" gets an
  -- answer rather than a reassurance.
  reference           TEXT,
  note                TEXT,
  sent_at             TIMESTAMPTZ,
  created_by          UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- One payout per deal. A second row would be a second payment for the same
  -- work, which is a correction and belongs in `note`, not a duplicate.
  CONSTRAINT creator_payouts_one_per_deal UNIQUE (campaign_creator_id),
  -- The split must add up. splitCommission() guarantees this in TypeScript;
  -- this guarantees it against anything that bypasses the client.
  CONSTRAINT creator_payouts_split_adds_up CHECK (commission_pence + net_pence = gross_fee_pence)
);

-- Reconcilers. CREATE TABLE IF NOT EXISTS is a silent no-op against an
-- existing table of a different shape — the failure mode that gave this
-- project a TEXT `role` column a later migration expected to be an enum.
DO $$
BEGIN
  IF to_regclass('public.invoices') IS NOT NULL THEN
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS adjustment_label TEXT;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS void_reason      TEXT;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS voided_at        TIMESTAMPTZ;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS bill_to_address  TEXT;
  END IF;
  IF to_regclass('public.creator_payouts') IS NOT NULL THEN
    ALTER TABLE creator_payouts ADD COLUMN IF NOT EXISTS reference TEXT;
    ALTER TABLE creator_payouts ADD COLUMN IF NOT EXISTS note      TEXT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_invoices_opportunity   ON invoices(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status        ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice  ON invoice_lines(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payouts_creator        ON creator_payouts(creator_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status         ON creator_payouts(status);

DROP TRIGGER IF EXISTS invoices_updated_at ON invoices;
CREATE TRIGGER invoices_updated_at BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS payouts_updated_at ON creator_payouts;
CREATE TRIGGER payouts_updated_at BEFORE UPDATE ON creator_payouts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── Totals are computed in the database ────────────────────────────────────
--
-- The client also computes them, for the live preview. That is a duplication
-- worth having in ONE direction only: the browser's number is a preview, and
-- this is the one that is stored. Nothing the client sends is trusted as a
-- total.

CREATE OR REPLACE FUNCTION recalc_invoice_total(p_invoice UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub BIGINT;
BEGIN
  SELECT COALESCE(SUM(ROUND(quantity * unit_pence)), 0)::BIGINT
    INTO v_sub
    FROM invoice_lines
   WHERE invoice_id = p_invoice;

  UPDATE invoices
     SET subtotal_pence = v_sub,
         -- An adjustment can legitimately be negative, but a NEGATIVE TOTAL
         -- is not an invoice, it is a credit note. Clamped rather than
         -- rejected, so a mistyped discount does not lose the draft.
         total_pence    = GREATEST(v_sub + adjustment_pence, 0)
   WHERE id = p_invoice;
END;
$$;

REVOKE ALL ON FUNCTION recalc_invoice_total(UUID) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION invoice_lines_touch_total()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM recalc_invoice_total(COALESCE(NEW.invoice_id, OLD.invoice_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS invoice_lines_total ON invoice_lines;
CREATE TRIGGER invoice_lines_total
  AFTER INSERT OR UPDATE OR DELETE ON invoice_lines
  FOR EACH ROW EXECUTE FUNCTION invoice_lines_touch_total();

-- Editing the adjustment must move the total too, or a discount typed into
-- the invoice itself would be stored and then ignored.
CREATE OR REPLACE FUNCTION invoices_apply_adjustment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.total_pence := GREATEST(NEW.subtotal_pence + NEW.adjustment_pence, 0);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS invoices_adjustment ON invoices;
CREATE TRIGGER invoices_adjustment
  BEFORE INSERT OR UPDATE OF subtotal_pence, adjustment_pence ON invoices
  FOR EACH ROW EXECUTE FUNCTION invoices_apply_adjustment();


-- ── Issuing an invoice ─────────────────────────────────────────────────────
--
-- The number is assigned HERE and nowhere else. Letting the client pick it
-- means two people drafting at once produce the same number, and an invoice
-- number is the one field a client's accounts payable actually keys on.

CREATE OR REPLACE FUNCTION issue_invoice(p_invoice UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_number TEXT;
  v_year   TEXT := to_char(NOW(), 'YYYY');
  v_seq    INTEGER;
  v_status TEXT;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can issue an invoice.';
  END IF;

  SELECT status, invoice_number INTO v_status, v_number FROM invoices WHERE id = p_invoice;
  IF v_status IS NULL THEN RAISE EXCEPTION 'No such invoice.'; END IF;
  -- Issuing twice is a no-op that returns the existing number, rather than an
  -- error: a double-clicked button must not produce a second number.
  IF v_status <> 'draft' THEN RETURN v_number; END IF;

  -- Per year, from the numbers actually used, so a deleted draft leaves no
  -- gap and a restored backup cannot collide.
  SELECT COALESCE(MAX(NULLIF(regexp_replace(invoice_number, '^SIG-\d{4}-', ''), '')::INTEGER), 0) + 1
    INTO v_seq
    FROM invoices
   WHERE invoice_number LIKE 'SIG-' || v_year || '-%';

  v_number := 'SIG-' || v_year || '-' || lpad(v_seq::TEXT, 4, '0');

  UPDATE invoices
     SET invoice_number = v_number,
         status         = 'issued',
         issued_at      = NOW(),
         issue_date     = COALESCE(issue_date, CURRENT_DATE),
         due_date       = COALESCE(due_date, CURRENT_DATE + 30)
   WHERE id = p_invoice;

  RETURN v_number;
END;
$$;

REVOKE ALL ON FUNCTION issue_invoice(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION issue_invoice(UUID) TO authenticated;


-- ── Recording a payout ─────────────────────────────────────────────────────
--
-- Takes the deal, not the numbers. The caller cannot hand in a fee or a rate,
-- so a payout can never disagree with the deal it settles — which is exactly
-- the bug that makes a creator's earnings page untrustworthy.

CREATE OR REPLACE FUNCTION record_payout(p_campaign_creator UUID, p_note TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_creator    UUID;
  v_fee        BIGINT;
  v_pct        NUMERIC(5,2);
  v_ccy        CHAR(3);
  v_direct     BOOLEAN;
  v_commission BIGINT;
  v_id         UUID;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can record a payout.';
  END IF;

  SELECT creator_id, fee_pence, commission_pct, COALESCE(currency,'GBP'), COALESCE(paid_direct_by_brand,FALSE)
    INTO v_creator, v_fee, v_pct, v_ccy, v_direct
    FROM campaign_creators WHERE id = p_campaign_creator;

  IF v_creator IS NULL THEN RAISE EXCEPTION 'No such campaign creator.'; END IF;
  IF v_fee IS NULL THEN
    RAISE EXCEPTION 'That deal has no fee recorded, so there is nothing to pay.';
  END IF;
  IF v_direct THEN
    RAISE EXCEPTION 'The brand pays this creator directly. Signal owes them nothing here.';
  END IF;

  v_pct := COALESCE(v_pct, 0);

  -- ROUND, matching splitCommission() in TypeScript, and the net is the
  -- REMAINDER rather than a second rounding. Rounding both halves
  -- independently is how a split stops summing to the fee.
  v_commission := ROUND(v_fee * v_pct / 100.0);

  INSERT INTO creator_payouts (
    campaign_creator_id, creator_id, gross_fee_pence, commission_pct,
    commission_pence, net_pence, currency, created_by, note
  )
  VALUES (
    p_campaign_creator, v_creator, v_fee, v_pct,
    v_commission, v_fee - v_commission, v_ccy, auth.uid(), NULLIF(trim(COALESCE(p_note,'')), '')
  )
  ON CONFLICT (campaign_creator_id) DO UPDATE
    SET gross_fee_pence  = EXCLUDED.gross_fee_pence,
        commission_pct   = EXCLUDED.commission_pct,
        commission_pence = EXCLUDED.commission_pence,
        net_pence        = EXCLUDED.net_pence
    -- Only while the money has NOT gone out. Once a payment is sent the
    -- receipt is not rewritten because somebody edited the fee afterwards.
    --
    -- 'failed' is included deliberately: a payment that bounced is the exact
    -- case where the fee gets corrected and the payout re-recorded. Excluding
    -- it, as this first did, left a failed payout frozen at the wrong number
    -- with no way to fix it short of deleting the row.
    WHERE creator_payouts.status IN ('owed','scheduled','failed')
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION record_payout(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION record_payout(UUID, TEXT) TO authenticated;


-- ── RLS ────────────────────────────────────────────────────────────────────

ALTER TABLE invoices        ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_lines   ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invoices: staff all"       ON invoices;
DROP POLICY IF EXISTS "invoice_lines: staff all"  ON invoice_lines;
DROP POLICY IF EXISTS "payouts: staff all"        ON creator_payouts;
DROP POLICY IF EXISTS "payouts: own read"         ON creator_payouts;

-- Invoices are between Signal and a brand. A creator has no business reading
-- what Signal billed, because it includes Signal's commission on everybody
-- else on the campaign.
CREATE POLICY "invoices: staff all"      ON invoices        FOR ALL USING (is_agency_staff()) WITH CHECK (is_agency_staff());
CREATE POLICY "invoice_lines: staff all" ON invoice_lines   FOR ALL USING (is_agency_staff()) WITH CHECK (is_agency_staff());

CREATE POLICY "payouts: staff all"       ON creator_payouts FOR ALL    USING (is_agency_staff()) WITH CHECK (is_agency_staff());
-- A creator reads their OWN payout and nothing else. Read only: the amount
-- owed and whether it has been sent are Signal's statements, not theirs.
CREATE POLICY "payouts: own read"        ON creator_payouts FOR SELECT USING (creator_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON invoices      TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON invoice_lines TO authenticated;

-- ── creator_payouts is SELECT-only, and that takes a REVOKE ────────────────
--
-- A creator holds the same `authenticated` role as staff, so any write grant
-- here is a grant to creators. RLS would still refuse them — the write policy
-- is staff-only — but that leaves the table one careless policy edit away
-- from a creator marking their own payment as sent.
--
-- GRANT SELECT alone does NOT achieve this. Migration 009 ends with
--
--     ALTER DEFAULT PRIVILEGES IN SCHEMA public
--       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
--
-- so every table created afterwards arrives with full write access already
-- granted, and adding SELECT on top changes nothing. Verified: before this
-- REVOKE, `authenticated` held INSERT, SELECT, UPDATE, DELETE on a table this
-- migration had granted only SELECT. The REVOKE is the operative line.
REVOKE ALL ON creator_payouts FROM authenticated;
GRANT SELECT ON creator_payouts TO authenticated;


-- ── Moving a payout along ──────────────────────────────────────────────────
--
-- A function rather than a table grant. Grants in Postgres are per DATABASE
-- ROLE, and a creator carries the same `authenticated` role as staff — so
-- GRANT UPDATE ON creator_payouts would be a grant to creators too. RLS would
-- currently stop them, but that leaves the table one careless policy away
-- from a creator marking their own payment as sent. This keeps the write
-- path narrow and checked in one place.

CREATE OR REPLACE FUNCTION set_payout_status(
  p_payout    UUID,
  p_status    TEXT,
  p_reference TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can move a payout.';
  END IF;
  IF p_status NOT IN ('owed','scheduled','sent','failed','cancelled') THEN
    RAISE EXCEPTION 'Unknown payout status: %', p_status;
  END IF;

  UPDATE creator_payouts
     SET status    = p_status,
         reference = COALESCE(NULLIF(trim(COALESCE(p_reference,'')), ''), reference),
         -- Set once, when it actually goes. Moving back out of 'sent' clears
         -- it, so the timestamp can never describe a payment that was undone.
         sent_at   = CASE WHEN p_status = 'sent' THEN COALESCE(sent_at, NOW()) ELSE NULL END
   WHERE id = p_payout;

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_payout_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_payout_status(UUID, TEXT, TEXT) TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  Staff writes to campaign_creators
--
--  A SEPARATE BUG, found while testing the money path, and a worse one.
--
--  016/017 fixed a real hole — a creator could set their own fee to £999,999
--  and mark themselves paid — by replacing the table-level UPDATE grant with
--  a column list. But grants in Postgres are per ROLE, and staff carry the
--  same `authenticated` role as creators, so the narrowed list applies to
--  staff too. The granted columns are:
--
--      live_url, metric_*, metrics_captured_at, metrics_source, updated_at
--
--  Everything else is unwritable BY ANYONE through PostgREST. Verified as a
--  real staff user against real grants:
--
--      UPDATE campaign_creators SET state='live'          -> permission denied
--      UPDATE campaign_creators SET payment_state='paid'  -> permission denied
--      UPDATE campaign_creators SET fee_pence=150000      -> permission denied
--
--  So shortlistCreator (an upsert, which becomes an UPDATE on conflict),
--  selectCreator, declineCreatorForCampaign, setCampaignCreatorState and
--  setPaymentState have all been failing. The campaign flow worked up to
--  inviting somebody — an INSERT, which IS granted — and then stopped.
--
--  The column list stays exactly as it is: live_url and the metrics are the
--  creator's own reporting and they should keep writing those directly.
--  Everything else moves behind functions that check is_agency_staff(),
--  which is the property 016 wanted in the first place.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION set_deal_state(
  p_opportunity UUID,
  p_creator     UUID,
  p_state       TEXT,
  p_rationale   TEXT DEFAULT NULL,
  p_staff       UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id    UUID;
  v_staff UUID := COALESCE(p_staff, auth.uid());
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can change a campaign creator.';
  END IF;
  IF p_state NOT IN ('shortlisted','selected','declined_by_brand','withdrawn',
                     'in_production','delivered','live','complete') THEN
    RAISE EXCEPTION 'Unknown campaign creator state: %', p_state;
  END IF;

  INSERT INTO campaign_creators (opportunity_id, creator_id, state, match_rationale,
                                 shortlisted_at, shortlisted_by, selected_at, selected_by)
  VALUES (
    p_opportunity, p_creator, p_state, NULLIF(trim(COALESCE(p_rationale,'')), ''),
    CASE WHEN p_state = 'shortlisted' THEN NOW() END,
    CASE WHEN p_state = 'shortlisted' THEN v_staff END,
    CASE WHEN p_state = 'selected'    THEN NOW() END,
    CASE WHEN p_state = 'selected'    THEN v_staff END
  )
  ON CONFLICT (opportunity_id, creator_id) DO UPDATE SET
    state = EXCLUDED.state,
    -- COALESCE keeps an earlier rationale when none is supplied, so moving a
    -- creator along does not silently erase why they were put forward.
    match_rationale = COALESCE(EXCLUDED.match_rationale, campaign_creators.match_rationale),
    -- Stamped ONCE, on first entry into each state. Re-selecting somebody
    -- must not rewrite the date the commitment was originally made.
    shortlisted_at  = COALESCE(campaign_creators.shortlisted_at, EXCLUDED.shortlisted_at),
    shortlisted_by  = COALESCE(campaign_creators.shortlisted_by, EXCLUDED.shortlisted_by),
    selected_at     = COALESCE(campaign_creators.selected_at,    EXCLUDED.selected_at),
    selected_by     = COALESCE(campaign_creators.selected_by,    EXCLUDED.selected_by)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_state(UUID, UUID, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_state(UUID, UUID, TEXT, TEXT, UUID) TO authenticated;


-- ── The fee ────────────────────────────────────────────────────────────────
--
-- The write that did not exist anywhere in the product.

CREATE OR REPLACE FUNCTION set_deal_terms(
  p_campaign_creator UUID,
  p_fee_pence        BIGINT,
  p_commission_pct   NUMERIC DEFAULT NULL,
  p_paid_direct      BOOLEAN DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can set the terms of a deal.';
  END IF;
  IF p_fee_pence IS NOT NULL AND p_fee_pence < 0 THEN
    RAISE EXCEPTION 'A fee cannot be negative.';
  END IF;
  IF p_commission_pct IS NOT NULL AND (p_commission_pct < 0 OR p_commission_pct > 100) THEN
    RAISE EXCEPTION 'Commission must be between 0 and 100 percent.';
  END IF;

  UPDATE campaign_creators
     SET fee_pence            = COALESCE(p_fee_pence, fee_pence),
         commission_pct       = COALESCE(p_commission_pct, commission_pct),
         paid_direct_by_brand = COALESCE(p_paid_direct, paid_direct_by_brand)
   WHERE id = p_campaign_creator
     -- Once money has actually gone out, the fee behind it is not editable.
     -- Otherwise a payout receipt and the deal it settles could disagree, and
     -- the receipt is the one somebody was paid against.
     AND NOT EXISTS (
       SELECT 1 FROM creator_payouts cp
        WHERE cp.campaign_creator_id = campaign_creators.id
          AND cp.status = 'sent'
     );

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_terms(UUID, BIGINT, NUMERIC, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_terms(UUID, BIGINT, NUMERIC, BOOLEAN) TO authenticated;


-- ── Payment state on the deal ──────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_deal_payment_state(p_campaign_creator UUID, p_state TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can change a payment state.';
  END IF;
  IF p_state NOT IN ('estimated','pending','invoiced','processing','paid','overdue','cancelled') THEN
    RAISE EXCEPTION 'Unknown payment state: %', p_state;
  END IF;

  UPDATE campaign_creators
     SET payment_state = p_state, payment_state_at = NOW()
   WHERE id = p_campaign_creator;

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_payment_state(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_payment_state(UUID, TEXT) TO authenticated;


-- By row id, for the places that already hold one (the campaign board's state
-- dropdown, decline). Same check, same allowed values — a second entry point,
-- not a second policy.
CREATE OR REPLACE FUNCTION set_deal_state_by_id(p_campaign_creator UUID, p_state TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can change a campaign creator.';
  END IF;
  IF p_state NOT IN ('shortlisted','selected','declined_by_brand','withdrawn',
                     'in_production','delivered','live','complete') THEN
    RAISE EXCEPTION 'Unknown campaign creator state: %', p_state;
  END IF;

  UPDATE campaign_creators
     SET state       = p_state,
         selected_at = CASE WHEN p_state = 'selected' THEN COALESCE(selected_at, NOW()) ELSE selected_at END,
         selected_by = CASE WHEN p_state = 'selected' THEN COALESCE(selected_by, auth.uid()) ELSE selected_by END
   WHERE id = p_campaign_creator;

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_state_by_id(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_state_by_id(UUID, TEXT) TO authenticated;
