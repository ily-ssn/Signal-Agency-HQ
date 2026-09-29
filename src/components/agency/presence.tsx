/**
 * Who else on the team is in the dashboard, where, and what they just did.
 *
 * LIVE (migration 058): AgencyLayout joins the private 'staff-presence'
 * Realtime channel and tracks {page, record, active/away}. Everyone's
 * dashboard hears the change the moment it happens; nothing is written to
 * the database. The same channel carries "did" broadcasts — "Eirine approved
 * this just now" — which also tell the page to reload what changed.
 *
 * FALLBACK: when the channel does not reach SUBSCRIBED (058 not applied yet,
 * Realtime down, or no answer within a few seconds) it falls back to the old
 * touch_presence heartbeat, once a minute and on every page change. Faces
 * still show; away and "just approved" need the live channel.
 *
 * Pages ask `useOthersHere(page, id)`; `<AlsoHere>` and `<HereFaces>` draw it.
 */
import React, { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { touchPresence, queuesChanged, type Present } from '../../lib/admin';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { leaseChannel } from '../../lib/realtimeChannels';
import { t } from '../../lib/i18n';
import {
  mergePresenceState, fromHeartbeat, idleStatus, parseMoment, pruneMoments, firstName,
  MOMENT_MS, type Moment, type PresenceStatus,
} from '../../lib/livePresence';

const Ctx = createContext<Present[]>([]);
export const PresenceProvider = Ctx.Provider;

const RECORD_EVENT = 'signal:presence-record';
const DID_EVENT = 'signal:presence-did';
const OPEN_EVENT = 'signal:presence-open';
const TOPIC = 'staff-presence';
/** How long to wait for the live channel before using the heartbeat. */
const CONNECT_GRACE_MS = 5_000;

/**
 * For pages that open a record in place rather than in the URL (a message
 * thread, a piece of content): report which one is open, so colleagues see
 * it. Cleared when the page closes it or unmounts.
 */
export function usePresenceRecord(id: string | null | undefined): void {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(RECORD_EVENT, { detail: id ?? null }));
    return () => { window.dispatchEvent(new CustomEvent(RECORD_EVENT, { detail: null })); };
  }, [id]);
}

// ── Active / away ─────────────────────────────────────────────────────────────

/** 'away' after three quiet minutes, or at once when the tab is hidden. */
function useActivityStatus(): PresenceStatus {
  const [status, setStatus] = useState<PresenceStatus>('active');
  useEffect(() => {
    let last = Date.now();
    const hidden = () => document.visibilityState === 'hidden';
    const check = () => setStatus(idleStatus(last, Date.now(), hidden()));
    const poke = () => { last = Date.now(); if (!hidden()) setStatus('active'); };
    const onVis = () => { if (hidden()) check(); else poke(); };
    const opts = { passive: true, capture: true } as const;
    const kinds = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
    for (const k of kinds) window.addEventListener(k, poke, opts);
    document.addEventListener('visibilitychange', onVis);
    const tick = setInterval(check, 15_000);
    return () => {
      for (const k of kinds) window.removeEventListener(k, poke, opts);
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(tick);
    };
  }, []);
  return status;
}

// ── "Just did" moments ────────────────────────────────────────────────────────

let moments: Moment[] = [];
const momentListeners = new Set<() => void>();
let pruneTimer: ReturnType<typeof setTimeout> | null = null;

function setMoments(next: Moment[]) {
  moments = next;
  for (const l of momentListeners) l();
  if (pruneTimer) clearTimeout(pruneTimer);
  pruneTimer = null;
  if (!moments.length) return;
  const soonest = Math.min(...moments.map(m => m.at + MOMENT_MS)) - Date.now();
  pruneTimer = setTimeout(() => setMoments(pruneMoments(moments, Date.now())), Math.max(250, soonest));
}

function useMoments(page: string, record: string | null | undefined): Moment[] {
  const all = useSyncExternalStore(
    l => { momentListeners.add(l); return () => { momentListeners.delete(l); }; },
    () => moments, () => moments,
  );
  return record ? all.filter(m => m.page === page && m.record_id === record) : [];
}

/** The live channel and who we are on it, while SUBSCRIBED. */
let live: { ch: RealtimeChannel; id: string; name: string } | null = null;

function receiveMoment(payload: unknown) {
  const m = parseMoment(payload, Date.now());
  if (!m || m.user_id === live?.id) return;
  setMoments(pruneMoments([m, ...moments], Date.now()));
  window.dispatchEvent(new CustomEvent<Moment>(DID_EVENT, { detail: m }));
  queuesChanged();
}

