/**
 * Creator Command Center — Signal's creator home.
 *
 * A workspace, not a vanity dashboard: every module answers a creator
 * question (what needs me? what's due? what am I earning?) or enables an
 * action. All content derives from canonical entities via getCreatorHome();
 * priority logic lives in lib/priority.ts, never in this file.
 *
 * Visual language: premium minimalism — soft neutral canvas, white cards,
 * generous radii, hairline borders, restrained type, Signal green reserved
 * for success/active/progress/primary CTA. Tokens keep dark mode coherent.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Component, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight, ArrowUpRight, Bell, CheckCircle2, ChevronRight,
  CircleAlert, Clock, TrendingUp, Wallet,
} from 'lucide-react';
import type { Profile, Deal, Opportunity, AppNotification } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import {
  getCreatorHome, subscribeToNotifications, type CreatorHomeData,
} from '../../lib/db';
import {
  deriveNextAction, deriveUpcoming, deriveMoney, formatMoney,
  pendingActionCount, dueLabel, ACTIVE_DEAL_STAGES,
  type NextAction, type PriorityInput,
} from '../../lib/priority';

interface CreatorHomeProps {
  user: Profile;
  runAI?: (prompt: string, system?: string) => Promise<string>;
  /** Typed to the page union, not string: a link to a page that no longer
   *  exists is then a compile error rather than a dead click. */
  onNavigate?: (page: CreatorPage, id?: string | null) => void;
}

// ── Design primitives ─────────────────────────────────────────

// Positive STATE — progress, positive deltas, "done". Deliberately not the
// primary action: that is --accent, so "the main thing to do" and "something
// worked" cannot be the same colour.
const GREEN = 'var(--success)';

const cardStyle: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border)',
  borderRadius: 20,
  boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
};

function SectionHeader({ title, actionLabel, onAction }: {
  title: string; actionLabel?: string; onAction?: () => void;
}) {
  return (
    <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
      <h2 style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
        {title}
      </h2>
      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="ch-link"
          style={{
            // minHeight 44. These are the creator's primary way into
            // campaigns, opportunities and money from their landing page, and
            // they were 27px — under the floor the rest of the app holds to,
            // and measurably fiddly on a 390px screen. The text does not
            // move; the hit area grows around it.
            display: 'inline-flex', alignItems: 'center', gap: 3,
            background: 'none', border: 'none', cursor: 'pointer',
            padding: '0 2px', minHeight: 44,
            fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)',
          }}
        >
          {actionLabel}
          <ChevronRight size={13} strokeWidth={2.2} aria-hidden />
        </button>
      )}
    </div>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'green' | 'amber' | 'neutral' | 'red' }) {
  const tones = {
    green:   { bg: 'rgba(62,207,142,0.12)',  fg: GREEN },
    amber:   { bg: 'rgba(245,165,36,0.12)',  fg: 'var(--warning)' },
    red:     { bg: 'rgba(240,68,56,0.10)',   fg: 'var(--danger)' },
    neutral: { bg: 'var(--bg-elevated)',     fg: 'var(--text-secondary)' },
  }[tone];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999,
      background: tones.bg, color: tones.fg, whiteSpace: 'nowrap',
    }}>
      <span aria-hidden style={{ width: 5, height: 5, borderRadius: '50%', background: 'currentColor' }} />
      {label}
    </span>
  );
}

function BrandMark({ name, logo, size = 36 }: { name: string; logo?: string | null; size?: number }) {
  if (logo) {
    return <img src={logo} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />;
  }
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-elevated)', border: '1px solid var(--border)',
      color: 'var(--text-secondary)', fontSize: size * 0.36, fontWeight: 800,
    }}>
      {name.trim().charAt(0).toUpperCase() || '•'}
    </span>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div style={{ padding: '22px 6px', textAlign: 'center' }}>
      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>{title}</p>
      <p style={{ fontSize: 12, color: 'var(--text-faint)', lineHeight: 1.55, maxWidth: 300, margin: '0 auto' }}>{body}</p>
    </div>
  );
}

