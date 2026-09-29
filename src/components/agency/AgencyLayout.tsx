import React, { useState, useRef, useEffect } from 'react';
import { fmtDateTime } from '../../lib/clock';
import { staffAi } from '../../lib/staffAi';
import { getCalendar, dayKey, addDays } from '../../lib/calendar';
import { Bug, LayoutGrid, MessageSquarePlus, Keyboard, UserRound, CalendarRange, BookOpen, Newspaper, ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavCollapse } from '../../lib/navCollapse';
import { t, tk } from '../../lib/i18n';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  DollarSign, MessageCircle, MessagesSquare, Bell, LogOut, Mail, Users, Wallet,
  X, FileText, Search, Menu, Sun, Moon, UserCheck, ShieldCheck, Megaphone, Sparkles,
  Building2, Handshake, ListChecks, CalendarDays,
} from 'lucide-react';
import type { Profile } from '../../types';
import {
  AGENCY_NAV, getRoleLabel,
  type AgencyPage,
} from '../../lib/permissions';
import { getNotifications, subscribeToNotifications, markNotificationsRead, deleteNotifications } from '../../lib/db';
import { getQueueCounts, needsToday, type QueueCounts, type QueueKey } from '../../lib/admin';
import { PresenceProvider, usePresenceHeartbeat, PresenceFaces, requestOpen } from './presence';
import { presenceTarget } from '../../lib/livePresence';
import type { Present } from '../../lib/admin';
import ShortcutHelp, { useShortcuts } from './Shortcuts';
import FeedbackDialog from '../shared/FeedbackDialog';
import { useRoute, isAppPage } from '../../lib/router';
import { toast, withUndo } from '../shared/Toaster';
import { groupNotifications } from '../../lib/groupNotifications';
import { relTime } from '../../lib/relTime';
import BottomSheet from '../shared/BottomSheet';
import { MoreTab } from '../shared/MoreSheet';

import ErrorBoundary from '../shared/ErrorBoundary';
import { EASE_OUT, SPRING, INSTANT } from '../shared/ui';
import PullToRefresh from '../shared/PullToRefresh';
import SwipeRow from '../shared/SwipeRow';
import { HelpCard, FlagButton } from '../shared/SidebarExtras';
import NotificationReader from '../shared/NotificationReader';
import { prefetchWhenIdle } from '../../lib/prefetch';
import { showLocal, ensurePushSubscribed } from '../../lib/push';
import { lazyRetry } from '../../lib/lazyWithRetry';
const SupportInbox           = React.lazy(lazyRetry(() => import('./SupportInbox')));
const TeamChat               = React.lazy(lazyRetry(() => import('./TeamChat')));
const NewsPage               = React.lazy(lazyRetry(() => import('../shared/Spotlight')));
const Team                   = React.lazy(lazyRetry(() => import('./Team')));
const Roster                 = React.lazy(lazyRetry(() => import('./Roster')));
const Bugs                   = React.lazy(lazyRetry(() => import('./Bugs')));
const Overview               = React.lazy(lazyRetry(() => import('./Overview')));
const Security               = React.lazy(lazyRetry(() => import('./Security')));
const Campaigns              = React.lazy(lazyRetry(() => import('./Campaigns')));
const CommandPalette         = React.lazy(lazyRetry(() => import('../shared/CommandPalette')));
const InvoiceStudio          = React.lazy(lazyRetry(() => import('./InvoiceStudio')));
const Payouts                = React.lazy(lazyRetry(() => import('./Payouts')));
const DocumentStudio         = React.lazy(lazyRetry(() => import('./DocumentStudio')));
const ContentApproval        = React.lazy(lazyRetry(() => import('./ContentApproval')));
const PushNotificationSetup  = React.lazy(lazyRetry(() => import('../shared/PushNotificationSetup')));
const RegistrationApprovals  = React.lazy(lazyRetry(() => import('./RegistrationApprovals')));
const EmailStudio            = React.lazy(lazyRetry(() => import('./EmailStudio')));
const GrowthInbox            = React.lazy(lazyRetry(() => import('./GrowthInbox')));
const CrmCreators            = React.lazy(lazyRetry(() => import('./crm/Creators')));
const CrmBrands              = React.lazy(lazyRetry(() => import('./crm/Brands')));
const CrmGeneric             = React.lazy(lazyRetry(() => import('./crm/GenericTable')));
const FollowUps              = React.lazy(lazyRetry(() => import('./crm/FollowUps')));
const Schedule               = React.lazy(lazyRetry(() => import('./Schedule')));
const Playbook               = React.lazy(lazyRetry(() => import('./Playbook')));
const CrmCalendar            = React.lazy(lazyRetry(() => import('./crm/Calendar')));
const Proposals              = React.lazy(lazyRetry(() => import('../deal/Proposals')));
const MyProfile              = React.lazy(lazyRetry(() => import('./MyProfile')));
const SlotInventory          = React.lazy(lazyRetry(() => import('./SlotInventory')));

