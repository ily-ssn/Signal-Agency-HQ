import React, { useState, useMemo, useEffect, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  Briefcase,
  CheckCircle,
  AlertTriangle,
  Info,
  X,
  ChevronDown,
  Wallet,
  Image,
  BookOpen,
  TrendingUp,
  ArrowLeftRight,
} from 'lucide-react';
import type { Profile, AppNotification } from '../../types';
import { getNotifications, subscribeToNotifications } from '../../lib/db';

// ── Types ─────────────────────────────────────────────────────

interface Props {
  user: Profile;
  onNavigate?: (page: string) => void;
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

  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function getDateGroup(isoString: string): string {
  const now = new Date();
  const then = new Date(isoString);

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart.getTime() - 86400000);
  const weekStart = new Date(todayStart.getTime() - 6 * 86400000);

  if (then >= todayStart) return 'Today';
  if (then >= yesterdayStart) return 'Yesterday';
  if (then >= weekStart) return 'This Week';
  return 'Earlier';
}

function isThisWeek(isoString: string): boolean {
  const now = new Date();
  const then = new Date(isoString);
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  return then >= weekStart;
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
    payment: {
      icon: <Wallet size={16} />,
      bg: 'rgba(16,185,129,0.15)',
      color: 'var(--success)',
    },
    content: {
      icon: <Image size={16} />,
      bg: 'rgba(168,85,247,0.15)',
      color: '#a855f7',
    },
    training: {
      icon: <BookOpen size={16} />,
      bg: 'rgba(245,158,11,0.15)',
      color: '#f59e0b',
    },
    growth: {
      icon: <TrendingUp size={16} />,
      bg: 'rgba(20,184,166,0.15)',
      color: '#14b8a6',
    },
    negotiation: {
      icon: <ArrowLeftRight size={16} />,
      bg: 'rgba(249,115,22,0.15)',
      color: '#f97316',
    },
    info: {
      icon: <Info size={16} />,
      bg: 'rgba(148,163,184,0.12)',
      color: 'var(--text-secondary)',
    },
    warning: {
      icon: <AlertTriangle size={16} />,
      bg: 'rgba(245,158,11,0.15)',
      color: 'var(--warning)',
    },
    success: {
      icon: <CheckCircle size={16} />,
      bg: 'rgba(16,185,129,0.15)',
      color: 'var(--success)',
    },
  };

  const { icon, bg, color } = configs[type];

  return (
    <div
      style={{
        width: 40,
        height: 40,
        borderRadius: '50%',
        background: bg,
        color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        border: `1.5px solid ${color}30`,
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
  { id: 'payment', label: 'Payments' },
  { id: 'content', label: 'Content' },
  { id: 'training', label: 'Training' },
  { id: 'growth', label: 'Growth' },
  { id: 'warning', label: 'Warnings' },
];

// ── Stats bar ─────────────────────────────────────────────────

interface StatsBarProps {
  unread: number;
  urgent: number;
  thisWeek: number;
}

function StatsBar({ unread, urgent, thisWeek }: StatsBarProps) {
  const chips: { label: string; value: number; color: string; bg: string }[] = [
    { label: 'Unread', value: unread, color: '#3b82f6', bg: 'rgba(59,130,246,0.10)' },
    { label: 'Urgent', value: urgent, color: '#ef4444', bg: 'rgba(239,68,68,0.10)' },
    { label: 'This Week', value: thisWeek, color: 'var(--text-secondary)', bg: 'var(--bg-elevated)' },
  ];

  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        padding: '12px 24px',
        borderBottom: '1px solid var(--border)',
      }}
    >
      {chips.map((chip) => (
        <div
          key={chip.label}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 12px',
            borderRadius: 99,
            background: chip.bg,
            fontSize: 12,
            fontWeight: 600,
            color: chip.color,
          }}
        >
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{chip.value}</span>
          <span style={{ fontWeight: 400, opacity: 0.8 }}>{chip.label}</span>
        </div>
      ))}
    </div>
  );
}

// ── Notification row ──────────────────────────────────────────

interface NotificationRowProps {
  notification: AppNotification;
  onRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onNavigate?: (page: string) => void;
  index: number;
  isLast?: boolean;
  key?: React.Key;
}

