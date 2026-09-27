/**
 * Who else on the team is in the dashboard, and on which record.
 *
 * AgencyLayout sends one heartbeat every 30 seconds while the tab is visible
 * (and on every page change); the reply is the list of colleagues seen in
 * the last 90 seconds. Pages ask `useOthersHere(page, id)` to show "Eirine is
 * also on this application" before two people decide the same thing.
 */
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { touchPresence, type Present } from '../../lib/admin';

const Ctx = createContext<Present[]>([]);
export const PresenceProvider = Ctx.Provider;

const RECORD_EVENT = 'signal:presence-record';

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

export function usePresenceHeartbeat(page: string, routeRecord: string | null): Present[] {
  const [others, setOthers] = useState<Present[]>([]);
  const [local, setLocal] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setLocal((e as CustomEvent<string | null>).detail);
    window.addEventListener(RECORD_EVENT, on);
    return () => window.removeEventListener(RECORD_EVENT, on);
  }, []);
  const record = local ?? routeRecord;
  const where = useRef({ page, record });
  where.current = { page, record };

  useEffect(() => {
    let live = true;
    const beat = () => {
      if (document.visibilityState !== 'visible') return;
      void touchPresence(where.current.page, where.current.record).then(o => { if (live) setOthers(o); });
    };
    beat();
    const t = setInterval(beat, 60_000); // 60s: enough to see a colleague, gentle on a busy day
    document.addEventListener('visibilitychange', beat);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', beat); };
  }, []);

  // A page change is news worth sending now, not in up to 30 seconds.
  useEffect(() => {
    let live = true;
    void touchPresence(page, record).then(o => { if (live) setOthers(o); });
    return () => { live = false; };
  }, [page, record]);

  // Leaving: clear the row so a closed tab does not linger for 90 seconds.
  useEffect(() => {
    const bye = () => { void touchPresence(null); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, []);

  return others;
}

export function useOthersHere(page: string, record?: string | null): Present[] {
  const all = useContext(Ctx);
  return all.filter(p => p.page === page && (record == null || p.record_id === record));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

/** "Eirine is also viewing this" — or nothing at all. */
export function AlsoHere({ page, record, what = 'this' }: { page: string; record?: string | null; what?: string }) {
  const here = useOthersHere(page, record);
  if (!here.length) return null;
  const names = here.map(h => h.full_name.split(' ')[0]);
  const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return (
    <div role="status" style={{
      display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 999,
      background: 'rgba(245,165,36,0.1)', border: '1px solid rgba(245,165,36,0.3)', color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 600,
    }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 99, background: 'var(--warning, #f5a524)' }} />
      {who} {here.length === 1 ? 'is' : 'are'} also viewing {what}
    </div>
  );
}
