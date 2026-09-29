/**
 * Reading a notification that doesn't point at one thing — "What's new in
 * Signal", "Welcome to Signal". Tapping those used to navigate to the page
 * you were already on, i.e. do nothing. Now they open here, in full, with a
 * button to the page they mention when there is one.
 */
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { AppNotification } from '../../types';
import { fmtStamp } from '../../lib/clock';
import { t } from '../../lib/i18n';

export default function NotificationReader({ n, onClose, onGo }: { n: AppNotification | null; onClose: () => void; onGo?: (n: AppNotification) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!n) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n, onClose]);
  if (!n) return null;
  return (
    <div role="presentation" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)' as unknown as number, background: 'var(--lt-scrim, rgba(0,0,0,0.55))', display: 'grid', placeItems: 'center', padding: 16 }}>
      <section role="dialog" aria-modal="true" aria-label={n.title} onClick={e => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 520, borderRadius: 'var(--r-card)', background: 'var(--bg-base)', border: '1px solid var(--border)', padding: 24, boxShadow: 'var(--lt-shadow-modal, 0 30px 80px rgba(0,0,0,0.5))' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.25 }}>{n.title}</h2>
          <button ref={closeRef} type="button" className="icon-btn icon-btn--sm" onClick={onClose} aria-label={t('Close')}><X size={15} /></button>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--text-faint)' }}>{fmtStamp(n.created_at)}</p>
        {n.message && (
          <p style={{ margin: '14px 0 0', fontSize: 15, lineHeight: 1.65, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{n.message}</p>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 20, flexWrap: 'wrap' }}>
          {onGo && n.action_label && (
            <button type="button" onClick={() => onGo(n)}
              style={{ minHeight: 42, padding: '0 18px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
              {n.action_label}
            </button>
          )}
          <button type="button" onClick={onClose}
            style={{ minHeight: 42, padding: '0 16px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
            {t('Got it')}
          </button>
        </div>
      </section>
    </div>
  );
}
