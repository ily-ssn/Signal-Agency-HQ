import React, { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { priorityContext } from '../../lib/creatorNeeds';
import { getCalendar, dayKey, addDays } from '../../lib/calendar';
import { getMyPayouts } from '../../lib/db';
import { listDealCards } from '../../lib/dealCards';
import { creatorAi, whenPaid } from '../../lib/creatorAi';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  LayoutDashboard, Briefcase, Zap, Bell, LogOut, X, MessageSquarePlus,
  ImageIcon, BellRing, Search, Wallet, Settings, Sun, Moon, LifeBuoy,
  ChevronUp, ChevronDown, FileVideo, LayoutGrid, BarChart3, UserRound, Sparkles,
} from 'lucide-react';
import { Handshake as HandshakeIcon, CalendarClock, CalendarRange, Newspaper, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Profile, AppNotification } from '../../types';
import { CREATOR_NAV, CREATOR_PRIMARY_NAV_IDS as PRIMARY_NAV_IDS, type CreatorPage } from '../../lib/permissions';
import { rememberPage } from '../../lib/sessionCache';
import { useRoute, isAppPage } from '../../lib/router';
import { useNavCollapse } from '../../lib/navCollapse';
import { toast, withUndo } from '../shared/Toaster';
import ErrorBoundary from '../shared/ErrorBoundary';
import { EASE_OUT, SPRING, INSTANT, HOVER, PRESS_ICON } from '../shared/ui';
import PullToRefresh from '../shared/PullToRefresh';
import { prefetchWhenIdle } from '../../lib/prefetch';
import { t, tk } from '../../lib/i18n';
import { HelpCard, FlagButton } from '../shared/SidebarExtras';
import NotificationReader from '../shared/NotificationReader';
import MoreSheet, { MoreTab } from '../shared/MoreSheet';
import { showLocal, ensurePushSubscribed } from '../../lib/push';
import { celebrate, isWinNotification, isRecent, setCelebrationAccent } from '../../lib/celebrate';
import { colourHex } from '../../lib/kitStyle';
import { updateProfile, getNotifications, subscribeToNotifications, markNotificationsRead, createNotification, deleteNotifications } from '../../lib/db';

import CreatorHome    from './CreatorHome';
import MyDeals        from './MyDeals';
import Opportunities  from './Opportunities';
import { lazyRetry } from '../../lib/lazyWithRetry';
const MyEarnings             = React.lazy(lazyRetry(() => import('./MyEarnings')));
const MediaKit               = React.lazy(lazyRetry(() => import('./MediaKit')));
const Proposals              = React.lazy(lazyRetry(() => import('../deal/Proposals')));
const Slots                  = React.lazy(lazyRetry(() => import('./Slots')));
const SignalCalendar         = React.lazy(lazyRetry(() => import('../shared/SignalCalendar')));
const NotificationCentre     = React.lazy(lazyRetry(() => import('../shared/NotificationCentre')));
const CommandPalette         = React.lazy(lazyRetry(() => import('../shared/CommandPalette')));
const PushNotificationSetup  = React.lazy(lazyRetry(() => import('../shared/PushNotificationSetup')));
const CreatorSettings        = React.lazy(lazyRetry(() => import('./CreatorSettings')));
const Content                = React.lazy(lazyRetry(() => import('./Content')));
const Performance            = React.lazy(lazyRetry(() => import('./Performance')));
const CreatorProfile         = React.lazy(lazyRetry(() => import('./CreatorProfile')));
const Growth                 = React.lazy(lazyRetry(() => import('./Growth')));
const Support                = React.lazy(lazyRetry(() => import('./Support')));
const NewsPage               = React.lazy(lazyRetry(() => import('../shared/Spotlight')));
import FeedbackDialog from '../shared/FeedbackDialog';
const CreatorOnboarding      = React.lazy(lazyRetry(() => import('./CreatorOnboarding')));

// ── Props ─────────────────────────────────────────────────────
interface CreatorLayoutProps {
  user: Profile;
  onLogout: () => void;
  runAI: (prompt: string, system?: string) => Promise<string>;
}

// ── Icon map ──────────────────────────────────────────────────
const PAGE_ICONS: Record<CreatorPage, React.ElementType> = {
  home:          LayoutDashboard,
  notifications: BellRing,
  opportunities: Zap,
  proposals:     HandshakeIcon,
  slots:         CalendarClock,
  schedule:      CalendarRange,
  deals:         Briefcase,
  content:       FileVideo,
  earnings:      Wallet,
  performance:   BarChart3,
  news:          Newspaper,
  'media-kit':   ImageIcon,
  profile:       UserRound,
  growth:        Sparkles,
  support:       LifeBuoy,
  settings:      Settings,
};


