import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, BookOpen, Briefcase, Zap,
  TrendingUp, FolderOpen, Bell, LogOut, X, User,
  DollarSign, ImageIcon, BellRing, Search,
  Bot, Newspaper, Database,
} from 'lucide-react';
import type { Profile } from '../../types';
import { CREATOR_NAV, type CreatorPage } from '../../lib/permissions';
import { DEMO_NOTIFICATIONS_CREATOR } from '../../data/demoSeed';

import CreatorHome    from './CreatorHome';
import MyDeals        from './MyDeals';
import MyTraining     from './MyTraining';
import Opportunities  from './Opportunities';
import MyGrowth       from './MyGrowth';
import Resources      from './Resources';
const MyEarnings             = React.lazy(() => import('./MyEarnings'));
const MediaKit               = React.lazy(() => import('./MediaKit'));
const NotificationCentre     = React.lazy(() => import('../shared/NotificationCentre'));
const ContentCalendar        = React.lazy(() => import('../shared/ContentCalendar'));
const CommandPalette         = React.lazy(() => import('../shared/CommandPalette'));
const RateNegotiation        = React.lazy(() => import('./RateNegotiation'));
const ContentBriefViewer     = React.lazy(() => import('./ContentBriefViewer'));
const CampaignPerformance    = React.lazy(() => import('./CampaignPerformance'));
const AvailabilityCalendar   = React.lazy(() => import('./AvailabilityCalendar'));
const CommunityFeed          = React.lazy(() => import('./CommunityFeed'));
const PushNotificationSetup  = React.lazy(() => import('../shared/PushNotificationSetup'));
const AIAssistant            = React.lazy(() => import('../shared/AIAssistant'));
const BrainFeed              = React.lazy(() => import('../shared/BrainFeed'));
const CreatorDailyBrief      = React.lazy(() => import('./CreatorDailyBrief'));

// ── Props ─────────────────────────────────────────────────────
interface CreatorLayoutProps {
  user: Profile;
  onLogout: () => void;
  runAI: (prompt: string, system?: string) => Promise<string>;
}

// ── Icon map ──────────────────────────────────────────────────
const PAGE_ICONS: Record<CreatorPage, React.ElementType> = {
  home:            LayoutDashboard,
  academy:         BookOpen,
  deals:           Briefcase,
  opportunities:   Zap,
  growth:          TrendingUp,
  resources:       FolderOpen,
  earnings:        DollarSign,
  'media-kit':     ImageIcon,
  notifications:   BellRing,
  negotiate:       DollarSign,
  'campaign-perf': TrendingUp,
  availability:    Bell,
  community:       User,
  'ai-assistant': Bot,
  'daily-brief':  Newspaper,
  'brain-feed':   Database,
};

const MOBILE_TABS: CreatorPage[] = ['home', 'academy', 'deals', 'opportunities', 'ai-assistant'];
const MOBILE_TAB_LABELS: Record<CreatorPage, string> = {
  home: 'Home', academy: 'Learn', deals: 'Deals',
  opportunities: 'Opps', growth: 'Growth', resources: 'Me',
  earnings: 'Earn', 'media-kit': 'Kit', notifications: 'Alerts',
  negotiate: 'Negotiate', 'campaign-perf': 'Results',
  availability: 'Avail', community: 'Community',
  'ai-assistant': 'AI', 'daily-brief': 'Brief', 'brain-feed': 'Brain',
};

