/**
 * Live presence — the pure part.
 *
 * Staff presence rides a PRIVATE Supabase Realtime channel ('staff-presence',
 * migration 058): each open dashboard tracks where it is and whether its
 * person is at the keyboard, and broadcasts "just approved this" moments.
 * Support threads get a second private channel, 'typing:<creator id>'.
 *
 * Everything here is plain functions — merging presence state, idle→away,
 * the typing throttle, where a colleague is as a URL — so it can be tested
 * without a socket. The React side lives in components/agency/presence.tsx.
 */
import type { Present } from './admin';
import { appPath, isAppPage, type AppPage } from './router';

export type PresenceStatus = 'active' | 'away';

/** What one tab tracks on the 'staff-presence' channel. */
export interface PresenceMeta {
  user_id: string;
  full_name: string;
  avatar_url?: string | null;
  title?: string | null;
  page: string;
  record_id: string | null;
  status: PresenceStatus;
  at: string;
}

/** A colleague acted on a record: "Eirine approved this just now". */
export interface Moment {
  user_id: string;
  name: string;
  page: string;
  record_id: string;
  action: string;
  at: number;
}

/** No pointer, key or scroll for this long and you show as away. */
export const IDLE_MS = 3 * 60_000;
/** How long a "just approved this" stays on the record. */
export const MOMENT_MS = 2 * 60_000;
/** Typing: at most one "still typing" every 2s, and a stop after 4s idle. */
export const TYPING_EVERY_MS = 2_000;
export const TYPING_IDLE_MS = 4_000;
/** A typist we have not heard from in this long has stopped (a lost "stop"). */
export const TYPING_EXPIRE_MS = 6_000;

const str = (v: unknown, max = 200): string | null =>
  typeof v === 'string' && v.length > 0 ? v.slice(0, max) : null;

/**
 * Presence state (key → the metas of each open tab) into one entry per
 * colleague, yourself excluded.
 *
 * Someone with two tabs is shown once: active if ANY tab is active, and at
 * the place they most recently went in an active tab (or, when every tab is
 * away, the most recent one).
 */
export function mergePresenceState(state: Record<string, unknown[]>, selfId: string | null | undefined): Present[] {
  const byUser = new Map<string, PresenceMeta[]>();
  for (const [key, metas] of Object.entries(state ?? {})) {
    for (const raw of Array.isArray(metas) ? metas : []) {
      const m = (raw ?? {}) as Partial<PresenceMeta>;
      const user_id = str(m.user_id, 64) ?? str(key, 64);
      const page = str(m.page, 64);
      if (!user_id || !page || user_id === selfId) continue;
      const meta: PresenceMeta = {
        user_id,
        full_name: str(m.full_name) ?? 'A colleague',
        avatar_url: str(m.avatar_url, 2000),
        title: str(m.title, 80),
        page,
        record_id: str(m.record_id, 64),
        status: m.status === 'away' ? 'away' : 'active',
        at: str(m.at, 40) ?? new Date(0).toISOString(),
      };
      byUser.set(user_id, [...(byUser.get(user_id) ?? []), meta]);
    }
  }
  const out: Present[] = [];
  for (const metas of byUser.values()) {
    const newest = (list: PresenceMeta[]) => list.reduce((a, b) => (b.at > a.at ? b : a));
    const active = metas.filter(m => m.status === 'active');
    const pick = newest(active.length ? active : metas);
    out.push({
      user_id: pick.user_id, full_name: pick.full_name, avatar_url: pick.avatar_url ?? null,
      title: pick.title ?? null, page: pick.page, record_id: pick.record_id,
      seen_at: pick.at, status: active.length ? 'active' : 'away',
    });
  }
  return out.sort((a, b) => a.full_name.localeCompare(b.full_name));
}

/** touch_presence rows (the fallback) in the same shape: you excluded, all active. */
export function fromHeartbeat(rows: Present[], selfId: string | null | undefined): Present[] {
  return (rows ?? []).filter(r => r && r.user_id !== selfId).map(r => ({ ...r, status: r.status ?? 'active' }));
}

/** Away after IDLE_MS without activity, or at once when the tab is hidden. */
export function idleStatus(lastActivity: number, now: number, hidden: boolean, idleMs = IDLE_MS): PresenceStatus {
  return hidden || now - lastActivity >= idleMs ? 'away' : 'active';
}

