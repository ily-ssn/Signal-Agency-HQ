/**
 * One calm line when Signal can't be reached — instead of every page failing
 * on its own with its own error.
 *
 *   offline   the device has no connection (browser online/offline events)
 *   degraded  the device is online but Signal's API or database isn't
 *             answering (checked on load, on refocus, and every 30s only
 *             while something is wrong — never a constant poll)
 *
 * It says what is true and what to expect; it does not pretend changes are
 * queued, because they aren't.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { WifiOff, CloudOff } from 'lucide-react';
import { timeoutSignal } from '../../lib/timeoutSignal';
import { useT } from '../../lib/i18n';

type State = 'ok' | 'offline' | 'degraded';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

async function reachable(): Promise<boolean> {
  const t = (url: string, init?: RequestInit) =>
    fetch(url, { ...init, cache: 'no-store', signal: timeoutSignal(8000) }).then(r => r.status < 500).catch(() => false);
  const checks = [t('/api/health')];
  if (SUPABASE_URL && SUPABASE_KEY && !SUPABASE_URL.includes('placeholder')) {
    checks.push(t(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_KEY } }));
  }
  return (await Promise.all(checks)).every(Boolean);
}

export default function ConnectionBanner() {
  const t = useT();
  const [state, setState] = useState<State>(() => (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'ok'));
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const last = useRef(0);
  const fails = useRef(0);

  // Gentle on purpose: every open tab runs this, so on a busy day it must
  // not add to the load. At most once every two minutes (unless something
  // already failed), backing off 30s → 60s → 120s while the servers are
  // slow, and only saying so after two failed checks in a row.
  const check = useCallback(async (force = false) => {
    if (!navigator.onLine) { setState('offline'); return; }
    if (!force && fails.current === 0 && Date.now() - last.current < 120_000) return;
    last.current = Date.now();
    const ok = await reachable();
    fails.current = ok ? 0 : fails.current + 1;
    setState(ok ? 'ok' : fails.current >= 2 ? 'degraded' : 'ok');
    clearTimeout(timer.current);
    if (!ok) timer.current = setTimeout(() => void check(true), Math.min(30_000 * 2 ** (fails.current - 1), 120_000));
  }, []);

  useEffect(() => {
    const onOnline = () => void check(true);
    const onOffline = () => setState('offline');
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    const first = setTimeout(() => void check(true), 2500);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(first); clearTimeout(timer.current);
    };
  }, [check]);

  return (
    <AnimatePresence>
      {state !== 'ok' && (
        <motion.div role="status" aria-live="polite"
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          style={{ position: 'fixed', top: 'calc(8px + env(safe-area-inset-top, 0px))', left: 0, right: 0, zIndex: 'var(--z-banner)',
                   display: 'flex', justifyContent: 'center', padding: '0 12px', pointerEvents: 'none' }}>
          <div style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 10, maxWidth: 560, padding: '9px 14px',
                        borderRadius: 'var(--r-inner)', background: '#17171c', border: '1px solid rgba(245,165,36,0.35)', color: '#f4f4f5',
                        fontSize: 13.5, lineHeight: 1.45, boxShadow: 'var(--lt-shadow-pop, 0 12px 32px rgba(0,0,0,0.4))' }}>
            {state === 'offline'
              ? <WifiOff size={15} aria-hidden style={{ color: '#f5a524', flexShrink: 0 }} />
              : <CloudOff size={15} aria-hidden style={{ color: '#f5a524', flexShrink: 0 }} />}
            <span>
              {state === 'offline'
                ? t('You’re offline. Signal will reconnect on its own — anything you haven’t saved is still on this page.')
                : t('Signal is having trouble reaching its servers — we’re on it. Try again in a moment.')}
            </span>
            {state === 'degraded' && (
              <button onClick={() => void check()}
                style={{ background: 'none', border: 'none', color: '#cff723', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, whiteSpace: 'nowrap' }}>
                {t('Retry')}
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
