/**
 * Signal — session hint cache
 *
 * A tiny, non-authoritative snapshot of the last signed-in user, kept so the
 * app can paint its real chrome the instant a returning user loads the page,
 * instead of showing a full-screen logo while Supabase restores the session
 * and the profile is fetched.
 *
 * SECURITY: this is presentation only. Nothing here grants access to
 * anything. The role is used solely to decide which navigation to draw
 * during hydration; every byte of real data still comes from RLS-protected
 * queries made with the verified session. A tampered hint can change which
 * skeleton is painted for a few hundred milliseconds and nothing else —
 * once the real profile resolves it replaces the hint entirely, and if there
 * is no valid session the user lands on the login screen as usual.
 */

import type { Profile, UserRole } from '../types';

const HINT_KEY = 'signal_session_hint';
// Supabase persists its session under this key (see supabaseClient.ts).
// Its presence tells us a returning user is likely to be restored.
const SUPABASE_TOKEN_KEY = 'signal-auth-token';

export interface SessionHint {
  role: UserRole;
  full_name: string;
  avatar_url?: string | null;
  /** Last page the user was on, so we can skeleton the right layout. */
  page?: string;
}

/** True when Supabase has a stored session to restore. */
export function hasStoredSession(): boolean {
  try {
    return !!window.localStorage.getItem(SUPABASE_TOKEN_KEY);
  } catch {
    return false;   // private mode / blocked storage
  }
}

export function readSessionHint(): SessionHint | null {
  try {
    const raw = window.localStorage.getItem(HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionHint>;
    if (!parsed || typeof parsed.role !== 'string') return null;
    return {
      role: parsed.role as UserRole,
      full_name: typeof parsed.full_name === 'string' ? parsed.full_name : '',
      avatar_url: typeof parsed.avatar_url === 'string' ? parsed.avatar_url : null,
      page: typeof parsed.page === 'string' ? parsed.page : undefined,
    };
  } catch {
    return null;
  }
}

export function writeSessionHint(profile: Profile): void {
  try {
    const existing = readSessionHint();
    const hint: SessionHint = {
      role: profile.role,
      full_name: profile.full_name ?? '',
      avatar_url: profile.avatar_url ?? null,
      page: existing?.page,       // preserve last page across re-hydrations
    };
    window.localStorage.setItem(HINT_KEY, JSON.stringify(hint));
  } catch { /* storage unavailable — skeleton simply won't pre-paint */ }
}

/** Remember the page the user is on, so a refresh returns them to it. */
export function rememberPage(page: string): void {
  try {
    const existing = readSessionHint();
    if (!existing) return;
    window.localStorage.setItem(HINT_KEY, JSON.stringify({ ...existing, page }));
  } catch { /* noop */ }
}

export function clearSessionHint(): void {
  try { window.localStorage.removeItem(HINT_KEY); } catch { /* noop */ }
}

/**
 * Whether we should paint the app shell rather than a splash while the
 * session resolves: only when a real stored session AND a hint exist.
 */
export function shouldPrepaintShell(): SessionHint | null {
  if (!hasStoredSession()) return null;
  return readSessionHint();
}