// ── Helpers ───────────────────────────────────────────────────
function avatarInitial(name: string): string {
  const parts = name.trim().split(' ');
  return parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function notifAccent(type: string): string {
  switch (type) {
    case 'success': return 'var(--success)';
    case 'warning': return 'var(--warning)';
    case 'deal':    return 'var(--accent)';
    default:        return 'var(--text-secondary)';
  }
}

// ── Main component ────────────────────────────────────────────
export default function CreatorLayout({ user, onLogout, runAI }: CreatorLayoutProps) {
  const [activePage, setActivePage]     = useState<CreatorPage>('home');
  const [notifOpen, setNotifOpen]       = useState(false);
  const [paletteOpen, setPaletteOpen]   = useState(false);
  const [notifications, setNotifications] = useState(DEMO_NOTIFICATIONS_CREATOR);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setPaletteOpen(o => !o); }
      if (e.key === 'Escape') setPaletteOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const unreadCount = notifications.filter(n => !n.is_read).length;

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  function markAllRead() {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
  }

  function navigate(page: CreatorPage) {
    setActivePage(page);
    setNotifOpen(false);
  }

  function renderPage() {
    const S = React.Suspense;
    const F = <div className="flex items-center justify-center h-64"><div className="skeleton w-48 h-6 rounded" /></div>;
    switch (activePage) {
      case 'home':          return <CreatorHome user={user} runAI={runAI} />;
      case 'academy':       return <MyTraining user={user} />;
      case 'deals':         return <MyDeals user={user} />;
      case 'opportunities': return <Opportunities user={user} />;
      case 'growth':        return <MyGrowth user={user} runAI={runAI} />;
      case 'resources':     return <Resources user={user} />;
      case 'earnings':        return <S fallback={F}><MyEarnings user={user} /></S>;
      case 'media-kit':       return <S fallback={F}><MediaKit user={user} /></S>;
      case 'notifications':   return <S fallback={F}><NotificationCentre user={user} /></S>;
      case 'negotiate':       return <S fallback={F}><RateNegotiation user={user} /></S>;
      case 'campaign-perf':   return <S fallback={F}><CampaignPerformance user={user} /></S>;
      case 'availability':    return <S fallback={F}><AvailabilityCalendar user={user} /></S>;
      case 'community':       return <S fallback={F}><CommunityFeed user={user} /></S>;
      case 'ai-assistant':    return <S fallback={F}><AIAssistant user={user} /></S>;
      case 'daily-brief':     return <S fallback={F}><CreatorDailyBrief user={user} /></S>;
      case 'brain-feed':      return <S fallback={F}><BrainFeed user={user} /></S>;
    }
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>

      {/* ── Desktop sidebar ──────────────────────────────────── */}
      <aside
        className="hidden lg:flex flex-col w-56 shrink-0 border-r h-full overflow-y-auto"
        style={{ background: 'rgba(10,10,15,0.97)', borderColor: 'var(--border)' }}
      >
        {/* Logo */}
        <div className="px-5 pt-6 pb-5">
          <div className="syne text-xl font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Signal.
          </div>
          <div className="text-[10px] font-black uppercase tracking-[0.2em] mt-0.5" style={{ color: 'var(--text-faint)' }}>
            Creator Portal
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 space-y-0.5">
          {CREATOR_NAV.map(item => {
            const Icon = PAGE_ICONS[item.id];
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150"
                style={{
                  background: isActive ? 'var(--accent-dim)' : 'transparent',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-faint)',
                  borderLeft: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                }}
                onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)'; }}
                onMouseLeave={e => { if (!isActive) (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-faint)'; }}
              >
                <Icon size={15} strokeWidth={1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User footer */}
        <div className="px-3 py-4 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2.5 px-2 mb-3">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
            >
              {avatarInitial(user.full_name)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                {user.full_name}
              </div>
              <div className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
                Creator
              </div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors"
            style={{ color: 'var(--text-faint)' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--danger)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-faint)')}
          >
            <LogOut size={14} strokeWidth={1.8} />
            Sign out
          </button>
        </div>
      </aside>

      {/* ── Main column ──────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* ── iOS-style sticky header ──────────────────────── */}
        <header className="ios-header">
          {/* Mobile: logo left, actions right */}
          <div className="lg:hidden flex items-center justify-between w-full">
            {/* Logo with indigo glow */}
            <div className="relative">
              <div
                className="absolute inset-0 rounded-lg"
                style={{
                  background: 'var(--accent)',
                  filter: 'blur(3px)',
                  opacity: 0.35,
                  transform: 'scale(1.1)',
                }}
              />
              <span className="syne text-lg font-black relative" style={{ color: 'var(--text-primary)' }}>
                Signal.
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Notification bell */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => setNotifOpen(o => !o)}
                  className="pressable relative w-10 h-10 flex items-center justify-center rounded-xl"
                  style={{ background: notifOpen ? 'var(--bg-elevated)' : 'transparent' }}
                >
                  <Bell size={20} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
                  {unreadCount > 0 && (
                    <span
                      className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black"
                      style={{ background: 'var(--accent)', color: '#fff' }}
                    >
                      {unreadCount}
                    </span>
                  )}
                </button>

                {/* Mobile notification dropdown */}
                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-12 rounded-2xl overflow-hidden shadow-2xl"
                      style={{
                        width: 'calc(100vw - 32px)',
                        maxWidth: 360,
                        background: 'rgba(14,14,22,0.98)',
                        border: '1px solid var(--border-hi)',
                        backdropFilter: 'blur(20px)',
                      }}
                    >
                      <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
                        <span className="text-xs font-black uppercase tracking-[0.15em]" style={{ color: 'var(--text-secondary)' }}>
                          Notifications
                        </span>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button onClick={markAllRead} className="text-[10px] font-semibold" style={{ color: 'var(--accent)' }}>
                              Mark all read
                            </button>
                          )}
                          <button onClick={() => setNotifOpen(false)}>
                            <X size={14} style={{ color: 'var(--text-faint)' }} />
                          </button>
                        </div>
                      </div>
                      <div className="max-h-[340px] overflow-y-auto">
                        {notifications.map(n => (
                          <div
                            key={n.id}
                            className="px-4 py-3 flex gap-3 cursor-pointer transition-colors"
                            style={{
                              borderBottom: '1px solid var(--border)',
                              background: n.is_read ? 'transparent' : 'rgba(99,102,241,0.04)',
                            }}
                          >
                            <div className="pt-1.5 shrink-0">
                              <div
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ background: n.is_read ? 'var(--text-faint)' : notifAccent(n.type) }}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-semibold" style={{ color: n.is_read ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                                {n.title}
                              </div>
                              <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-faint)' }}>
                                {n.message}
                              </div>
                              <div className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                                {timeAgo(n.created_at)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Avatar */}
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 pressable"
                style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
              >
                {avatarInitial(user.full_name)}
              </div>
            </div>
          </div>

          {/* Desktop: spacer + right actions */}
          <div className="hidden lg:flex items-center justify-between w-full">
            <div />
            <div className="flex items-center gap-2">
              {/* Search */}
              <button
                onClick={() => setPaletteOpen(true)}
                className="flex items-center gap-2 px-3 h-8 rounded-xl text-xs transition-colors"
                style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)', border: '1px solid var(--border)' }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--border-hi)')}
                onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}
              >
                <Search size={13} />
                <span>Search</span>
                <span className="ml-1 text-[10px] px-1 rounded" style={{ background: 'var(--bg-surface)' }}>⌘K</span>
              </button>

              {/* Notification bell (desktop) */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => setNotifOpen(o => !o)}
                  className="relative w-9 h-9 flex items-center justify-center rounded-xl transition-colors"
                  style={{ background: notifOpen ? 'var(--bg-elevated)' : 'transparent' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                  onMouseLeave={e => (e.currentTarget.style.background = notifOpen ? 'var(--bg-elevated)' : 'transparent')}
                >
                  <Bell size={17} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
                  {unreadCount > 0 && (
                    <span
                      className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black"
                      style={{ background: 'var(--accent)', color: '#fff' }}
                    >
                      {unreadCount}
                    </span>
                  )}
                </button>

                {/* Desktop dropdown */}
                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-11 w-80 rounded-2xl overflow-hidden shadow-2xl"
                      style={{
                        background: 'rgba(14,14,22,0.98)',
                        border: '1px solid var(--border-hi)',
                        backdropFilter: 'blur(20px)',
                      }}
                    >
                      <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
                        <span className="text-xs font-black uppercase tracking-[0.15em]" style={{ color: 'var(--text-secondary)' }}>
                          Notifications
                        </span>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button onClick={markAllRead} className="text-[10px] font-semibold" style={{ color: 'var(--accent)' }}>
                              Mark all read
                            </button>
                          )}
                          <button onClick={() => setNotifOpen(false)}>
                            <X size={14} style={{ color: 'var(--text-faint)' }} />
                          </button>
                        </div>
                      </div>
                      <div className="max-h-[340px] overflow-y-auto">
                        {notifications.map(n => (
                          <div
                            key={n.id}
                            className="px-4 py-3 flex gap-3 cursor-pointer transition-colors"
                            style={{
                              borderBottom: '1px solid var(--border)',
                              background: n.is_read ? 'transparent' : 'rgba(99,102,241,0.04)',
                            }}
                            onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                            onMouseLeave={e => (e.currentTarget.style.background = n.is_read ? 'transparent' : 'rgba(99,102,241,0.04)')}
                          >
                            <div className="pt-1.5 shrink-0">
                              <div
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ background: n.is_read ? 'var(--text-faint)' : notifAccent(n.type) }}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-semibold" style={{ color: n.is_read ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                                {n.title}
                              </div>
                              <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-faint)' }}>
                                {n.message}
                              </div>
                              <div className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                                {timeAgo(n.created_at)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Avatar */}
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
              >
                {avatarInitial(user.full_name)}
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main
          className="flex-1 overflow-y-auto mobile-nav-pad lg:pb-0"
          style={{ background: 'var(--bg-base)', overscrollBehavior: 'contain' }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="h-full"
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* ── Command Palette overlay ───────────────────────────── */}
      {paletteOpen && (
        <React.Suspense fallback={null}>
          <CommandPalette
            onClose={() => setPaletteOpen(false)}
            onNavigate={(page: string) => { navigate(page as CreatorPage); setPaletteOpen(false); }}
            pages={CREATOR_NAV.map(n => ({ id: n.id, label: n.label }))}
          />
        </React.Suspense>
      )}

      {/* ── Mobile bottom tab bar ─────────────────────────────── */}
      <nav className="tab-bar lg:hidden">
        {MOBILE_TABS.map(tab => {
          const Icon = PAGE_ICONS[tab];
          const isActive = activePage === tab;
          return (
            <button
              key={tab}
              onClick={() => navigate(tab)}
              className="tab-bar-item pressable"
              style={{ color: isActive ? 'var(--accent)' : 'var(--text-faint)', opacity: isActive ? 1 : 0.7 }}
            >
              {/* Active indicator pill above icon (iOS style) */}
              <div style={{ height: 16, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', marginBottom: 2 }}>
                <AnimatePresence>
                  {isActive && (
                    <motion.div
                      layoutId="tab-indicator"
                      initial={false}
                      transition={{ type: 'spring', stiffness: 400, damping: 35 }}
                      style={{
                        width: 28,
                        height: 3,
                        borderRadius: 999,
                        background: 'var(--accent)',
                      }}
                    />
                  )}
                </AnimatePresence>
              </div>

              <Icon
                size={isActive ? 22 : 20}
                strokeWidth={isActive ? 2.2 : 1.6}
                style={{ color: isActive ? 'var(--accent)' : 'var(--text-faint)' }}
              />
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  lineHeight: 1,
                  marginTop: 3,
                  color: isActive ? 'var(--accent)' : 'var(--text-faint)',
                }}
              >
                {MOBILE_TAB_LABELS[tab]}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