// ── Icon map ──────────────────────────────────────────────────
const PAGE_ICONS: Record<AgencyPage, React.ElementType> = {
  overview:      LayoutGrid,
  registrations: UserCheck,
  roster:        Users,
  campaigns:     Megaphone,
  approval:      FileText,
  comms:         MessageCircle,
  'team-chat':   MessagesSquare,
  invoices:      DollarSign,
  payouts:       Wallet,
  documents:     FileText,
  team:          Users,
  security:      ShieldCheck,
  bugs:          Bug,
  email:         Mail,
  'growth-inbox': Sparkles,
  'deal-cards':   Handshake,
  'slot-inventory': CalendarDays,
  schedule:        CalendarRange,
  playbook:        BookOpen,
  news:            Newspaper,
  'my-profile':   UserRound,
  // Signal Management — the Airtable CRM
  'crm-creators':     Users,
  'crm-brands':       Building2,
  'crm-candidates':   UserCheck,
  'crm-campaigns':    Megaphone,
  'crm-deals':        Handshake,
  'crm-finance':      DollarSign,
  'crm-applications': FileText,
  followups:          ListChecks,
  calendar:           CalendarDays,
};

// ── Mobile bottom-nav pages ───────────────────────────────────
// The four queues a manager clears from a phone, led by Overview. Short
// labels of their own: splitting "Campaign Workspace" on a space gave a
// tab called "Campaign".
const MOBILE_TABS: AgencyPage[] = ['overview', 'registrations', 'approval', 'comms'];
const MOBILE_TAB_LABEL: Partial<Record<AgencyPage, string>> = {
  overview: tk('Today'), registrations: tk('Applications'), approval: tk('Content'), comms: tk('Messages'),
};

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
  if (m < 60) return t('{n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.floor(h / 24) });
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

/** Marks a page backed by the Airtable CRM rather than Signal's own data. */
function AirtableTag() {
  return (
    <span title={t('This page reads and writes the Airtable CRM')} style={{
      fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase',
      padding: '2px 7px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border-hi)', color: 'var(--text-secondary)',
    }}>
      Airtable
    </span>
  );
}

// ── Queue badge ───────────────────────────────────────────────
/** A count on a nav item. Red once the oldest item is overdue, amber before. */
function NavBadge({ badge }: { badge?: { n: number; late: boolean } }) {
  if (!badge || badge.n <= 0) return null;
  return (
    <motion.span
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      aria-label={badge.late ? t('{n} waiting, overdue', { n: badge.n }) : t('{n} waiting', { n: badge.n })}
      title={badge.late ? t('Something here has waited too long') : undefined}
      style={{
        background: badge.late ? 'var(--danger, #f0685e)' : 'var(--warning)', color: '#0a0a0a',
        borderRadius: 'var(--r-pill)', fontSize: 9, fontWeight: 800,
        padding: '1px 5px', lineHeight: 1.6, flexShrink: 0,
      }}
    >
      {badge.n > 99 ? '99+' : badge.n}
    </motion.span>
  );
}

// ── Spring config ─────────────────────────────────────────────
const TAB_SPRING = SPRING;

// ── Main component ────────────────────────────────────────────
export default function AgencyLayout({ user: signedIn, onLogout, runAI }: AgencyLayoutProps) {
  // The pages the team opens most, fetched quietly in the background.
  useEffect(() => prefetchWhenIdle([
    () => import('./Overview'), () => import('./RegistrationApprovals'), () => import('./ContentApproval'),
    () => import('./SupportInbox'), () => import('./Roster'), () => import('./TeamChat'), () => import('./Campaigns'),
    () => import('./GrowthInbox'), () => import('../deal/Proposals'), () => import('./Payouts'),
  ]), []);
  // Local copy so a new photo or name from My profile shows everywhere at once.
  const [user, setUser] = useState(signedIn);
  // Sidebar folded to icons (remembered on this device).
  const { collapsed, pinned: navPinned, peek: navPeek, toggle: toggleCollapsed, hover: navHover } = useNavCollapse();
  // The URL decides the page. The old default was 'command', a surface that
  // no longer exists — staff now land on Applications, which is the thing
  // that actually needs a human every day.
  const reduceMotion = useReducedMotion();
  const [route, go] = useRoute();
  const activePage = (AGENCY_NAV.some(n => n.id === route.page)
    ? route.page
    // Staff used to land on Applications, which is a queue rather than an
    // answer to "what does today need".
    : 'overview') as AgencyPage;
  const [notifOpen, setNotifOpen]         = useState(false);
  const [mobileNotifOpen, setMobileNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen]     = useState(false);
  const [paletteOpen, setPaletteOpen]     = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  // Bumped by pull-to-refresh: re-mounts the page so it loads afresh.
  const [refreshKey, setRefreshKey] = useState(0);
  const [navSheetOpen, setNavSheetOpen]   = useState(false);
  const [notifications, setNotifications] = useState<import('../../types').AppNotification[]>([]);
  /**
   * Every queue's count, for the sidebar. One call rather than a list fetch
   * per page, refreshed every minute while the tab is visible, when a
   * notification arrives, and the moment a page reports a decision — so a
   * badge never says "3" about work somebody already did.
   */
  const [queues, setQueues]               = useState<QueueCounts>({});
  const [helpOpen, setHelpOpen]           = useState(false);
  const [feedbackOpen, setFeedbackOpen]   = useState(false);
  const others = usePresenceHeartbeat(activePage, route.id ?? null, {
    id: user.id, full_name: user.full_name, avatar_url: user.avatar_url ?? null,
    title: user.staff_title ?? getRoleLabel(user.role),
  });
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
      void getQueueCounts().then(setQueues);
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

  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      void getQueueCounts().then(q => { if (live) setQueues(q); });
    };
    load();
    const t = setInterval(load, 60_000);
    window.addEventListener('signal:queues', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      live = false; clearInterval(t);
      window.removeEventListener('signal:queues', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);
  // Re-count when staff move between pages: they have usually just done something.
  useEffect(() => { void getQueueCounts().then(setQueues); }, [activePage]);

  /** Badge per nav item: the count, and whether the oldest is overdue. */
  const badges = React.useMemo(() => {
    const m: Partial<Record<string, { n: number; late: boolean }>> = {};
    for (const t of needsToday(queues)) {
      if (t.key === 'stale_figures') continue;
      m[t.key as QueueKey] = { n: queues[t.key]?.n ?? 0, late: t.tone === 'late' };
    }
    return m;
  }, [queues]);

  useShortcuts({
    go: page => navigate(page as AgencyPage),
    search: () => setPaletteOpen(true),
    help: () => setHelpOpen(true),
  });

  /**
   * Ask Signal (staff): answered from the Playbook plus today's facts —
   * queues and what's booked this week. What the Playbook can't answer is
   * logged for the owner (054 playbook_questions).
   */
  const askStaff = async (question: string) => {
    const today = dayKey(new Date());
    const events = await getCalendar(today, addDays(today, 7)).catch(() => []);
    const snapshot = {
      today,
      queues: Object.entries(queues).map(([k, v]) => `${k}: ${(v as { n?: number })?.n ?? 0}`).join(', '),
      this_week: events.map(e => `${e.starts_on}: ${e.detail} — ${e.title}${e.creator_name ? ` (${e.creator_name})` : ''}`).slice(0, 25),
    };
    const r = await staffAi<{ answer: string; covered: boolean; page: string | null }>('ask_staff', { question, snapshot });
    return r.ok && r.data
      ? { ok: true, data: { answer: r.data.covered ? r.data.answer : `${r.data.answer} (Added to the Playbook’s open questions.)`, page: r.data.page, handoff: false } }
      : { ok: false, error: r.error };
  };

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

  /** Clear one notification (or a group) — the swipe and the × in the phone sheet. */
  function clearOne(n: import('../../types').AppNotification & { groupIds?: string[] }) {
    const ids = n.groupIds ?? [n.id];
    const snapshot = notifications;
    setNotifications(prev => prev.filter(x => !ids.includes(x.id)));
    const real = ids.filter(id => /^[0-9a-f-]{36}$/i.test(id));
    if (real.length) void deleteNotifications(user.id, real).then(ok => {
      if (!ok) { setNotifications(snapshot); toast(t('That didn’t clear. Try again.'), 'error'); }
    });
  }

  const [reading, setReading] = useState<import('../../types').AppNotification | null>(null);
  const openNotificationRef = useRef<(n: import('../../types').AppNotification) => void>();
  /** Open what a notification is about: mark it read, go there, close the list. */
  function openNotification(n: import('../../types').AppNotification & { groupIds?: string[] }) {
    if (n.groupIds) {
      // A group opens the list it stands for, and clears all of it.
      const ids = n.groupIds;
      setNotifications(prev => prev.map(x => (ids.includes(x.id) ? { ...x, is_read: true } : x)));
      void markNotificationsRead(user.id, ids);
      if (isAppPage(n.action_page)) navigate(n.action_page as AgencyPage, null); else setNotifOpen(false);
      return;
    }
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
      navigate(n.action_page as AgencyPage, id);
    } else {
      setNotifOpen(false);
    }
  }
  openNotificationRef.current = openNotification;

  // Every remaining staff surface is available to all staff: the
  // finance-only view moved to Airtable, which is where that permission now
  // lives. canViewFinancials still guards data elsewhere.
  const navItems = AGENCY_NAV;

  /**
   * Group nav items by section, carrying items with no explicit `section`
   * forward into the nearest one before them.
   *
   * AGENCY_NAV writes `section` only on the first item of each group —
   * `{ id: 'crm-creators', section: 'Creator Management' }`, then three
   * items after it with none — the way a person reads a heading: everything
   * until the next one belongs to it.
   *
   * THIS WAS WRONG BEFORE. The old grouping keyed a missing `section` as its
   * own bucket ('__none__'), which put sixteen items — Applications through
   * Bugs & Errors — into one headerless group rendered directly under
   * "Creator Management", while Brands, Follow-ups, Campaign Workspace and
   * Team each ended up alone in a section of one, displaced to the very end
   * of the sidebar. Visually indistinguishable from a single unsorted list,
   * because that is what it was: a junk drawer with a label on the front.
   */
  const navGroups: { section: string; items: typeof navItems }[] = [];
  for (const item of navItems) {
    if (item.section || navGroups.length === 0) {
      navGroups.push({ section: item.section ?? '', items: [item] });
    } else {
      navGroups[navGroups.length - 1].items.push(item);
    }
  }

  function navigate(page: AgencyPage, id?: string | null) {
    go(page, id);
    setNotifOpen(false);
    setMobileNotifOpen(false);
    setNavSheetOpen(false);
  }

  /** A colleague's face: open their page, and the record they have open. */
  function goToColleague(p: Present) {
    const target = presenceTarget(p.page, p.record_id);
    if (!target || !AGENCY_NAV.some(n => n.id === target.page)) return;
    if (target.open) requestOpen(target.page, target.open);
    navigate(target.page as AgencyPage, target.id);
  }

  // Page label for top bar
  const currentLabel = t(AGENCY_NAV.find(n => n.id === activePage)?.label ?? '');
  const currentIsAirtable = AGENCY_NAV.find(n => n.id === activePage)?.system === 'airtable';

  function renderPage() {
    const S = React.Suspense;
    const F = <PageFallback />;
    switch (activePage) {
      case 'registrations': return <S fallback={F}><RegistrationApprovals user={user} /></S>;
      case 'overview':      return <S fallback={F}><Overview user={user} onNavigate={navigate} /></S>;
      case 'roster':        return <S fallback={F}><Roster user={user} /></S>;
      case 'bugs':          return <S fallback={F}><Bugs user={user} /></S>;
      case 'approval':      return <S fallback={F}><ContentApproval user={user} /></S>;
      case 'growth-inbox':  return <S fallback={F}><GrowthInbox user={user} /></S>;
      case 'deal-cards':    return <S fallback={F}><Proposals viewer="signal" openId={route.id} /></S>;
      case 'playbook':      return <S fallback={F}><Playbook user={user} /></S>;
      case 'schedule':      return <S fallback={F}><Schedule onNavigate={(p, id) => { if (isAppPage(p)) navigate(p as AgencyPage, id); }} /></S>;
      case 'slot-inventory': return <S fallback={F}><SlotInventory user={user} /></S>;
      case 'my-profile':    return <S fallback={F}><MyProfile user={user} onSaved={setUser} /></S>;
      case 'crm-creators':  return <S fallback={F}><CrmCreators onNavigate={navigate} openId={route.id} /></S>;
      case 'crm-brands':    return <S fallback={F}><CrmBrands onNavigate={navigate} openId={route.id} /></S>;
      case 'followups':     return <S fallback={F}><FollowUps onNavigate={navigate} /></S>;
      case 'calendar':      return <S fallback={F}><CrmCalendar onNavigate={navigate} /></S>;
      case 'crm-candidates':   return <S fallback={F}><CrmGeneric table="candidates" /></S>;
      case 'crm-campaigns':    return <S fallback={F}><CrmGeneric table="campaigns" /></S>;
      case 'crm-deals':        return <S fallback={F}><CrmGeneric table="deals" /></S>;
      case 'crm-finance':      return <S fallback={F}><CrmGeneric table="finance" /></S>;
      case 'crm-applications': return <S fallback={F}><CrmGeneric table="applications" /></S>;
      case 'comms':         return <S fallback={F}><SupportInbox user={user} /></S>;
      case 'team-chat':     return <S fallback={F}><TeamChat user={user} /></S>;
      case 'news':          return <S fallback={F}><NewsPage /></S>;
      case 'team':          return <S fallback={F}><Team user={user} /></S>;
      case 'security':      return <S fallback={F}><Security user={user} /></S>;
      case 'campaigns':     return <S fallback={F}><Campaigns user={user} /></S>;
      case 'email':         return <S fallback={F}><EmailStudio user={user} /></S>;
      case 'invoices':      return <S fallback={F}><InvoiceStudio user={user} /></S>;
      case 'payouts':       return <S fallback={F}><Payouts user={user} /></S>;
      case 'documents':     return <S fallback={F}><DocumentStudio user={user} /></S>;
    }
  }

  return (
    <div
      className="flex h-screen overflow-hidden"
      style={{ background: 'var(--bg-base)' }}
    >
      {/* ── Desktop sidebar ─────────────────────────────────── */}
      {/* The same shell as the creator side: a floating panel, left-aligned
          rows of one height, quiet section labels and one active pill that
          travels between rows. The two layouts had drifted into two
          products. */}
      {/* Collapsed + hovered, the rail opens OVER the page (this spacer keeps
          the page still). */}
      <div className="hidden md:block shrink-0" style={{ position: 'relative', width: (navPinned ? 76 : 240) + 10, transition: reduceMotion ? undefined : 'width 260ms cubic-bezier(0.16, 1, 0.3, 1)' }}>
      <aside
        {...navHover}
        className="flex flex-col"
        data-collapsed={collapsed || undefined}
        style={{
          position: 'absolute', top: 0, insetInlineStart: 0, zIndex: 45,
          boxShadow: navPeek ? '0 24px 60px rgba(0,0,0,0.35)' : undefined,
          width: collapsed ? 76 : 240, transition: reduceMotion ? undefined : 'width 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          margin: '10px 0 10px 10px', height: 'calc(100vh - 20px)', borderRadius: 'var(--r-card)',
          background: darkMode ? 'var(--bg-base)' : 'var(--bg-surface)', border: '1px solid var(--border)',
          overflow: 'hidden',
        }}
      >
        {/* Logo */}
        <div className="px-4 pt-5 pb-3">
          <div className="flex items-center gap-2.5" style={{ justifyContent: collapsed ? 'center' : undefined, flexDirection: collapsed ? 'column' : undefined }}>
            <img
              src="/brand/generated/signal-mark.webp"
              alt=""
              aria-hidden
              width={512}
              height={217}
              style={{ width: 34, height: 'auto', display: 'block', flexShrink: 0 }}
            />
            {!collapsed && (
              <span className="syne font-black" style={{ fontSize: 17, color: 'var(--text-primary)', letterSpacing: '-0.02em', flex: 1 }}>
                Signal
              </span>
            )}
            <button type="button" className="icon-btn icon-btn--sm" onClick={toggleCollapsed}
              aria-label={navPinned ? t('Expand the menu') : t('Collapse the menu')} aria-expanded={!navPinned}
              style={{ width: 28, height: 28 }}>
              {navPinned ? <ChevronRight size={14} className="flip-rtl" /> : <ChevronLeft size={14} className="flip-rtl" />}
            </button>
          </div>
          {!collapsed && (
            <div className="text-[10px] font-black uppercase tracking-[0.2em] mt-1" style={{ color: 'var(--text-faint)' }}>
              {t('Management')}
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto" style={{ padding: '0 8px 8px' }} aria-label={t('Management')}>
          {navGroups.map(({ section, items }, i) => (
            <div key={section || i}>
              {section && !collapsed && (
                <div style={{
                  padding: '14px 12px 5px', fontSize: 10, fontWeight: 700,
                  letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)',
                }}>
                  {t(section)}
                </div>
              )}
              {items.map(item => {
                const Icon = PAGE_ICONS[item.id];
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    title={collapsed ? t(item.label) : undefined}
                    aria-label={collapsed ? t(item.label) : undefined}
                    className="nav-item w-full flex items-center gap-2.5 rounded-xl text-sm text-left"
                    style={{
                      position: 'relative', height: 40, padding: '0 12px',
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontWeight: isActive ? 600 : 500,
                    }}
                  >
                    {isActive && (
                      <motion.span
                        aria-hidden
                        layoutId="agency-nav-active"
                        transition={reduceMotion ? INSTANT : SPRING}
                        style={{ position: 'absolute', inset: 0, borderRadius: 'var(--r-lg)', background: 'var(--accent-dim)', zIndex: 0 }}
                      />
                    )}
                    <Icon size={15} strokeWidth={isActive ? 2.2 : 1.8}
                      style={{ color: isActive ? 'var(--accent-text)' : 'inherit', flexShrink: 0, position: 'relative', zIndex: 1 }} />
                    {!collapsed && <span className="flex-1 truncate" style={{ position: 'relative', zIndex: 1 }}>{t(item.label)}</span>}
                    {!collapsed && <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex' }}><NavBadge badge={badges[item.id]} /></span>}
                    {collapsed && badges[item.id] && <span aria-hidden style={{ position: 'absolute', top: 8, right: 14, width: 7, height: 7, borderRadius: 'var(--r-pill)', background: 'var(--accent)', zIndex: 1 }} />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {!collapsed && (
          <div style={{ padding: '0 10px 10px' }}><HelpCard staff onOpen={() => navigate('team-chat')} /></div>
        )}

        {/* User footer */}
        <div
          className={collapsed ? "py-4 border-t flex flex-col items-center gap-1" : "px-3 py-4 border-t"}
          style={{ borderColor: 'var(--border)' }}
        >
          <div className={collapsed ? "flex justify-center mb-2" : "flex items-center gap-2.5 px-2 mb-2"} title={collapsed ? user.full_name : undefined}>
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
            >
              {user.avatar_url ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : avatarInitial(user.full_name)}
            </div>
            {!collapsed && <div className="flex-1 min-w-0">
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
            </div>}
          </div>
          <button
            onClick={() => setFeedbackOpen(true)} title={collapsed ? t('Send feedback') : undefined} aria-label={collapsed ? t('Send feedback') : undefined}
            className={`${collapsed ? 'justify-center' : ''} w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors`}
            style={{ color: 'var(--text-faint)' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-faint)')}
          >
            <MessageSquarePlus size={14} strokeWidth={1.8} />
            {!collapsed && t('Send feedback')}
          </button>
          <button
            onClick={() => setHelpOpen(true)} title={collapsed ? t('Shortcuts') : undefined} aria-label={collapsed ? t('Shortcuts') : undefined}
            className={`${collapsed ? 'justify-center' : ''} w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors`}
            style={{ color: 'var(--text-faint)' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-faint)')}
          >
            <Keyboard size={14} strokeWidth={1.8} />
            {!collapsed && <span className="flex-1 text-left">{t('Shortcuts')}</span>}
            {!collapsed && <span className="text-[10px] px-1.5 rounded" style={{ border: '1px solid var(--border)' }}>?</span>}
          </button>
          <button
            onClick={onLogout} title={collapsed ? t('Sign out') : undefined} aria-label={collapsed ? t('Sign out') : undefined}
            className={`${collapsed ? 'justify-center' : ''} w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors`}
            style={{ color: 'var(--text-faint)' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--danger)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-faint)')}
          >
            <LogOut size={14} strokeWidth={1.8} />
            {!collapsed && t('Sign out')}
          </button>
          {collapsed ? <FlagButton userId={user.id} /> : (
            <div className="flex items-center justify-between" style={{ height: 40, padding: '0 10px' }}>
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{t('Language')}</span>
              <FlagButton userId={user.id} />
            </div>
          )}
        </div>
      </aside>
      </div>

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
            aria-label={t('Open navigation')}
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
              className="icon-btn"
              aria-label={t('Search')}
            >
              <Search size={17} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
            </button>

            {/* Bell — opens notification sheet on mobile */}
            <button
              onClick={() => setMobileNotifOpen(true)}
              className="icon-btn"
              aria-label={t('Notifications')}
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
              style={{ background: 'var(--accent)', color: 'var(--on-accent)', overflow: 'hidden' }}
            >
              {user.avatar_url ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : avatarInitial(user.full_name)}
            </button>
          </div>
        </header>
        {/* The mobile header is fixed; this keeps every page from starting
            underneath it (the page title used to sit behind the bar). */}
        <div className="ios-header-pad md:hidden" />

        {/* ── Desktop top bar (hidden on mobile) ───────────── */}
        <header
          className="hidden md:flex sticky top-0 z-30 h-14 items-center justify-between px-6 shrink-0"
          style={{
            // Translucent for the backdrop blur, so it cannot be a flat
            // token; ink and paper rather than the old blue-black.
            background: darkMode ? 'rgba(10,10,10,0.85)' : 'rgba(244,243,239,0.9)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {/* Page title */}
          <span className="flex items-center gap-2">
            <span className="syne text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              {currentLabel}
            </span>
            {currentIsAirtable && <AirtableTag />}
          </span>

          {/* Right side */}
          <div className="flex items-center gap-3">
            {/* Search / command palette trigger — wide */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-3 px-4 h-10 rounded-full text-sm transition-colors"
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)', border: '1px solid var(--border)', minWidth: 260 }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-hi)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-faint)'; }}
            >
              <Search size={14} />
              <span className="flex-1 text-left">{t('Search or jump to...')}</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: 'var(--bg-surface)', color: 'var(--text-faint)', border: '1px solid var(--border)' }}>⌘K</span>
            </button>

            {/* Notification bell */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setNotifOpen(o => !o)}
                  aria-label={unreadCount > 0 ? t('Notifications, {n} unread', { n: unreadCount }) : t('Notifications')}
                  aria-expanded={notifOpen}
                className="icon-btn"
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
                    transition={reduceMotion ? INSTANT : SPRING}
                    style={{
                      position: 'absolute', right: 0, top: 48, width: 380,
                      borderRadius: 'var(--r-card)', overflow: 'hidden',
                      // SOLID. --bg-elevated is a translucent tint, so the page
                      // behind read straight through the list.
                      background: 'var(--surface-card)',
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
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '36px 16px', color: 'var(--text-faint)', fontSize: 13 }}>
                          <Bell size={20} strokeWidth={1.5} />
                          {t('All caught up')}
                        </div>
                      ) : groupNotifications(notifications).slice(0, 8).map((n, i) => {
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
                              borderBottom: i < Math.min(notifications.length, 8) - 1 ? '1px solid var(--border)' : 'none',
                              background: n.is_read ? 'transparent' : 'var(--lt-accent-wash, rgba(207,247,35,0.03))',
                              cursor: 'pointer', transition: 'background 120ms',
                            }}
                            onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-surface)')}
                            onMouseLeave={e => (e.currentTarget.style.background = n.is_read ? 'transparent' : 'var(--lt-accent-wash, rgba(207,247,35,0.03))')}
                          >
                            {(() => {
                              // The icon of the page it opens — a bug for Bugs,
                              // a handshake for Proposals — not the letter "S".
                              const NIcon = (n.action_page && PAGE_ICONS[n.action_page as AgencyPage]) || Bell;
                              const tint = GRADS[n.type] ?? GRADS.info;
                              return (
                                <div aria-hidden style={{
                                  width: 38, height: 38, borderRadius: 'var(--r-inner)', flexShrink: 0,
                                  background: `color-mix(in srgb, ${tint} 16%, transparent)`, color: tint === 'var(--accent)' ? 'var(--accent-text)' : tint,
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>
                                  <NIcon size={17} strokeWidth={2} />
                                </div>
                              );
                            })()}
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
                        {t('{n} total notifications', { n: notifications.length })}
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Who else is in — click a face to go where they are */}
            <PresenceFaces
              others={others}
              pageLabel={pg => { const l = AGENCY_NAV.find(n => n.id === pg)?.label; return l ? t(l) : pg; }}
              onGo={goToColleague}
            />

            {/* Theme toggle */}
            <button
              onClick={() => setDarkMode(d => !d)}
              className="icon-btn"
              title={darkMode ? t('Switch to light mode') : t('Switch to dark mode')}
            >
              {darkMode ? <Sun size={14} strokeWidth={2} /> : <Moon size={14} strokeWidth={2} />}
            </button>

            {/* User avatar — opens My profile */}
            <button
              type="button"
              onClick={() => navigate('my-profile')}
              aria-label={t('My profile')}
              title={t('My profile')}
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)', border: 'none', padding: 0, cursor: 'pointer', overflow: 'hidden' }}
            >
              {user.avatar_url ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : avatarInitial(user.full_name)}
            </button>
          </div>
        </header>

        {/* Page content */}
        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto mobile-nav-pad md:pb-0"
          style={{
            background: 'var(--bg-base)',
            transition: 'filter 200ms ease',
            filter: paletteOpen ? 'blur(3px) brightness(0.7)' : 'none',
            position: 'relative', overscrollBehaviorY: 'contain',
          }}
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
              exit={reduceMotion ? { opacity: 1 } : { opacity: 0, transition: { duration: 0.12, ease: 'linear' } }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: EASE_OUT }}
            >
              <PresenceProvider value={others}><React.Fragment key={refreshKey}><ErrorBoundary>{renderPage()}</ErrorBoundary></React.Fragment></PresenceProvider>
            </motion.div>
          </AnimatePresence>
          </PullToRefresh>
        </main>
      </div>

      {/* ── Command Palette overlay ─────────────────────────── */}
      {paletteOpen && (
        <React.Suspense fallback={null}>
          <CommandPalette
            onClose={() => setPaletteOpen(false)}
            onNavigate={(page: string, id?: string | null) => {
              navigate(page as AgencyPage, id);
              setPaletteOpen(false);
            }}
            pages={AGENCY_NAV.map(n => ({ id: n.id, label: n.system === 'airtable' ? `${t(n.label)} (Airtable)` : t(n.label) }))}
            askSignal={askStaff}
            // Staff only. The server refuses a creator regardless, but there
            // is no reason to make the request.
            searchCrm
          />
        </React.Suspense>
      )}

      <ShortcutHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
      <NotificationReader n={reading} onClose={() => setReading(null)}
        onGo={reading && isAppPage(reading.action_page) && !['home', 'overview', 'notifications'].includes(String(reading.action_page))
          ? r => { setReading(null); navigate(r.action_page as AgencyPage, null); } : undefined} />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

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
                  transition={reduceMotion ? INSTANT : TAB_SPRING}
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
                  strokeWidth={isActive ? 2.2 : 1.5}
                  style={{
                    color: isActive ? 'var(--accent-text)' : 'var(--text-faint)',
                    opacity: isActive ? 1 : 0.65,
                  }}
                />
              </motion.div>

              <span
                style={{
                  fontSize: 10,
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? 'var(--accent-text)' : 'var(--text-faint)',
                  opacity: isActive ? 1 : 0.65,
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                {t(MOBILE_TAB_LABEL[tab] ?? item?.label ?? '')}
              </span>
            </button>
          );
        })}
        <MoreTab icon={Menu} active={navSheetOpen || !MOBILE_TABS.includes(activePage)} onClick={() => setNavSheetOpen(true)} />
      </nav>

      {/* ── Mobile notifications sheet ───────────────────────── */}
      <BottomSheet
        open={mobileNotifOpen}
        onClose={() => setMobileNotifOpen(false)}
        title={t('Notifications')}
      >
        <div className="flex flex-col" style={{ overflowY: 'auto', flex: 1 }}>
          {notifications.length > 0 && (
            <div className="flex items-center justify-between px-5 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
              <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{unreadCount > 0 ? t('{n} unread', { n: unreadCount }) : t('All read')}</span>
              <span className="flex items-center gap-4">
                {unreadCount > 0 && (
                  <button onClick={markAllRead} className="text-xs font-semibold" style={{ color: 'var(--accent-text)', minHeight: 36 }}>
                    {t('Mark all read')}
                  </button>
                )}
                <button onClick={clearAll} className="text-xs font-semibold" style={{ color: 'var(--text-secondary)', minHeight: 36 }}>
                  {t('Clear all')}
                </button>
              </span>
            </div>
          )}
          {notifications.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm" style={{ color: 'var(--text-faint)' }}>{t('No notifications')}</div>
          ) : (
            // The same list as the desktop bell: grouped, tappable, and
            // with a readable time instead of a raw timestamp.
            groupNotifications(notifications).map(n => (
              // Touch: swipe left to clear — the × beside it does the same.
              <SwipeRow key={n.id}
                left={{ label: t('Clear'), icon: <X size={13} aria-hidden />, tone: 'var(--danger-dim, rgba(240,68,56,0.16))', removes: true, onCommit: () => clearOne(n) }}
                style={{ display: 'flex', alignItems: 'stretch', borderBottom: '1px solid var(--border)', background: n.is_read ? 'transparent' : 'var(--lt-accent-wash, rgba(207,247,35,0.04))' }}>
              <button type="button" onClick={() => openNotification(n)}
                className="flex items-start gap-3 pl-5 pr-2 py-3.5 w-full text-left"
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', flex: 1, minWidth: 0 }}>
                <div className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ background: n.is_read ? 'transparent' : notifAccent(n.type) }} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{n.title}</div>
                  <div className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--text-faint)' }}>{n.message}</div>
                  <time dateTime={n.created_at} title={fmtDateTime(n.created_at)} className="text-[11px] mt-1 block" style={{ color: 'var(--text-faint)' }}>{relTime(n.created_at)}</time>
                </div>
              </button>
              <button type="button" onClick={() => clearOne(n)} aria-label={t('Clear: {title}', { title: n.title })}
                style={{ border: 'none', background: 'transparent', color: 'var(--text-faint)', cursor: 'pointer', padding: '0 16px', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <X size={14} aria-hidden />
              </button>
              </SwipeRow>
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
              {user.avatar_url ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : avatarInitial(user.full_name)}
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
              { label: tk('Location'), val: user.location || '—' },
              { label: tk('Joined'), val: user.joined_at ? new Date(user.joined_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '—' },
            ].map((row, i, arr) => (
              <div key={row.label} className="flex items-center justify-between px-4 py-3" style={{ borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : undefined }}>
                <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{t(row.label)}</span>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{row.val}</span>
              </div>
            ))}
          </div>
          <button
            onClick={() => { setProfileOpen(false); navigate('my-profile'); }}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
          >
            <UserRound size={14} strokeWidth={1.8} />
            {t('Edit my profile')}
          </button>
          <button
            onClick={() => { setProfileOpen(false); onLogout(); }}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold"
            style={{ background: 'rgba(240,68,56,0.08)', border: '1px solid rgba(240,68,56,0.2)', color: 'var(--danger)' }}
          >
            <LogOut size={14} strokeWidth={1.8} />
            {t('Sign Out')}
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
            {user.avatar_url ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : avatarInitial(user.full_name)}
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
          {navGroups.map(({ section, items }, i) => {
            return (
              <div
                key={section || i}
                style={i > 0 ? { borderTop: '1px solid var(--border)', paddingTop: 'var(--s-4)' } : undefined}
              >
                {section && (
                  <div
                    className="text-[10px] font-black uppercase tracking-[0.2em] px-3 mb-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {t(section)}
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
                          borderRadius: 'var(--r-inner)',
                        }}
                      >
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            background: isActive ? 'var(--lt-accent-wash, rgba(207,247,35,0.2))' : 'var(--bg-elevated)',
                          }}
                        >
                          <Icon
                            size={16}
                            strokeWidth={isActive ? 2.2 : 1.8}
                            style={{ color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)' }}
                          />
                        </div>
                        <span
                          className="flex-1 text-sm font-medium"
                          style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                        >
                          {t(item.label)}
                        </span>
                        <NavBadge badge={badges[item.id]} />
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
            onClick={() => { setNavSheetOpen(false); setFeedbackOpen(true); }}
            className="ios-row pressable w-full"
            style={{ borderRadius: 'var(--r-inner)' }}
          >
            <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'var(--bg-elevated)' }}>
              <MessageSquarePlus size={16} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
            </div>
            <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>{t('Send feedback')}</span>
          </button>
          <button
            onClick={() => { setNavSheetOpen(false); onLogout(); }}
            className="ios-row pressable w-full"
            style={{ borderRadius: 'var(--r-inner)' }}
          >
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(240,68,56,0.1)' }}
            >
              <LogOut size={16} strokeWidth={1.8} style={{ color: 'var(--danger)' }} />
            </div>
            <span className="text-sm font-medium" style={{ color: 'var(--danger)' }}>
              {t('Sign out')}
            </span>
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
