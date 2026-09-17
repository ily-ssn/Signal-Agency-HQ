import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, Users, Layers, Building2, BookOpen,
  BarChart2, DollarSign, MessageCircle, Bell, LogOut,
  X, Calendar, Presentation, FileText, Search, Menu,
  Bot, Newspaper, Database, Kanban, Sun, Moon, UserCheck,
} from 'lucide-react';
import type { Profile } from '../../types';
import {
  canViewFinancials, AGENCY_NAV, getRoleLabel,
  type AgencyPage,
} from '../../lib/permissions';
import { getPendingRegistrations, getNotifications, subscribeToNotifications } from '../../lib/db';
import BottomSheet from '../shared/BottomSheet';

import ErrorBoundary from '../shared/ErrorBoundary';
import CommandCentre from './CommandCentre';
const CreatorRoster    = React.lazy(() => import('./CreatorRoster'));
const DealPipeline     = React.lazy(() => import('./DealPipeline'));
const BrandVault       = React.lazy(() => import('./BrandVault'));
const TrainingAdmin    = React.lazy(() => import('./TrainingAdmin'));
const AgencyAnalytics  = React.lazy(() => import('./AgencyAnalytics'));
const FinancialHub     = React.lazy(() => import('./FinancialHub'));
const CommsHub         = React.lazy(() => import('./CommsHub'));
const ContentCalendar        = React.lazy(() => import('../shared/ContentCalendar'));
const PitchBuilder           = React.lazy(() => import('./PitchBuilder'));
const ContractBuilder        = React.lazy(() => import('./ContractBuilder'));
const CommandPalette         = React.lazy(() => import('../shared/CommandPalette'));
const SmartMatch             = React.lazy(() => import('./SmartMatch'));
const InvoiceGenerator       = React.lazy(() => import('./InvoiceGenerator'));
const ContentApproval        = React.lazy(() => import('./ContentApproval'));
const BrandCRM               = React.lazy(() => import('./BrandCRM'));
const WhiteLabelSettings     = React.lazy(() => import('./WhiteLabelSettings'));
const AgencyOnboarding       = React.lazy(() => import('./AgencyOnboarding'));
const PushNotificationSetup  = React.lazy(() => import('../shared/PushNotificationSetup'));
const AIAssistant            = React.lazy(() => import('../shared/AIAssistant'));
const BrainFeed              = React.lazy(() => import('../shared/BrainFeed'));
const ManagerDailyBrief      = React.lazy(() => import('./ManagerDailyBrief'));
const DealKanban             = React.lazy(() => import('./DealKanban'));
const RegistrationApprovals  = React.lazy(() => import('./RegistrationApprovals'));

// ── Icon map ──────────────────────────────────────────────────
const PAGE_ICONS: Record<AgencyPage, React.ElementType> = {
  command:     LayoutDashboard,
  roster:      Users,
  pipeline:    Layers,
  'deal-kanban': Kanban,
  brands:      Building2,
  training:    BookOpen,
  analytics:   BarChart2,
  financials:  DollarSign,
  comms:       MessageCircle,
  calendar:    Calendar,
  pitch:       Presentation,
  contracts:   FileText,
  'smart-match': Search,
  invoices:    DollarSign,
  approval:    FileText,
  'brand-crm': Building2,
  whitelabel:  Layers,
  onboarding:  LayoutDashboard,
  'ai-assistant':  Bot,
  'daily-brief':   Newspaper,
  'brain-feed':    Database,
  'registrations': UserCheck,
};

// ── Mobile bottom-nav pages ───────────────────────────────────
const MOBILE_TABS: AgencyPage[] = ['command', 'roster', 'pipeline', 'calendar', 'ai-assistant'];

// ── Props ─────────────────────────────────────────────────────
interface AgencyLayoutProps {
  user: Profile;
  onLogout: () => void;
  runAI: (prompt: string, system?: string) => Promise<string>;
}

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

// ── Page fallback while lazy component loads ──────────────────
function PageFallback() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="skeleton w-48 h-6 rounded" />
    </div>
  );
}

