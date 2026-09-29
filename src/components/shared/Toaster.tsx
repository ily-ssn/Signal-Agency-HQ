/**
 * Signal — one quiet toast at a time, for confirmations that matter.
 *
 * `toast('Changes saved')` from anywhere; <Toaster /> is mounted once in
 * main.tsx. An event rather than a context, so a data helper or a realtime
 * callback can confirm something without being inside a provider.
 *
 * Deliberately limited: one visible at a time, a few seconds, an optional
 * single action. It confirms that something happened; it is not a log.
 */
import { useEffect, useState, type Key } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SPRING, INSTANT } from './ui';
import { Check, AlertCircle, Bell } from 'lucide-react';
import { t, useT } from '../../lib/i18n';

type Tone = 'ok' | 'error' | 'info';
interface ToastMsg { id: number; text: string; tone: Tone; action?: { label: string; run: () => void } }

const EVENT = 'signal:toast';
let seq = 0;

export function toast(text: string, tone: Tone = 'ok', action?: ToastMsg['action']) {
  window.dispatchEvent(new CustomEvent<ToastMsg>(EVENT, { detail: { id: ++seq, text, tone, action } }));
}

const ICON = { ok: Check, error: AlertCircle, info: Bell } as const;
const COLOUR = { ok: '#3ecf8e', error: '#f0685e', info: '#cff723' } as const;

/**
 * The success tick draws itself: a stroke traced in ~300ms, the way a hand
 * would make it. A tick that appears instantly is a status; one that is
 * drawn is a confirmation. Instant under reduced motion.
 */
function DrawnCheck({ colour, reduce }: { key?: Key; colour: string; reduce: boolean }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden style={{ flexShrink: 0 }}>
      <motion.circle cx="12" cy="12" r="10" fill="none" stroke={colour} strokeWidth="2" opacity={0.35}
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.32, ease: 'easeOut' }} />
      <motion.path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke={colour} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.32, ease: 'easeOut', delay: 0.18 }} />
    </svg>
  );
}

export default function Toaster() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const reduced = useReducedMotion();
  useT();

  useEffect(() => {
    const on = (e: Event) => setMsg((e as CustomEvent<ToastMsg>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(m => (m?.id === msg.id ? null : m)), msg.action ? 6500 : 3200);
    return () => clearTimeout(t);
  }, [msg]);

  const Icon = msg ? ICON[msg.tone] : Check;
  return (
    <div aria-live={msg?.tone === 'error' ? 'assertive' : 'polite'} role="status"
      style={{ position: 'fixed', left: 0, right: 0, bottom: 'calc(84px + env(safe-area-inset-bottom, 0px))', zIndex: 'var(--z-toast)',
               display: 'flex', justifyContent: 'center', pointerEvents: 'none', padding: '0 16px' }}>
      <AnimatePresence>
        {msg && (
          <motion.div key={msg.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={reduced ? INSTANT : SPRING}
            style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 10, maxWidth: 440,
                     padding: '11px 14px', borderRadius: 'var(--r-inner)', background: '#17171c', border: '1px solid rgba(255,255,255,0.12)',
                     boxShadow: 'var(--lt-shadow-pop, 0 16px 40px rgba(0,0,0,0.45))', color: '#f4f4f5', fontSize: 14, lineHeight: 1.4 }}>
            {msg.tone === 'ok'
              ? <DrawnCheck colour={COLOUR.ok} reduce={!!reduced} key={msg.id} />
              : <Icon size={16} aria-hidden style={{ color: COLOUR[msg.tone], flexShrink: 0 }} />}
            <span style={{ minWidth: 0 }}>{msg.text}</span>
            {msg.action && (
              <button onClick={() => { msg.action!.run(); setMsg(null); }}
                style={{ marginLeft: 4, background: 'none', border: 'none', padding: '4px 2px', color: '#cff723', fontWeight: 700,
                         fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                {msg.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Do something after a short grace period, with Undo.
 *
 * For decisions that notify or email someone (rejecting evidence, asking for
 * an update): nothing is sent until the window closes, so Undo genuinely
 * undoes — there is no email to recall. Safer than a confirmation dialog on
 * every click, and faster for the common case.
 */
// Saves waiting out an Undo window. If the tab is closed or hidden before the
// window ends, they are saved THEN — closing the tab must not silently cancel
// a decision someone made.
const pendingCommits = new Map<number, () => void>();
let nextCommit = 1;
if (typeof window !== 'undefined') {
  const flush = () => { for (const [id, run] of [...pendingCommits]) { pendingCommits.delete(id); run(); } };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

/**
 * Run `commit` after `ms` unless cancelled; runs early if the page goes away.
 * Returns cancel().
 */
export function deferCommit(commit: () => void | Promise<void>, ms = 5000): () => void {
  const id = nextCommit++;
  const run = () => { clearTimeout(timer); pendingCommits.delete(id); void commit(); };
  const timer = setTimeout(run, ms);
  pendingCommits.set(id, run);
  return () => { clearTimeout(timer); pendingCommits.delete(id); };
}

export function withUndo(text: string, commit: () => void | Promise<void>, onUndo?: () => void, ms = 5000): void {
  const cancel = deferCommit(commit, ms);
  toast(text, 'info', {
    label: t('Undo'),
    run: () => { cancel(); onUndo?.(); toast(t('Undone — nothing was sent'), 'ok'); },
  });
}
