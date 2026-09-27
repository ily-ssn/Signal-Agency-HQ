/**
 * Collapse bursts of the same kind of alert: three new applications become
 * "3 new applications" rather than three lines. Only unread items that go
 * to the same page are grouped, and only from three up — two stay separate.
 */
import type { AppNotification } from '../types';
import { t, tk } from './i18n';

const LABEL: Record<string, string> = {
  registrations: tk('new applications'),
  roster: tk('analytics submissions to verify'),
  approval: tk('content submissions to review'),
  campaigns: tk('opportunity responses'),
};

export type NotificationItem = AppNotification & { groupIds?: string[] };

export function groupNotifications(list: AppNotification[], min = 3): NotificationItem[] {
  const unreadByPage = new Map<string, AppNotification[]>();
  for (const n of list) {
    if (n.is_read || !n.action_page || !LABEL[n.action_page]) continue;
    unreadByPage.set(n.action_page, [...(unreadByPage.get(n.action_page) ?? []), n]);
  }
  const grouped = new Set<string>();
  const out: NotificationItem[] = [];
  for (const n of list) {
    const bucket = n.action_page ? unreadByPage.get(n.action_page) : undefined;
    if (!n.is_read && bucket && bucket.length >= min) {
      if (grouped.has(n.action_page!)) continue;
      grouped.add(n.action_page!);
      out.push({
        ...n,
        id: `group:${n.action_page}`,
        title: `${bucket.length} ${t(LABEL[n.action_page!])}`,
        message: bucket.slice(0, 3).map(b => b.title).join(' · ') + (bucket.length > 3 ? ` · ${t('and {n} more', { n: bucket.length - 3 })}` : ''),
        action_id: null,
        groupIds: bucket.map(b => b.id),
      });
      continue;
    }
    out.push(n);
  }
  return out;
}
