import React, { useState, useRef, useEffect, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, BookOpen, Briefcase, Zap,
  TrendingUp, FolderOpen, Bell, LogOut, X, Users,
  DollarSign, ImageIcon, BellRing, Search,
  Bot, Newspaper, ArrowLeftRight, BarChart2,
  CalendarOff, Wallet, Settings, Calculator, ChevronDown, ChevronUp,
  Sparkles, Sun, Moon,
} from 'lucide-react';
import type { Profile, AppNotification } from '../../types';
import { CREATOR_NAV, CREATOR_PRIMARY_NAV_IDS as PRIMARY_NAV_IDS, type CreatorPage } from '../../lib/permissions';
import { readOpportunityDeepLink } from '../../lib/opportunities';
import { readSessionHint, rememberPage } from '../../lib/sessionCache';
import ErrorBoundary from '../shared/ErrorBoundary';
import { updateProfile, getNotifications, subscribeToNotifications, createNotification } from '../../lib/db';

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
const CreatorDailyBrief      = React.lazy(() => import('./CreatorDailyBrief'));
const CreatorSettings        = React.lazy(() => import('./CreatorSettings'));
const CreatorOnboarding      = React.lazy(() => import('./CreatorOnboarding'));
const RateCalculator         = React.lazy(() => import('./RateCalculator'));
const SpotlightTour          = React.lazy(() => import('./SpotlightTour'));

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
  earnings:        Wallet,
  'media-kit':     ImageIcon,
  notifications:   BellRing,
  negotiate:       ArrowLeftRight,
  'campaign-perf': BarChart2,
  availability:    CalendarOff,
  community:       Users,
  'ai-assistant':    Bot,
  'daily-brief':     Newspaper,
  settings:          Settings,
  'rate-calculator': Calculator,
};


