/**
 * "More" on a phone: every page that isn't in the tab bar, as a grid of
 * tiles grouped the way the desktop sidebar groups them. Without it, pages
 * like Deals or Calendar were reachable on a phone only by searching.
 */
import React from 'react';
import BottomSheet from './BottomSheet';
import { t } from '../../lib/i18n';

export interface MoreItem { id: string; label: string; section?: string; icon: React.ElementType; badge?: boolean }

export default function MoreSheet({ open, onClose, items, active, onPick, footer }: {
  open: boolean; onClose: () => void; items: MoreItem[]; active: string; onPick: (id: string) => void; footer?: React.ReactNode;
}) {
  // Sections carry forward: an item without one belongs to the last named.
  const groups: Array<{ section: string; items: MoreItem[] }> = [];
  for (const it of items) {
    if (it.section || groups.length === 0) groups.push({ section: it.section ?? '', items: [] });
    groups[groups.length - 1].items.push(it);
  }
  return (
    <BottomSheet open={open} onClose={onClose} title={t('All pages')} snapPoints="full">
      <div style={{ padding: '4px 16px calc(20px + env(safe-area-inset-bottom))', display: 'grid', gap: 18 }}>
        {groups.map(g => (
          <section key={g.section || 'top'} aria-label={g.section ? t(g.section) : undefined}>
            {g.section && (
              <h3 style={{ margin: '0 4px 8px', fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>{t(g.section)}</h3>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              {g.items.map(it => {
                const Icon = it.icon;
                const on = it.id === active;
                return (
                  <button key={it.id} type="button" onClick={() => { onPick(it.id); onClose(); }} aria-current={on ? 'page' : undefined}
                    style={{
                      position: 'relative', display: 'grid', justifyItems: 'center', gap: 8, padding: '14px 6px 12px', borderRadius: 'var(--r-card)', cursor: 'pointer',
                      border: `1px solid ${on ? 'var(--lt-accent-line, rgba(255,255,255,0.14))' : 'var(--border)'}`,
                      background: on ? 'var(--accent-dim)' : 'var(--bg-surface)', fontFamily: 'inherit',
                    }}>
                    <span aria-hidden style={{ width: 40, height: 40, borderRadius: 'var(--r-pill)', display: 'grid', placeItems: 'center', background: 'var(--bg-elevated)' }}>
                      <Icon size={19} strokeWidth={1.9} style={{ color: on ? 'var(--accent-text)' : 'var(--text-primary)' }} />
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.2, textAlign: 'center', color: on ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{t(it.label)}</span>
                    {it.badge && <span aria-label={t('New')} style={{ position: 'absolute', top: 10, insetInlineEnd: 12, width: 8, height: 8, borderRadius: 'var(--r-pill)', background: 'var(--accent)' }} />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {footer}
      </div>
    </BottomSheet>
  );
}

/** The fifth tab. Lit when the page you're on lives behind it. */
export function MoreTab({ active, onClick, icon: Icon }: { active: boolean; onClick: () => void; icon: React.ElementType }) {
  return (
    <button type="button" onClick={onClick} className="tab-bar-item" aria-haspopup="dialog" aria-label={t('More pages')}>
      {active && <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: 'var(--r-inner)', background: 'var(--accent-dim)', border: '1px solid var(--lt-accent-line, rgba(255,255,255,0.14))' }} />}
      <Icon size={20} strokeWidth={active ? 2.2 : 1.6} style={{ position: 'relative', zIndex: 1, color: active ? 'var(--accent-text)' : 'var(--text-faint)', opacity: active ? 1 : 0.65 }} />
      <span style={{ position: 'relative', zIndex: 1, fontSize: 10, lineHeight: 1, fontWeight: active ? 700 : 500, color: active ? 'var(--accent-text)' : 'var(--text-faint)', opacity: active ? 1 : 0.65 }}>{t('More')}</span>
    </button>
  );
}