// Five, not twelve. A phone tab bar past five items is a row of unreadable
// glyphs; the rest are one tap away behind More.
const MOBILE_TABS: CreatorPage[] = ['home', 'opportunities', 'proposals', 'deals'];
const MOBILE_TAB_LABELS: Record<CreatorPage, string> = {
  home: tk('Home'), notifications: tk('Alerts'), opportunities: tk('Opps'), proposals: tk('Deals'), slots: tk('Slots'), schedule: tk('Calendar'),
  deals: tk('Campaigns'), content: tk('Content'), earnings: tk('Money'),
  performance: tk('Stats'), 'media-kit': tk('Kit'), profile: tk('Profile'),
  growth: tk('Growth'), support: tk('Support'), settings: tk('Settings'), news: tk('News'),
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
  if (m < 60) return t('{n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.floor(h / 24) });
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
  // Sidebar folded to icons (remembered on this device; shared with staff side's key).
  const [moreOpen, setMoreOpen] = useState(false);
  const { collapsed, pinned: navPinned, peek: navPeek, toggle: toggleCollapsed, hover: navHover } = useNavCollapse();
  // The pages people open most, fetched quietly in the background.
  useEffect(() => prefetchWhenIdle([
    () => import('./MyEarnings'), () => import('./Content'), () => import('./Support'), () => import('./MediaKit'),
    () => import('../deal/Proposals'), () => import('./Slots'), () => import('../shared/SignalCalendar'),
    () => import('../shared/NotificationCentre'), () => import('./CreatorSettings'), () => import('./Performance'),
  ]), []);
  // The URL decides which page is open. It used to be component state plus a
  // remembered "last page", which meant Back left the app entirely and a
  // refresh could land somewhere other than what was on screen.
  const reduceMotion = useReducedMotion();
  const [route, go] = useRoute();
  const activePage = route.page as CreatorPage;
  const [notifOpen, setNotifOpen]       = useState(false);
  const [paletteOpen, setPaletteOpen]   = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    (localStorage.getItem('signal_theme') as 'dark' | 'light') ?? 'dark'
  );

  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    localStorage.setItem('signal_theme', theme);
  }, [theme]);

  const isDark = theme === 'dark';
  const sidebarBg     = isDark ? 'var(--bg-base)' : 'var(--bg-surface)';
  const sidebarBorder = 'var(--border)';
  const navInactive   = 'var(--text-secondary)';
  const navActive     = 'var(--text-primary)';
  // Flat tint, not a fade: the gradient was decoration, and it made the
  // active row lighter at one end than the other for no reason.
  const navActiveBg   = 'var(--accent-dim)';
  const sectionColor  = 'var(--text-faint)';
  const logoColor     = 'var(--text-primary)';
  const footerBorder = 'var(--border)';
  const userNameColor  = 'var(--text-primary)';
  const userEmailColor = 'var(--text-faint)';
  const chevronColor   = 'var(--text-faint)';
  const signOutColor   = 'var(--text-faint)';
  // Translucent for the backdrop blur, so it cannot be a flat token. Ink and
  // paper, matching --bg-base in each theme; was a blue-black and a cool grey.
  const headerBg       = isDark ? 'rgba(10,10,10,0.88)' : 'rgba(244,243,239,0.92)';
  const notifRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  // Bumped by pull-to-refresh: re-mounts the page so it loads afresh.
  const [refreshKey, setRefreshKey] = useState(0);

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    const done = localStorage.getItem(`signal_onboarding_done_${user.id}`);
    if (done) return false;
    // Onboarding no longer writes the bio — it used to SYNTHESISE one from
    // the answers — so an empty bio can no longer stand in for "has not been
    // through this", or a creator on a new device would be sent round the
    // whole thing again, forever. Key on what it actually writes. YouTube was
    // also missing here, so a YouTube-only creator got it again every time.
    return !user.instagram_handle && !user.tiktok_handle && !user.youtube_handle
      && !user.niche && !user.tenure;
  });

  // The kit's accent joins lime and white in any confetti (lib/celebrate).
  useEffect(() => {
    setCelebrationAccent(colourHex((user as unknown as { media_kit?: { accent?: unknown } | null }).media_kit?.accent));
  }, [user]);

  // Load real notifications; seed a welcome notif if the user has none
  useEffect(() => {
    let cancelled = false;
    getNotifications(user.id, 30).then(async (notifs) => {
      if (cancelled) return;
      if (notifs.length === 0) {
        // Try to persist a welcome notification; fall back to ephemeral if it fails
        await createNotification({
          user_id: user.id,
          type: 'info',
          title: 'Welcome to Signal!',
          message: "You're in. We'll use this space to keep you updated on deals, training, and opportunities.",
          is_read: false,
        }).catch(() => null);
        const fresh = await getNotifications(user.id, 30);
        if (!cancelled) {
          // If DB insert failed, show an ephemeral welcome notification
          if (fresh.length === 0) {
            setNotifications([{
              id: 'welcome-local',
              user_id: user.id,
              type: 'info',
              title: t('Welcome to Signal!'),
              message: t("You're in. We'll keep you updated on deals, training, and opportunities right here."),
              is_read: false,
              created_at: new Date().toISOString(),
            }]);
          } else {
            setNotifications(fresh);
          }
        }
      } else {
        setNotifications(notifs);
        // A win that landed while they were away, still unread and recent:
        // celebrate it once on arrival (lib/celebrate remembers the id).
        const win = notifs.find(n => !n.is_read && isWinNotification(n) && isRecent(n.created_at));
        if (win) setTimeout(() => celebrate(`notif:${win.id}`), 600);
      }
    });
    const unsub = subscribeToNotifications(user.id, (n) => {
      setNotifications(prev => [n, ...prev]);
      if (isWinNotification(n)) celebrate(`notif:${n.id}`);
      // Something happened while they were here: say so, once, with a way
      // straight to it. The bell still carries it if they miss this.
      toast(n.title, 'info', isAppPage(n.action_page) ? { label: t('View'), run: () => openNotificationRef.current?.(n) } : undefined);
      // Signal open in a background tab: a system notification too (062).
      void showLocal(n);
    });
    // This device already allowed notifications: keep its push subscription fresh.
    void ensurePushSubscribed();
    return () => { cancelled = true; unsub(); };
  }, [user.id]);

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
    // Persisted: a read that only lived in this component came back unread
    // on the next refresh.
    void markNotificationsRead(user.id);
  }

  /**
   * Clear every notification — deleted for real, after five seconds to undo.
   * (Local-only rows, like a welcome that never saved, just disappear.)
   */
  function clearAll() {
    const snapshot = notifications;
    if (snapshot.length === 0) return;
    setNotifications([]);
    withUndo(snapshot.length === 1 ? t('Cleared {n} notification', { n: snapshot.length }) : t('Cleared {n} notifications', { n: snapshot.length }), async () => {
      const ids = snapshot.map(n => n.id).filter(id => /^[0-9a-f-]{36}$/i.test(id));
      if (ids.length && !(await deleteNotifications(user.id, ids))) {
        setNotifications(snapshot);
        toast(t('Those didn’t clear. Try again.'), 'error');
      }
    }, () => setNotifications(snapshot));
  }

  const [reading, setReading] = useState<import('../../types').AppNotification | null>(null);
  const openNotificationRef = useRef<(n: import('../../types').AppNotification) => void>();
  /** Open what a notification is about: mark it read, go there, close the list. */
  function openNotification(n: import('../../types').AppNotification) {
    if (!n.is_read) {
      setNotifications(prev => prev.map(x => (x.id === n.id ? { ...x, is_read: true } : x)));
      void markNotificationsRead(user.id, [n.id]);
    }
    // An announcement (What's new, Welcome) points at no one thing: read it
    // in full instead of "navigating" to the page you're already on.
    const general = !n.action_id && (!isAppPage(n.action_page) || ['home', 'overview', 'notifications'].includes(String(n.action_page)));
    if (general) { setNotifOpen(false); setReading(n); return; }
    if (isAppPage(n.action_page)) {
      const id = typeof n.action_id === 'string' && n.action_id ? n.action_id : null;
      navigate(n.action_page as CreatorPage, id);
    } else {
      setNotifOpen(false);
    }
  }
  openNotificationRef.current = openNotification;

  /**
   * Ask Signal, answered from THEIR facts: what's booked in the next two
   * weeks, what they're owed, proposals waiting — gathered at ask time so the
   * answer is current, and nothing is fetched until someone asks.
   */
  const askSignal = useCallback(async (question: string) => {
    const today = dayKey(new Date());
    const [events, payouts, cards] = await Promise.all([
      getCalendar(today, addDays(today, 14)).catch(() => []),
      getMyPayouts(user.id).catch(() => []),
      listDealCards().catch(() => []),
    ]);
    const snapshot = {
      name: (user.full_name || '').split(' ')[0],
      category: user.niche ?? '',
      today,
      next_two_weeks: events.map(e => `${e.starts_on}${e.ends_on !== e.starts_on ? `→${e.ends_on}` : ''}: ${e.detail} — ${e.title}`).slice(0, 20),
      money: whenPaid(payouts.map(p => ({ status: p.status, net_pence: p.net_pence, currency: p.currency, due_on: (p as { due_on?: string | null }).due_on ?? null, sent_at: p.sent_at ?? null }))),
      proposals_waiting_on_you: cards.filter(c => c.turn === 'creator' && ['proposed', 'countered'].includes(c.status)).map(c => c.title),
      kit_link: user.username ? `/kit/${user.username}` : 'not set',
    };
    return creatorAi<{ answer: string; page: string | null; handoff: boolean }>('ask_signal', { question, snapshot, priority: priorityContext(user) });
  }, [user]);

  const navigate = useCallback((page: CreatorPage, id?: string | null) => {
    go(page, id);
    setNotifOpen(false);
    // Still recorded, but only so the pre-paint skeleton draws the right
    // shell on a cold load. The URL, not this, decides what renders.
    rememberPage(page);
  }, [go]);

  function renderPage() {
    const S = React.Suspense;
    const F = <div className="flex items-center justify-center h-64"><div className="skeleton w-48 h-6 rounded" /></div>;
    switch (activePage) {
      case 'home':          return <CreatorHome user={user} runAI={runAI} onNavigate={navigate} />;
      case 'proposals':     return <S fallback={F}><Proposals viewer="creator" openId={route.id} creatorId={user.id} /></S>;
      case 'slots':         return <S fallback={F}><Slots user={user} /></S>;
      case 'schedule':      return <S fallback={F}><SignalCalendar staff={false} onNavigate={(p, id) => navigate(p as CreatorPage, id)} /></S>;
      case 'deals':         return <MyDeals user={user} onNavigate={navigate} openId={route.id} />;
      case 'opportunities': return <Opportunities user={user} onNavigate={navigate} openId={route.id} />;
      case 'content':       return <S fallback={F}><Content user={user} onNavigate={navigate} /></S>;
      case 'earnings':      return <S fallback={F}><MyEarnings user={user} /></S>;
      case 'performance':   return <S fallback={F}><Performance user={user} onNavigate={navigate} /></S>;
      case 'media-kit':     return <S fallback={F}><MediaKit user={user} /></S>;
      case 'profile':       return <S fallback={F}><CreatorProfile user={user} onNavigate={navigate} /></S>;
      case 'growth':        return <S fallback={F}><Growth user={user} onNavigate={navigate} /></S>;
      case 'notifications': return (
        <S fallback={F}>
          <NotificationCentre
            user={user}
            onNavigate={navigate}
            // The badge here holds its own copy of the list, so a read that
            // was persisted elsewhere has to be reflected or the count stays
            // stale — which is most of why tapping looked like a no-op.
            onChanged={() => { void getNotifications(user.id, 30).then(setNotifications); }}
          />
        </S>
      );
      case 'support':       return <S fallback={F}><Support user={user} /></S>;
      case 'news':          return <S fallback={F}><NewsPage niche={user.niche ?? user.niches?.[0]} /></S>;
      case 'settings':      return <S fallback={F}><CreatorSettings user={user} onLogout={onLogout} /></S>;
    }
  }

  // Render onboarding full-screen BEFORE the layout so the dashboard never flashes
  if (showOnboarding) {
    return (
      <Suspense fallback={
        <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg-base)' }}>
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center syne font-black text-lg"
            style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
        </div>
      }>
        <CreatorOnboarding
          user={user}
          onComplete={(updates) => {
            localStorage.setItem(`signal_onboarding_done_${user.id}`, '1');
            setShowOnboarding(false);
            updateProfile(user.id, updates);
          }}
          onSkip={() => {
            localStorage.setItem(`signal_onboarding_done_${user.id}`, '1');
            setShowOnboarding(false);
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>

      {/* ── Desktop sidebar ──────────────────────────────────── */}
      {/* Collapsed + hovered, the rail opens OVER the page (this spacer keeps
          the page still). */}
      <div className="hidden md:block shrink-0" style={{ position: 'relative', width: (navPinned ? 76 : 240) + 10, transition: reduceMotion ? undefined : 'width 260ms cubic-bezier(0.16, 1, 0.3, 1)' }}>
      <aside
        {...navHover}
        className="flex flex-col"
        style={{
          position: 'absolute', top: 0, insetInlineStart: 0, zIndex: 45,
          boxShadow: navPeek ? '0 24px 60px rgba(0,0,0,0.35)' : undefined,
          width: collapsed ? 76 : 240, transition: reduceMotion ? undefined : 'width 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          margin: '10px 0 10px 10px',
          height: 'calc(100vh - 20px)',
          borderRadius: 'var(--r-card)',
          background: sidebarBg,
          border: `1px solid ${sidebarBorder}`,
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {/* Logo row */}
        <div className="flex items-center justify-between px-4 pt-5 pb-4" style={{ flexDirection: collapsed ? 'column' : undefined, gap: collapsed ? 10 : undefined }}>
          <div className="flex items-center gap-2.5">
            <img
              src="/brand/generated/signal-mark.webp"
              alt=""
              aria-hidden
              width={512}
              height={217}
              style={{ width: 34, height: 'auto', display: 'block', flexShrink: 0 }}
            />
            {!collapsed && <span className="syne font-black" style={{ fontSize: 17, color: logoColor, letterSpacing: '-0.02em' }}>Signal</span>}
          </div>
          <button type="button" className="icon-btn icon-btn--sm" onClick={toggleCollapsed} style={{ width: 28, height: 28 }}
            aria-label={navPinned ? t('Expand the menu') : t('Collapse the menu')} aria-expanded={!navPinned}>
            {navPinned ? <ChevronRight size={14} className="flip-rtl" /> : <ChevronLeft size={14} className="flip-rtl" />}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto" style={{ padding: '0 8px' }}>
          {CREATOR_NAV
            .map(item => {
              const Icon = PAGE_ICONS[item.id];
              const isActive = activePage === item.id;
              return (
                <React.Fragment key={item.id}>
                  {item.section && !collapsed && (
                    <div style={{
                      padding: '14px 12px 5px',
                      fontSize: 10, fontWeight: 700,
                      letterSpacing: '0.1em', textTransform: 'uppercase',
                      color: sectionColor,
                    }}>
                      {t(item.section)}
                    </div>
                  )}
                  <motion.div whileTap={reduceMotion ? undefined : { scale: 0.97 }} transition={{ duration: 0.12, ease: EASE_OUT }}>
                    <button
                      data-tour={item.id}
                      onClick={() => navigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? t(item.label) : undefined} aria-label={collapsed ? t(item.label) : undefined}
                      className={`nav-item w-full flex items-center gap-2.5 rounded-xl text-sm ${collapsed ? 'justify-center' : ''}`}
                      style={{
                        position: 'relative',
                        height: 40, padding: '0 12px',
                        background: 'transparent',
                        color: isActive ? navActive : navInactive,
                        fontWeight: isActive ? 600 : 500,
                        border: 'none', cursor: 'pointer',
                      }}
                    >
                      {/* One pill that TRAVELS between items rather than a
                          background switching off here and on over there.
                          The movement is what tells you the two rows are the
                          same control in two states. */}
                      {isActive && (
                        <motion.span
                          aria-hidden
                          layoutId="creator-nav-active"
                          transition={reduceMotion ? INSTANT : SPRING}
                          style={{
                            position: 'absolute', inset: 0, borderRadius: 'var(--r-lg)',
                            background: navActiveBg, zIndex: 0,
                          }}
                        />
                      )}
                      <Icon
                        size={15}
                        strokeWidth={isActive ? 2.2 : 1.8}
                        style={{ color: isActive ? 'var(--accent-text)' : 'inherit', flexShrink: 0, position: 'relative', zIndex: 1 }}
                      />
                      {!collapsed && <span style={{ position: 'relative', zIndex: 1 }}>{t(item.label)}</span>}
                    </button>
                  </motion.div>
                </React.Fragment>
              );
            })}

          {/* More / Less toggle */}
        </nav>

        {!collapsed && <div style={{ padding: '0 10px 10px' }}><HelpCard staff={false} onOpen={() => navigate('support')} /></div>}

        {/* User footer */}
        <div style={{ borderTop: `1px solid ${footerBorder}`, padding: '8px 10px 10px' }}>
          <button
            onClick={() => navigate('settings')}
            className={`w-full flex items-center gap-2.5 text-left rounded-xl transition-colors ${collapsed ? 'justify-center' : ''}`}
            style={{ padding: '8px 10px', background: 'transparent', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <div style={{
              width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
              background: 'var(--accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--on-accent)', fontSize: 12, fontWeight: 800,
              boxShadow: 'none',
            }}>
              {avatarInitial(user.full_name)}
            </div>
            {!collapsed && <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: userNameColor, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.full_name}
              </div>
              <div style={{ fontSize: 11, color: userEmailColor, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.email || t('creator')}
              </div>
            </div>}
            {!collapsed && <div style={{ display: 'flex', flexDirection: 'column', gap: 1, flexShrink: 0 }}>
              <ChevronUp size={11} style={{ color: chevronColor }} />
              <ChevronDown size={11} style={{ color: chevronColor }} />
            </div>}
          </button>
          <button
            onClick={() => setFeedbackOpen(true)}
            className={`w-full flex items-center gap-2 rounded-xl text-xs font-medium transition-colors ${collapsed ? 'justify-center' : ''}`}
            style={{ height: 32, padding: '0 10px', color: signOutColor, background: 'transparent', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
            onMouseLeave={e => (e.currentTarget.style.color = signOutColor)}
          >
            <MessageSquarePlus size={13} strokeWidth={1.8} />
            {!collapsed && t('Send feedback')}
          </button>
          <button
            onClick={onLogout}
            className={`w-full flex items-center gap-2 rounded-xl text-xs font-medium transition-colors ${collapsed ? 'justify-center' : ''}`}
            style={{ height: 32, padding: '0 10px', color: signOutColor, background: 'transparent', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--danger)')}
            onMouseLeave={e => (e.currentTarget.style.color = signOutColor)}
          >
            <LogOut size={13} strokeWidth={1.8} />
            {!collapsed && t('Sign out')}
          </button>
          {collapsed ? <div className="flex justify-center" style={{ paddingTop: 4 }}><FlagButton userId={user.id} /></div> : (
            <div className="flex items-center justify-between" style={{ height: 40, padding: '0 10px' }}>
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{t('Language')}</span>
              <FlagButton userId={user.id} />
            </div>
          )}
        </div>
      </aside>
      </div>

      <NotificationReader n={reading} onClose={() => setReading(null)}
        onGo={reading && isAppPage(reading.action_page) && !['home', 'overview', 'notifications'].includes(String(reading.action_page))
          ? r => { setReading(null); navigate(r.action_page as CreatorPage, null); } : undefined} />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* ── Main column ──────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* ── iOS-style sticky header ──────────────────────── */}
        <header
          className="ios-header"
          style={{
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            background: headerBg,
          }}
        >
          {/* Mobile: logo left, actions right */}
          <div className="md:hidden flex items-center justify-between w-full">
            {/* No glow behind the mark: a coloured halo is emphasis
                borrowed rather than earned, and on acid it casts a lime
                wash over the header behind it. */}
            <div className="relative">
              <motion.span
                key={activePage}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="syne text-lg font-black relative"
                style={{ color: 'var(--text-primary)' }}
              >
                Signal.
              </motion.span>
            </div>

            <div className="flex items-center gap-2">
              {/* Search and Ask Signal — phones had no way into the palette. */}
              <button type="button" onClick={() => setPaletteOpen(true)} aria-label={t('Search or ask Signal')}
                className="icon-btn">
                <Search size={19} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
              </button>
              {/* Notification bell — navigates to notifications page on mobile */}
              <motion.button
                onClick={() => navigate('notifications')}
                aria-label={unreadCount > 0 ? t('Notifications, {n} unread', { n: unreadCount }) : t('Notifications')}
                className="icon-btn"
                whileHover={reduceMotion ? undefined : HOVER}
                whileTap={reduceMotion ? undefined : PRESS_ICON}
                transition={SPRING}
              >
                <motion.div
                  animate={unreadCount > 0
                    ? { rotate: [0, -18, 18, -12, 12, -6, 6, 0] }
                    : { rotate: 0 }}
                  transition={{ duration: 0.7, repeat: Infinity, repeatDelay: 6, ease: 'easeInOut' }}
                >
                  <Bell size={20} strokeWidth={1.8} style={{ color: unreadCount > 0 ? 'var(--accent-text)' : 'var(--text-secondary)' }} />
                </motion.div>
                <AnimatePresence>
                  {unreadCount > 0 && (
                    <motion.span
                      key={unreadCount}
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 600, damping: 20 }}
                      className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black"
                      style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                    >
                      {unreadCount}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>

              {/* Avatar */}
              <button
                onClick={() => navigate('settings')}
                className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 pressable"
                style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
              >
                {avatarInitial(user.full_name)}
              </button>
            </div>
          </div>

          {/* Desktop: spacer + right actions */}
          <div className="hidden md:flex items-center justify-between w-full">
            {/* Page title left, search and actions right — the same bar as
                the management side, so the two read as one product. */}
            <span className="syne text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              {t(CREATOR_NAV.find(n => n.id === activePage)?.label ?? '')}
            </span>
            <div className="flex items-center gap-3">
            {/* Search */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-3 px-4 h-10 rounded-full text-sm transition-colors"
              style={{
                background: 'var(--bg-elevated)',
                color: 'var(--text-faint)',
                border: '1px solid var(--border)',
                minWidth: 260,
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-hi)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-faint)'; }}
            >
              <Search size={14} />
              <span className="flex-1 text-left">{t('Search or jump to...')}</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: 'var(--bg-surface)', color: 'var(--text-faint)', border: '1px solid var(--border)' }}>⌘K</span>
            </button>
            <div className="flex items-center gap-2">

              {/* Theme toggle */}
              <motion.button
                onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
                className="icon-btn"
                whileHover={reduceMotion ? undefined : HOVER}
                whileTap={reduceMotion ? undefined : PRESS_ICON}
                transition={SPRING}
                title={theme === 'dark' ? t('Switch to light mode') : t('Switch to dark mode')}
              >
                {theme === 'dark'
                  ? <Sun size={15} strokeWidth={1.8} />
                  : <Moon size={15} strokeWidth={1.8} />
                }
              </motion.button>

              {/* Notification bell (desktop only — no dropdown on mobile) */}
              <div className="relative" ref={notifRef}>
                <motion.button
                  onClick={() => setNotifOpen(o => !o)}
                  aria-label={unreadCount > 0 ? t('Notifications, {n} unread', { n: unreadCount }) : t('Notifications')}
                  aria-expanded={notifOpen}
                  className="icon-btn"
                  whileHover={reduceMotion ? undefined : HOVER}
                  whileTap={reduceMotion ? undefined : PRESS_ICON}
                  transition={SPRING}
                >
                  <motion.div
                    animate={unreadCount > 0
                      ? { rotate: [0, -18, 18, -12, 12, -6, 6, 0] }
                      : { rotate: 0 }}
                    transition={{ duration: 0.65, repeat: Infinity, repeatDelay: 7, ease: 'easeInOut' }}
                  >
                    <Bell size={17} strokeWidth={1.8} style={{ color: unreadCount > 0 ? 'var(--accent-text)' : 'var(--text-secondary)', transition: 'color 0.3s' }} />
                  </motion.div>
                  <AnimatePresence>
                    {unreadCount > 0 && (
                      <motion.span
                        key={unreadCount}
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        // A spring cannot interpolate 3 keyframes (motion throws);
                        // its own overshoot gives the pop [0, 1.3, 1] was after.
                        transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                        className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black"
                        style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                      >
                        {unreadCount}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>

                {/* Desktop-only dropdown */}
                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.96 }}
                      transition={reduceMotion ? INSTANT : SPRING}
                      style={{
                        position: 'absolute', right: 0, top: 48, width: 380,
                        borderRadius: 'var(--r-card)', overflow: 'hidden',
                        background: 'var(--surface-card)', // solid: the tint let the page read through
                        border: '1px solid var(--border-hi)',
                        backdropFilter: 'blur(24px)',
                        WebkitBackdropFilter: 'blur(24px)',
                        boxShadow: 'var(--lt-shadow-pop, 0 16px 48px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.2))',
                        zIndex: 'var(--z-popover)',
                      }}
                    >
                      {/* Header */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px 12px', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Notifications')}</span>
                          {unreadCount > 0 && (
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 'var(--r-pill)', background: 'var(--accent)', color: 'var(--on-accent)' }}>
                              {unreadCount}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {unreadCount > 0 && (
                            <button
                              onClick={markAllRead}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--accent-text)' }}
                            >
                              {t('Mark all as read')}
                            </button>
                          )}
                          {notifications.length > 0 && (
                            <button
                              onClick={clearAll}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}
                            >
                              {t('Clear all')}
                            </button>
                          )}
                          <button onClick={() => setNotifOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', color: 'var(--text-faint)' }}>
                            <X size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Notification list */}
                      <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                        {notifications.length === 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '36px 16px', color: 'var(--text-faint)' }}>
                            <Bell size={20} strokeWidth={1.5} />
                            <span style={{ fontSize: 13 }}>{t('All caught up')}</span>
                          </div>
                        ) : notifications.slice(0, 8).map((n, i) => {
                          const GRADS: Record<string, string> = {
                            deal: 'var(--accent)',
                            payment: 'var(--success)',
                            content: 'var(--accent)',
                            training: 'var(--warning)',
                            growth: 'var(--accent)',
                            negotiation: 'var(--warning)',
                            warning: 'var(--danger)',
                            success: 'var(--success)',
                            info: 'var(--text-secondary)',
                          };
                          return (
                            <div
                              key={n.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => openNotification(n)}
                              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNotification(n); } }}
                              style={{
                                display: 'flex', alignItems: 'flex-start', gap: 12,
                                padding: '13px 18px',
                                borderBottom: i < notifications.length - 1 ? '1px solid var(--border)' : 'none',
                                background: n.is_read ? 'transparent' : 'var(--lt-accent-wash, rgba(207,247,35,0.03))',
                                cursor: 'pointer', transition: 'background 0.12s',
                              }}
                              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-surface)')}
                              onMouseLeave={e => (e.currentTarget.style.background = n.is_read ? 'transparent' : 'var(--lt-accent-wash, rgba(207,247,35,0.03))')}
                            >
                              {/* Round gradient avatar */}
                              <div style={{
                                width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
                                background: `color-mix(in srgb, ${GRADS[n.type] ?? GRADS.info} 24%, var(--bg-elevated))`,
                                border: `1px solid color-mix(in srgb, ${GRADS[n.type] ?? GRADS.info} 50%, transparent)`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                color: 'var(--text-primary)', fontSize: 14, fontWeight: 800,
                              }}>
                                {n.title.trim().charAt(0).toUpperCase()}
                              </div>

                              {/* Content */}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                                  <p style={{
                                    margin: 0, fontSize: 13, lineHeight: '17px',
                                    fontWeight: n.is_read ? 500 : 700,
                                    color: n.is_read ? 'var(--text-secondary)' : 'var(--text-primary)',
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0,
                                  }}>
                                    {n.title}
                                  </p>
                                  <span style={{ fontSize: 11, color: 'var(--text-faint)', flexShrink: 0, paddingTop: 1 }}>
                                    {timeAgo(n.created_at)}
                                  </span>
                                </div>
                                <p style={{
                                  margin: '2px 0 0', fontSize: 12, lineHeight: '16px', color: 'var(--text-faint)',
                                  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                                } as React.CSSProperties}>
                                  {n.message}
                                </p>
                              </div>

                              {/* Unread dot */}
                              {!n.is_read && (
                                <div style={{
                                  width: 8, height: 8, borderRadius: '50%', flexShrink: 0, marginTop: 5,
                                  background: 'var(--accent)', boxShadow: 'none',
                                }} />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Footer */}
                      <button
                        onClick={() => { setNotifOpen(false); navigate('notifications'); }}
                        style={{
                          width: '100%', padding: '12px 18px', borderTop: '1px solid var(--border)',
                          background: 'none', border: 'none', cursor: 'pointer',
                          fontSize: 13, fontWeight: 600, color: 'var(--accent-text)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                        }}
                      >
                        {t('View all notifications →')}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Avatar */}
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
              >
                {avatarInitial(user.full_name)}
              </div>
            </div>
            </div>
          </div>
        </header>

        {/* Spacer so content isn't hidden behind the fixed mobile header */}
        <div className="ios-header-pad md:hidden" />

        {/* Page content */}
        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto mobile-nav-pad md:pb-0"
          style={{ background: 'var(--bg-base)', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', position: 'relative' } as React.CSSProperties}
        >
          <PullToRefresh scrollRef={mainRef} onRefresh={() => setRefreshKey(k => k + 1)}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              // ONE page transition across both layouts. Creator faded on Y in
              // 180ms; staff slid on X with a spring. Two different answers to
              // the same question made the product feel like two products.
              // Reduced motion gets the final state immediately.
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              // The old page gets out of the way almost at once (80ms) so the
              // new one is never kept waiting; it then settles in over 200ms.
              exit={reduceMotion ? { opacity: 1 } : { opacity: 0, transition: { duration: 0.08, ease: 'linear' } }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: EASE_OUT }}
              style={{ height: '100%' }}
            >
              <React.Fragment key={refreshKey}><ErrorBoundary>{renderPage()}</ErrorBoundary></React.Fragment>
            </motion.div>
          </AnimatePresence>
          </PullToRefresh>
        </main>
      </div>

      {/* ── Command Palette overlay ───────────────────────────── */}
      {paletteOpen && (
        <React.Suspense fallback={null}>
          <CommandPalette
            onClose={() => setPaletteOpen(false)}
            onNavigate={(page: string) => { navigate(page as CreatorPage); setPaletteOpen(false); }}
            pages={CREATOR_NAV.map(n => ({ id: n.id, label: t(n.label) }))}
            askSignal={askSignal}
          />
        </React.Suspense>
      )}

      {/* ── Mobile bottom tab bar ─────────────────────────────── */}
      <nav className="tab-bar md:hidden">
        {MOBILE_TABS.map(tab => {
          const Icon = PAGE_ICONS[tab];
          const isActive = activePage === tab;
          return (
            <button
              key={tab}
              data-tour={tab}
              onClick={() => navigate(tab)}
              className="tab-bar-item"
            >
              {/* Floating pill behind active tab */}
              {isActive && (
                <motion.div
                  layoutId="creator-tab-pill"
                  transition={reduceMotion ? INSTANT : SPRING}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 'var(--r-inner)',
                    background: 'var(--accent-dim)',
                    border: '1px solid var(--lt-accent-line, rgba(207,247,35,0.18))',
                  }}
                />
              )}

              <motion.div
                whileTap={reduceMotion ? undefined : { scale: 0.86 }}
                transition={SPRING}
                style={{ position: 'relative', zIndex: 1 }}
              >
                <Icon
                  size={20}
                  strokeWidth={isActive ? 2.2 : 1.6}
                  style={{ color: isActive ? 'var(--accent-text)' : 'var(--text-faint)', opacity: isActive ? 1 : 0.65 }}
                />
              </motion.div>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: isActive ? 700 : 500,
                  lineHeight: 1,
                  position: 'relative',
                  zIndex: 1,
                  color: isActive ? 'var(--accent-text)' : 'var(--text-faint)',
                  opacity: isActive ? 1 : 0.65,
                }}
              >
                {t(MOBILE_TAB_LABELS[tab])}
              </span>
            </button>
          );
        })}
        <MoreTab icon={LayoutGrid} active={moreOpen || !MOBILE_TABS.includes(activePage)} onClick={() => setMoreOpen(true)} />
      </nav>
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} active={activePage}
        items={CREATOR_NAV.filter(n => !MOBILE_TABS.includes(n.id)).map(n => ({ id: n.id, label: n.label, section: n.section, icon: PAGE_ICONS[n.id] }))}
        onPick={id => navigate(id as CreatorPage)} />

    </div>
  );
}
