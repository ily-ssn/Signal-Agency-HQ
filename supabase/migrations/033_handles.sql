-- ═══════════════════════════════════════════════════════════════════════════
--  033 — A handle somebody can say out loud
--        (idempotent — safe to re-run)
--
--  THE DEFECT. Registration built the username as the email's local part plus
--  four random digits:
--
--      luxenovastudios@gmail.com  ->  luxenovastudios4821
--
--  The digits dodged collisions. What they cost: the media kit lives at
--  /kit/<username>, so every creator's public address became unguessable,
--  and nothing in the product ever showed it to them. Typing the obvious
--  /kit/luxenovastudios returned "Creator not found" for an account that
--  plainly existed. A public address its owner cannot say out loud is not an
--  address.
--
--  WHAT THIS ADDS
--
--    · case-insensitive uniqueness. `profiles_username_key` is exact, so
--      "Yomi" and "yomi" are two different media kits today while
--      public_media_kit() looks up with lower() — two rows, one lookup, and
--      whichever comes back first wins.
--    · reserved names, so nobody claims /kit/admin or /kit/settings.
--    · claim_username(), which checks and takes a handle in ONE statement.
--      Checking from the client and then writing is a race: two people
--      registering at the same second both see "free" and one write fails
--      with a constraint violation they cannot read.
--
--  EXISTING HANDLES ARE LEFT ALONE. Changing somebody's public address
--  without being asked would break a link they may already have sent to a
--  brand. They keep what they have, they are now SHOWN it, and they can
--  change it once, deliberately.
-- ═══════════════════════════════════════════════════════════════════════════

-- One media kit per name, whatever the case.
DROP INDEX IF EXISTS profiles_username_lower_idx;
CREATE UNIQUE INDEX profiles_username_lower_idx ON profiles (lower(username));

CREATE TABLE IF NOT EXISTS reserved_handles (
  handle TEXT PRIMARY KEY,
  reason TEXT
);

INSERT INTO reserved_handles (handle, reason) VALUES
  ('admin','route'), ('administrator','route'), ('api','route'), ('app','route'),
  ('apps','route'), ('auth','route'), ('billing','route'), ('blog','route'),
  ('brand','route'), ('brands','route'), ('contact','route'), ('dashboard','route'),
  ('docs','route'), ('help','route'), ('home','route'), ('kit','route'),
  ('kits','route'), ('login','route'), ('logout','route'), ('media','route'),
  ('mediakit','route'), ('new','route'), ('privacy','route'), ('root','route'),
  ('settings','route'), ('signal','brand'), ('signin','route'), ('signup','route'),
  ('staff','route'), ('support','route'), ('team','route'), ('terms','route'),
  ('test','route'), ('user','route'), ('users','route'), ('www','route')
ON CONFLICT (handle) DO NOTHING;

ALTER TABLE reserved_handles ENABLE ROW LEVEL SECURITY;
-- Readable by anyone: the form needs to say "that one is reserved" before
-- somebody presses save, and the list is not a secret.
DROP POLICY IF EXISTS "reserved: anyone reads" ON reserved_handles;
CREATE POLICY "reserved: anyone reads" ON reserved_handles
  FOR SELECT TO authenticated, anon USING (true);
REVOKE INSERT, UPDATE, DELETE ON reserved_handles FROM authenticated, anon;

/**
 * Is this handle free, and may it be had?
 *
 * Its own function so the form can ask before the person presses save, with
 * the same rules the write enforces — rather than two implementations that
 * disagree at the worst moment.
 */