function NotificationRow({
  notification,
  onRead,
  onDismiss,
  onNavigate,
  index,
  isLast,
}: NotificationRowProps) {
  const { id, title, message, type, is_read, created_at, priority, action_label } = notification;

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
        gap: 14,
        padding: '14px 18px',
        cursor: 'pointer',
        background: !is_read ? 'rgba(99,102,241,0.03)' : 'transparent',
        borderBottom: isLast ? 'none' : '1px solid var(--border)',
        position: 'relative',
        transition: 'background 0.12s',
      }}
      whileHover={{ background: 'rgba(255,255,255,0.03)' }}
    >
      {/* Icon */}
      <NotificationIcon type={type} />

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Title row: urgent badge + title + timestamp inline */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
          {priority === 'urgent' && (
            <span style={{
              fontSize: 9, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase',
              color: '#ef4444', background: 'rgba(239,68,68,0.12)',
              border: '1px solid rgba(239,68,68,0.22)', borderRadius: 99,
              padding: '1px 7px', flexShrink: 0,
            }}>
              URGENT
            </span>
          )}
          <p style={{
            margin: 0, fontSize: 13, lineHeight: '18px',
            color: is_read ? 'var(--text-secondary)' : 'var(--text-primary)',
            fontWeight: is_read ? 400 : 600,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            flex: 1, minWidth: 0,
          }}>
            {title}
          </p>
          <span style={{ fontSize: 11, color: 'var(--text-faint)', flexShrink: 0, whiteSpace: 'nowrap' }}>
            {timeAgo(created_at)}
          </span>
        </div>

        {/* Body — capped at 2 lines */}
        <p style={{
          margin: '3px 0 0', fontSize: 12, lineHeight: '17px',
          color: 'var(--text-faint)',
          display: '-webkit-box', WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical', overflow: 'hidden',
        }}>
          {message}
        </p>

        {/* Action button */}
        {action_label && (
          <button
            onClick={(e) => { e.stopPropagation(); if (notification.action_page) onNavigate?.(notification.action_page); }}
            style={{
              marginTop: 7, padding: '3px 12px', borderRadius: 99,
              fontSize: 12, fontWeight: 600,
              background: 'var(--accent-dim)', color: 'var(--accent)',
              border: '1px solid rgba(99,102,241,0.28)', cursor: 'pointer',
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
              boxShadow: '0 0 6px rgba(99,102,241,0.5)',
            }} />
          )}
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); onDismiss(id); }}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            padding: 4, borderRadius: 6, color: 'var(--text-faint)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)'; (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-elevated)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-faint)'; (e.currentTarget as HTMLButtonElement).style.background = 'none'; }}
          aria-label="Dismiss"
        >
          <X size={12} />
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

