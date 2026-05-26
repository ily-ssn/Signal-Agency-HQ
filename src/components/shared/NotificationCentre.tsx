import React, { useState, useMemo, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  Briefcase,
  CheckCircle,
  AlertTriangle,
  Info,
  X,
  ChevronDown,
} from 'lucide-react';
import type { Profile, AppNotification } from '../../types';
import {
  DEMO_NOTIFICATIONS_CREATOR,
  DEMO_NOTIFICATIONS_STAFF,
} from '../../data/demoSeed';

// ── Types ─────────────────────────────────────────────────────

interface Props {
  user: Profile;
}

type FilterTab = 'all' | 'deal' | 'info' | 'success' | 'warning';

// ── Helpers ───────────────────────────────────────────────────

function timeAgo(isoString: string): string {
  const now = new Date();
  const then = new Date(isoString);
  const diffMs = now.getTime() - then.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function getDateGroup(isoString: string): 'Today' | 'Yesterday' | 'Earlier' {
  const now = new Date();
  const then = new Date(isoString);

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart.getTime() - 86400000);

  if (then >= todayStart) return 'Today';
  if (then >= yesterdayStart) return 'Yesterday';
  return 'Earlier';
}

// ── Icon map ──────────────────────────────────────────────────

function NotificationIcon({ type }: { type: AppNotification['type'] }) {
  const configs: Record<
    AppNotification['type'],
    { icon: ReactNode; bg: string; color: string }
  > = {
    deal: {
      icon: <Briefcase size={16} />,
      bg: 'rgba(99,102,241,0.15)',
      color: 'var(--accent)',
    },
    success: {
      icon: <CheckCircle size={16} />,
      bg: 'rgba(16,185,129,0.15)',
      color: 'var(--success)',
    },
    warning: {
      icon: <AlertTriangle size={16} />,
      bg: 'rgba(245,158,11,0.15)',
      color: 'var(--warning)',
    },
    info: {
      icon: <Info size={16} />,
      bg: 'rgba(148,163,184,0.12)',
      color: 'var(--text-secondary)',
    },
  };

  const { icon, bg, color } = configs[type];

  return (
    <div
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        background: bg,
        color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {icon}
    </div>
  );
}

// ── Filter tabs config ────────────────────────────────────────

const TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'deal', label: 'Deals' },
  { id: 'success', label: 'Training' },
  { id: 'info', label: 'Info' },
  { id: 'warning', label: 'Warnings' },
];

// ── Notification row ──────────────────────────────────────────

interface NotificationRowProps {
  notification: AppNotification;
  onRead: (id: string) => void;
  onDismiss: (id: string) => void;
  index: number;
  key?: React.Key;
}

