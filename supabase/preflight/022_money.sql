-- Pre-flight for 022 (the money layer). Changes nothing. If anything below
-- would make 022 unsafe on this database, it stops the whole script with the
-- exact conflict, before a single statement of 022 runs.
DO $$
DECLARE
  problems TEXT[] := '{}';
  col TEXT;
  fn RECORD;
  expected JSONB := jsonb_build_object(
    'recalc_invoice_total', 'p_invoice uuid',
    'invoice_lines_touch_total', '',
    'invoices_apply_adjustment', '',
    'issue_invoice', 'p_invoice uuid',
    'record_payout', 'p_campaign_creator uuid, p_note text DEFAULT NULL::text',
    'set_payout_status', NULL, 'set_deal_state', NULL, 'set_deal_terms', NULL,
    'set_deal_payment_state', 'p_campaign_creator uuid, p_state text',
    'set_deal_state_by_id', 'p_campaign_creator uuid, p_state text');
BEGIN
  -- What 022 builds on (001, 005, 016).
  FOREACH col IN ARRAY ARRAY['profiles', 'opportunities', 'brands', 'campaign_creators'] LOOP
    IF to_regclass('public.' || col) IS NULL THEN
      problems := problems || format('table %s is missing — an earlier migration (001/005/016) has not been applied', col);
    END IF;
  END LOOP;
  IF to_regclass('public.campaign_creators') IS NOT NULL THEN
    FOREACH col IN ARRAY ARRAY['creator_id', 'fee_pence', 'commission_pct', 'currency', 'paid_direct_by_brand',
                               'payment_state', 'payment_state_at', 'state', 'selected_at', 'selected_by'] LOOP
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_schema = 'public' AND table_name = 'campaign_creators' AND column_name = col) THEN
        problems := problems || format('campaign_creators.%s is missing — migration 016 is not fully applied', col);
      END IF;
    END LOOP;
  END IF;

  -- A money table that already exists must be 022's own shape, not a different one.
  IF to_regclass('public.invoices') IS NOT NULL THEN
    FOREACH col IN ARRAY ARRAY['id', 'invoice_number', 'bill_to', 'status', 'currency', 'subtotal_pence', 'total_pence', 'due_date'] LOOP
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = col) THEN
        problems := problems || format('an invoices table already exists without column %s — it is not 022''s table; not touching it', col);
      END IF;
    END LOOP;
  END IF;
  IF to_regclass('public.invoice_lines') IS NOT NULL THEN
    FOREACH col IN ARRAY ARRAY['id', 'invoice_id', 'description', 'quantity', 'unit_pence'] LOOP
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoice_lines' AND column_name = col) THEN
        problems := problems || format('an invoice_lines table already exists without column %s — not touching it', col);
      END IF;
    END LOOP;
  END IF;
  IF to_regclass('public.creator_payouts') IS NOT NULL THEN
    FOREACH col IN ARRAY ARRAY['id', 'campaign_creator_id', 'creator_id', 'gross_fee_pence', 'commission_pence', 'net_pence', 'status'] LOOP
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'creator_payouts' AND column_name = col) THEN
        problems := problems || format('a creator_payouts table already exists without column %s — not touching it', col);
      END IF;
    END LOOP;
  END IF;

  -- A same-named function with different arguments would leave two versions
  -- and make calls ambiguous. Same arguments is 022's own and is replaced.
  FOR fn IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN (SELECT jsonb_object_keys(expected))
  LOOP
    IF expected ->> fn.proname IS NOT NULL
       AND replace(fn.args, ' DEFAULT NULL::text', '') <> replace(expected ->> fn.proname, ' DEFAULT NULL::text', '') THEN
      problems := problems || format('function %s(%s) already exists with different arguments', fn.proname, fn.args);
    END IF;
  END LOOP;

  IF array_length(problems, 1) > 0 THEN
    RAISE EXCEPTION E'022 was NOT applied. Nothing has changed. Conflicts found:\n  - %', array_to_string(problems, E'\n  - ')
      USING HINT = 'Send this message to whoever maintains the migrations before going further.';
  END IF;
END $$;