/**
 * Tell colleagues you just did something to a record: those looking at it
 * see "Sam approved this just now" and their page reloads. Fire-and-forget,
 * and a no-op without the live channel.
 */
export function announce(action: string, page: string, recordId: string | null | undefined): void {
  if (!live || !recordId) return;
  try {
    void live.ch.send({
      type: 'broadcast', event: 'did',
      payload: { type: 'did', user_id: live.id, name: live.name, page, record_id: recordId, action },
    }).catch(() => { /* a missed moment is not an error */ });
  } catch { /* ignore */ }
}

/** Run `onDid` when a colleague acts on something on `page` — usually a reload. */
export function useColleagueDid(page: string, onDid: (m: Moment) => void): void {
  const cb = useRef(onDid);
  cb.current = onDid;
  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent<Moment>).detail;
      if (m?.page === page) cb.current(m);
    };
    window.addEventListener(DID_EVENT, on);
    return () => window.removeEventListener(DID_EVENT, on);
  }, [page]);
}

// ── "Go to where Eirine is" ───────────────────────────────────────────────────

let pendingOpen: { page: string; id: string; at: number } | null = null;

/** Ask `page` to open record `id` once it has loaded (pages that open in place). */
export function requestOpen(page: string, id: string): void {
  pendingOpen = { page, id, at: Date.now() };
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

/**
 * A page that opens records in place calls this; `open(id)` runs once the
 * page is `ready` (its list loaded) if a colleague's face asked for it.
 */
export function useOpenRequest(page: string, ready: boolean, open: (id: string) => void): void {
  const [tick, setTick] = useState(0);
  const cb = useRef(open);
  cb.current = open;
  useEffect(() => {
    const on = () => setTick(x => x + 1);
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, []);
  useEffect(() => {
    const p = pendingOpen;
    if (!ready || !p || p.page !== page) return;
    pendingOpen = null;
    if (Date.now() - p.at < 30_000) cb.current(p.id);
  }, [ready, tick, page]);
}

// ── The layout's side ─────────────────────────────────────────────────────────

export interface PresenceMe { id: string; full_name: string; avatar_url?: string | null; title?: string | null }

/**
 * Join presence for the signed-in staff member and report where they are.
 * Returns everyone else, live or from the fallback heartbeat.
 */
export function usePresenceHeartbeat(page: string, routeRecord: string | null, me?: PresenceMe | null): Present[] {
  const [local, setLocal] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setLocal((e as CustomEvent<string | null>).detail);
    window.addEventListener(RECORD_EVENT, on);
    return () => window.removeEventListener(RECORD_EVENT, on);
  }, []);
  const record = local ?? routeRecord;
  const status = useActivityStatus();
  const selfId = me?.id ?? null;
  const canLive = isSupabaseConfigured && Boolean(selfId);
  const [mode, setMode] = useState<'connecting' | 'live' | 'fallback'>(canLive ? 'connecting' : 'fallback');
  const [liveOthers, setLiveOthers] = useState<Present[]>([]);
  const [beatOthers, setBeatOthers] = useState<Present[]>([]);
  const chRef = useRef<RealtimeChannel | null>(null);
  const beaten = useRef(false);
  const where = useRef({ page, record });
  where.current = { page, record };
  const who = useRef(me);
  who.current = me;

  // The live channel.
  useEffect(() => {
    if (!canLive || !selfId) { setMode('fallback'); return; }
    let on = true;
    const grace = setTimeout(() => { if (on) setMode(m => (m === 'connecting' ? 'fallback' : m)); }, CONNECT_GRACE_MS);
    const lease = leaseChannel(TOPIC, { presenceKey: selfId, events: ['did'] }, {
      onStatus: (s, ch) => {
        if (!on) return;
        if (s === 'SUBSCRIBED') {
          chRef.current = ch;
          live = { ch, id: selfId, name: firstName(who.current?.full_name) || t('A colleague') };
          setMode('live');
        } else {
          chRef.current = null;
          live = null;
          setMode('fallback');
        }
      },
      onSync: ch => { if (on) setLiveOthers(mergePresenceState(ch.presenceState() as Record<string, unknown[]>, selfId)); },
      onBroadcast: (event, payload) => { if (on && event === 'did') receiveMoment(payload); },
    });
    return () => {
      on = false;
      clearTimeout(grace);
      const ch = chRef.current;
      chRef.current = null;
      if (live?.id === selfId) live = null;
      if (ch) void ch.untrack().catch(() => { /* leaving anyway */ });
      lease.release();
    };
  }, [canLive, selfId]);

  // Live: say where we are whenever it changes.
  const name = me?.full_name ?? '';
  const avatar = me?.avatar_url ?? null;
  const title = me?.title ?? null;
  useEffect(() => {
    const ch = chRef.current;
    if (mode !== 'live' || !ch || !selfId) return;
    void ch.track({
      user_id: selfId, full_name: name, avatar_url: avatar, title,
      page, record_id: record ?? null, status, at: new Date().toISOString(),
    }).catch(() => { /* the next change tries again */ });
  }, [mode, selfId, name, avatar, title, page, record, status]);

  // Fallback: the heartbeat, every minute while the tab is visible…
  useEffect(() => {
    if (mode !== 'fallback') return;
    let on = true;
    const beat = () => {
      if (document.visibilityState !== 'visible') return;
      beaten.current = true;
      void touchPresence(where.current.page, where.current.record)
        .then(o => { if (on) setBeatOthers(fromHeartbeat(o, selfId)); });
    };
    const t = setInterval(beat, 60_000); // gentle on a busy day
    document.addEventListener('visibilitychange', beat);
    return () => { on = false; clearInterval(t); document.removeEventListener('visibilitychange', beat); };
  }, [mode, selfId]);

  // …and at once on a page change, which is news worth sending now.
  useEffect(() => {
    if (mode !== 'fallback') return;
    let on = true;
    beaten.current = true;
    void touchPresence(page, record).then(o => { if (on) setBeatOthers(fromHeartbeat(o, selfId)); });
    return () => { on = false; };
  }, [mode, page, record, selfId]);

  // Leaving: go at once rather than lingering for 90 seconds.
  useEffect(() => {
    const bye = () => {
      const ch = chRef.current;
      if (ch) void ch.untrack().catch(() => { /* closing */ });
      if (beaten.current) void touchPresence(null);
    };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, []);

  return mode === 'live' ? liveOthers : mode === 'fallback' ? beatOthers : [];
}

export function useOthersHere(page: string, record?: string | null): Present[] {
  const all = useContext(Ctx);
  return all.filter(p => p.page === page && (record == null || p.record_id === record));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

/** "Eirine", "Eirine and Sam", "Eirine, Sam and Jo". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return t('{a} and {b}', { a: names.slice(0, -1).join(', '), b: names[names.length - 1] });
}

/** "Eirine is reviewing this" / "Eirine and Sam are reviewing this". */
export function reviewingText(here: Present[]): string {
  const names = here.map(h => firstName(h.full_name) || h.full_name);
  return names.length === 1
    ? t('{name} is reviewing this', { name: names[0] })
    : t('{names} are reviewing this', { names: joinNames(names) });
}

/** Every action a page announces, as a sentence. The English is the key. */
const DID_TEXT: Record<string, string> = {
  approved: '{name} approved this just now',
  declined: '{name} declined this just now',
  more_info: '{name} asked for more information just now',
  noted: '{name} added a note just now',
  reset: '{name} reopened this just now',
  deleted: '{name} deleted this just now',
  revision_requested: '{name} asked for changes just now',
  replied: '{name} replied just now',
  answered: '{name} answered this just now',
  in_progress: '{name} marked this as being worked on just now',
  closed: '{name} closed this just now',
  removed: '{name} removed this creator just now',
  restored: '{name} put this creator back just now',
};

export function momentText(m: Pick<Moment, 'name' | 'action'>): string {
  return t(DID_TEXT[m.action] ?? '{name} updated this just now', { name: firstName(m.name) || m.name });
}

/**
 * "Eirine is reviewing this" — or "Eirine approved this just now" for two
 * minutes after she did — or nothing at all. `what` is kept for callers.
 */
export function AlsoHere({ page, record, style }: { page: string; record?: string | null; what?: string; style?: React.CSSProperties }) {
  const here = useOthersHere(page, record);
  const done = useMoments(page, record);
  const reduce = useReducedMotion();
  if (!here.length && !done.length) return null;
  const doneIds = new Set(done.map(d => d.user_id));
  const still = here.filter(h => !doneIds.has(h.user_id));
  const parts = [...done.slice(0, 2).map(momentText), ...(still.length ? [reviewingText(still)] : [])];
  const fresh = done.length > 0;
  const tone = fresh ? 'var(--success, #3fb950)' : 'var(--warning, #f5a524)';
  return (
    <motion.div
      role="status"
      key={fresh ? `did-${done[0].at}` : 'here'}
      initial={reduce ? false : { opacity: 0, y: 2 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.2 }}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 'var(--r-pill)',
        background: fresh ? 'rgba(63,185,80,0.1)' : 'rgba(245,165,36,0.1)',
        border: `1px solid ${fresh ? 'rgba(63,185,80,0.3)' : 'rgba(245,165,36,0.3)'}`,
        color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 600, ...style,
      }}
    >
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 'var(--r-pill)', background: tone, flexShrink: 0 }} />
      {parts.join(' · ')}
    </motion.div>
  );
}

