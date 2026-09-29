import React, { useState, useMemo, useEffect } from 'react';
import { withUndo, toast } from './Toaster';
import { motion, AnimatePresence } from 'motion/react';
import SwipeRow from './SwipeRow';
import {
  Bell,
  CheckCircle,
  X,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import type { Profile, AppNotification } from '../../types';
import { isAppPage, type AppPage } from '../../lib/router';
import { PageSkeleton, EmptyState, Button } from './ui';
import { t, tk } from '../../lib/i18n';
import {
  getNotifications, subscribeToNotifications,
  markNotificationsRead, deleteNotifications,
} from '../../lib/db';
import { NotificationAvatar } from './NotificationItem';
import { openTour, tourFor } from './Tour';

// ── Types ─────────────────────────────────────────────────────

interface Props {
  user: Profile;
  onNavigate?: (page: AppPage, id?: string | null) => void;
  /**
   * Fired after a read or a dismissal has been PERSISTED.
   *
   * The unread badge lives in the layout, which holds its own copy of the
   * notifications. Without this it kept showing a count for things that had
   * already been read — which is most of why tapping a notification looked
   * like it had done nothing at all.
   */
  onChanged?: () => void;
}

type FilterTab = 'all' | 'deal' | 'payment' | 'content' | 'training' | 'growth' | 'warning';

// ── Helpers ───────────────────────────────────────────────────

function timeAgo(isoString: string): string {
  const now = new Date();
  const then = new Date(isoString);
  const diffMs = now.getTime() - then.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffSec < 60) return t('just now');
  if (diffMin < 60) return t('{n}m ago', { n: diffMin });
  if (diffHr < 24) return t('{n}h ago', { n: diffHr });
  if (diffDay === 1) return t('yesterday');
  if (diffDay < 7) return t('{n}d ago', { n: diffDay });
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function getDateGroup(isoString: string): string {
  const now = new Date();
  const then = new Date(isoString);

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart.getTime() - 86400000);
  const weekStart = new Date(todayStart.getTime() - 6 * 86400000);

  if (then >= todayStart) return tk('Today');
  if (then >= yesterdayStart) return tk('Yesterday');
  if (then >= weekStart) return tk('This Week');
  return tk('Earlier');
}

function isThisWeek(isoString: string): boolean {
  const now = new Date();
  const then = new Date(isoString);
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  return then >= weekStart;
}

// ── Avatar circle ──────────────────────────────────────────────

function AvatarCircle({ title, type }: { title: string; type: AppNotification['type'] }) {
  return <NotificationAvatar n={{ title, type }} size={46} />;
}

// ── Notification row ──────────────────────────────────────────

interface NotificationRowProps {
  notification: AppNotification;
  onRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onNavigate?: (page: AppPage, id?: string | null) => void;
  index: number;
  isLast?: boolean;
  /** Which walkthrough "Read more" opens (staff and creators differ). */
  staff?: boolean;
  key?: React.Key;
}

