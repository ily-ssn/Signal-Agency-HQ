/**
 * Signal — upload an image to the public avatars bucket.
 *
 * Extracted because the avatar uploader in Settings was about to be copied
 * verbatim for the banner, and the interesting part of it is the validation,
 * not the upload. Two copies means two places to forget a size check.
 *
 * REPORTS FAILURE HONESTLY. The original avatar "upload" was a one-second
 * setTimeout followed by "Profile picture updated" — nothing was uploaded and
 * nothing was stored. Every path here either returns a URL or an error a
 * person can act on.
 */

import { supabase } from './supabaseClient';
import { t } from './i18n';

/** The bucket both images live in. Public: a media kit is shown to brands. */
const BUCKET = 'avatars';

/**
 * 4MB. Large enough for a phone photo, small enough that a slow connection
 * does not appear to hang — and a banner is displayed at a few hundred
 * pixels tall, so anything bigger is wasted bytes on every page load.
 */
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * An explicit list, not `image/*`.
 *
 * `image/*` accepts SVG, and an SVG is a document that can carry script. It
 * would be served from the same origin as the media kit and rendered in a
 * brand's browser. None of these four can do that.
 */
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

export interface UploadResult {
  ok: boolean;
  url?: string;
  /** Safe to show to the person who chose the file. */
  error?: string;
}

export async function uploadProfileImage(
  userId: string,
  file: File,
  kind: 'avatar' | 'banner' | 'post' | 'campaign',
): Promise<UploadResult> {
  if (!ALLOWED.includes(file.type as typeof ALLOWED[number])) {
    return { ok: false, error: t('Use a JPG, PNG, WebP or GIF.') };
  }
  if (file.size > MAX_BYTES) {
    return { ok: false, error: t('Images must be under 4MB.') };
  }

  // Namespaced by user id, so one person's upload can never overwrite
  // another's however the filename is chosen. Timestamped so a replacement
  // gets a new URL and is not served from a stale CDN cache.
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${userId}/${kind}-${Date.now()}.${ext || 'jpg'}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type });

  if (error) {
    console.error('[upload]', kind, error.message);
    // A missing bucket is the one failure a person cannot fix themselves, so
    // it is named rather than hidden behind "try again".
    if (/bucket/i.test(error.message)) {
      return { ok: false, error: t('Image storage is not set up yet. Tell Signal.') };
    }
    return { ok: false, error: t("Couldn't upload that image. Try again, or a different file.") };
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) return { ok: false, error: t('Uploaded, but the link came back empty.') };
  return { ok: true, url: data.publicUrl };
}
