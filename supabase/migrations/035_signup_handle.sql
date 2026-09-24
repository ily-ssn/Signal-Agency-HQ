-- ═══════════════════════════════════════════════════════════════════════════
--  035 — Two people with the same email local part can both sign up
--        (idempotent — safe to re-run)
--
--  THE DEFECT. handle_new_user() has named every profile after the email's
--  local part since 001, with nothing checking whether that name was free:
--
--      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1)
--
--  `profiles.username` is UNIQUE. So the second person whose address begins
--  with the same word — shayne@withsignal.agency after
--  shayne@luxenovastudios.com, or any two people at info@, hello@, contact@,
--  or two Gmail accounts one of which is taken — hits a constraint inside the
--  trigger. The trigger raises, the INSERT into auth.users is rolled back
--  with it, and Supabase returns "Database error saving new user". The
--  account is not created at all. Nothing in the product says why.
--
--  This was found by trying to add Shayne's two addresses to add_staff.sql.
--  It is not a staff problem: it is every signup, and the odds of it get
--  worse with every creator who joins.
--
--  033 made this fixable — it added lower(username) uniqueness, the reserved
--  list, and the suffix convention. This applies the same rules at the one
--  place a username is created without a person choosing it.
-- ═══════════════════════════════════════════════════════════════════════════

/**
 * A username nobody has, derived from what the signup gave us.
 *
 * Deliberately matches lib/handle.ts: the same slug rules, the same reserved
 * list, the same readable `-2` suffix. A creator who signs up and then opens
 * Settings should not find the two disagreeing about what their handle is.
 */
CREATE OR REPLACE FUNCTION allocate_username(p_seed TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  base      TEXT;
  candidate TEXT;
  n         INT := 2;
BEGIN
  base := lower(coalesce(p_seed, ''));
  base := regexp_replace(base, '^@+', '');
  base := regexp_replace(base, '[^a-z0-9]+', '-', 'g');
  base := regexp_replace(base, '^-+|-+$', '', 'g');
  base := left(base, 30);
  base := regexp_replace(base, '-+$', '');

  -- Too short, all digits, or a word the URL space already uses: give it
  -- something of its own rather than refusing the signup. A person cannot
  -- fix this at the moment it happens — they are looking at a sign-up form.
  IF base = '' OR length(base) < 3 OR base ~ '^[0-9]+$'
     OR EXISTS (SELECT 1 FROM reserved_handles WHERE handle = base) THEN
    base := left('creator-' || base, 26);
    base := regexp_replace(base, '-+$', '');
  END IF;

  candidate := base;
  WHILE EXISTS (SELECT 1 FROM profiles WHERE lower(username) = candidate) LOOP
    candidate := left(base, 30 - length(n::text) - 1) || '-' || n;
    n := n + 1;
    -- Five hundred people called the same thing is a bug elsewhere, but a
    -- signup must never hang: fall through to something certainly unique.
    IF n > 500 THEN
      candidate := left(base, 18) || '-' || substr(md5(random()::text), 1, 6);
      EXIT;
    END IF;
  END LOOP;

  RETURN candidate;
END; $$;

REVOKE ALL ON FUNCTION allocate_username(TEXT) FROM PUBLIC, anon, authenticated;

/**
 * The signup trigger, with the collision taken out.
 *
 * Everything else is kept exactly as 007 left it — the role is still
 * hard-coded to 'creator' and the status to 'pending', because both come
 * from whoever called signUp() and neither can be trusted. Only the username
 * changes.
 */
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, email, role, approval_status)
  VALUES (
    NEW.id,
    allocate_username(COALESCE(
      NEW.raw_user_meta_data->>'username',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1)
    )),
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1),
      'Signal User'
    ),
    COALESCE(NEW.raw_user_meta_data->>'email', NEW.email, ''),
    -- HARD-CODED, as in 007: never read the role from the signup payload.
    'creator',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

-- ── Prove it ────────────────────────────────────────────────────────────────
-- The actual reported failure, run for real: two addresses, one local part.
DO $$
DECLARE
  a UUID := gen_random_uuid();
  b UUID := gen_random_uuid();
  ua TEXT; ub TEXT;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (a, 'collide-test-1@example.com');
  UPDATE profiles SET username = 'collidecheck' WHERE id = a;

  -- Before 035 this raised: duplicate key value violates profiles_username_key
  INSERT INTO auth.users (id, email)
  VALUES (b, 'collidecheck@example.com');

  SELECT username INTO ua FROM profiles WHERE id = a;
  SELECT username INTO ub FROM profiles WHERE id = b;

  IF ub IS NULL THEN
    RAISE EXCEPTION 'The second signup created no profile.';
  END IF;
  IF lower(ua) = lower(ub) THEN
    RAISE EXCEPTION 'Two profiles got the same username: %', ub;
  END IF;

  RAISE NOTICE 'signup: % then % — both created, neither refused', ua, ub;

  -- Leave nothing behind: this is run against the live database.
  DELETE FROM auth.users WHERE id IN (a, b);
END $$;

DO $$
BEGIN
  IF allocate_username('kit') = 'kit' THEN
    RAISE EXCEPTION 'A signup can still claim a reserved handle.';
  END IF;
  IF length(allocate_username('ab')) < 3 THEN
    RAISE EXCEPTION 'A signup can still produce a too-short handle.';
  END IF;
  RAISE NOTICE 'signup handles: reserved words and short names handled too';
END $$;