const MOBILE_TABS: CreatorPage[] = ['home', 'academy', 'deals', 'opportunities', 'ai-assistant'];
const MOBILE_TAB_LABELS: Record<CreatorPage, string> = {
  home: 'Home', academy: 'Learn', deals: 'Campaigns',
  opportunities: 'Opps', growth: 'Growth', resources: 'Me',
  earnings: 'Earn', 'media-kit': 'Kit', notifications: 'Alerts',
  negotiate: 'Negotiate', 'campaign-perf': 'Results',
  availability: 'Avail', community: 'Community',
  'ai-assistant': 'AI', 'daily-brief': 'Brief',
  settings: 'Settings', 'rate-calculator': 'Rates',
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
  // An opportunity deep link (#opportunity=<id>) must survive a refresh and
  // open the right page — otherwise a shared/invitation link lands on Home.
  const [activePage, setActivePage]     = useState<CreatorPage>(() => {
    // Priority: an explicit deep link, then the page you were last on,
    // then Home. A refresh should feel like you never left.
    if (readOpportunityDeepLink()) return 'opportunities';
    const last = readSessionHint()?.page;
    return last && CREATOR_NAV.some(n => n.id === last) ? (last as CreatorPage) : 'home';
  });
  const [notifOpen, setNotifOpen]       = useState(false);
  const [paletteOpen, setPaletteOpen]   = useState(false);
  const [navExpanded, setNavExpanded]   = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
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
  const sidebarBg     = isDark ? '#0d0d12' : '#ffffff';
  const sidebarBorder = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
  const navInactive   = isDark ? 'rgba(255,255,255,0.42)' : 'rgba(15,23,42,0.45)';
  const navActive     = isDark ? '#ffffff' : '#0f172a';
  const navActiveBg   = isDark ? 'linear-gradient(90deg,rgba(99,102,241,0.28),rgba(99,102,241,0.08))' : 'linear-gradient(90deg,rgba(99,102,241,0.12),rgba(99,102,241,0.04))';
  const sectionColor  = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.35)';
  const logoColor     = isDark ? '#f1f5f9' : '#0f172a';
  const aiCardBg     = isDark ? 'rgba(99,102,241,0.09)' : 'rgba(99,102,241,0.06)';
  const aiCardBorder = isDark ? 'rgba(99,102,241,0.18)' : 'rgba(99,102,241,0.14)';
  const aiTitleColor = isDark ? '#f1f5f9' : '#0f172a';
  const aiBodyColor  = isDark ? 'rgba(255,255,255,0.38)' : 'rgba(15,23,42,0.5)';
  const footerBorder = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const userNameColor  = isDark ? '#f1f5f9' : '#0f172a';
  const userEmailColor = isDark ? 'rgba(255,255,255,0.32)' : 'rgba(15,23,42,0.38)';
  const chevronColor   = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.25)';
  const signOutColor   = isDark ? 'rgba(255,255,255,0.25)' : 'rgba(15,23,42,0.35)';
  const moreNavColor   = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.35)';
  const headerBg       = isDark ? 'rgba(10,10,15,0.88)' : 'rgba(248,249,252,0.92)';
  const notifRef = useRef<HTMLDivElement>(null);

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    const done = localStorage.getItem(`signal_onboarding_done_${user.id}`);
    if (done) return false;
    return !user.bio && !user.instagram_handle && !user.tiktok_handle;
  });

  const [showTour, setShowTour] = useState<boolean>(() => {
    // Show tour only after onboarding is done and tour hasn't been seen
    const onboardingDone = Boolean(localStorage.getItem(`signal_onboarding_done_${user.id}`));
    const tourDone = Boolean(localStorage.getItem(`signal_tour_done_${user.id}`));
    return onboardingDone && !tourDone;
  });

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
              title: 'Welcome to Signal!',
              message: "You're in. We'll keep you updated on deals, training, and opportunities right here.",
              is_read: false,
              created_at: new Date().toISOString(),
            }]);
          } else {
            setNotifications(fresh);
          }
        }
      } else {
        setNotifications(notifs);
      }
    });
    const unsub = subscribeToNotifications(user.id, (n) => {
      setNotifications(prev => [n, ...prev]);
    });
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
  }

  function navigate(page: CreatorPage) {
    setActivePage(page);
    setNotifOpen(false);
    rememberPage(page);   // so a refresh returns you where you were
  }

  function renderPage() {
    const S = React.Suspense;
    const F = <div className="flex items-center justify-center h-64"><div className="skeleton w-48 h-6 rounded" /></div>;
    switch (activePage) {
      case 'home':          return <CreatorHome user={user} runAI={runAI} onNavigate={navigate} />;
      case 'academy':       return <MyTraining user={user} />;
      case 'deals':         return <MyDeals user={user} onNavigate={navigate} />;
      case 'opportunities': return <Opportunities user={user} onNavigate={navigate} />;
      case 'growth':        return <MyGrowth user={user} runAI={runAI} />;
      case 'resources':     return <Resources user={user} />;
      case 'earnings':        return <S fallback={F}><MyEarnings user={user} /></S>;
      case 'media-kit':       return <S fallback={F}><MediaKit user={user} /></S>;
      case 'notifications':   return <S fallback={F}><NotificationCentre user={user} onNavigate={navigate} /></S>;
      case 'negotiate':       return <S fallback={F}><RateNegotiation user={user} /></S>;
      case 'campaign-perf':   return <S fallback={F}><CampaignPerformance user={user} /></S>;
      case 'availability':    return <S fallback={F}><AvailabilityCalendar user={user} /></S>;
      case 'community':       return <S fallback={F}><CommunityFeed user={user} /></S>;
      case 'ai-assistant':    return <S fallback={F}><AIAssistant user={user} /></S>;
      case 'daily-brief':     return <S fallback={F}><CreatorDailyBrief user={user} /></S>;
      case 'settings':          return <S fallback={F}><CreatorSettings user={user} onLogout={onLogout} /></S>;
      case 'rate-calculator':   return <S fallback={F}><RateCalculator user={user} /></S>;
    }
  }

  // Render onboarding full-screen BEFORE the layout so the dashboard never flashes
  if (showOnboarding) {
    return (
      <Suspense fallback={
        <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg-base)' }}>
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center syne font-black text-lg text-white"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>S</div>
        </div>
      }>
        <CreatorOnboarding
          user={user}
          onComplete={(updates) => {
            localStorage.setItem(`signal_onboarding_done_${user.id}`, '1');
            setShowOnboarding(false);
            setShowTour(true);
            updateProfile(user.id, updates);
          }}
          onSkip={() => {
            localStorage.setItem(`signal_onboarding_done_${user.id}`, '1');
            setShowOnboarding(false);
            setShowTour(true);
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>

      {/* ── Desktop sidebar ──────────────────────────────────── */}
      <aside
        className="hidden md:flex flex-col w-60 shrink-0"
        style={{
          margin: '10px 0 10px 10px',
          height: 'calc(100vh - 20px)',
          borderRadius: 20,
          background: sidebarBg,
          border: `1px solid ${sidebarBorder}`,
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {/* Logo row */}
        <div className="flex items-center justify-between px-4 pt-5 pb-4">
          <div className="flex items-center gap-2.5">
            <div style={{
              width: 28, height: 28, borderRadius: 8, flexShrink: 0,
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 12px rgba(99,102,241,0.4)',
            }}>
              <span className="syne font-black text-white" style={{ fontSize: 13 }}>S</span>
            </div>
            <span className="syne font-black" style={{ fontSize: 17, color: logoColor, letterSpacing: '-0.01em' }}>Signal.</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto" style={{ padding: '0 8px' }}>
          {CREATOR_NAV
            .filter(item => navExpanded || PRIMARY_NAV_IDS.includes(item.id) || activePage === item.id)
            .map(item => {
              const Icon = PAGE_ICONS[item.id];
              const isActive = activePage === item.id;
              const isPrimary = PRIMARY_NAV_IDS.includes(item.id);
              return (
                <React.Fragment key={item.id}>
                  {item.section && (navExpanded || isPrimary || activePage === item.id) && (
                    <div style={{
                      padding: '14px 12px 5px',
                      fontSize: 10, fontWeight: 700,
                      letterSpacing: '0.1em', textTransform: 'uppercase',
                      color: sectionColor,
                    }}>
                      {item.section}
                    </div>
                  )}
                  <motion.div whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
                    <button
                      data-tour={item.id}
                      onClick={() => navigate(item.id)}
                      className="w-full flex items-center gap-2.5 rounded-xl text-sm transition-all duration-150"
                      style={{
                        height: 40, padding: '0 12px',
                        background: isActive ? navActiveBg : 'transparent',
                        color: isActive ? navActive : navInactive,
                        fontWeight: isActive ? 600 : 500,
                        border: 'none', cursor: 'pointer',
                      }}
                      onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLButtonElement).style.color = isDark ? 'rgba(255,255,255,0.72)' : 'rgba(15,23,42,0.75)'; }}
                      onMouseLeave={e => { if (!isActive) (e.currentTarget as HTMLButtonElement).style.color = navInactive; }}
                    >
                      <Icon
                        size={15}
                        strokeWidth={isActive ? 2.2 : 1.8}
                        style={{ color: isActive ? '#818cf8' : 'inherit', flexShrink: 0 }}
                      />
                      <span>{item.label}</span>
                    </button>
                  </motion.div>
                </React.Fragment>
              );
            })}

          {/* More / Less toggle */}
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => setNavExpanded(x => !x)}
            className="w-full flex items-center gap-2.5 rounded-xl text-sm font-medium"
            style={{
              height: 40, padding: '0 12px', marginTop: 2,
              color: moreNavColor, background: 'transparent', border: 'none', cursor: 'pointer',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(15,23,42,0.65)')}
            onMouseLeave={e => (e.currentTarget.style.color = moreNavColor)}
          >
            {navExpanded
              ? <><ChevronUp size={14} strokeWidth={1.8} /><span>Show less</span></>
              : <><ChevronDown size={14} strokeWidth={1.8} /><span>More</span></>
            }
          </motion.button>
        </nav>

        {/* AI promo card */}
        <div style={{ padding: '0 10px 10px' }}>
          <div style={{
            borderRadius: 14,
            background: aiCardBg,
            border: `1px solid ${aiCardBorder}`,
            padding: '13px 14px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
              <Sparkles size={13} style={{ color: '#818cf8', flexShrink: 0 }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: aiTitleColor }}>
                Boost with <span style={{ color: '#818cf8' }}>AI</span>
              </span>
            </div>
            <p style={{ fontSize: 11, color: aiBodyColor, lineHeight: 1.55, marginBottom: 11 }}>
              Caption ideas, deal insights, and growth tips — all in seconds.
            </p>
            <button
              onClick={() => navigate('ai-assistant')}
              style={{
                width: '100%', height: 34, borderRadius: 9,
                background: 'linear-gradient(135deg, #6366f1, #7c3aed)',
                color: '#fff', fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer',
                boxShadow: '0 2px 12px rgba(99,102,241,0.35)',
              }}
            >
              Open AI Assistant
            </button>
          </div>
        </div>

        {/* User footer */}
        <div style={{ borderTop: `1px solid ${footerBorder}`, padding: '8px 10px 10px' }}>
          <button
            onClick={() => navigate('settings')}
            className="w-full flex items-center gap-2.5 text-left rounded-xl transition-all"
            style={{ padding: '8px 10px', background: 'transparent', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <div style={{
              width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontSize: 12, fontWeight: 800,
              boxShadow: '0 0 10px rgba(99,102,241,0.3)',
            }}>
              {avatarInitial(user.full_name)}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: userNameColor, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.full_name}
              </div>
              <div style={{ fontSize: 11, color: userEmailColor, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.email || 'creator'}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1, flexShrink: 0 }}>
              <ChevronUp size={11} style={{ color: chevronColor }} />
              <ChevronDown size={11} style={{ color: chevronColor }} />
            </div>
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 rounded-xl text-xs font-medium transition-colors"
            style={{ height: 32, padding: '0 10px', color: signOutColor, background: 'transparent', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--danger)')}
            onMouseLeave={e => (e.currentTarget.style.color = signOutColor)}
          >
            <LogOut size={13} strokeWidth={1.8} />
            Sign out
          </button>
        </div>
      </aside>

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
              {/* Notification bell — navigates to notifications page on mobile */}
              <motion.button
                onClick={() => navigate('notifications')}
                className="pressable relative w-10 h-10 flex items-center justify-center rounded-xl"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                transition={{ type: 'spring', stiffness: 400, damping: 24 }}
              >
                <motion.div
                  animate={unreadCount > 0
                    ? { rotate: [0, -18, 18, -12, 12, -6, 6, 0] }
                    : { rotate: 0 }}
                  transition={{ duration: 0.7, repeat: Infinity, repeatDelay: 6, ease: 'easeInOut' }}
                >
                  <Bell size={20} strokeWidth={1.8} style={{ color: unreadCount > 0 ? 'var(--accent)' : 'var(--text-secondary)' }} />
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
                      style={{ background: 'var(--accent)', color: '#fff' }}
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
                style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
              >
                {avatarInitial(user.full_name)}
              </button>
            </div>
          </div>

          {/* Desktop: spacer + right actions */}
          <div className="hidden md:flex items-center justify-between w-full">
            {/* Search bar — wide, centered feel */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-3 px-4 h-9 rounded-xl text-sm transition-all"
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
              <span className="flex-1 text-left">Search or jump to...</span>
              <span className="text-[11px] px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-surface)', color: 'var(--text-faint)', border: '1px solid var(--border)' }}>⌘K</span>
            </button>
            <div className="flex items-center gap-2">

              {/* Theme toggle */}
              <motion.button
                onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
                className="w-9 h-9 flex items-center justify-center rounded-xl"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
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
                  className="relative w-9 h-9 flex items-center justify-center rounded-xl transition-colors"
                  style={{ background: notifOpen ? 'var(--bg-elevated)' : 'transparent' }}
                  whileHover={{ scale: 1.1, background: 'var(--bg-elevated)' }}
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                  onMouseLeave={e => (e.currentTarget.style.background = notifOpen ? 'var(--bg-elevated)' : 'transparent')}
                >
                  <motion.div
                    animate={unreadCount > 0
                      ? { rotate: [0, -18, 18, -12, 12, -6, 6, 0] }
                      : { rotate: 0 }}
                    transition={{ duration: 0.65, repeat: Infinity, repeatDelay: 7, ease: 'easeInOut' }}
                  >
                    <Bell size={17} strokeWidth={1.8} style={{ color: unreadCount > 0 ? 'var(--accent)' : 'var(--text-secondary)', transition: 'color 0.3s' }} />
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
                        style={{ background: 'var(--accent)', color: '#fff' }}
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
                      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                      style={{
                        position: 'absolute', right: 0, top: 48, width: 380,
                        borderRadius: 20, overflow: 'hidden',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-hi)',
                        backdropFilter: 'blur(24px)',
                        WebkitBackdropFilter: 'blur(24px)',
                        boxShadow: '0 16px 48px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.2)',
                        zIndex: 100,
                      }}
                    >
                      {/* Header */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px 12px', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>Notifications</span>
                          {unreadCount > 0 && (
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 99, background: 'var(--accent)', color: '#fff' }}>
                              {unreadCount}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {unreadCount > 0 && (
                            <button
                              onClick={markAllRead}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}
                            >
                              Mark all as read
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
                            <span style={{ fontSize: 13 }}>All caught up</span>
                          </div>
                        ) : notifications.slice(0, 8).map((n, i) => {
                          const GRADS: Record<string, string> = {
                            deal: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                            payment: 'linear-gradient(135deg,#10b981,#059669)',
                            content: 'linear-gradient(135deg,#a855f7,#7c3aed)',
                            training: 'linear-gradient(135deg,#f59e0b,#d97706)',
                            growth: 'linear-gradient(135deg,#14b8a6,#0d9488)',
                            negotiation: 'linear-gradient(135deg,#f97316,#ea580c)',
                            warning: 'linear-gradient(135deg,#ef4444,#dc2626)',
                            success: 'linear-gradient(135deg,#10b981,#047857)',
                            info: 'linear-gradient(135deg,#6366f1,#4f46e5)',
                          };
                          return (
                            <div
                              key={n.id}
                              style={{
                                display: 'flex', alignItems: 'flex-start', gap: 12,
                                padding: '13px 18px',
                                borderBottom: i < notifications.length - 1 ? '1px solid var(--border)' : 'none',
                                background: n.is_read ? 'transparent' : 'rgba(99,102,241,0.03)',
                                cursor: 'pointer', transition: 'background 0.12s',
                              }}
                              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-surface)')}
                              onMouseLeave={e => (e.currentTarget.style.background = n.is_read ? 'transparent' : 'rgba(99,102,241,0.03)')}
                            >
                              {/* Round gradient avatar */}
                              <div style={{
                                width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
                                background: GRADS[n.type] ?? GRADS.info,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                color: '#fff', fontSize: 14, fontWeight: 800,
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
                                  background: 'var(--accent)', boxShadow: '0 0 5px rgba(99,102,241,0.6)',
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
                          fontSize: 13, fontWeight: 600, color: 'var(--accent)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                        }}
                      >
                        View all notifications →
                      </button>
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

        {/* Spacer so content isn't hidden behind the fixed mobile header */}
        <div className="ios-header-pad md:hidden" />

        {/* Page content */}
        <main
          className="flex-1 overflow-y-auto mobile-nav-pad md:pb-0"
          style={{ background: 'var(--bg-base)', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              style={{ height: '100%' }}
            >
              <ErrorBoundary>{renderPage()}</ErrorBoundary>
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
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 14,
                    background: 'var(--accent-dim)',
                    border: '1px solid rgba(99,102,241,0.18)',
                  }}
                />
              )}

              <motion.div
                whileTap={{ scale: 0.82 }}
                transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                style={{ position: 'relative', zIndex: 1 }}
              >
                <Icon
                  size={20}
                  strokeWidth={isActive ? 2.2 : 1.6}
                  style={{ color: isActive ? 'var(--accent)' : 'var(--text-faint)', opacity: isActive ? 1 : 0.65 }}
                />
              </motion.div>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: isActive ? 700 : 500,
                  lineHeight: 1,
                  position: 'relative',
                  zIndex: 1,
                  color: isActive ? 'var(--accent)' : 'var(--text-faint)',
                  opacity: isActive ? 1 : 0.65,
                }}
              >
                {MOBILE_TAB_LABELS[tab]}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ── Spotlight tour ────────────────────────────────────── */}
      {showTour && (
        <Suspense fallback={null}>
          <SpotlightTour
            userId={user.id}
            onDone={() => setShowTour(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
