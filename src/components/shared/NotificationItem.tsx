/**
 * One notification row, used by the bell dropdown on both sides of the
 * product (and its tone/avatar by the Notifications page). The two layouts
 * had their own copies, with their own colour maps — the same notification
 * looked different depending on who opened it.
 */
import React from 'react';
import type { AppNotification } from '../../types';
import { t } from '../../lib/i18n';

/** What each notification type is tinted with. Flat tokens only. */
export const NOTIF_TONE: Record<string, string> = {
  deal: 'var(--accent)', content: 'var(--accent)', growth: 'var(--accent)', opportunity: 'var(--accent)',
  payment: 'var(--success)', success: 'var(--success)',
  training: 'var(--warning)', negotiation: 'var(--warning)', warning: 'var(--warning)',
  info: 'var(--text-secondary)',
};
const toneOf = (type: string) => NOTIF_TONE[type] ?? NOTIF_TONE.info;

export function notifTimeAgo(iso: string): string {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return t('{n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.floor(h / 24) });
}

/**
 * The round mark at the start of a row: the icon of the page it opens when
 * there is one (a handshake for Proposals), else the title's first letter.
 * A tint of the type's colour behind ink/paper text — never white on a fill.
 */
export function NotificationAvatar({ n, size = 38, icon: Icon }: { n: Pick<AppNotification, 'title' | 'type'>; size?: number; icon?: React.ElementType | null }) {
  const tone = toneOf(n.type);
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: 'var(--r-pill)', flexShrink: 0,
      background: `color-mix(in srgb, ${tone} 22%, var(--bg-elevated))`,
      border: `1px solid color-mix(in srgb, ${tone} 45%, transparent)`,
      display: 'grid', placeItems: 'center', color: 'var(--text-primary)',
      fontSize: Math.round(size * 0.38), fontWeight: 800,
    }}>
      {Icon ? <Icon size={Math.round(size * 0.45)} strokeWidth={2} /> : n.title.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function NotificationItem({ n, onOpen, last, icon }: {
  key?: React.Key;
  n: AppNotification;
  onOpen: (n: AppNotification) => void;
  last?: boolean;
  icon?: React.ElementType | null;
}) {
  return (
    <button type="button" onClick={() => onOpen(n)} className="row-hover"
      style={{
        width: '100%', textAlign: 'start', display: 'flex', alignItems: 'flex-start', gap: 12,
        padding: '13px 18px', border: 'none', borderRadius: 0, fontFamily: 'inherit', cursor: 'pointer',
        borderBottom: last ? 'none' : '1px solid var(--border)',
        background: n.is_read ? 'transparent' : 'var(--lt-accent-wash, rgba(255,255,255,0.04))',
      }}>
      <NotificationAvatar n={n} icon={icon} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <span style={{
            fontSize: 13, lineHeight: '17px', fontWeight: n.is_read ? 500 : 700,
            color: n.is_read ? 'var(--text-secondary)' : 'var(--text-primary)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0,
          }}>
            {n.title}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-faint)', flexShrink: 0, paddingTop: 1 }}>{notifTimeAgo(n.created_at)}</span>
        </span>
        {n.message && (
          <span style={{
            display: '-webkit-box', marginTop: 2, fontSize: 12, lineHeight: '16px', color: 'var(--text-faint)',
            WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          } as React.CSSProperties}>
            {n.message}
          </span>
        )}
      </span>
      {!n.is_read && <span aria-label={t('Unread')} style={{ width: 8, height: 8, borderRadius: 'var(--r-pill)', flexShrink: 0, marginTop: 5, background: 'var(--accent)' }} />}
    </button>
  );
}
