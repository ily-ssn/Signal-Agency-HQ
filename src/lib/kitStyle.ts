/**
 * The creator's own touch on their media kit: an accent colour and a grid of
 * posts. Stored in profiles.media_kit (creator-editable, read publicly by
 * public_media_kit), so EVERYTHING here is validated at render time — a
 * creator can write any JSON into their own row, and this is a page brands
 * open.
 *
 *   accent  one of a curated palette, never free hex. Every swatch is light
 *           enough to carry ink text and to read on the ink band, so no choice
 *           can make the kit illegible.
 *   posts   https links to Instagram, TikTok or YouTube only, and thumbnails
 *           only from Signal's own public image bucket.
 */

export interface KitAccent { id: string; label: string; hex: string }

export const KIT_ACCENTS: readonly KitAccent[] = [
  { id: 'lime',   label: 'Signal lime', hex: '#cff723' },
  { id: 'blush',  label: 'Blush',       hex: '#f6b9c9' },
  { id: 'peach',  label: 'Peach',       hex: '#ffb88c' },
  { id: 'butter', label: 'Butter',      hex: '#ffe27a' },
  { id: 'mint',   label: 'Mint',        hex: '#9eefc5' },
  { id: 'sky',    label: 'Sky',         hex: '#a3d5ff' },
  { id: 'lilac',  label: 'Lilac',       hex: '#cdbbff' },
] as const;

export const DEFAULT_ACCENT = KIT_ACCENTS[0];

/** The palette entry for a stored id; anything else falls back to Signal lime. */
export function kitAccent(id: unknown): KitAccent {
  return KIT_ACCENTS.find(a => a.id === id) ?? DEFAULT_ACCENT;
}

export type PostPlatform = 'instagram' | 'tiktok' | 'youtube';

export interface KitPost {
  /** The post itself, opened in a new tab. */
  url: string;
  /** A thumbnail uploaded to Signal (avatars bucket). */
  image: string;
  likes?: number | null;
  views?: number | null;
}

export const MAX_POSTS = 6;

const HOSTS: Record<PostPlatform, RegExp> = {
  instagram: /^(www\.)?instagram\.com$/i,
  tiktok: /^(www\.|vm\.|m\.)?tiktok\.com$/i,
  youtube: /^((www|m)\.)?youtube\.com$|^youtu\.be$/i,
};

/** Which platform a link is on, or null if it is not an allowed https post link. */
export function postPlatform(url: string): PostPlatform | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    for (const [p, re] of Object.entries(HOSTS) as [PostPlatform, RegExp][]) if (re.test(u.hostname)) return p;
    return null;
  } catch {
    return null;
  }
}

/** Only images Signal itself stores: `<supabase>/storage/v1/object/public/avatars/...`. */
export function isSignalImage(url: string, supabaseUrl: string | undefined): boolean {
  if (!supabaseUrl || typeof url !== 'string') return false;
  const base = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/avatars/`;
  return url.startsWith(base) && !url.slice(base.length).includes('..');
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);

/** The posts that are safe to show, in order, at most six. */
export function safePosts(raw: unknown, supabaseUrl: string | undefined): (KitPost & { platform: PostPlatform })[] {
  if (!Array.isArray(raw)) return [];
  const out: (KitPost & { platform: PostPlatform })[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const { url, image, likes, views } = p as Record<string, unknown>;
    if (typeof url !== 'string' || typeof image !== 'string') continue;
    const platform = postPlatform(url);
    if (!platform || !isSignalImage(image, supabaseUrl)) continue;
    out.push({ url, image, likes: count(likes), views: count(views), platform });
    if (out.length === MAX_POSTS) break;
  }
  return out;
}