export default function NotificationCentre({ user, onNavigate }: Props) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    let cancelled = false;
    getNotifications(user.id, 100).then(n => { if (!cancelled) setNotifications(n); });
    const unsub = subscribeToNotifications(user.id, n => {
      setNotifications(prev => [n, ...prev]);
    });
    return () => { cancelled = true; unsub(); };
  }, [user.id]);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const urgentCount = notifications.filter((n) => n.priority === 'urgent' && !n.is_read).length;
  const thisWeekCount = notifications.filter((n) => isThisWeek(n.created_at)).length;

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

  function clearAllRead() {
    setNotifications((prev) => prev.filter((n) => !n.is_read));
  }

  const hasMore = filteredNotifications.length > visibleCount;
  const hasRead = notifications.some((n) => n.is_read);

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
          maxWidth: 800,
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

        <div style={{ display: 'flex', gap: 8 }}>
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
              color: unreadCount === 0 ? 'var(--text-faint)' : 'var(--text-secondary)',
              cursor: unreadCount === 0 ? 'default' : 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => {
              if (unreadCount > 0) {
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-hi)';
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-primary)';
              }
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)';
              (e.currentTarget as HTMLButtonElement).style.color =
                unreadCount === 0 ? 'var(--text-faint)' : 'var(--text-secondary)';
            }}
          >
            Mark all read
          </button>

          <button
            onClick={clearAllRead}
            disabled={!hasRead}
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '7px 14px',
              fontSize: 13,
              fontWeight: 500,
              color: !hasRead ? 'var(--text-faint)' : 'var(--text-secondary)',
              cursor: !hasRead ? 'default' : 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => {
              if (hasRead) {
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-hi)';
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-primary)';
              }
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)';
              (e.currentTarget as HTMLButtonElement).style.color =
                !hasRead ? 'var(--text-faint)' : 'var(--text-secondary)';
            }}
          >
            Clear All
          </button>
        </div>
      </div>

      {/* ── Filter tabs ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: 20,
          padding: '8px 24px 0',
          borderBottom: '1px solid var(--border)',
          maxWidth: 800,
        }}
      >
        {/* Primary tabs: All + Unread — underline active style */}
        {[
          { id: 'all' as const, label: 'All', action: () => { setActiveTab('all'); setUnreadOnly(false); setVisibleCount(20); } },
          { id: 'unread' as const, label: unreadCount > 0 ? `Unread ${unreadCount}` : 'Unread', action: () => { setActiveTab('all'); setUnreadOnly(true); setVisibleCount(20); } },
        ].map((tab) => {
          const isActive = tab.id === 'unread' ? unreadOnly : (activeTab === 'all' && !unreadOnly);
          return (
            <button
              key={tab.id}
              onClick={tab.action}
              style={{
                background: 'transparent',
                border: 'none',
                borderBottom: `2px solid ${isActive ? 'var(--accent)' : 'transparent'}`,
                borderRadius: 0,
                padding: '6px 4px 8px',
                fontSize: 14,
                fontWeight: isActive ? 700 : 400,
                color: isActive ? 'var(--text-primary)' : 'var(--text-faint)',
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

        {/* More ∨ dropdown for type filters */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setShowMoreFilters(x => !x)}
            style={{
              display: 'flex', alignItems: 'center', gap: 4,
              background: 'transparent',
              border: 'none',
              borderBottom: `2px solid ${TABS.slice(1).some(t => t.id === activeTab) ? 'var(--accent)' : 'transparent'}`,
              borderRadius: 0, padding: '6px 4px 8px',
              fontSize: 14, fontWeight: TABS.slice(1).some(t => t.id === activeTab) ? 700 : 400,
              color: TABS.slice(1).some(t => t.id === activeTab) ? 'var(--text-primary)' : 'var(--text-faint)',
              cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.15s',
            }}
          >
            {TABS.slice(1).find(t => t.id === activeTab)?.label ?? 'Filter'}
            <ChevronDown size={13} strokeWidth={2} />
          </button>
          <AnimatePresence>
            {showMoreFilters && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ duration: 0.13 }}
                style={{
                  position: 'absolute', top: '110%', left: 0, zIndex: 50,
                  background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)',
                  borderRadius: 14, padding: '6px', minWidth: 140,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                }}
              >
                {TABS.slice(1).map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => { setActiveTab(tab.id); setUnreadOnly(false); setVisibleCount(20); setShowMoreFilters(false); }}
                    style={{
                      display: 'block', width: '100%', textAlign: 'left',
                      padding: '7px 12px', borderRadius: 8, fontSize: 13,
                      fontWeight: activeTab === tab.id ? 600 : 400,
                      color: activeTab === tab.id ? 'var(--accent)' : 'var(--text-secondary)',
                      background: activeTab === tab.id ? 'var(--accent-dim)' : 'transparent',
                      border: 'none', cursor: 'pointer', transition: 'all 0.1s',
                    }}
                    onMouseEnter={e => { if (activeTab !== tab.id) (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-surface)'; }}
                    onMouseLeave={e => { if (activeTab !== tab.id) (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; }}
                  >
                    {tab.label}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Notification list ── */}
      <div style={{ padding: '20px 24px', maxWidth: 800 }}>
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
                style={{ marginBottom: 16 }}
              >
                <DateGroupHeader label={label} />
                {/* Single container — list rows with dividers, not individual cards */}
                <div style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 16,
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
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-hi)';
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-primary)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)';
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)';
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