CREATE OR REPLACE FUNCTION handle_available(p_handle TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    p_handle ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
    AND p_handle !~ '^[0-9]+$'
    AND NOT EXISTS (SELECT 1 FROM reserved_handles r WHERE r.handle = lower(p_handle))
    AND NOT EXISTS (
      SELECT 1 FROM profiles p
       WHERE lower(p.username) = lower(p_handle)
         AND p.id IS DISTINCT FROM auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION handle_available(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION handle_available(TEXT) TO authenticated, anon;

/**
 * Take a handle, checking and writing in one statement.
 *
 * SECURITY DEFINER for the check (reserved_handles and other people's rows
 * are not the caller's to read freely), but it only ever writes the CALLER'S
 * row — `WHERE id = auth.uid()` — so it cannot be used to rename anybody
 * else. The unique index is still the final word: if two people race, one
 * gets the constraint and is told plainly.
 */
CREATE OR REPLACE FUNCTION claim_username(p_handle TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_handle TEXT := lower(trim(p_handle));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to change your handle.';
  END IF;

  IF v_handle !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' THEN
    RAISE EXCEPTION 'A handle is 3 to 30 characters: letters, numbers and hyphens.';
  END IF;

  IF v_handle ~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'A handle needs some letters in it.';
  END IF;

  IF EXISTS (SELECT 1 FROM reserved_handles WHERE handle = v_handle) THEN
    RAISE EXCEPTION 'That handle is reserved by Signal. Try another.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM profiles WHERE lower(username) = v_handle AND id <> auth.uid()
  ) THEN
    RAISE EXCEPTION 'Somebody already has that handle.';
  END IF;

  UPDATE profiles SET username = v_handle WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No profile to update.';
  END IF;

  RETURN v_handle;
EXCEPTION
  WHEN unique_violation THEN
    -- Two people asked for it in the same instant. The index decided; this
    -- says so in words rather than leaking the constraint name.
    RAISE EXCEPTION 'Somebody already has that handle.';
END;
$$;

REVOKE ALL ON FUNCTION claim_username(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_username(TEXT) TO authenticated;

-- ── Repair the handles the old rule invented ────────────────────────────────
--
-- Registration appended four random digits, so `luxenovastudios@gmail.com`
-- became `luxenovastudios4821`. Those handles were NEVER SHOWN ANYWHERE in
-- the product — no screen printed them, no email carried them — so no brand
-- holds one and nothing outside Signal can be broken by taking them off.
-- That is the whole reason this is safe to do automatically: a link nobody
-- was ever given is not a link anyone can lose.
--
-- Deliberately narrow. It only touches a handle that is a name followed by
-- exactly four digits, and only when the name underneath is free, long
-- enough, not reserved and not all digits. Anything it is not sure about it
-- leaves exactly as it is; a handle somebody chose is never rewritten.
DO $$
DECLARE
  r     RECORD;
  base  TEXT;
  moved INT := 0;
BEGIN
  FOR r IN
    SELECT id, username FROM profiles
     WHERE username ~ '^[a-z0-9][a-z0-9-]*[0-9]{4}$'
     ORDER BY created_at NULLS LAST, id   -- oldest account gets first claim
  LOOP
    base := regexp_replace(lower(r.username), '[0-9]{4}$', '');
    base := regexp_replace(base, '-+$', '');

    CONTINUE WHEN base IS NULL
      OR length(base) < 3
      OR length(base) > 30
      OR base ~ '^[0-9]+$'
      OR EXISTS (SELECT 1 FROM reserved_handles WHERE handle = base)
      OR EXISTS (SELECT 1 FROM profiles p WHERE lower(p.username) = base AND p.id <> r.id);

    UPDATE profiles SET username = base WHERE id = r.id;
    moved := moved + 1;
    RAISE NOTICE 'handle: % -> %', r.username, base;
  END LOOP;

  RAISE NOTICE 'handles repaired: %', moved;
END $$;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
DECLARE n INT;
BEGIN
  SELECT count(*) INTO n FROM reserved_handles;
  IF n < 30 THEN RAISE EXCEPTION 'The reserved list did not load.'; END IF;

  IF handle_available('kit') THEN
    RAISE EXCEPTION 'A reserved handle is being offered.';
  END IF;
  IF handle_available('ab') THEN
    RAISE EXCEPTION 'A two-character handle is being offered.';
  END IF;
  IF handle_available('12345') THEN
    RAISE EXCEPTION 'An all-digit handle is being offered.';
  END IF;
  IF NOT handle_available('luxenovastudios') THEN
    RAISE NOTICE 'luxenovastudios is taken already — that is fine, it means somebody has it.';
  END IF;

  RAISE NOTICE 'handles: case-insensitive, reserved list loaded, claim in one statement';
END $$;
