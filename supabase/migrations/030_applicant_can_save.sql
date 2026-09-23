-- ═══════════════════════════════════════════════════════════════════════════
--  030 — An applicant can actually save their own application
--        (idempotent — safe to re-run)
--
--  THE DEFECT. Nothing got past step 1. Every save was refused, whatever the
--  application's status, whatever the person typed.
--
--  023 granted UPDATE on an explicit column list so an applicant could not
--  write the decision fields. Right idea. But the list left out `email` — a
--  field the form SHOWS and invites them to edit — and Postgres refuses an
--  UPDATE naming any column outside the grant, whatever the values are. So
--  the form offered a field that made every save fail.
--
--  Reproduced on a real database with status = needs_more_info, which the
--  policy plainly allows:
--
--      SET display_name='njd'                          -> OK
--      SET display_name='njd', email='njd@x.com'       -> permission denied
--      SET display_name='njd', user_id=auth.uid()      -> permission denied
--
--  `user_id` is the other half, fixed in the client: saveApplication upserted
--  with user_id in the payload, so it was named on the UPDATE path too. It
--  stays OUT of this grant deliberately — being able to rewrite user_id is
--  being able to hand your application to somebody else, or take theirs.
--
--  WHY THIS WAS NOT CAUGHT. The browser test that "passed" mocked PostgREST
--  and never touched a database, so it proved the form's behaviour and
--  nothing about whether the write was allowed. The column grants were only
--  ever exercised through the review functions, which are SECURITY DEFINER
--  and bypass them entirely.
-- ═══════════════════════════════════════════════════════════════════════════

-- `email` is the applicant's own contact address, editable on step 1, and the
-- address every decision is sent to. There is no reason to withhold it and a
-- very good one to grant it: the form asks for it.
GRANT UPDATE (email) ON pending_registrations TO authenticated;

-- Still withheld, and named here so the intent is on the record rather than
-- implied by absence:
--
--   user_id            — reassigning an application to another account
--   status             -- see below; granted, but bounded by the policy
--   internal_notes     — staff only (025)
--   review_notes       — the decision, written by staff
--   info_requested     — what staff asked for
--   reviewed_at/_by    — who decided and when
--   activated_at       — whether the profile was built from it (026)
--   reapply_count      — staff context (027)
--
-- A quick assertion, so this migration fails loudly rather than leaving the
-- form broken in a subtler way if the grant did not take.
DO $$
DECLARE missing TEXT[];
BEGIN
  SELECT array_agg(c) INTO missing
    FROM unnest(ARRAY['email', 'display_name', 'legal_name', 'bio', 'status',
                      'country', 'city', 'avatar_url', 'primary_niche', 'niches',
                      'submitted_at']) AS c
   WHERE NOT EXISTS (
     SELECT 1 FROM information_schema.column_privileges
      WHERE table_name = 'pending_registrations'
        AND grantee = 'authenticated'
        AND privilege_type = 'UPDATE'
        AND column_name = c
   );
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'An applicant still cannot write: %', missing;
  END IF;
  RAISE NOTICE 'applicant can write every field the form offers';
END $$;