/** One colleague's face: photo or initials, greyed when away. */
export function Face({ p, size = 20, ring = 'var(--bg-surface)', overlap = 0 }: { p: Present; size?: number; ring?: string; overlap?: number }) {
  const away = p.status === 'away';
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: 'var(--r-pill)', flexShrink: 0, overflow: 'hidden',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      marginLeft: overlap ? -overlap : 0, border: `2px solid ${ring}`, boxSizing: 'border-box',
      background: 'var(--bg-elevated)', color: 'var(--text-primary)',
      fontSize: Math.max(8, Math.round(size * 0.38)), fontWeight: 800,
      opacity: away ? 0.5 : 1, filter: away ? 'grayscale(1)' : undefined,
    }}>
      {p.avatar_url
        ? <img src={p.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : initials(p.full_name)}
    </span>
  );
}

function faceLabel(p: Present, base: string): string {
  return p.status === 'away' ? `${base} · ${t('away')}` : base;
}

/**
 * Faces on a list row: whoever has that record open right now. Nothing when
 * nobody does, so rows stay quiet.
 */
export function HereFaces({ page, record, size = 20 }: { page: string; record: string | null | undefined; size?: number }) {
  const here = useOthersHere(page, record ?? '__none__');
  if (!record || !here.length) return null;
  const shown = here.slice(0, 3);
  const label = here.map(p => faceLabel(p, t('{name} is reviewing this', { name: firstName(p.full_name) || p.full_name }))).join(', ');
  return (
    <span role="img" aria-label={label} title={label}
      style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, paddingLeft: 2 }}>
      {shown.map((p, i) => <React.Fragment key={p.user_id}><Face p={p} size={size} overlap={i ? Math.round(size / 3) : 0} /></React.Fragment>)}
      {here.length > shown.length && (
        <span style={{ width: size, height: size, borderRadius: 'var(--r-pill)', marginInlineStart: -Math.round(size / 3), display: 'grid', placeItems: 'center',
          background: 'var(--bg-elevated)', border: '2px solid var(--bg-base)', color: 'var(--text-primary)', fontSize: Math.round(size * 0.42), fontWeight: 800 }}>
          +{here.length - shown.length}
        </span>
      )}
    </span>
  );
}

