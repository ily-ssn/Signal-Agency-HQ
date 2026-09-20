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
  /**
   * Whether this account is actually allowed into the app.
   *
   * WITHOUT THIS, A REJECTED CREATOR SAW THE DASHBOARD. The hint recorded
   * only the role, so the pre-paint skeleton drew the full creator sidebar —
   * real nav, real chrome — for the fraction of a second before the profile
   * loaded and the "Not approved" screen replaced it. A skeleton that looks
   * exactly like the app IS the app, as far as the person looking at it is
   * concerned.
   */
  approved?: boolean;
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
      // Must be carried through. This function rebuilds the hint field by
      // field to sanitise whatever is in storage, so a field omitted here is
      // a field that never reaches the caller — and shouldPrepaintShell
      // treats a missing `approved` as NOT approved, which silently disabled
      // the pre-paint for everybody rather than only for rejected accounts.
      // Strict true: anything else, including a string "true", is not.
      approved: parsed.approved === true,
    };
  } catch {
    return null;
  }
}

export function writeSessionHint(profile: Profile): void {
  try {
    const existing = readSessionHint();
    // Staff have no approval_status; an absent one means approved. A creator
    // who is pending or rejected is explicitly not.
    const approved = profile.approval_status === undefined
      || profile.approval_status === null
      || profile.approval_status === 'approved';

    const hint: SessionHint = {
      role: profile.role,
      full_name: profile.full_name ?? '',
      avatar_url: profile.avatar_url ?? null,
      page: existing?.page,       // preserve last page across re-hydrations
      approved,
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
  const hint = readSessionHint();
  // FAILS CLOSED, and deliberately so. A hint written before this field
  // existed has `approved` undefined, which is treated as NOT approved: the
  // cost is one neutral spinner for an existing user, and the alternative is
  // showing the dashboard chrome to someone who is not allowed in.
  if (!hint || hint.approved !== true) return null;
  return hint;
}
