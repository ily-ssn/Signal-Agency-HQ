/**
 * Keyboard shortcuts for staff. "g" then a letter jumps to a page (the Gmail
 * and GitHub convention), "/" opens search, "?" shows this list. Nothing
 * fires while typing in a field, and nothing uses a modifier the browser or
 * screen reader already owns.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { t, tk } from '../../lib/i18n';

export const GO_KEYS: Record<string, { page: string; label: string }> = {
  o: { page: 'overview', label: tk('Overview') },
  a: { page: 'registrations', label: tk('Applications') },
  r: { page: 'roster', label: tk('Roster') },
  c: { page: 'approval', label: tk('Content Approval') },
  m: { page: 'comms', label: tk('Messages') },
  g: { page: 'growth-inbox', label: tk('Growth Requests') },
  p: { page: 'payouts', label: tk('Payouts') },
  e: { page: 'email', label: tk('Email') },
  b: { page: 'bugs', label: tk('Bugs & Errors') },
  k: { page: 'crm-creators', label: tk('Creators (CRM)') },
};

export function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

export function useShortcuts(opts: { go: (page: string) => void; search: () => void; help: () => void }) {
  const pending = useRef<number | null>(null);
  const o = useRef(opts); o.current = opts;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (pending.current) {
        const hit = GO_KEYS[e.key.toLowerCase()];
        window.clearTimeout(pending.current); pending.current = null;
        if (hit) { e.preventDefault(); o.current.go(hit.page); }
        return;
      }
      if (e.key === 'g') { pending.current = window.setTimeout(() => { pending.current = null; }, 1200); return; }
      if (e.key === '/') { e.preventDefault(); o.current.search(); return; }
      if (e.key === '?') { e.preventDefault(); o.current.help(); }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd style={{ display: 'inline-block', minWidth: 22, padding: '2px 6px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border-hi)', background: 'var(--bg-surface)', fontSize: 12, fontFamily: 'inherit', textAlign: 'center', color: 'var(--text-primary)' }}>{children}</kbd>
);

export default function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, onClose]);
  const rows: [ReactNode, string][] = [
    [<><Kbd>/</Kbd> {t('or')} <Kbd>⌘</Kbd> <Kbd>K</Kbd></>, t('Search or jump anywhere')],
    ...Object.entries(GO_KEYS).map(([k, v]) => [<><Kbd>g</Kbd> <Kbd>{k}</Kbd></>, t(v.label)] as [ReactNode, string]),
    [<Kbd>?</Kbd>, t('Show this list')],
    [<Kbd>Esc</Kbd>, t('Close a panel or dialog')],
  ];
  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" onClick={onClose}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)', background: 'var(--lt-scrim, rgba(0,0,0,0.55))', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <motion.div onClick={e => e.stopPropagation()} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 12, opacity: 0 }}
            style={{ width: '100%', maxWidth: 420, maxHeight: '85dvh', overflowY: 'auto', borderRadius: 'var(--r-card)', background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)', padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 id="shortcuts-title" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Keyboard shortcuts')}</h2>
              <button onClick={onClose} aria-label={t('Close')} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer' }}><X size={16} /></button>
            </div>
            <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '10px 16px', alignItems: 'center' }}>
              {rows.map(([k, label], i) => (
                <div key={i} style={{ display: 'contents' }}>
                  <dt style={{ whiteSpace: 'nowrap' }}>{k}</dt>
                  <dd style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>{label}</dd>
                </div>
              ))}
            </dl>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