function NotificationRow({
  notification,
  onRead,
  onDismiss,
  onNavigate,
  index,
  isLast,
  staff = false,
}: NotificationRowProps) {
  const tour = tourFor(notification);
  const { id, title, message, type, is_read, created_at, priority, action_label } = notification;
  // Tapping a row opens it in place: the full title and message, not just
  // the two-line preview. Tapping again folds it back.
  const [open, setOpen] = useState(false);
  const toggle = () => { if (!is_read) onRead(id); setOpen(o => !o); };

  return (
    <motion.div
      key={id}
      layout
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -16, scale: 0.97 }}
      transition={{ duration: 0.2 }}
      onClick={toggle}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(); } }}
      style={{
        cursor: 'pointer',
        background: !is_read ? 'var(--lt-accent-wash, rgba(255,255,255,0.04))' : 'transparent',
        borderBottom: isLast ? 'none' : '1px solid var(--border)',
        position: 'relative',
        transition: 'background 120ms',
      }}
      whileHover={{ background: 'var(--lt-wash, rgba(255,255,255,0.03))' }}
    >
      {/* Touch: swipe left to dismiss — the × does the same. */}
      <SwipeRow
        left={{ label: t('Dismiss'), icon: <X size={13} />, tone: 'var(--danger-dim, rgba(240,68,56,0.16))', removes: true, onCommit: () => onDismiss(id) }}
        style={{ display: 'flex', alignItems: 'flex-start', gap: 16, padding: '18px 24px' }}>
      {/* Icon */}
      <AvatarCircle title={title} type={type} />

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Title row: urgent badge + title + timestamp inline */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
          {priority === 'urgent' && (
            <span style={{
              fontSize: 9, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase',
              color: 'var(--danger)', background: 'rgba(240,68,56,0.12)',
              border: '1px solid rgba(240,68,56,0.22)', borderRadius: 'var(--r-pill)',
              padding: '1px 7px', flexShrink: 0,
            }}>
              {t('URGENT')}
            </span>
          )}
          <p style={{
            margin: 0, fontSize: 13, lineHeight: '18px',
            color: is_read ? 'var(--text-secondary)' : 'var(--text-primary)',
            fontWeight: is_read ? 400 : 600,
            ...(open ? { whiteSpace: 'normal', overflowWrap: 'anywhere' } : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }),
            flex: 1, minWidth: 0,
          }}>
            {title}
          </p>
          <span style={{ fontSize: 11, color: 'var(--text-faint)', flexShrink: 0, whiteSpace: 'nowrap' }}>
            {timeAgo(created_at)}
          </span>
        </div>

        {/* Body — a two-line preview; the whole message once opened */}
        <p style={open ? {
          margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.6,
          color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
        } : {
          margin: '3px 0 0', fontSize: 12, lineHeight: '17px',
          color: 'var(--text-faint)',
          display: '-webkit-box', WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical', overflow: 'hidden',
        }}>
          {message}
        </p>

        {/* Announcements have more to say than fits here: a short walkthrough. */}
        {open && tour && (
          <button type="button" onClick={e => { e.stopPropagation(); openTour(tour, staff); }}
            style={{ marginTop: 10, minHeight: 34, padding: '0 14px', borderRadius: 'var(--r-pill)', border: 'none', cursor: 'pointer',
                     background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 13, fontFamily: 'inherit',
                     display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {t('Read more')} <ArrowRight size={14} className="flip-rtl" aria-hidden />
          </button>
        )}

        {/* Action button */}
        {/* Announcements (What's new, Welcome) are read right here — a button
            to "go" to the page you're already on would do nothing. */}
        {action_label && !(!notification.action_id && ['home', 'overview', 'notifications'].includes(String(notification.action_page))) && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              // A notification written before a surface was removed still
              // names it, so the destination is checked before we go there.
              if (!isAppPage(notification.action_page)) return;
              // BOTH sources, in this order. Database triggers added in 016
              // write action_id; everything raised before that carries the
              // same id in metadata.opportunity_id. Reading only one of them
              // silently drops deep-linking for half the notifications.
              const target =
                (typeof notification.action_id === 'string' && notification.action_id)
                || (typeof notification.metadata?.opportunity_id === 'string'
                      ? notification.metadata.opportunity_id
                      : null);
              onNavigate?.(notification.action_page, target);
            }}
            style={{
              marginTop: 7, padding: '3px 12px', borderRadius: 'var(--r-pill)',
              fontSize: 12, fontWeight: 600,
              background: 'var(--accent-dim)', color: 'var(--accent-text)',
              border: '1px solid var(--lt-accent-line, rgba(255,255,255,0.14))', cursor: 'pointer',
            }}
          >
            {action_label} →
          </button>
        )}
      </div>

      {/* Right side: unread dot + dismiss */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <div style={{ width: 10, height: 10 }}>
          {!is_read && (
            <div style={{
              width: 10, height: 10, borderRadius: '50%',
              background: 'var(--accent)',
              boxShadow: 'none',
            }} />
          )}
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); onDismiss(id); }}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            padding: 4, borderRadius: 'var(--r-inner)', color: 'var(--text-faint)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)'; (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-elevated)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-faint)'; (e.currentTarget as HTMLButtonElement).style.background = 'none'; }}
          aria-label={t('Dismiss')}
        >
          <X size={12} />
        </button>
      </div>
      </SwipeRow>
    </motion.div>
  );
}