/** A "did" broadcast, checked — it came over the wire. */
export function parseMoment(payload: unknown, now: number): Moment | null {
  const p = (payload ?? {}) as Record<string, unknown>;
  if (p.type !== 'did') return null;
  const user_id = str(p.user_id, 64);
  const page = str(p.page, 64);
  const record_id = str(p.record_id, 64);
  const action = str(p.action, 40);
  if (!user_id || !page || !record_id || !action) return null;
  return { user_id, name: str(p.name, 120) ?? 'A colleague', page, record_id, action, at: now };
}

/** Moments still worth showing, newest first; one per person per record. */
export function pruneMoments(list: Moment[], now: number, ttl = MOMENT_MS): Moment[] {
  const seen = new Set<string>();
  return [...list].sort((a, b) => b.at - a.at).filter(m => {
    const k = `${m.user_id}|${m.page}|${m.record_id}`;
    if (now - m.at >= ttl || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Where a colleague is, as somewhere this app can go.
 *
 * `id` goes in the URL for pages that address a record there; `open` is a
 * record the page opens in place (a thread, an application), asked for once
 * the page has loaded. Unknown pages give null.
 */
export function presenceTarget(page: string, record: string | null | undefined): { page: AppPage; id: string | null; open: string | null; path: string } | null {
  if (!isAppPage(page)) return null;
  const inUrl = Boolean(record) && appPath(page, record) !== appPath(page);
  return {
    page,
    id: inUrl ? record ?? null : null,
    open: !inUrl && record ? record : null,
    path: appPath(page, inUrl ? record : null),
  };
}

/** First name — how the team refers to each other. */
export function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] || '';
}

// ── Typing ───────────────────────────────────────────────────────────────────

export interface TypingThrottle {
  /** Call on every keystroke. */
  input(): void;
  /** Call on send, blur or leaving: says "stopped" if we had said "typing". */
  stop(): void;
}

/**
 * "Is typing" without a message per keystroke: `typing: true` at most every
 * `every` ms while keys keep coming, `typing: false` after `idle` ms of
 * quiet or on stop(). Timers are injectable so tests need no clock.
 */
export function createTypingThrottle(
  send: (typing: boolean) => void,
  opts: {
    every?: number; idle?: number; now?: () => number;
    setTimer?: (fn: () => void, ms: number) => unknown; clearTimer?: (t: unknown) => void;
  } = {},
): TypingThrottle {
  const every = opts.every ?? TYPING_EVERY_MS;
  const idle = opts.idle ?? TYPING_IDLE_MS;
  const now = opts.now ?? (() => Date.now());
  const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = opts.clearTimer ?? (t => clearTimeout(t as ReturnType<typeof setTimeout>));
  let typing = false;
  let lastSent = -Infinity;
  let timer: unknown = null;
  const stop = () => {
    if (timer != null) { clearTimer(timer); timer = null; }
    if (typing) { typing = false; lastSent = -Infinity; send(false); }
  };
  return {
    input() {
      const t = now();
      if (!typing || t - lastSent >= every) { typing = true; lastSent = t; send(true); }
      if (timer != null) clearTimer(timer);
      timer = setTimer(stop, idle);
    },
    stop,
  };
}

export interface Typist { user_id: string; name: string; role: 'staff' | 'creator'; until: number }

/**
 * Apply one typing broadcast to who is typing. On a creator's thread the
 * creator is whoever the thread belongs to — the role is not taken on trust.
 */
export function applyTyping(list: Typist[], payload: unknown, opts: { selfId: string; creatorId: string; now: number }): Typist[] {
  const p = (payload ?? {}) as Record<string, unknown>;
  const user_id = str(p.user_id, 64);
  if (!user_id || user_id === opts.selfId) return list;
  const rest = list.filter(x => x.user_id !== user_id && x.until > opts.now);
  if (p.typing !== true) return rest;
  return [...rest, {
    user_id, name: str(p.name, 120) ?? '',
    role: user_id === opts.creatorId ? 'creator' : 'staff',
    until: opts.now + TYPING_EXPIRE_MS,
  }];
}
