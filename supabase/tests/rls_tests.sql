-- ═══════════════════════════════════════════════════════════════════════════
--  RLS authorization tests — run in the Supabase SQL Editor AFTER 005.
--
--  Simulates JWTs for two creators, a brand member and staff, then asserts
--  the §26 attack cases fail. Runs inside a transaction and ROLLS BACK —
--  no data survives. Every assertion raises an exception on failure, so a
--  clean run prints "ALL RLS TESTS PASSED".
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── Fixtures (bypass RLS as superuser inside the transaction) ────────────────
DO $$
DECLARE
  creator_a UUID := '00000000-0000-4000-a000-000000000001';
  creator_b UUID := '00000000-0000-4000-a000-000000000002';
  brand_u   UUID := '00000000-0000-4000-a000-000000000003';
  staff_u   UUID := '00000000-0000-4000-a000-000000000004';
  brand_1   UUID := '00000000-0000-4000-b000-000000000001';
  brand_2   UUID := '00000000-0000-4000-b000-000000000002';
BEGIN
  -- auth.users stubs (FK target for profiles)
  INSERT INTO auth.users (id, email) VALUES
    (creator_a, 'a@test.local'), (creator_b, 'b@test.local'),
    (brand_u, 'brand@test.local'), (staff_u, 'staff@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO profiles (id, username, full_name, email, role) VALUES
    (creator_a, 'creator_a', 'Creator A', 'a@test.local', 'creator'),
    (creator_b, 'creator_b', 'Creator B', 'b@test.local', 'creator'),
    (brand_u,   'brand_u',   'Brand User', 'brand@test.local', 'creator'),
    (staff_u,   'staff_u',   'Staff User', 'staff@test.local', 'admin')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;

  INSERT INTO brands (id, name) VALUES (brand_1, 'Brand One'), (brand_2, 'Brand Two')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO brand_members (user_id, brand_id) VALUES (brand_u, brand_1)
  ON CONFLICT DO NOTHING;

  -- Creator A's private campaign
  INSERT INTO deals (id, brand_id, brand_name, title, stage, deal_value)
  VALUES ('00000000-0000-4000-d000-000000000001', brand_1, 'Brand One', 'A private deal', 'contracted', 1000)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO deal_creators (deal_id, creator_id)
  VALUES ('00000000-0000-4000-d000-000000000001', creator_a)
  ON CONFLICT DO NOTHING;

  -- Opportunities: one roster-visible, one invited-only (B invited, not A),
  -- one private draft, one owned by brand_2 (brand_u is NOT a member)
  INSERT INTO opportunities (id, brand_id, brand_name, title, deadline, status, visibility, created_by, created_by_role) VALUES
    ('00000000-0000-4000-c000-000000000001', brand_1, 'Brand One', 'Roster opp',  CURRENT_DATE + 10, 'published', 'roster',  staff_u, 'admin'),
    ('00000000-0000-4000-c000-000000000002', brand_1, 'Brand One', 'Invited opp', CURRENT_DATE + 10, 'published', 'invited', staff_u, 'admin'),
    ('00000000-0000-4000-c000-000000000003', brand_1, 'Brand One', 'Draft opp',   CURRENT_DATE + 10, 'draft',     'private', staff_u, 'admin'),
    ('00000000-0000-4000-c000-000000000004', brand_2, 'Brand Two', 'Other brand', CURRENT_DATE + 10, 'published', 'private', staff_u, 'admin')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO opportunity_invitations (opportunity_id, creator_id, invited_by)
  VALUES ('00000000-0000-4000-c000-000000000002', creator_b, staff_u)
  ON CONFLICT DO NOTHING;
END $$;

-- Helper to impersonate a user for the current statement batch
CREATE OR REPLACE FUNCTION test_impersonate(uid UUID) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END $$;

-- ── Tests ────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  creator_a UUID := '00000000-0000-4000-a000-000000000001';
  creator_b UUID := '00000000-0000-4000-a000-000000000002';
  brand_u   UUID := '00000000-0000-4000-a000-000000000003';
  n INT;
BEGIN
  -- 1. Creator B must NOT see Creator A's private campaign
  PERFORM test_impersonate(creator_b);
  SELECT COUNT(*) INTO n FROM deals WHERE id = '00000000-0000-4000-d000-000000000001';
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 1: creator B can read creator A''s deal'; END IF;

  -- 2. Creator A CAN see their own campaign
  PERFORM test_impersonate(creator_a);
  SELECT COUNT(*) INTO n FROM deals WHERE id = '00000000-0000-4000-d000-000000000001';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL 2: creator A cannot read their own deal'; END IF;

  -- 3. Creator A must NOT see the invited-only opportunity (B was invited)
  SELECT COUNT(*) INTO n FROM opportunities WHERE id = '00000000-0000-4000-c000-000000000002';
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 3: creator A sees an invitation-only opp they were not invited to'; END IF;

  -- 4. Creator B (invited) CAN see it
  PERFORM test_impersonate(creator_b);
  SELECT COUNT(*) INTO n FROM opportunities WHERE id = '00000000-0000-4000-c000-000000000002';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL 4: invited creator cannot see their invitation-only opp'; END IF;

  -- 5. Creators must NOT see drafts / private opportunities
  SELECT COUNT(*) INTO n FROM opportunities WHERE id IN
    ('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-c000-000000000004');
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 5: creator sees draft/private opportunities'; END IF;

  -- 6. Both creators CAN see the roster opportunity
  SELECT COUNT(*) INTO n FROM opportunities WHERE id = '00000000-0000-4000-c000-000000000001';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL 6: creator cannot see roster opportunity'; END IF;

  -- 7. A creator must NOT be able to edit a brand-owned opportunity
  PERFORM test_impersonate(creator_a);
  UPDATE opportunities SET title = 'hacked' WHERE id = '00000000-0000-4000-c000-000000000001';
  SELECT COUNT(*) INTO n FROM opportunities WHERE title = 'hacked';
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 7: creator edited a brand-owned opportunity'; END IF;

  -- 8. Brand member of Brand One must NOT read Brand Two's opportunity
  PERFORM test_impersonate(brand_u);
  SELECT COUNT(*) INTO n FROM opportunities WHERE id = '00000000-0000-4000-c000-000000000004';
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 8: brand A member reads brand B opportunity'; END IF;

  -- 9. Brand member CAN read their own brand's rows (all states)
  SELECT COUNT(*) INTO n FROM opportunities WHERE brand_id = '00000000-0000-4000-b000-000000000001';
  IF n < 3 THEN RAISE EXCEPTION 'FAIL 9: brand member cannot read own brand opportunities'; END IF;

  -- 10. Non-staff must NOT read the audit log
  PERFORM test_impersonate(creator_a);
  SELECT COUNT(*) INTO n FROM audit_log;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 10: non-staff can read audit_log'; END IF;

  -- 11. A user must NOT insert an audit entry as someone else
  BEGIN
    INSERT INTO audit_log (actor_id, action, entity_type)
    VALUES (creator_b, 'spoof', 'test');
    RAISE EXCEPTION 'FAIL 11: audit actor spoofing was allowed';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    NULL; -- expected
  END;

  RAISE NOTICE 'ALL RLS TESTS PASSED';
END $$;

-- ═══════════════════════════════════════════════════════════════════════════
--  Stage 2 — opportunity interest / invitation authorization
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  creator_a UUID := '00000000-0000-4000-a000-000000000001';
  creator_b UUID := '00000000-0000-4000-a000-000000000002';
  brand_u   UUID := '00000000-0000-4000-a000-000000000003';
  staff_u   UUID := '00000000-0000-4000-a000-000000000004';
  roster_opp UUID := '00000000-0000-4000-c000-000000000001';
  n INT;
BEGIN
  -- 12. A creator may record their own interest on a visible opportunity
  PERFORM test_impersonate(creator_a);
  INSERT INTO opportunity_interests (opportunity_id, creator_id, status)
  VALUES (roster_opp, creator_a, 'interested');
  SELECT COUNT(*) INTO n FROM opportunity_interests
    WHERE opportunity_id = roster_opp AND creator_id = creator_a;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL 12: creator cannot record own interest'; END IF;

  -- 13. Repeating it cannot create a second row (composite PK + upsert)
  INSERT INTO opportunity_interests (opportunity_id, creator_id, status)
  VALUES (roster_opp, creator_a, 'interested')
  ON CONFLICT (opportunity_id, creator_id) DO UPDATE SET status = EXCLUDED.status;
  SELECT COUNT(*) INTO n FROM opportunity_interests
    WHERE opportunity_id = roster_opp AND creator_id = creator_a;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL 13: duplicate interest rows were created'; END IF;

  -- 14. A creator must NOT submit interest on behalf of another creator
  BEGIN
    INSERT INTO opportunity_interests (opportunity_id, creator_id, status)
    VALUES (roster_opp, creator_b, 'interested');
    RAISE EXCEPTION 'FAIL 14: creator A submitted interest as creator B';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- 15. A creator must NOT award themselves a selection outcome
  BEGIN
    UPDATE opportunity_interests SET status = 'selected'
    WHERE opportunity_id = roster_opp AND creator_id = creator_a;
    -- RLS WITH CHECK should reject; if it silently matched 0 rows, verify
    SELECT COUNT(*) INTO n FROM opportunity_interests
      WHERE opportunity_id = roster_opp AND creator_id = creator_a AND status = 'selected';
    IF n <> 0 THEN RAISE EXCEPTION 'FAIL 15: creator self-selected'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- 16. A creator must NOT read another creator's interest
  PERFORM test_impersonate(creator_b);
  SELECT COUNT(*) INTO n FROM opportunity_interests WHERE creator_id = creator_a;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 16: creator B read creator A''s interest'; END IF;

  -- 17. A creator must NOT invite themselves (invitation = access grant)
  BEGIN
    INSERT INTO opportunity_invitations (opportunity_id, creator_id, invited_by)
    VALUES ('00000000-0000-4000-c000-000000000004', creator_b, creator_b);
    RAISE EXCEPTION 'FAIL 17: creator self-invited to a private opportunity';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- 18. Staff may record a selection outcome
  PERFORM test_impersonate(staff_u);
  UPDATE opportunity_interests SET status = 'selected'
  WHERE opportunity_id = roster_opp AND creator_id = creator_a;
  SELECT COUNT(*) INTO n FROM opportunity_interests
    WHERE opportunity_id = roster_opp AND creator_id = creator_a AND status = 'selected';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL 18: staff cannot record a selection'; END IF;

  -- 19. A brand member reads interest on their OWN brand's opportunity only
  PERFORM test_impersonate(brand_u);
  SELECT COUNT(*) INTO n FROM opportunity_interests WHERE opportunity_id = roster_opp;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL 19: brand member cannot read own-brand interest'; END IF;

  -- 20. Creators cannot reach a closed opportunity through discovery
  PERFORM test_impersonate(staff_u);
  UPDATE opportunities SET status = 'closed' WHERE id = roster_opp;
  PERFORM test_impersonate(creator_a);
  SELECT COUNT(*) INTO n FROM opportunities WHERE id = roster_opp;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL 20: creator can still see a closed opportunity'; END IF;

  RAISE NOTICE 'ALL STAGE 2 RLS TESTS PASSED';
END $$;

ROLLBACK;