/**
 * The top bar: everyone else who is in. Click a face to go where they are.
 * `pageLabel` names a page for the tooltip.
 */
export function PresenceFaces({ others, pageLabel, onGo }: { others: Present[]; pageLabel: (page: string) => string; onGo: (p: Present) => void }) {
  if (!others.length) return null;
  return (
    <div className="flex items-center" role="group"
      aria-label={t('Also online: {names}', { names: others.map(o => o.full_name).join(', ') })}>
      {others.slice(0, 4).map((o, i) => {
        const away = o.status === 'away';
        const tip = faceLabel(o, `${t('Go to where {name} is', { name: firstName(o.full_name) || o.full_name })} — ${pageLabel(o.page)}`);
        return (
          <button key={o.user_id} type="button" onClick={() => onGo(o)} title={tip} aria-label={tip}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold"
            style={{
              marginLeft: i ? -8 : 0, padding: 0, cursor: 'pointer', overflow: 'hidden', position: 'relative',
              background: 'var(--bg-surface)', color: 'var(--text-primary)', fontFamily: 'inherit',
              border: `2px solid ${away ? 'var(--border-hi, #666)' : 'var(--success, #3fb950)'}`,
              opacity: away ? 0.55 : 1, filter: away ? 'grayscale(1)' : undefined, zIndex: 4 - i,
            }}>
            {o.avatar_url
              ? <img src={o.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : initials(o.full_name)}
          </button>
        );
      })}
      {others.length > 4 && (
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', marginLeft: 4 }}>+{others.length - 4}</span>
      )}
    </div>
  );
}