function ModuleError({ what }: { what: string }) {
  return (
    <div role="status" style={{ padding: '18px 6px', textAlign: 'center' }}>
      <p style={{ fontSize: 12.5, color: 'var(--text-faint)' }}>
        We couldn't load {what} right now.
      </p>
    </div>
  );
}

function Skeleton({ h, w = '100%', r = 10 }: { h: number; w?: number | string; r?: number }) {
  return <div className="animate-pulse" aria-hidden style={{ height: h, width: w, borderRadius: r, background: 'var(--bg-elevated)' }} />;
}

/** Per-module error boundary: one broken card never takes down the page. */
interface BoundaryProps { module: string; userId: string; children: ReactNode }
interface BoundaryState { failed: boolean }

class ModuleBoundary extends Component<BoundaryProps, BoundaryState> {
  declare props: BoundaryProps;
  declare state: BoundaryState;

  constructor(p: BoundaryProps) {
    super(p);
    this.state = { failed: false };
  }

  static getDerivedStateFromError(): BoundaryState { return { failed: true }; }

  componentDidCatch(error: Error) {
    // Support-facing context only — no secrets, no stack traces in the UI
    console.error('[creator-home]', JSON.stringify({
      module: this.props.module, userId: this.props.userId,
      error: error.message, at: new Date().toISOString(),
    }));
  }

  render() {
    if (this.state.failed) return <ModuleError what="this section" />;
    return this.props.children;
  }
}

function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// Creator-facing campaign status from the canonical deal_stage enum
function campaignStatus(d: Deal): { label: string; tone: 'green' | 'amber' | 'neutral' | 'red'; step: number } {
  switch (d.stage) {
    case 'contracted':      return { label: 'Preparing',        tone: 'neutral', step: 1 };
    case 'brief_delivered': return { label: 'Content due',      tone: 'amber',   step: 2 };
    case 'content_live':    return { label: 'Live',             tone: 'green',   step: 3 };
    case 'payment_pending': return { label: 'Payment processing', tone: 'neutral', step: 4 };
    case 'closed':          return { label: 'Completed',        tone: 'green',   step: 5 };
    default:                return { label: 'In negotiation',   tone: 'neutral', step: 0 };
  }
}
const CAMPAIGN_STEPS = 5;

// ── Main component ────────────────────────────────────────────