// ── Date group header ─────────────────────────────────────────

function DateGroupHeader({ label }: { label: string }) {
  return (
    <div
      style={{
        padding: '8px 4px 4px',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: 'var(--text-faint)',
      }}
    >
      {t(label)}
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────

function EmptyNotifications({ filtered, onShowAll, onHome }: { filtered: boolean; onShowAll: () => void; onHome?: () => void }) {
  return filtered ? (
    <EmptyState
      icon={Bell}
      title={t('Nothing in this view')}
      body={t('Everything else is still here — this filter just has nothing in it right now.')}
      action={<Button tone="secondary" onClick={onShowAll}>{t('Show everything')}</Button>}
    />
  ) : (
    <EmptyState
      icon={Bell}
      title={t('You\'re all caught up')}
      body={t('Deals, approvals and payments show up here the moment they happen. Enjoy the quiet.')}
      action={onHome && <Button tone="secondary" onClick={onHome}>{t('Back to home')}</Button>}
    />
  );
}

// ── Main component ────────────────────────────────────────────

export default function NotificationCentre({ user, onNavigate, onChanged }: Props) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  // Without this the component started from [] and rendered "You're all set —
  // no notifications" while the request was still in flight, which is a claim
  // about the reader's own data that had not been checked yet.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getNotifications(user.id, 100)
      .then(n => { if (!cancelled) setNotifications(n); })
      .finally(() => { if (!cancelled) setLoading(false); });
    const unsub = subscribeToNotifications(user.id, n => {
      setNotifications(prev => [n, ...prev]);
    });
    return () => { cancelled = true; unsub(); };
  }, [user.id]);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const filteredNotifications = useMemo(() => {
    let base = notifications;
    if (unreadOnly) base = base.filter(n => !n.is_read);
    if (activeTab === 'all') return base;
    if (activeTab === 'warning') return base.filter(n => n.type === 'warning');
    return base.filter(n => n.type === activeTab);
  }, [notifications, activeTab, unreadOnly]);

  const paginatedNotifications = filteredNotifications.slice(0, visibleCount);

  // Group by date
  const grouped = useMemo(() => {
    const groups: Record<string, AppNotification[]> = {};
    const order: string[] = [];

    for (const n of paginatedNotifications) {
      const label = getDateGroup(n.created_at);
      if (!groups[label]) {
        groups[label] = [];
        order.push(label);
      }
      groups[label].push(n);
    }

    return order.map((label) => ({ label, items: groups[label] }));
  }, [paginatedNotifications]);

  // ── All three of these PERSIST now ──────────────────────────────────────
  //
  // They previously changed the local array and nothing else, so tapping a
  // notification appeared to do nothing (the unread tint is subtle and the
  // bell badge lives in another component), and anything "dismissed" or
  // "cleared" came straight back on refresh. A control that undoes itself is
  // worse than one that is not there.
  //
  // The local update happens FIRST so the row responds immediately, and is
  // rolled back if the write fails — optimistic, but not dishonest.

  function markAsRead(id: string) {
    const target = notifications.find(n => n.id === id);
    if (!target || target.is_read) return;           // nothing to do
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: true } : n)));
    void markNotificationsRead(user.id, [id]).then(ok => {
      if (ok) { onChanged?.(); return; }
      setNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: false } : n)));
      toast(t("Couldn't mark that as read. Try again."), 'error');
    });
  }

  function dismissNotification(id: string) {
    const snapshot = notifications;
    setNotifications(prev => prev.filter(n => n.id !== id));
    void deleteNotifications(user.id, [id]).then(ok => {
      if (!ok) { setNotifications(snapshot); toast(t("Couldn't remove that. Try again."), 'error'); }  // put it back
      else onChanged?.();
    });
  }

  function markAllRead() {
    const unread = notifications.filter(n => !n.is_read).map(n => n.id);
    if (unread.length === 0) return;
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    void markNotificationsRead(user.id, unread).then(ok => {
      if (ok) { onChanged?.(); return; }
      const was = new Set(unread);
      setNotifications(prev => prev.map(n => (was.has(n.id) ? { ...n, is_read: false } : n)));
      toast(t("Couldn't mark those as read. Try again."), 'error');
    });
  }

  /**
   * Clear all — DELETED, after five seconds to undo. It used to only hide the
   * read ones on screen, so they all came back on the next visit.
   */
  function clearAll() {
    const snapshot = notifications;
    if (snapshot.length === 0) return;
    setNotifications([]);
    withUndo(snapshot.length === 1 ? t('Cleared {n} notification', { n: snapshot.length }) : t('Cleared {n} notifications', { n: snapshot.length }), async () => {
      const ids = snapshot.map(n => n.id).filter(id => /^[0-9a-f-]{36}$/i.test(id));
      if (ids.length && !(await deleteNotifications(user.id, ids))) {
        setNotifications(snapshot);
        toast(t("Couldn't clear those. They're back."), 'error');
      } else onChanged?.();
    }, () => setNotifications(snapshot));
  }

  const hasMore = filteredNotifications.length > visibleCount;
  const hasAny = notifications.length > 0;

  return (
    <div
      className="page-pad mobile-nav-pad mx-auto"
      style={{ minHeight: '100%', maxWidth: 1180 }}
    >
      {/* ── Header ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          paddingBottom: 20,
        }}
      >
        <div>
          <h1 style={{
            margin: 0, fontSize: 26, fontWeight: 800,
            color: 'var(--text-primary)', letterSpacing: '-0.03em',
          }}>
            {t('Your notifications')}
          </h1>
          {unreadCount > 0 && (
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>
              {t('{n} unread', { n: unreadCount })}
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            onClick={markAllRead}
            disabled={unreadCount === 0}
            style={{
              background: 'none', border: 'none', cursor: unreadCount === 0 ? 'default' : 'pointer',
              // 20px tall before this, and it is the only bulk action on the
              // page. Padding, so the label stays where it was.
              display: 'flex', alignItems: 'center', gap: 5,
              minHeight: 44, padding: '0 2px',
              fontSize: 13, fontWeight: 600,
              color: unreadCount === 0 ? 'var(--text-faint)' : 'var(--accent-text)',
            }}
          >
            <CheckCircle size={14} strokeWidth={2} />
            {t('Mark all as read')}
          </button>
          <button
            onClick={clearAll}
            disabled={!hasAny}
            style={{
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--r-pill)', minHeight: 36, padding: '0 14px', fontSize: 13, fontWeight: 600,
              color: !hasAny ? 'var(--text-faint)' : 'var(--text-secondary)',
              cursor: !hasAny ? 'default' : 'pointer',
            }}
          >
            {t('Clear all')}
          </button>
        </div>
      </div>

      {/* ── Pill tabs with counts ── */}
      <div style={{ display: 'flex', gap: 6, paddingBottom: 24, flexWrap: 'wrap' }}>
        {([
          { id: 'all' as FilterTab, label: tk('All'), count: notifications.length },
          { id: 'deal' as FilterTab, label: tk('Deals'), count: notifications.filter(n => n.type === 'deal').length },
          { id: 'payment' as FilterTab, label: tk('Payments'), count: notifications.filter(n => n.type === 'payment').length },
          { id: 'content' as FilterTab, label: tk('Content'), count: notifications.filter(n => n.type === 'content').length },
          { id: 'training' as FilterTab, label: tk('Training'), count: notifications.filter(n => n.type === 'training').length },
          { id: 'growth' as FilterTab, label: tk('Growth'), count: notifications.filter(n => n.type === 'growth').length },
          { id: 'warning' as FilterTab, label: tk('Warnings'), count: notifications.filter(n => n.type === 'warning').length },
        ] as { id: FilterTab; label: string; count: number }[]).filter(x => x.id === 'all' || x.count > 0).map(tab => {
          const isActive = activeTab === tab.id && !unreadOnly;
          return (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); setUnreadOnly(false); setVisibleCount(20); }}
              style={{
                height: 34, padding: '0 14px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                background: isActive ? 'var(--primary)' : 'var(--bg-surface)',
                color: isActive ? 'var(--on-primary)' : 'var(--text-secondary)',
                border: isActive ? '1px solid var(--primary)' : '1px solid var(--border)',
                fontSize: 13, fontWeight: isActive ? 700 : 500,
                display: 'flex', alignItems: 'center', gap: 6,
                transition: 'background-color 120ms, color 120ms, border-color 120ms',
              }}
            >
              {t(tab.label)}
              {tab.count > 0 && (
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '1px 6px', borderRadius: 'var(--r-pill)',
                  background: isActive ? 'var(--lt-onaccent-wash, rgba(0,0,0,0.14))' : 'var(--bg-elevated)',
                  color: isActive ? 'var(--on-primary)' : 'var(--text-faint)',
                }}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
        {/* Unread toggle pill */}
        <button
          onClick={() => { setUnreadOnly(!unreadOnly); setActiveTab('all'); setVisibleCount(20); }}
          style={{
            height: 34, padding: '0 14px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
            background: unreadOnly ? 'var(--primary)' : 'var(--bg-surface)',
            color: unreadOnly ? 'var(--on-primary)' : 'var(--text-secondary)',
            border: unreadOnly ? '1px solid var(--primary)' : '1px solid var(--border)',
            fontSize: 13, fontWeight: unreadOnly ? 700 : 500,
            display: 'flex', alignItems: 'center', gap: 6, transition: 'background-color 120ms, color 120ms, border-color 120ms',
          }}
        >
          {t('Unread')}
          {unreadCount > 0 && (
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '1px 6px', borderRadius: 'var(--r-pill)',
              background: unreadOnly ? 'var(--lt-onaccent-wash, rgba(0,0,0,0.14))' : 'var(--bg-elevated)',
              color: unreadOnly ? 'var(--on-primary)' : 'var(--text-faint)',
            }}>
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Notification list ── */}
      <div style={{ paddingBottom: 40 }}>
        {loading ? (
          <PageSkeleton rows={4} />
        ) : filteredNotifications.length === 0 ? (
          <EmptyNotifications
            filtered={unreadOnly || activeTab !== 'all'}
            onShowAll={() => { setUnreadOnly(false); setActiveTab('all'); }}
            onHome={onNavigate && (() => onNavigate(user.role === 'creator' ? 'home' : 'overview'))}
          />
        ) : (
          <AnimatePresence mode="popLayout">
            {grouped.map(({ label, items }) => (
              <motion.div
                key={label}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                style={{ marginBottom: 24 }}
              >
                <DateGroupHeader label={label} />
                {/* Single container — list rows with dividers, not individual cards */}
                <div style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--r-inner)',
                  overflow: 'hidden',
                }}>
                  <AnimatePresence mode="popLayout">
                    {items.map((notification, index) => (
                      <NotificationRow
                        key={notification.id}
                        notification={notification}
                        onRead={markAsRead}
                        onDismiss={dismissNotification}
                        onNavigate={onNavigate}
                        index={index}
                        isLast={index === items.length - 1}
                        staff={user.role !== 'creator'}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}

        {/* ── Load more ── */}
        {hasMore && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{ marginTop: 16, display: 'flex', justifyContent: 'center' }}
          >
            <button
              onClick={() => setVisibleCount((prev) => prev + 10)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-inner)',
                padding: '9px 20px',
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'background-color 120ms, color 120ms, border-color 120ms',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-hi)';
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-primary)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)';
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)';
              }}
            >
              <ChevronDown size={14} />
              {t('Load more')}
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