// ── Notification type colour ──────────────────────────────────
function notifAccent(type: string): string {
  switch (type) {
    case 'success': return 'var(--success)';
    case 'warning': return 'var(--warning)';
    case 'deal':    return 'var(--accent)';
    default:        return 'var(--text-secondary)';
  }
}

// ── Spring config ─────────────────────────────────────────────
const TAB_SPRING = { type: 'spring' as const, stiffness: 420, damping: 38 };
const PAGE_SPRING = { type: 'spring' as const, stiffness: 280, damping: 28 };

// ── Main component ────────────────────────────────────────────
export default function AgencyLayout({ user, onLogout, runAI }: AgencyLayoutProps) {
  const [activePage, setActivePage]       = useState<AgencyPage>('command');
  const [notifOpen, setNotifOpen]         = useState(false);
  const [mobileNotifOpen, setMobileNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen]     = useState(false);
  const [paletteOpen, setPaletteOpen]     = useState(false);
  const [navSheetOpen, setNavSheetOpen]   = useState(false);
  const [notifications, setNotifications] = useState<import('../../types').AppNotification[]>([]);
  const [pendingCount, setPendingCount]   = useState(0);
  const [darkMode, setDarkMode]           = useState(() => {
    return localStorage.getItem('signal_theme') !== 'light';
  });
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('signal_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    let cancelled = false;
    getNotifications(user.id, 50).then(n => { if (!cancelled) setNotifications(n); });
    const unsub = subscribeToNotifications(user.id, n => {
      setNotifications(prev => [n, ...prev]);
    });
    return () => { cancelled = true; unsub(); };
  }, [user.id]);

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

  // ⌘K / Ctrl+K command palette
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setPaletteOpen(o => !o);
      }
      if (e.key === 'Escape') setPaletteOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Load pending registrations count for notification dot
  useEffect(() => {
    getPendingRegistrations().then(regs => {
      setPendingCount(regs.filter(r => r.status === 'pending').length);
    });
  }, []);

  function markAllRead() {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
  }

  // Nav items filtered by permission
  const navItems = AGENCY_NAV.filter(item =>
    item.id !== 'financials' || canViewFinancials(user),
  );

  // Group nav by section
  const sections: string[] = [];
  for (const item of navItems) {
    const sec = item.section ?? '__none__';
    if (!sections.includes(sec)) sections.push(sec);
  }

  function navigate(page: AgencyPage) {
    setActivePage(page);
    setNotifOpen(false);
    setNavSheetOpen(false);
  }

  // Page label for top bar
  const currentLabel = AGENCY_NAV.find(n => n.id === activePage)?.label ?? '';

  function renderPage() {
    const S = React.Suspense;
    const F = <PageFallback />;
    const p = { user, runAI };
    switch (activePage) {
      case 'command':    return <CommandCentre {...p} />;
      case 'roster':     return <S fallback={F}><CreatorRoster {...p} onNavigate={navigate} /></S>;
      case 'pipeline':    return <S fallback={F}><DealPipeline {...p} /></S>;
      case 'deal-kanban': return <S fallback={F}><DealKanban user={user} /></S>;
      case 'brands':     return <S fallback={F}><BrandVault {...p} /></S>;
      case 'training':   return <S fallback={F}><TrainingAdmin {...p} /></S>;
      case 'analytics':  return <S fallback={F}><AgencyAnalytics user={user} /></S>;
      case 'financials': return <S fallback={F}><FinancialHub user={user} /></S>;
      case 'comms':      return <S fallback={F}><CommsHub user={user} /></S>;
      case 'calendar':   return <S fallback={F}><ContentCalendar user={user} /></S>;
      case 'pitch':        return <S fallback={F}><PitchBuilder user={user} runAI={runAI} /></S>;
      case 'contracts':    return <S fallback={F}><ContractBuilder user={user} /></S>;
      case 'smart-match':  return <S fallback={F}><SmartMatch user={user} /></S>;
      case 'invoices':     return <S fallback={F}><InvoiceGenerator user={user} /></S>;
      case 'approval':     return <S fallback={F}><ContentApproval user={user} /></S>;
      case 'brand-crm':    return <S fallback={F}><BrandCRM user={user} /></S>;
      case 'whitelabel':   return <S fallback={F}><WhiteLabelSettings user={user} /></S>;
      case 'onboarding':   return <S fallback={F}><AgencyOnboarding user={user} /></S>;
      case 'ai-assistant':  return <S fallback={F}><AIAssistant user={user} /></S>;
      case 'daily-brief':   return <S fallback={F}><ManagerDailyBrief user={user} /></S>;
      case 'brain-feed':    return <S fallback={F}><BrainFeed user={user} /></S>;
      case 'registrations': return <S fallback={F}><RegistrationApprovals user={user} /></S>;
    }
  }

  return (
    <div
      className="flex h-screen overflow-hidden"
      style={{ background: 'var(--bg-base)' }}
    >
      {/* ── Desktop sidebar ─────────────────────────────────── */}
      <aside
        className="hidden md:flex flex-col w-56 shrink-0 border-r h-full overflow-y-auto"
        style={{
          background: 'rgba(10,10,15,0.95)',
          borderColor: 'var(--border)',
        }}
      >
        {/* Logo */}
        <div className="px-5 pt-6 pb-4">
          <div
            className="syne text-xl font-black tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Signal.
          </div>
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em] mt-0.5"
            style={{ color: 'var(--text-faint)' }}
          >
            Agency HQ
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-2 space-y-5">
          {sections.map(sec => {
            const items = navItems.filter(n => (n.section ?? '__none__') === sec);
            return (
              <div key={sec}>
                {sec !== '__none__' && (
                  <div
                    className="text-[10px] font-black uppercase tracking-[0.2em] px-2 mb-1.5"
                    style={{ color: 'var(--text-faint)' }}
                  >
                    {sec}
                  </div>
                )}
                <div className="space-y-0.5">
                  {items.map(item => {
                    const Icon = PAGE_ICONS[item.id];
                    const isActive = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigate(item.id)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-150"
                        style={{
                          background: isActive ? 'var(--accent-dim)' : 'transparent',
                          color: isActive ? 'var(--text-primary)' : 'var(--text-faint)',
                          borderLeft: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                        }}
                        onMouseEnter={e => {
                          if (!isActive) (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)';
                        }}
                        onMouseLeave={e => {
                          if (!isActive) (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-faint)';
                        }}
                      >
                        <Icon size={15} strokeWidth={1.8} />
                        <span className="flex-1">{item.label}</span>
                        {item.id === 'registrations' && pendingCount > 0 && (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            style={{
                              background: 'var(--warning)', color: '#fff',
                              borderRadius: 999, fontSize: 9, fontWeight: 800,
                              padding: '1px 5px', lineHeight: 1.6, flexShrink: 0,
                            }}
                          >
                            {pendingCount}
                          </motion.span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* User footer */}
        <div
          className="px-3 py-4 border-t"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5 px-2 mb-2">
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
            >
              {avatarInitial(user.full_name)}
            </div>
            <div className="flex-1 min-w-0">
              <div
                className="text-xs font-semibold truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {user.full_name}
              </div>
              <div
                className="text-[10px] uppercase tracking-wide"
                style={{ color: 'var(--text-faint)' }}
              >
                {getRoleLabel(user.role)}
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

      {/* ── Main column ─────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* ── Mobile iOS header (md:hidden) ─────────────────── */}
        <header
          className="ios-header md:hidden"
        >
          {/* Left: Signal. logo taps open nav sheet */}
          <button
            onClick={() => setNavSheetOpen(true)}
            className="flex items-center gap-1.5 pressable shrink-0"
            aria-label="Open navigation"
          >
            <Menu size={18} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
            <span
              className="syne text-base font-black"
              style={{ color: 'var(--text-primary)' }}
            >
              Signal.
            </span>
          </button>

          {/* Center: current page name — flex-1 prevents overlap */}
          <span
            className="flex-1 text-center text-sm font-bold truncate px-2"
            style={{ color: 'var(--text-primary)' }}
          >
            {currentLabel}
          </span>

          {/* Right: search + bell + avatar */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setPaletteOpen(true)}
              className="w-9 h-9 flex items-center justify-center rounded-xl pressable"
              aria-label="Search"
            >
              <Search size={17} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
            </button>

            {/* Bell — opens notification sheet on mobile */}
            <button
              onClick={() => setMobileNotifOpen(true)}
              className="relative w-10 h-10 flex items-center justify-center rounded-xl pressable"
              aria-label="Notifications"
            >
              <Bell size={18} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
              {unreadCount > 0 && (
                <span
                  className="absolute top-1 right-1 w-[18px] h-[18px] rounded-full flex items-center justify-center text-[9px] font-black"
                  style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                >
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Avatar — opens profile sheet */}
            <button
              onClick={() => setProfileOpen(true)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 pressable"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              {avatarInitial(user.full_name)}
            </button>
          </div>
        </header>

        {/* ── Desktop top bar (hidden on mobile) ───────────── */}
        <header
          className="hidden md:flex sticky top-0 z-30 h-14 items-center justify-between px-6 shrink-0"
          style={{
            background: 'rgba(10,10,15,0.85)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {/* Page title */}
          <span
            className="syne text-sm font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            {currentLabel}
          </span>

          {/* Right side */}
          <div className="flex items-center gap-3">
            {/* Search / command palette trigger — wide */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-3 px-4 h-9 rounded-xl text-sm transition-all"
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)', border: '1px solid var(--border)', minWidth: 260 }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-hi)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-faint)'; }}
            >
              <Search size={14} />
              <span className="flex-1 text-left">Search or jump to...</span>
              <span className="text-[11px] px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-surface)', color: 'var(--text-faint)', border: '1px solid var(--border)' }}>⌘K</span>
            </button>

            {/* Notification bell */}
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
                  <span className="absolute top-1.5 right-1.5">
                    <span className="badge-ping" style={{ position: 'absolute', inset: 0, borderRadius: '9999px' }} />
                    <span
                      className="relative w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black"
                      style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                    >
                      {unreadCount}
                    </span>
                  </span>
                )}
              </button>

              {/* Notification dropdown */}
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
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
                          <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 99, background: 'var(--accent)', color: 'var(--on-accent)' }}>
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
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '36px 16px', color: 'var(--text-faint)', fontSize: 13 }}>
                          <Bell size={20} strokeWidth={1.5} />
                          All caught up
                        </div>
                      ) : notifications.slice(0, 8).map((n, i) => {
                        const GRADS: Record<string, string> = {
                          deal: 'var(--accent)',
                          payment: 'linear-gradient(135deg,var(--success),#059669)',
                          content: 'linear-gradient(135deg,#a855f7,var(--accent))',
                          training: 'linear-gradient(135deg,var(--warning),#d97706)',
                          growth: 'linear-gradient(135deg,#14b8a6,#0d9488)',
                          negotiation: 'linear-gradient(135deg,#f97316,#ea580c)',
                          warning: 'linear-gradient(135deg,var(--danger),#dc2626)',
                          success: 'linear-gradient(135deg,var(--success),#047857)',
                          info: 'linear-gradient(135deg,var(--accent),#4f46e5)',
                        };
                        return (
                          <div
                            key={n.id}
                            style={{
                              display: 'flex', alignItems: 'flex-start', gap: 12,
                              padding: '13px 18px',
                              borderBottom: i < Math.min(notifications.length, 8) - 1 ? '1px solid var(--border)' : 'none',
                              background: n.is_read ? 'transparent' : 'rgba(207,247,35,0.03)',
                              cursor: 'pointer', transition: 'background 0.12s',
                            }}
                            onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-surface)')}
                            onMouseLeave={e => (e.currentTarget.style.background = n.is_read ? 'transparent' : 'rgba(207,247,35,0.03)')}
                          >
                            <div style={{
                              width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
                              background: GRADS[n.type] ?? GRADS.info,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: '#fff', fontSize: 14, fontWeight: 800,
                            }}>
                              {n.title.trim().charAt(0).toUpperCase()}
                            </div>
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
                    <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                      <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                        {notifications.length} total notifications
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Theme toggle */}
            <button
              onClick={() => setDarkMode(d => !d)}
              className="w-8 h-8 rounded-xl flex items-center justify-center transition-colors"
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun size={14} strokeWidth={2} /> : <Moon size={14} strokeWidth={2} />}
            </button>

            {/* User avatar */}
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              {avatarInitial(user.full_name)}
            </div>
          </div>
        </header>

        {/* Page content */}
        <main
          className="flex-1 overflow-y-auto mobile-nav-pad md:pb-0"
          style={{
            background: 'var(--bg-base)',
            transition: 'filter 0.2s ease',
            filter: paletteOpen ? 'blur(3px) brightness(0.7)' : 'none',
          }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={PAGE_SPRING}
            >
              <ErrorBoundary>{renderPage()}</ErrorBoundary>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* ── Command Palette overlay ─────────────────────────── */}
      {paletteOpen && (
        <React.Suspense fallback={null}>
          <CommandPalette
            onClose={() => setPaletteOpen(false)}
            onNavigate={(page: string) => { navigate(page as AgencyPage); setPaletteOpen(false); }}
            pages={AGENCY_NAV.map(n => ({ id: n.id, label: n.label }))}
          />
        </React.Suspense>
      )}

      {/* ── Mobile bottom tab bar ────────────────────────────── */}
      <nav className="tab-bar md:hidden">
        {MOBILE_TABS.map(tab => {
          const Icon = PAGE_ICONS[tab];
          const item = AGENCY_NAV.find(n => n.id === tab);
          const isActive = activePage === tab;
          return (
            <button
              key={tab}
              onClick={() => navigate(tab)}
              className="tab-bar-item"
            >
              {/* Floating pill behind active tab */}
              {isActive && (
                <motion.div
                  layoutId="agency-tab-pill"
                  transition={TAB_SPRING}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 14,
                    background: 'var(--accent-dim)',
                    border: '1px solid rgba(207,247,35,0.18)',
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
                  strokeWidth={isActive ? 2.2 : 1.5}
                  style={{
                    color: isActive ? 'var(--accent)' : 'var(--text-faint)',
                    opacity: isActive ? 1 : 0.65,
                  }}
                />
              </motion.div>

              <span
                style={{
                  fontSize: 10,
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? 'var(--accent)' : 'var(--text-faint)',
                  opacity: isActive ? 1 : 0.65,
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                {item?.label.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ── Mobile notifications sheet ───────────────────────── */}
      <BottomSheet
        open={mobileNotifOpen}
        onClose={() => setMobileNotifOpen(false)}
        title="Notifications"
      >
        <div className="flex flex-col" style={{ overflowY: 'auto', flex: 1 }}>
          {unreadCount > 0 && (
            <div className="flex items-center justify-between px-5 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
              <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{unreadCount} unread</span>
              <button onClick={markAllRead} className="text-xs font-semibold" style={{ color: 'var(--accent-text)' }}>
                Mark all read
              </button>
            </div>
          )}
          {notifications.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm" style={{ color: 'var(--text-faint)' }}>No notifications</div>
          ) : (
            notifications.map(n => (
              <div key={n.id} className="flex items-start gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border)', background: n.is_read ? 'transparent' : 'rgba(207,247,35,0.04)' }}>
                <div className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ background: n.is_read ? 'transparent' : notifAccent(n.type) }} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{n.title}</div>
                  <div className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--text-faint)' }}>{n.message}</div>
                  <div className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>{n.created_at}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </BottomSheet>

      {/* ── Mobile profile sheet ─────────────────────────────── */}
      <BottomSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
      >
        <div className="px-5 py-4 flex flex-col gap-4" style={{ flex: 1, overflowY: 'auto' }}>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-bold shrink-0"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
              {avatarInitial(user.full_name)}
            </div>
            <div>
              <div className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>{user.full_name}</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>{user.email}</div>
              <div className="text-[10px] uppercase tracking-wide mt-1 font-bold px-2 py-0.5 rounded-full inline-block" style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}>
                {getRoleLabel(user.role)}
              </div>
            </div>
          </div>
          <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
            {[
              { label: 'Location', val: user.location ?? 'London, UK' },
              { label: 'Joined', val: user.joined_at ? new Date(user.joined_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '—' },
            ].map((row, i, arr) => (
              <div key={row.label} className="flex items-center justify-between px-4 py-3" style={{ borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : undefined }}>
                <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{row.label}</span>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{row.val}</span>
              </div>
            ))}
          </div>
          <button
            onClick={() => { setProfileOpen(false); onLogout(); }}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold"
            style={{ background: 'rgba(240,68,56,0.08)', border: '1px solid rgba(240,68,56,0.2)', color: 'var(--danger)' }}
          >
            <LogOut size={14} strokeWidth={1.8} />
            Sign Out
          </button>
        </div>
      </BottomSheet>

      {/* ── Mobile nav drawer (bottom sheet) ─────────────────── */}
      <BottomSheet
        open={navSheetOpen}
        onClose={() => setNavSheetOpen(false)}
        snapPoints="full"
      >
        {/* User profile at top */}
        <div
          className="flex items-center gap-3 px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
            style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
          >
            {avatarInitial(user.full_name)}
          </div>
          <div className="flex-1 min-w-0">
            <div
              className="text-sm font-bold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {user.full_name}
            </div>
            <div
              className="text-[11px] uppercase tracking-wide"
              style={{ color: 'var(--text-faint)' }}
            >
              {getRoleLabel(user.role)}
            </div>
          </div>
        </div>

        {/* All nav items */}
        <div className="px-3 py-3 flex-1 overflow-y-auto space-y-5">
          {sections.map(sec => {
            const items = navItems.filter(n => (n.section ?? '__none__') === sec);
            return (
              <div key={sec}>
                {sec !== '__none__' && (
                  <div
                    className="text-[10px] font-black uppercase tracking-[0.2em] px-3 mb-1"
                    style={{ color: 'var(--text-faint)' }}
                  >
                    {sec}
                  </div>
                )}
                <div className="space-y-0.5">
                  {items.map(item => {
                    const Icon = PAGE_ICONS[item.id];
                    const isActive = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigate(item.id)}
                        className="ios-row pressable w-full text-left"
                        style={{
                          background: isActive ? 'var(--accent-dim)' : 'transparent',
                          borderRadius: 12,
                        }}
                      >
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            background: isActive ? 'rgba(207,247,35,0.2)' : 'var(--bg-elevated)',
                          }}
                        >
                          <Icon
                            size={16}
                            strokeWidth={isActive ? 2.2 : 1.8}
                            style={{ color: isActive ? 'var(--accent)' : 'var(--text-secondary)' }}
                          />
                        </div>
                        <span
                          className="flex-1 text-sm font-medium"
                          style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                        >
                          {item.label}
                        </span>
                        {isActive && (
                          <div
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ background: 'var(--accent)' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Sign out at bottom */}
        <div
          className="px-5 py-4 border-t"
          style={{
            borderColor: 'var(--border)',
            paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))',
          }}
        >
          <button
            onClick={() => { setNavSheetOpen(false); onLogout(); }}
            className="ios-row pressable w-full"
            style={{ borderRadius: 12 }}
          >
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(240,68,56,0.1)' }}
            >
              <LogOut size={16} strokeWidth={1.8} style={{ color: 'var(--danger)' }} />
            </div>
            <span className="text-sm font-medium" style={{ color: 'var(--danger)' }}>
              Sign out
            </span>
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