export default function CreatorHome({ user, onNavigate }: CreatorHomeProps) {
  const reduceMotion = useReducedMotion();
  const go = useCallback((page: CreatorPage, id?: string | null) => onNavigate?.(page, id), [onNavigate]);

  const [data, setData] = useState<CreatorHomeData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getCreatorHome(user.id).then(d => {
      if (!cancelled) { setData(d); setLoading(false); }
    });
    // Live activity: new notifications stream straight into the feed
    const unsub = subscribeToNotifications(user.id, n => {
      if (!cancelled) {
        setData(prev => prev ? { ...prev, notifications: [n, ...prev.notifications].slice(0, 8) } : prev);
      }
    });
    return () => { cancelled = true; unsub(); };
  }, [user.id]);

  // ── Derivations (pure, from canonical data) ────────────────
  const priorityInput: PriorityInput | null = useMemo(() => data && ({
    profile: user,
    deals: data.deals,
    briefs: data.briefs,
    approvals: data.approvals,
    opportunities: data.opportunities,
  }), [data, user]);

  const nextAction = useMemo(() => priorityInput && deriveNextAction(priorityInput), [priorityInput]);
  const upcoming   = useMemo(() => priorityInput ? deriveUpcoming(priorityInput, 5) : [], [priorityInput]);
  const money      = useMemo(() => data ? deriveMoney(data.deals) : null, [data]);
  const pendingActions = useMemo(() => priorityInput ? pendingActionCount(priorityInput) : 0, [priorityInput]);

  const activeDeals = useMemo(
    () => (data?.deals ?? []).filter(d => ACTIVE_DEAL_STAGES.has(d.stage)),
    [data],
  );
  const openOpportunities = useMemo(
    () => (data?.opportunities ?? []).filter(o => !o.has_expressed_interest && (o.status ?? 'published') === 'published'),
    [data],
  );

  // Deliverable alerts = actionable content states beyond the hero
  const alerts = useMemo(() => {
    if (!data) return [];
    const out: { id: string; text: string; tone: 'red' | 'amber' | 'green'; page: string }[] = [];
    for (const a of data.approvals) {
      if (a.status === 'revision_requested') out.push({ id: `rev-${a.id}`, text: 'Revision requested on your draft', tone: 'red', page: 'deals' });
      else if (a.status === 'approved' && a.reviewed_at && (Date.now() - new Date(a.reviewed_at).getTime()) < 7 * 86400_000)
        out.push({ id: `ok-${a.id}`, text: 'Your draft was approved', tone: 'green', page: 'deals' });
    }
    for (const b of data.briefs) {
      if (b.status !== 'sent') continue;
      const l = dueLabel(b.deadline, new Date());
      if (l && /today|tomorrow|Overdue/i.test(l)) out.push({ id: `br-${b.id}`, text: `${b.title} — ${l.toLowerCase()}`, tone: 'amber', page: 'deals' });
    }
    return out.slice(0, 3);
  }, [data]);

  // Profile completion (hidden once complete)
  const completion = useMemo(() => {
    const checks: { label: string; done: boolean }[] = [
      { label: 'Profile photo', done: !!user.avatar_url },
      { label: 'Bio',           done: !!user.bio },
      { label: 'Niche',         done: !!user.niche },
      { label: 'Social handle', done: !!(user.instagram_handle || user.tiktok_handle || user.youtube_handle) },
      { label: 'Location',      done: !!user.location },
    ];
    const done = checks.filter(c => c.done).length;
    return { pct: Math.round((done / checks.length) * 100), missing: checks.filter(c => !c.done).map(c => c.label) };
  }, [user]);

  // Performance snapshot — only real growth_data, never fabricated
  const perf = useMemo(() => {
    const g = data?.growth ?? [];
    if (g.length < 2) return null;
    const first = g[0], last = g[g.length - 1];
    const total = (p: typeof first) => (p.ig_followers ?? 0) + (p.tt_followers ?? 0) + (p.yt_subscribers ?? 0);
    const delta = total(last) - total(first);
    const ers = g.map(p => p.engagement_rate).filter((e): e is number => typeof e === 'number' && e > 0);
    const avgEr = ers.length ? ers.reduce((s, e) => s + e, 0) / ers.length : null;
    return { delta, avgEr, days: g.length };
  }, [data]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = (user.full_name || 'there').split(' ')[0];
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const enter = (i: number) => reduceMotion ? {} : {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.32, delay: 0.04 * i, ease: [0.16, 1, 0.3, 1] as const },
  };

  const currency = money?.currency ?? 'GBP';

  // ── Metrics (3–5, all real) ────────────────────────────────
  const metrics = [
    { label: 'Active campaigns', value: String(activeDeals.length) },
    { label: 'New opportunities', value: String(openOpportunities.length) },
    { label: 'Pending actions', value: String(pendingActions), accent: pendingActions > 0 },
    ...(money ? [
      { label: 'Earned this month', value: formatMoney(money.earnedThisMonth, currency) },
      { label: 'Pending payout', value: formatMoney(money.pending, currency) },
    ] : []),
  ];

  return (
    <div className="page-pad mx-auto ch-root" style={{ maxWidth: 1180 }}>
      <style>{`
        .ch-link:focus-visible, .ch-card:focus-visible, .ch-cta:focus-visible {
          outline: 2px solid ${'var(--success)'}; outline-offset: 2px; border-radius: 10px;
        }
        .ch-card { transition: box-shadow .18s ease, transform .18s ease, border-color .18s ease; }
        @media (hover:hover) {
          .ch-card:hover { box-shadow: 0 6px 24px var(--text-faint); transform: translateY(-1px); border-color: var(--border-hi); }
        }
        @media (prefers-reduced-motion: reduce) { .ch-card { transition: none; } }
      `}</style>

      {/* ── Greeting ─────────────────────────────────────────── */}
      <motion.header {...enter(0)} className="flex items-center gap-4" style={{ marginBottom: 22 }}>
        {user.avatar_url
          ? <img src={user.avatar_url} alt="" style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover' }} referrerPolicy="no-referrer" />
          : <BrandMark name={user.full_name} size={46} />}
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)', lineHeight: 1.2 }}>
            {greeting}, {firstName}.
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
            {pendingActions > 0
              ? `Here's what needs your attention today.`
              : `${today} — you're on top of things.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => go('notifications')}
          aria-label="Notifications"
          className="ch-link"
          style={{
            marginLeft: 'auto', width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--text-secondary)', cursor: 'pointer', position: 'relative',
          }}
        >
          <Bell size={16} strokeWidth={2} aria-hidden />
          {(data?.notifications ?? []).some(n => !n.is_read) && (
            <span aria-hidden style={{ position: 'absolute', top: 9, right: 10, width: 7, height: 7, borderRadius: '50%', background: GREEN, border: '2px solid var(--bg-base)' }} />
          )}
        </button>
      </motion.header>

      {/* flex column on mobile (DOM order = priority order); two-column grid on lg */}
      <div className="flex flex-col gap-5 xl:grid xl:items-start" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px' }}>

        {/* ════ LEFT / PRIMARY ════ */}
        <div className="contents xl:flex xl:flex-col xl:gap-5 xl:min-w-0">

          {/* ── Next Action hero ─────────────────────────────── */}
          <motion.section {...enter(1)} aria-label="Your next action" className="order-1 xl:order-none">
            <ModuleBoundary module="next-action" userId={user.id}>
              {loading ? (
                <div style={{ ...cardStyle, padding: 26 }}>
                  <Skeleton h={12} w={130} /><div style={{ height: 14 }} />
                  <Skeleton h={26} w="65%" /><div style={{ height: 10 }} />
                  <Skeleton h={14} w="40%" /><div style={{ height: 20 }} />
                  <Skeleton h={44} w={170} r={999} />
                </div>
              ) : nextAction ? (
                <div style={{ ...cardStyle, padding: '26px 26px 24px', position: 'relative', overflow: 'hidden' }}>
                  <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: nextAction.urgency >= 85 ? 'var(--danger)' : nextAction.urgency >= 60 ? 'var(--warning)' : GREEN, opacity: 0.85 }} />
                  <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 10 }}>
                    Your next action
                  </p>
                  <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: 6 }}>
                    <StatusPill
                      label={nextAction.eyebrow}
                      tone={nextAction.urgency >= 85 ? 'red' : nextAction.urgency >= 60 ? 'amber' : 'green'}
                    />
                    {nextAction.dueLabel && (
                      <span className="flex items-center gap-1" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                        <Clock size={12} strokeWidth={2.2} aria-hidden />
                        {nextAction.dueLabel}
                      </span>
                    )}
                  </div>
                  <h3 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)', lineHeight: 1.25 }}>
                    {nextAction.headline}
                  </h3>
                  {nextAction.detail && (
                    <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 }}>
                      {nextAction.detail}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => go(nextAction.cta.page)}
                    className="ch-cta"
                    style={{
                      marginTop: 20, height: 44, padding: '0 22px', borderRadius: 999,
                      background: 'var(--accent)', color: 'var(--on-accent)', border: 'none', cursor: 'pointer',
                      fontSize: 14, fontWeight: 700,
                      display: 'inline-flex', alignItems: 'center', gap: 8,
                      boxShadow: 'none',
                    }}
                  >
                    {nextAction.cta.label}
                    <ArrowRight size={15} strokeWidth={2.4} aria-hidden />
                  </button>
                </div>
              ) : (
                <div style={{ ...cardStyle, padding: '30px 26px', textAlign: 'left' }}>
                  <div className="flex items-center gap-3" style={{ marginBottom: 8 }}>
                    <span style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(62,207,142,0.10)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                      <CheckCircle2 size={19} strokeWidth={2.2} style={{ color: GREEN }} aria-hidden />
                    </span>
                    <h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                      You're all caught up.
                    </h3>
                  </div>
                  <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {upcoming.length > 0
                      ? <>Next up: <strong style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{upcoming[0].label}</strong> · {upcoming[0].dateLabel}</>
                      : 'Nothing needs your attention right now. New opportunities and campaign updates will appear here.'}
                  </p>
                </div>
              )}
            </ModuleBoundary>
          </motion.section>

          {/* ── Content alerts ───────────────────────────────── */}
          {alerts.length > 0 && (
            <motion.section {...enter(2)} aria-label="Content alerts" className="order-2 xl:order-none">
              <div style={{ ...cardStyle, padding: '6px 8px' }}>
                {alerts.map((a, i) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => go(a.page)}
                    className="ch-link w-full flex items-center gap-3"
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
                      padding: '11px 12px',
                      borderBottom: i < alerts.length - 1 ? '1px solid var(--border)' : 'none',
                    }}
                  >
                    <CircleAlert size={15} strokeWidth={2.1} aria-hidden style={{
                      color: a.tone === 'red' ? 'var(--danger)' : a.tone === 'amber' ? 'var(--warning)' : GREEN, flexShrink: 0,
                    }} />
                    <span className="truncate" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', flex: 1 }}>{a.text}</span>
                    <ChevronRight size={14} aria-hidden style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            </motion.section>
          )}

          {/* ── Metrics ──────────────────────────────────────── */}
          <motion.section {...enter(3)} aria-label="Summary" className="order-4 xl:order-none">
            <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-5 gap-3">
              {loading
                ? Array.from({ length: 5 }, (_, i) => <div key={i} style={{ ...cardStyle, padding: '15px 16px' }}><Skeleton h={11} w={70} /><div style={{ height: 19 }} /><Skeleton h={20} w={52} /></div>)
                : metrics.map(m => (
                  <div key={m.label} style={{ ...cardStyle, padding: '15px 16px' }}>
                    {/* Labels wrap rather than spilling outside the card;
                        the min-height keeps all five values on one baseline
                        whether the label runs to one line or two. */}
                    <p style={{
                      fontSize: 11, fontWeight: 600, color: 'var(--text-faint)',
                      marginBottom: 7, lineHeight: 1.35, minHeight: 30, overflowWrap: 'break-word',
                    }}>
                      {m.label}
                    </p>
                    <p className="num" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: 'accent' in m && m.accent ? GREEN : 'var(--text-primary)' }}>
                      {m.value}
                    </p>
                  </div>
                ))}
            </div>
            {money?.mixedCurrencies && (
              <p style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 6 }}>
                Totals shown in {currency}. Campaigns in other currencies are listed separately in Money.
              </p>
            )}
          </motion.section>

          {/* ── Active campaigns ─────────────────────────────── */}
          <motion.section {...enter(4)} aria-label="Active campaigns" className="order-5 xl:order-none">
            <SectionHeader title="Active campaigns" actionLabel="View all" onAction={() => go('deals')} />
            <ModuleBoundary module="campaigns" userId={user.id}>
              {loading ? (
                <div className="flex flex-col gap-3">{[0, 1].map(i => <div key={i} style={{ ...cardStyle, padding: 18 }}><Skeleton h={16} w="55%" /><div style={{ height: 10 }} /><Skeleton h={12} w="35%" /></div>)}</div>
              ) : data?.errors.deals ? <div style={cardStyle}><ModuleError what="your campaigns" /></div>
              : activeDeals.length === 0 ? (
                <div style={cardStyle}>
                  <EmptyState
                    title="No active campaigns yet"
                    body="When Signal matches you with a campaign, it will appear here with its brief, deadline and status."
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {activeDeals.slice(0, 4).map(d => {
                    const st = campaignStatus(d);
                    const dl = dueLabel(d.deadline, new Date());
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => go('deals')}
                        className="ch-card ch-link w-full text-left"
                        style={{ ...cardStyle, padding: '16px 18px', cursor: 'pointer', display: 'block' }}
                      >
                        <div className="flex items-center gap-3">
                          <BrandMark name={d.brand_name} logo={d.brand_logo} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="flex items-center gap-2">
                              <p className="truncate" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{d.title}</p>
                            </div>
                            <p className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                              {d.brand_name}
                              {d.deliverables ? ` · ${d.deliverables}` : ''}
                              {dl ? ` · ${dl}` : ''}
                            </p>
                          </div>
                          <StatusPill label={st.label} tone={st.tone} />
                        </div>
                        {/* thin progress — step completion, no giant charts */}
                        <div aria-hidden style={{ marginTop: 13, height: 3, borderRadius: 2, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
                          <div style={{ width: `${(st.step / CAMPAIGN_STEPS) * 100}%`, height: '100%', borderRadius: 2, background: GREEN, opacity: 0.85 }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </ModuleBoundary>
          </motion.section>

          {/* ── Performance snapshot ─────────────────────────── */}
          <motion.section {...enter(7)} aria-label="Performance" className="order-8 xl:order-none">
            <SectionHeader title="Performance" />
            <ModuleBoundary module="performance" userId={user.id}>
              <div style={{ ...cardStyle, padding: '18px 20px' }}>
                {loading ? <Skeleton h={44} />
                : data?.errors.growth ? <ModuleError what="performance data" />
                : !perf ? (
                  <EmptyState
                    title="Not enough data yet"
                    body="Once your account has a couple of weeks of tracked growth, your trend and engagement summary will appear here."
                  />
                ) : (
                  <div className="flex items-center gap-6 flex-wrap">
                    <div className="flex items-center gap-3">
                      <span aria-hidden style={{ width: 36, height: 36, borderRadius: 12, background: 'rgba(62,207,142,0.10)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        <TrendingUp size={16} strokeWidth={2.2} style={{ color: GREEN }} />
                      </span>
                      <div>
                        <p className="num" style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>
                          {perf.delta >= 0 ? '+' : ''}{perf.delta.toLocaleString('en-GB')}
                        </p>
                        <p style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>followers · last {perf.days} days</p>
                      </div>
                    </div>
                    {perf.avgEr !== null && (
                      <div>
                        <p className="num" style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{perf.avgEr.toFixed(1)}%</p>
                        <p style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>avg engagement</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </ModuleBoundary>
          </motion.section>
        </div>

        {/* ════ RIGHT / SECONDARY ════ */}
        <div className="contents xl:flex xl:flex-col xl:gap-5">

          {/* ── New opportunities ────────────────────────────── */}
          <motion.section {...enter(2)} aria-label="New opportunities" className="order-3 xl:order-none">
            <SectionHeader title="New opportunities" actionLabel="View all" onAction={() => go('opportunities')} />
            <ModuleBoundary module="opportunities" userId={user.id}>
              {loading ? (
                <div style={{ ...cardStyle, padding: 18 }}><Skeleton h={16} w="70%" /><div style={{ height: 10 }} /><Skeleton h={12} w="45%" /></div>
              ) : data?.errors.opportunities ? <div style={cardStyle}><ModuleError what="opportunities" /></div>
              : openOpportunities.length === 0 ? (
                <div style={cardStyle}>
                  <EmptyState
                    title="No open opportunities"
                    body="When a brand campaign matches your profile — or you're invited directly — it will appear here first."
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {openOpportunities.slice(0, 3).map(o => {
                    const days = dueLabel(o.deadline, new Date());
                    const payLabel = o.pay_min || o.pay_max
                      ? (o.pay_min === o.pay_max
                        ? formatMoney(o.pay_max, o.currency ?? 'GBP')
                        : `${formatMoney(o.pay_min, o.currency ?? 'GBP')}–${formatMoney(o.pay_max, o.currency ?? 'GBP')}`)
                      : null;
                    const provenance = o.created_by_role && ['owner', 'admin', 'ops'].includes(o.created_by_role)
                      ? `Posted by ${o.posted_by_name ?? 'Signal Agency'} · Signal Agency${o.on_behalf_of_brand_name ? ` for ${o.on_behalf_of_brand_name}` : ''}`
                      : o.posted_by_name ? `Posted by ${o.posted_by_name}` : null;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => go('opportunities', o.id)}
                        className="ch-card ch-link w-full text-left"
                        style={{ ...cardStyle, padding: '16px 18px', cursor: 'pointer', display: 'block' }}
                      >
                        <div className="flex items-start gap-3">
                          <BrandMark name={o.brand_name} logo={o.brand_logo_url} size={34} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="truncate" style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{o.brand_name}</p>
                              {o.is_invited && <StatusPill label="Invited" tone="green" />}
                            </div>
                            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.45 }}>{o.title}</p>
                            <p style={{ fontSize: 11.5, color: 'var(--text-faint)', marginTop: 6 }}>
                              {[payLabel, o.platform !== 'multi' ? o.platform : null, days?.replace('Due', 'Respond by')]
                                .filter(Boolean).join(' · ')}
                            </p>
                            {provenance && (
                              <p style={{ fontSize: 10.5, color: 'var(--text-faint)', marginTop: 5 }}>{provenance}</p>
                            )}
                          </div>
                          <ArrowUpRight size={15} aria-hidden style={{ color: 'var(--text-faint)', flexShrink: 0, marginTop: 2 }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </ModuleBoundary>
          </motion.section>

          {/* ── Money snapshot ───────────────────────────────── */}
          <motion.section {...enter(5)} aria-label="Money" className="order-6 xl:order-none">
            <SectionHeader title="Money" actionLabel="View earnings" onAction={() => go('earnings')} />
            <ModuleBoundary module="money" userId={user.id}>
              <div style={{ ...cardStyle, padding: '18px 20px' }}>
                {loading || !money ? <Skeleton h={68} /> : (
                  <>
                    <div className="flex items-center gap-3" style={{ marginBottom: 14 }}>
                      <span aria-hidden style={{ width: 36, height: 36, borderRadius: 12, background: 'rgba(62,207,142,0.10)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Wallet size={16} strokeWidth={2.2} style={{ color: GREEN }} />
                      </span>
                      <div>
                        <p className="num" style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                          {formatMoney(money.earnedThisMonth, currency)}
                        </p>
                        <p style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>paid out this month</p>
                      </div>
                    </div>
                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {[
                        { k: 'Pending (active campaigns)', v: formatMoney(money.pending, currency) },
                        { k: 'Processing', v: formatMoney(money.processing, currency) },
                        { k: 'Paid all-time', v: formatMoney(money.earnedTotal, currency) },
                      ].map(r => (
                        <div key={r.k} className="flex items-center justify-between">
                          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{r.k}</span>
                          <span className="num" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>{r.v}</span>
                        </div>
                      ))}
                    </div>
                    {money.earnedTotal === 0 && money.pending === 0 && (
                      <p style={{ fontSize: 11.5, color: 'var(--text-faint)', marginTop: 10, lineHeight: 1.5 }}>
                        Completed paid collaborations will appear here.
                      </p>
                    )}
                  </>
                )}
              </div>
            </ModuleBoundary>
          </motion.section>

          {/* ── Upcoming ─────────────────────────────────────── */}
          <motion.section {...enter(6)} aria-label="Upcoming" className="order-7 xl:order-none">
            <SectionHeader title="Upcoming" />
            <ModuleBoundary module="upcoming" userId={user.id}>
              <div style={{ ...cardStyle, padding: upcoming.length ? '8px 6px' : 0 }}>
                {loading ? <div style={{ padding: 14 }}><Skeleton h={48} /></div>
                : upcoming.length === 0 ? (
                  <EmptyState title="Nothing scheduled" body="Deadlines from your campaigns and opportunities will show up here." />
                ) : upcoming.map((u, i) => (
                  <button
                    key={`${u.label}-${i}`}
                    type="button"
                    onClick={() => go(u.page)}
                    className="ch-link w-full flex items-center gap-3 text-left"
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer', padding: '10px 12px',
                      borderBottom: i < upcoming.length - 1 ? '1px solid var(--border)' : 'none',
                    }}
                  >
                    <span className="num" style={{
                      fontSize: 11, fontWeight: 800, color: 'var(--text-secondary)',
                      background: 'var(--bg-elevated)', borderRadius: 8, padding: '5px 8px',
                      minWidth: 64, textAlign: 'center', flexShrink: 0,
                    }}>
                      {u.dateLabel}
                    </span>
                    <span className="truncate" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>{u.label}</span>
                  </button>
                ))}
              </div>
            </ModuleBoundary>
          </motion.section>

          {/* ── Recent activity ──────────────────────────────── */}
          <motion.section {...enter(8)} aria-label="Recent activity" className="order-9 xl:order-none">
            <SectionHeader title="Recent activity" actionLabel="All" onAction={() => go('notifications')} />
            <ModuleBoundary module="activity" userId={user.id}>
              <div style={{ ...cardStyle, padding: (data?.notifications.length ?? 0) ? '8px 6px' : 0 }}>
                {loading ? <div style={{ padding: 14 }}><Skeleton h={60} /></div>
                : data?.errors.notifications ? <ModuleError what="recent activity" />
                : (data?.notifications.length ?? 0) === 0 ? (
                  <EmptyState title="No activity yet" body="Campaign updates, approvals and payment events will appear here as they happen." />
                ) : (data?.notifications ?? []).slice(0, 5).map((n: AppNotification, i, arr) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => go(n.action_page || 'notifications')}
                    className="ch-link w-full flex items-start gap-3 text-left"
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer', padding: '10px 12px',
                      borderBottom: i < Math.min(arr.length, 5) - 1 ? '1px solid var(--border)' : 'none',
                    }}
                  >
                    <span aria-hidden style={{
                      width: 7, height: 7, borderRadius: '50%', marginTop: 6, flexShrink: 0,
                      background: n.is_read ? 'var(--border-hi)' : GREEN,
                    }} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="truncate block" style={{ fontSize: 12.5, fontWeight: n.is_read ? 500 : 700, color: 'var(--text-primary)' }}>
                        {n.title}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{timeAgo(n.created_at)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </ModuleBoundary>
          </motion.section>

          {/* ── Profile completion (hidden when complete) ────── */}
          {completion.pct < 100 && (
            <motion.section {...enter(9)} aria-label="Profile completion" className="order-10 xl:order-none">
              <div style={{ ...cardStyle, padding: '16px 18px' }}>
                <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                  <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Complete your profile</p>
                  <span className="num" style={{ fontSize: 12.5, fontWeight: 800, color: GREEN }}>{completion.pct}%</span>
                </div>
                <div aria-hidden style={{ height: 4, borderRadius: 2, background: 'var(--bg-elevated)', overflow: 'hidden', marginBottom: 10 }}>
                  <div style={{ width: `${completion.pct}%`, height: '100%', background: GREEN, borderRadius: 2 }} />
                </div>
                <p style={{ fontSize: 11.5, color: 'var(--text-faint)', marginBottom: 10 }}>
                  Missing: {completion.missing.join(', ')}
                </p>
                <button
                  type="button"
                  onClick={() => go('settings')}
                  className="ch-link"
                  style={{
                    fontSize: 12.5, fontWeight: 700, color: GREEN,
                    // 19px tall before this. It is the call to action on the
                    // profile-completion card — the one thing that page is
                    // asking a new creator to do.
                    background: 'none', border: 'none', cursor: 'pointer',
                    padding: 0, minHeight: 44,
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                  }}
                >
                  Complete profile <ArrowRight size={13} strokeWidth={2.4} aria-hidden />
                </button>
              </div>
            </motion.section>
          )}
        </div>
      </div>

      <div className="mobile-nav-pad" />
    </div>
  );
}
