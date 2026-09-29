/**
 * The one look every AI feature shares, so creators learn it once:
 *   · labelled "AI" with a sparkle, and a line saying it can be wrong
 *   · a button to ask, a spinner while it thinks, a retry if it fails
 *   · the answer never replaces anything — it sits beside the real thing
 * Children render the result; the panel owns asking, waiting and failing.
 */
import { useState, type ReactNode } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Sparkles, Loader2, RotateCcw, ChevronDown } from 'lucide-react';
import type { AiResult } from '../../lib/creatorAi';
import { t } from '../../lib/i18n';

export function AiBadge() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 800, letterSpacing: '0.08em',
                   textTransform: 'uppercase', padding: '2px 7px', borderRadius: 'var(--r-pill)', background: 'var(--accent-dim)', color: 'var(--accent-text)' }}>
      <Sparkles size={10} aria-hidden /> {t('AI')}
    </span>
  );
}

export default function AiPanel<T>({ title, action, run, children, note = t('AI can get things wrong — check it against the real thing.'), startOpen = false, compact = false }: {
  title: string;
  /** The button label, e.g. "Explain this brief". */
  action: string;
  run: () => Promise<AiResult<T>>;
  children: (data: T, again: () => void) => ReactNode;
  note?: string;
  startOpen?: boolean;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(startOpen);

  async function go() {
    setOpen(true); setState('busy'); setError('');
    const r = await run();
    if (r.ok && r.data) { setData(r.data); setState('done'); }
    else { setError(r.error ?? t('No answer this time.')); setState('failed'); }
  }

  return (
    <section aria-label={title} style={{ borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', padding: compact ? 12 : 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <AiBadge />
        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', flex: 1, minWidth: 0 }}>{title}</span>
        {state === 'idle' && (
          <button type="button" onClick={() => void go()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px', borderRadius: 'var(--r-pill)', border: '1px solid var(--accent)',
                     background: 'transparent', color: 'var(--accent-text)', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            <Sparkles size={13} aria-hidden /> {action}
          </button>
        )}
        {state === 'busy' && <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-faint)' }}><Loader2 size={14} className="animate-spin" aria-hidden /> {t('Thinking…')}</span>}
        {(state === 'done' || state === 'failed') && (
          <span style={{ display: 'inline-flex', gap: 4 }}>
            <button type="button" onClick={() => void go()} aria-label={t('{action} again', { action })} title={t('Ask again')}
              style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 8, display: 'grid', placeItems: 'center' }}><RotateCcw size={14} /></button>
            {state === 'done' && (
              <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={open ? t('Hide') : t('Show')}
                style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 8, display: 'grid', placeItems: 'center' }}>
                <ChevronDown size={15} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms' }} />
              </button>
            )}
          </span>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && state === 'done' && data && (
          <motion.div key="body" initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={reduce ? undefined : { opacity: 0, height: 0 }}
            style={{ overflow: 'hidden' }}>
            <div style={{ marginTop: 12, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{children(data, () => void go())}</div>
            <p style={{ margin: '10px 0 0', fontSize: 11.5, color: 'var(--text-faint)' }}>{note}</p>
          </motion.div>
        )}
      </AnimatePresence>
      {state === 'failed' && <p role="alert" style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>{error}</p>}
    </section>
  );
}

/** A tidy list for AI output. */
export function AiList({ items, tone }: { items: string[]; tone?: 'warn' | 'ok' }) {
  if (!items.length) return null;
  return (
    <ul style={{ margin: '4px 0 0', paddingLeft: 18, display: 'grid', gap: 4, color: tone === 'warn' ? 'var(--warning)' : 'var(--text-secondary)' }}>
      {items.map((x, i) => <li key={i}>{x}</li>)}
    </ul>
  );
}
