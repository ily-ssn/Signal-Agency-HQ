-- ═══════════════════════════════════════════════════════════════════════════
--  039 — The avatars bucket's rules, in the repository and on the server
--        (idempotent — safe to re-run)
--
--  THE GAP. No migration created the `avatars` bucket or any policy on it:
--  whatever exists was made by hand in the dashboard and has never been
--  reviewed. Every rule the app relies on lived in the BROWSER only
--  (src/lib/uploadImage.ts):
--
--    · each file goes under <user id>/ so nobody overwrites anyone else's;
--    · JPG, PNG, WebP and GIF only — never SVG, which can carry script;
--    · under 4 MB.
--
--  None of that binds a caller who uses the storage API directly with their
--  own session. If the dashboard policy is the common "authenticated users
--  can upload to avatars", any signed-in account can replace any creator's
--  profile picture or media-kit banner — images shown to brands — or host
--  arbitrary SVG and large files on Signal's public bucket.
--
--  THE FIX. The same three rules, enforced by Storage itself:
--    1. Bucket limits: 4 MB, the four image types. The bucket stays public:
--       a media kit is shown to brands, and public URLs are served without
--       any SELECT policy.
--    2. Every API operation — listing, insert, update, delete — only inside
--       the caller's own <auth.uid()>/ folder. There is deliberately NO
--       read-all policy: it would let anyone list every creator's files.
--       (Upsert needs SELECT on the caller's own object, which this gives.)
--    3. Any OTHER write policy mentioning this bucket — the unreviewed
--       dashboard ones — is NOT silently dropped. The script refuses, names
--       it, and applies nothing, so a person decides. OR'd policies mean one
--       permissive leftover would defeat everything above.
--
--  Uploads keep working for the app exactly as it uploads today: it already
--  writes to <user id>/avatar-… and <user id>/banner-…, with upsert.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The bucket, with server-side limits ─────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 4 * 1024 * 1024,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE
  SET public             = true,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ── 2. Own-folder writes ────────────────────────────────────────────────────
DROP POLICY IF EXISTS "avatars: read"            ON storage.objects;
DROP POLICY IF EXISTS "avatars: own folder select" ON storage.objects;
DROP POLICY IF EXISTS "avatars: own folder insert" ON storage.objects;
DROP POLICY IF EXISTS "avatars: own folder update" ON storage.objects;
DROP POLICY IF EXISTS "avatars: own folder delete" ON storage.objects;

CREATE POLICY "avatars: own folder select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "avatars: own folder insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars'
              AND (storage.foldername(name))[1] = auth.uid()::text);

-- upsert: true replaces a file, which is an UPDATE — both sides checked, so
-- a file cannot be moved into or out of somebody else's folder.
CREATE POLICY "avatars: own folder update" ON storage.objects
  FOR UPDATE TO authenticated
  USING      (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "avatars: own folder delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
DECLARE others TEXT;
BEGIN
  SELECT string_agg(format('%s (%s)', policyname, cmd), ', ') INTO others
  FROM pg_policies
  WHERE schemaname = 'storage' AND tablename = 'objects'
    AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
    AND policyname NOT LIKE 'avatars: %'
    AND (COALESCE(qual, '') || COALESCE(with_check, '')) ILIKE '%avatars%';
  IF others IS NOT NULL THEN
    RAISE EXCEPTION 'Other write policies on the avatars bucket: %. They are OR''d with these and may let anyone overwrite anyone''s image. Review and drop them in Storage → Policies, then re-run. Nothing was applied — send this line.', others;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'avatars'
                 AND file_size_limit = 4 * 1024 * 1024
                 AND NOT ('image/svg+xml' = ANY (allowed_mime_types))) THEN
    RAISE EXCEPTION 'avatars bucket limits did not take.';
  END IF;

  RAISE NOTICE 'avatars: public URLs, own-folder list/writes only, 4 MB, JPG/PNG/WebP/GIF';
END $$;
