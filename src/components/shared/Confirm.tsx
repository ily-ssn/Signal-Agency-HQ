/**
 * Signal — the one way to ask "are you sure?".
 *
 * `await confirmAction({ title, body, confirmLabel, danger, phrase })` from
 * anywhere resolves true/false; <ConfirmHost /> is mounted once in main.tsx
 * (an event, like the toaster, so it works outside any provider). With a
 * `phrase`, the button stays disabled until it is typed — for deletions
 * that can't be undone. Replaces the browser's own confirm()/prompt(),
 * which looked like a different product and couldn't be styled or read in
 * the person's language.
 */
import { useEffect, useRef, useState } from 'react';
import { t } from '../../lib/i18n';

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  danger?: boolean;
  /** When set, the person must type this to enable the button. */
  phrase?: string;
}
interface Pending extends ConfirmOptions { resolve: (ok: boolean) => void }

const EVENT = 'signal:confirm';

export function confirmAction(opts: ConfirmOptions): Promise<boolean> {
  return new Promise(resolve => {
    window.dispatchEvent(new CustomEvent<Pending>(EVENT, { detail: { ...opts, resolve } }));
  });
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function ConfirmHost() {
  const [p, setP] = useState<Pending | null>(null);
  const [typed, setTyped] = useState('');
  const first = useRef<HTMLButtonElement | HTMLInputElement | null>(null);

  useEffect(() => {
    const on = (e: Event) => { setTyped(''); setP((e as CustomEvent<Pending>).detail); };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => { if (p) first.current?.focus(); }, [p]);

  if (!p) return null;
  const close = (ok: boolean) => { p.resolve(ok); setP(null); };
  const ready = !p.phrase || (norm(typed) === norm(p.phrase) && norm(p.phrase).length > 0);

  return (
    <div role="presentation" onClick={() => close(false)} onKeyDown={e => { if (e.key === 'Escape') close(false); }}
      style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)' as unknown as number, background: 'var(--lt-scrim, rgba(0,0,0,0.6))', display: 'grid', placeItems: 'center', padding: 16 }}>
      <section role="alertdialog" aria-modal="true" aria-label={p.title} onClick={e => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 440, borderRadius: 'var(--r-card)', background: 'var(--bg-base)', border: '1px solid var(--border)', padding: 24,
                 boxShadow: 'var(--lt-shadow-modal, 0 24px 64px rgba(0,0,0,0.5))', display: 'grid', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.3 }}>{p.title}</h2>
        {p.body && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--text-secondary)' }}>{p.body}</p>}
        {p.phrase && (
          <label style={{ display: 'grid', gap: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
            <span>{t('Type')} <strong style={{ color: 'var(--text-primary)' }}>{p.phrase}</strong> {t('to confirm')}</span>
            <input ref={el => { first.current = el; }} value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" spellCheck={false}
              onKeyDown={e => { if (e.key === 'Enter' && ready) close(true); }}
              style={{ minHeight: 42, padding: '0 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border-hi)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14, fontFamily: 'inherit' }} />
          </label>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 4 }}>
          <button type="button" ref={el => { if (!p.phrase) first.current = el; }} onClick={() => close(false)}
            style={{ minHeight: 42, padding: '0 16px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
            {t('Cancel')}
          </button>
          <button type="button" disabled={!ready} onClick={() => close(true)}
            // Danger is outlined in the danger colour: white on the dark theme's
            // light red fails contrast, and a filled red shouts.
            style={{ minHeight: 42, padding: '0 18px', borderRadius: 'var(--r-pill)', fontWeight: 800, fontSize: 14, fontFamily: 'inherit',
                     cursor: ready ? 'pointer' : 'not-allowed', opacity: ready ? 1 : 0.45,
                     border: p.danger ? '1.5px solid var(--danger)' : 'none',
                     background: p.danger ? 'transparent' : 'var(--primary)', color: p.danger ? 'var(--danger)' : 'var(--on-primary)' }}>
            {p.confirmLabel ?? t('Confirm')}
          </button>
        </div>
      </section>
    </div>
  );
}
