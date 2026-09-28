/**
 * Signal — a creator's handle, which is also their media kit's address.
 *
 * WHAT WAS WRONG. Registration built the username as the email's local part
 * plus four random digits:
 *
 *     luxenovastudios@gmail.com  ->  luxenovastudios4821
 *
 * The digits were there to dodge collisions, and they cost this: nobody can
 * guess their own link, nobody is ever shown it, and the obvious URL —
 * /kit/luxenovastudios — returns "Creator not found" for an account that
 * plainly exists. A public address that its owner cannot say out loud is not
 * an address.
 *
 * WHAT IT IS NOW. A handle derived from what the creator already told us, in
 * the order they would expect:
 *
 *     1. the social handle they gave at registration — the name they are
 *        already known by, and the one they will say to a brand
 *     2. their name
 *     3. the email's local part
 *
 * Collisions get a readable suffix (`-2`, `-3`), never noise. And the whole
 * thing is theirs to change afterwards, because a handle somebody was
 * assigned is one they will never use.
 */

import { t } from './i18n';

/** Things nobody may claim, because the URL space is shared with them. */
export const RESERVED_HANDLES = new Set([
  'admin', 'administrator', 'api', 'app', 'apps', 'auth', 'billing', 'blog',
  'brand', 'brands', 'contact', 'dashboard', 'docs', 'help', 'home', 'kit',
  'kits', 'login', 'logout', 'media', 'mediakit', 'new', 'null', 'undefined',
  'privacy', 'root', 'settings', 'signal', 'signin', 'signup', 'staff',
  'support', 'team', 'terms', 'test', 'undefined', 'user', 'users', 'www',
]);

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;

/**
 * Turn anything a person typed into a handle-shaped string.
 *
 * Accents are folded rather than dropped, so "Tariro Moyó" becomes
 * "tariro-moyo" instead of "tariro-moy". A URL cannot carry the accent, and
 * silently deleting the letter is worse than transliterating it.
 */
export function slugifyHandle(input: string | null | undefined): string {
  return String(input ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^@+/, '')
    // A pasted profile URL is a common paste: take the last meaningful part.
    .replace(/^https?:\/\/[^/]+\//, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, HANDLE_MAX)
    .replace(/-+$/, '');
}

export interface HandleProblem {
  ok: false;
  reason: string;
}

export type HandleCheck = { ok: true; handle: string } | HandleProblem;

/** Is this something a creator may have? Says why, in words they can act on. */
export function checkHandle(input: string | null | undefined): HandleCheck {
  const handle = slugifyHandle(input);

  if (!handle) return { ok: false, reason: t('Pick a handle — letters and numbers.') };
  if (handle.length < HANDLE_MIN) {
    return { ok: false, reason: t('A handle needs at least {n} characters.', { n: HANDLE_MIN }) };
  }
  if (handle.length > HANDLE_MAX) {
    return { ok: false, reason: t('Keep it under {n} characters.', { n: HANDLE_MAX }) };
  }
  if (RESERVED_HANDLES.has(handle)) {
    return { ok: false, reason: t('That one is reserved by Signal. Try another.') };
  }
  if (/^\d+$/.test(handle)) {
    return { ok: false, reason: 'A handle needs some letters in it.' };
  }
  return { ok: true, handle };
}

/**
 * The handle to offer somebody, from what they have already given.
 *
 * `taken` is checked case-insensitively, because "Yomi" and "yomi" being two
 * different media kits is an ambiguity nobody wants to debug at the point a
 * brand opens the wrong one.
 */
export function suggestHandle(
  from: { socialHandle?: string | null; fullName?: string | null; email?: string | null },
  taken: Iterable<string> = [],
): string {
  const used = new Set([...taken].map(t => String(t).toLowerCase()));

  const seeds = [
    from.socialHandle,
    from.fullName,
    (from.email ?? '').split('@')[0],
  ];

  let base = '';
  for (const seed of seeds) {
    const c = checkHandle(seed);
    if (c.ok) { base = c.handle; break; }
    // Too short or reserved is not a reason to skip the seed entirely —
    // "Ada" is a fine name and a fine handle once it is long enough.
    const slug = slugifyHandle(seed);
    if (slug && !base) base = slug;
  }

  if (!base || base.length < HANDLE_MIN) base = `creator-${base}`.slice(0, HANDLE_MAX);
  if (RESERVED_HANDLES.has(base)) base = `${base}-1`;

  if (!used.has(base.toLowerCase())) return base;

  // Readable, not random: the second Yomi is yomi-2, not yomi4821.
  for (let n = 2; n < 500; n++) {
    const candidate = `${base.slice(0, HANDLE_MAX - String(n).length - 1)}-${n}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  // Five hundred people called the same thing is not a collision, it is a
  // bug elsewhere — but never return something already taken.
  return `${base.slice(0, 20)}-${Date.now().toString(36)}`;
}

/** The public address, for showing and copying. */
export function mediaKitUrl(handle: string, origin?: string): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://withsignal.agency');
  return `${base}/kit/${handle}`;
}

/**
 * Was this handle made from the person's email rather than chosen? Covers the
 * old registration (local part + four digits) and the email fallback
 * (local part, or local part + "-2"). Used to invite them to pick their own.
 */
export function looksLikeEmailHandle(username: string | null | undefined, email: string | null | undefined): boolean {
  const u = String(username ?? '').toLowerCase();
  const local = slugifyHandle(String(email ?? '').split('@')[0]);
  if (!u || !local) return false;
  return u === local || new RegExp(`^${local.replace(/[-]/g, '\\-')}(-?\\d{1,4})$`).test(u);
}