function NotificationRow({
  notification,
  onRead,
  onDismiss,
  index,
}: NotificationRowProps) {
  const { id, title, message, type, is_read, created_at } = notification;

  return (
    <motion.div
      key={id}
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -16, scale: 0.97 }}
      transition={{ duration: 0.22, delay: index * 0.04 }}
      onClick={() => onRead(id)}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
        padding: '14px 16px',
        borderRadius: 12,
        cursor: 'pointer',
        background: is_read ? 'transparent' : 'rgba(99,102,241,0.04)',
        border: '1px solid',
        borderColor: is_read ? 'transparent' : 'rgba(99,102,241,0.10)',
        transition: 'background 0.15s, border-color 0.15s',
        position: 'relative',
      }}
      whileHover={{
        background: is_read
          ? 'var(--bg-surface)'
          : 'rgba(99,102,241,0.07)',
      }}
    >
      {/* Icon */}
      <NotificationIcon type={type} />

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p
          style={{
            margin: 0,
            fontSize: 14,
            lineHeight: '20px',
            color: 'var(--text-primary)',
            fontWeight: is_read ? 400 : 600,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {title}
        </p>
        <p
          style={{
            margin: '2px 0 0',
            fontSize: 13,
            lineHeight: '18px',
            color: 'var(--text-secondary)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {message}
        </p>
        <p
          style={{
            margin: '6px 0 0',
            fontSize: 12,
            color: 'var(--text-faint)',
          }}
        >
          {timeAgo(created_at)}
        </p>
      </div>

      {/* Right side: unread dot + dismiss */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
          paddingTop: 2,
        }}
      >
        {/* Unread dot */}
        <div style={{ height: 8, display: 'flex', alignItems: 'center' }}>
          {!is_read && (
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#3b82f6',
                flexShrink: 0,
              }}
            />
          )}
        </div>

        {/* Dismiss button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDismiss(id);
          }}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 4,
            borderRadius: 6,
            color: 'var(--text-faint)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'color 0.15s, background 0.15s',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color =
              'var(--text-secondary)';
            (e.currentTarget as HTMLButtonElement).style.background =
              'var(--bg-elevated)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color =
              'var(--text-faint)';
            (e.currentTarget as HTMLButtonElement).style.background = 'none';
          }}
          aria-label="Dismiss notification"
        >
          <X size={13} />
        </button>
      </div>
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
      {label}
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────

function EmptyNotifications() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: '64px 24px',
        color: 'var(--text-faint)',
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: 16,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-faint)',
        }}
      >
        <Bell size={24} />
      </div>
      <p
        style={{
          margin: 0,
          fontSize: 14,
          color: 'var(--text-secondary)',
          textAlign: 'center',
        }}
      >
        You&#39;re all set — no notifications
      </p>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────

export default function NotificationCentre({ user }: Props) {
  const initialNotifications =
    user.role === 'creator'
      ? DEMO_NOTIFICATIONS_CREATOR
      : DEMO_NOTIFICATIONS_STAFF;

  const [notifications, setNotifications] =
    useState<AppNotification[]>(initialNotifications);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [visibleCount, setVisibleCount] = useState(20);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const filteredNotifications = useMemo(() => {
    if (activeTab === 'all') return notifications;
    return notifications.filter((n) => n.type === activeTab);
  }, [notifications, activeTab]);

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

  function markAsRead(id: string) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
  }

  function dismissNotification(id: string) {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }

  function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  const hasMore = filteredNotifications.length > visibleCount;

  return (
    <div
      style={{
        minHeight: '100%',
        background: 'var(--bg-base)',
        padding: '0 0 40px',
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '32px 24px 20px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 700,
              color: 'var(--text-primary)',
              letterSpacing: '-0.02em',
            }}
          >
            Notifications
          </h1>
          <AnimatePresence>
            {unreadCount > 0 && (
              <motion.div
                key="badge"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                style={{
                  background: 'var(--accent)',
                  color: '#fff',
                  fontSize: 11,
                  fontWeight: 700,
                  lineHeight: 1,
                  padding: '3px 7px',
                  borderRadius: 99,
                  minWidth: 20,
                  textAlign: 'center',
                }}
              >
                {unreadCount}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          onClick={markAllRead}
          disabled={unreadCount === 0}
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '7px 14px',
            fontSize: 13,
            fontWeight: 500,
            color:
              unreadCount === 0 ? 'var(--text-faint)' : 'var(--text-secondary)',
            cursor: unreadCount === 0 ? 'default' : 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => {
            if (unreadCount > 0) {
              (e.currentTarget as HTMLButtonElement).style.borderColor =
                'var(--border-hi)';
              (e.currentTarget as HTMLButtonElement).style.color =
                'var(--text-primary)';
            }
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.borderColor =
              'var(--border)';
            (e.currentTarget as HTMLButtonElement).style.color =
              unreadCount === 0 ? 'var(--text-faint)' : 'var(--text-secondary)';
          }}
        >
          Mark all read
        </button>
      </div>

      {/* ── Filter tabs ── */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '16px 24px',
          overflowX: 'auto',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setVisibleCount(20);
              }}
              style={{
                background: isActive ? 'var(--accent-dim)' : 'var(--bg-surface)',
                border: '1px solid',
                borderColor: isActive ? 'var(--accent)' : 'var(--border)',
                borderRadius: 99,
                padding: '5px 14px',
                fontSize: 13,
                fontWeight: isActive ? 600 : 400,
                color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s',
                flexShrink: 0,
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── Notification list ── */}
      <div style={{ padding: '16px 24px', maxWidth: 720 }}>
        {filteredNotifications.length === 0 ? (
          <EmptyNotifications />
        ) : (
          <AnimatePresence mode="popLayout">
            {grouped.map(({ label, items }) => (
              <motion.div
                key={label}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                style={{ marginBottom: 8 }}
              >
                <DateGroupHeader label={label} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <AnimatePresence mode="popLayout">
                    {items.map((notification, index) => (
                      <NotificationRow
                        key={notification.id}
                        notification={notification}
                        onRead={markAsRead}
                        onDismiss={dismissNotification}
                        index={index}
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
                borderRadius: 8,
                padding: '9px 20px',
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor =
                  'var(--border-hi)';
                (e.currentTarget as HTMLButtonElement).style.color =
                  'var(--text-primary)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor =
                  'var(--border)';
                (e.currentTarget as HTMLButtonElement).style.color =
                  'var(--text-secondary)';
              }}
            >
              <ChevronDown size={14} />
              Load more
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
