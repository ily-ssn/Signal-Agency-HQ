/**
 * Send feedback — what a creator explicitly wants to tell Signal.
 *
 * Separate jobs, separate tools: Sentry catches technical errors, PostHog
 * shows behaviour (with consent), and this is the person's own words. It
 * rides the existing report_bug RPC (kind 'feedback'), which is rate-limited
 * and already alerts staff and lands on the Bugs page.
 *
 * Context attached is deliberately thin and non-personal: the page, the
 * build, and a device class — never the URL's query string, form contents,
 * or anything on screen.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Loader2 } from 'lucide-react';
import { reportBug } from '../../lib/db';
import { toast } from './Toaster';
import { t, tk } from '../../lib/i18n';

const CATEGORIES = ['Bug', 'Suggestion', 'Something confusing', 'Other'] as const;
// Display keys for the stored category values above.
tk('Bug'); tk('Suggestion'); tk('Something confusing'); tk('Other');

function deviceClass(): string {
  const w = window.innerWidth;
  return w < 640 ? 'phone' : w < 1024 ? 'tablet' : 'desktop';
}

export default function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Bug');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setTimeout(() => areaRef.current?.focus(), 60);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, onClose]);

  async function send() {
    if (text.trim().length < 5) { setError(t('A few words, so we know what you mean.')); return; }
    setBusy(true); setError('');
    const id = await reportBug({
      kind: 'feedback',
      message: `${category}: ${text.trim().slice(0, 140)}`,
      note: text.trim().slice(0, 4000),
      context: {
        category,
        page: window.location.pathname,
        build: import.meta.env.MODE,
        device: deviceClass(),
        at: new Date().toISOString(),
      },
    });
    setBusy(false);
    if (!id) { setError(t('That didn’t send. Try again in a moment — nothing you wrote has been lost.')); return; }
    setText(''); setCategory('Bug');
    onClose();
    toast(t('Thanks — your feedback is with the Signal team'));
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-modal="true" aria-labelledby="feedback-title" onClick={onClose}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)', background: 'var(--lt-scrim, rgba(0,0,0,0.6))', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 16 }}>
          <motion.div onClick={e => e.stopPropagation()}
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            style={{ width: '100%', maxWidth: 480, margin: 'auto', background: 'var(--surface-card)', border: '1px solid var(--lt-line-hi, rgba(255,255,255,0.12))',
                     borderRadius: 'var(--r-card)', padding: 24, display: 'grid', gap: 16, boxShadow: 'var(--lt-shadow-modal, 0 24px 64px rgba(0,0,0,0.5))', color: 'var(--lt-text, #f4f4f5)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h2 id="feedback-title" style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{t('Send feedback')}</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--lt-text-dim, rgba(244,244,245,0.6))', lineHeight: 1.55 }}>
                  {t('Tell us what broke, what confused you, or what would make Signal better. A person reads every one.')}
                </p>
              </div>
              <button onClick={onClose} aria-label={t('Close')} style={{ background: 'none', border: 'none', color: 'var(--lt-text-faint, rgba(244,244,245,0.5))', cursor: 'pointer', padding: 4 }}>
                <X size={18} aria-hidden />
              </button>
            </div>
            <div role="radiogroup" aria-label={t('What kind of feedback')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {CATEGORIES.map(c => (
                <button key={c} role="radio" aria-checked={category === c} onClick={() => setCategory(c)}
                  style={{ minHeight: 36, padding: '0 14px', borderRadius: 'var(--r-pill)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600,
                           border: `1px solid ${category === c ? 'var(--lt-focus, #2dd4bf)' : 'var(--lt-line-hi, rgba(255,255,255,0.12))'}`,
                           background: category === c ? 'var(--accent-dim)' : 'transparent', color: category === c ? 'var(--lt-text, #f4f4f5)' : 'var(--lt-text-dim, rgba(244,244,245,0.6))' }}>
                  {t(c)}
                </button>
              ))}
            </div>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--lt-text-faint, rgba(244,244,245,0.5))' }}>{t('What happened?')}</span>
              <textarea ref={areaRef} value={text} onChange={e => { setText(e.target.value); setError(''); }} maxLength={4000} rows={5}
                placeholder={category === 'Bug' ? t('What were you trying to do, and what happened instead?') : t('Tell us in your own words.')}
                style={{ background: 'var(--surface-inset)', border: '1px solid var(--lt-line-hi, rgba(255,255,255,0.1))', borderRadius: 'var(--r-inner)', padding: '10px 12px', color: 'var(--lt-text, #f4f4f5)',
                         fontSize: 15, fontFamily: 'inherit', resize: 'vertical', outline: 'none' }} />
            </label>
            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--lt-text-faint, rgba(244,244,245,0.4))' }}>{t('We attach the page you’re on and your device type — nothing else.')}</p>
            {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--lt-danger, #f0685e)' }}>{error}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={onClose} style={{ minHeight: 42, padding: '0 16px', borderRadius: 'var(--r-pill)', border: '1px solid var(--lt-line-hi, rgba(255,255,255,0.12))', background: 'transparent', color: 'var(--lt-text, #f4f4f5)', fontFamily: 'inherit', fontWeight: 600, cursor: 'pointer' }}>{t('Cancel')}</button>
              <button onClick={send} disabled={busy}
                style={{ minHeight: 42, padding: '0 18px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontFamily: 'inherit', fontWeight: 700, cursor: busy ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {busy && <Loader2 size={14} className="animate-spin" aria-hidden />}
                {busy ? t('Sending') : t('Send feedback')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
