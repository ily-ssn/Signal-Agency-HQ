import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle, Users, TrendingUp, RefreshCw,
  Layers, CheckCircle2, Instagram, Music2,
} from 'lucide-react';
import AnimatedCounter from '../shared/AnimatedCounter';
import type { Profile } from '../../types';
import { TIER_CONFIG, DEAL_STAGES } from '../../types';
import {
  DEMO_CREATORS,
  DEMO_DEALS,
  DEMO_HEALTH_FLAGS,
  DEMO_FINANCIALS,
  DEMO_STAFF,
} from '../../data/demoSeed';

// ── Props ─────────────────────────────────────────────────────
interface CommandCentreProps {
  user: Profile;
  runAI: (prompt: string, system?: string) => Promise<string>;
}

// ── Helpers ───────────────────────────────────────────────────
function formatGBP(value: number): string {
  if (value >= 1000) {
    const k = value / 1000;
    return `£${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `£${value.toLocaleString('en-GB')}`;
}

function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

function stageBadgeStyle(stage: string): React.CSSProperties {
  const map: Record<string, React.CSSProperties> = {
    prospecting:     { background: 'rgba(148,163,184,0.12)', color: 'var(--text-secondary)' },
    pitched:         { background: 'rgba(96,165,250,0.12)',  color: '#60a5fa' },
    negotiating:     { background: 'rgba(245,165,36,0.12)',  color: 'var(--warning)' },
    contracted:      { background: 'rgba(207,247,35,0.15)',  color: 'var(--accent-text)' },
    brief_delivered: { background: 'rgba(207,247,35,0.12)', color: 'var(--accent-text)' },
    content_live:    { background: 'rgba(62,207,142,0.12)',  color: 'var(--success)' },
    payment_pending: { background: 'rgba(245,165,36,0.12)',  color: 'var(--warning)' },
    closed:          { background: 'rgba(148,163,184,0.08)', color: 'var(--text-secondary)' },
  };
  return map[stage] ?? { background: 'rgba(148,163,184,0.1)', color: 'var(--text-secondary)' };
}

function stageLabel(stage: string): string {
  return DEAL_STAGES.find(s => s.key === stage)?.short ?? stage;
}

function healthColor(score: number): string {
  if (score > 70) return 'var(--success)';
  if (score > 50) return 'var(--warning)';
  return 'var(--danger)';
}

function parseAIPriorities(raw: string): string[] {
  return raw
    .split('\n')
    .map(line => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(line => line.length > 0)
    .slice(0, 6);
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

// ── Brand initials circle ─────────────────────────────────────
function brandInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}

// ── Avatar gradient ───────────────────────────────────────────
const AVATAR_GRADIENTS = [
  'var(--accent)',
  'linear-gradient(135deg,#0ea5e9,var(--accent))',
  'var(--accent)',
  'linear-gradient(135deg,var(--success),#0ea5e9)',
];

const BRAND_GRADIENTS = [
  'var(--accent)',
  'linear-gradient(135deg,#0ea5e9,#38bdf8)',
  'linear-gradient(135deg,var(--accent),#f472b6)',
  'var(--warning)',
  'var(--success)',
];

function avatarInitial(name: string): string {
  const parts = name.trim().split(' ');
  return parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();
}

// ── KPI card ──────────────────────────────────────────────────
interface KpiCardProps {
  label: string;
  numValue: number;
  prefix?: string;
  suffix?: string;
  sub: string;
  icon: React.ElementType;
  iconColor?: string;
  iconBg?: string;
  delay: number;
}

function KpiCard({ label, numValue, prefix = '', suffix = '', sub, icon: Icon, iconColor, iconBg, delay }: KpiCardProps) {
  const accentColor = iconColor ?? 'var(--accent)';
  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: 'spring', stiffness: 320, damping: 28 }}
      whileHover={{ y: -3, transition: { type: 'spring', stiffness: 400, damping: 22 } }}
      style={{
        borderRadius: 16,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderLeft: `3px solid ${accentColor}`,
        padding: '16px',
        position: 'relative',
        overflow: 'hidden',
        cursor: 'default',
        boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
      }}
    >
      {/* Ambient glow */}
      <div style={{
        position: 'absolute', top: -32, right: -24,
        width: 96, height: 96, borderRadius: '50%',
        background: accentColor, opacity: 0.07,
        filter: 'blur(28px)', pointerEvents: 'none',
      }} />

      <div className="flex items-start justify-between mb-3">
        <div className="text-[10px] font-black uppercase tracking-[0.14em] leading-tight pr-1" style={{ color: 'var(--text-faint)' }}>
          {label}
        </div>
        <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0" style={{ background: iconBg ?? 'var(--accent-dim)' }}>
          <Icon size={13} style={{ color: accentColor }} strokeWidth={2.2} />
        </div>
      </div>

      <AnimatedCounter
        value={numValue}
        prefix={prefix}
        suffix={suffix}
        className="syne font-black num block"
        style={{ color: 'var(--text-primary)', fontSize: 30, lineHeight: 1 } as React.CSSProperties}
      />

      <div className="text-[11px] mt-2" style={{ color: 'var(--text-faint)' }}>
        {sub}
      </div>
    </motion.div>
  );
}

// ── Live activity ticker — built from real deal + flag data ──
function buildTickerItems(): { dot: string; text: string }[] {
  const items: { dot: string; text: string }[] = [];

  for (const deal of DEMO_DEALS) {
    const creator = deal.creator_names[0] ?? 'creator';
    const value = `£${deal.deal_value.toLocaleString('en-GB')}`;
    if (deal.stage === 'closed') {
      items.push({ dot: 'var(--success)', text: `${deal.brand_name} × ${creator} — closed · ${value} earned` });
    } else if (deal.stage === 'content_live') {
      items.push({ dot: 'var(--accent)', text: `${creator}'s ${deal.brand_name} content is live` });
    } else if (deal.stage === 'brief_delivered') {
      items.push({ dot: 'var(--accent)', text: `${deal.brand_name} brief delivered to ${creator}` });
    } else if (deal.stage === 'contracted') {
      items.push({ dot: 'var(--accent)', text: `Contract signed: ${deal.brand_name} × ${creator} · ${value}` });
    } else if (deal.stage === 'negotiating') {
      items.push({ dot: 'var(--warning)', text: `${deal.brand_name} × ${creator} in negotiation · ${value}` });
    } else if (deal.stage === 'pitched') {
      items.push({ dot: '#38bdf8', text: `${deal.brand_name} pitched to ${creator}` });
    }
    if (deal.deadline) {
      const days = Math.ceil((new Date(deal.deadline).getTime() - Date.now()) / 86400000);
      if (days >= 0 && days <= 5) {
        items.push({ dot: 'var(--warning)', text: `${deal.brand_name} deadline ${days === 0 ? 'today' : `in ${days}d`} — ${creator}` });
      }
    }
  }

  for (const flag of DEMO_HEALTH_FLAGS) {
    items.push({
      dot: flag.severity === 'critical' ? 'var(--danger)' : 'var(--warning)',
      text: `${flag.creator_name}: ${flag.flag.split('—')[0].trim()}`,
    });
  }

  if (DEMO_CREATORS.length > 0) {
    const avgHealth = Math.round(DEMO_CREATORS.reduce((s, c) => s + (c.health_score ?? 70), 0) / DEMO_CREATORS.length);
    items.push({ dot: 'var(--success)', text: `Roster avg health score: ${avgHealth}/100 · ${DEMO_CREATORS.length} active creators` });
  }

  return items;
}

function ActivityTicker() {
  const items = buildTickerItems();
  const doubled = [...items, ...items];
  return (
    <div
      className="overflow-hidden rounded-xl"
      style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', height: 36 }}
    >
      <div className="ticker-track h-full items-center flex">
        {doubled.map((item, i) => (
          <div key={i} className="flex items-center gap-2 px-5 shrink-0 h-full">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: item.dot }} />
            <span className="text-[11px] whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
              {item.text}
            </span>
            <span className="ml-3 text-[11px]" style={{ color: 'var(--border-hi)' }}>·</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── AI priorities skeleton ────────────────────────────────────
function PrioritySkeleton() {
  return (
    <div className="space-y-3 px-5 py-4">
      {[72, 90, 60].map((w, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton w-5 h-5 rounded-full shrink-0" />
          <div className="skeleton h-4 rounded" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function CommandCentre({ user, runAI }: CommandCentreProps) {
  const [priorities, setPriorities] = useState<string[]>([]);
  const [aiLoading, setAiLoading]   = useState(false);
  const [aiError, setAiError]       = useState<string | null>(null);

  const activeDeals = DEMO_DEALS.filter(d =>
    ['contracted', 'brief_delivered', 'content_live', 'negotiating'].includes(d.stage)
  );

  // ── KPI values derived from real deal data ────────────────
  const closedDeals = DEMO_DEALS.filter(d => d.stage === 'closed');
  const openDeals = DEMO_DEALS.filter(d => !['closed', 'lost'].includes(d.stage));
  const kpiRevenue = closedDeals.reduce((s, d) => s + d.deal_value, 0);
  const kpiPipeline = openDeals.reduce((s, d) => s + d.deal_value, 0);
  const kpiActiveCreators = new Set(activeDeals.flatMap(d => d.creator_ids)).size;
  const kpiCommission = Math.round(closedDeals.reduce((s, d) => s + d.deal_value * d.agency_commission_pct / 100, 0));

  const urgentDeals = DEMO_DEALS.filter(d => {
    if (!d.deadline) return false;
    const days = Math.ceil((new Date(d.deadline).getTime() - Date.now()) / 86400000);
    return days >= 0 && days <= 7;
  });
  const creatorSummary = DEMO_CREATORS.map(c =>
    `${c.full_name} (${c.niche ?? 'lifestyle'}, health:${c.health_score ?? 70}, ER:${c.engagement_rate ?? 4}%)`
  ).join('; ');
  const dealSummary = activeDeals.slice(0, 4).map(d =>
    `${d.brand_name} with ${d.creator_names[0]} – ${d.stage}${d.deadline ? ` (deadline ${d.deadline})` : ''}`
  ).join('; ');

  const AI_PROMPT =
    `Generate a concise list of 4 today's priority actions for Signal Agency HQ. ` +
    `Roster: ${creatorSummary}. ` +
    `Active deals: ${dealSummary}. ` +
    `${urgentDeals.length > 0 ? `URGENT — ${urgentDeals.length} deal(s) due within 7 days. ` : ''}` +
    `Format as a numbered list, each item one sentence, direct and professional.`;

  const AI_SYSTEM =
    "You are the AI assistant for Signal Agency HQ, a UK talent management firm.";

  async function fetchPriorities() {
    setAiLoading(true);
    setAiError(null);
    try {
      const raw = await runAI(AI_PROMPT, AI_SYSTEM);
      setPriorities(parseAIPriorities(raw));
    } catch {
      setAiError('Could not load priorities. Check your connection and try again.');
    } finally {
      setAiLoading(false);
    }
  }

  // Load on mount
  useEffect(() => {
    fetchPriorities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recentDeals = [...DEMO_DEALS].slice(0, 5);
  const greeting = getGreeting();

  function getManagerName(creatorManagerId?: string): string | null {
    if (!creatorManagerId) return null;
    return DEMO_STAFF.find(s => s.id === creatorManagerId)?.full_name ?? null;
  }

  return (
    <div className="page-pad space-y-6 md:space-y-8">

      {/* ── Section 1 — Header ──────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {/* Mobile: compact with greeting */}
        <div className="md:hidden">
          <div
            className="text-xs font-medium"
            style={{ color: 'var(--text-faint)' }}
          >
            {greeting}, {user.full_name.split(' ')[0]}
          </div>
          <h1
            className="syne text-2xl font-black mt-0.5"
            style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
          >
            Command Centre
          </h1>
        </div>

        {/* Desktop: original style */}
        <div className="hidden md:block">
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Agency · Overview
          </div>
          <h1
            className="syne text-3xl font-black mt-1"
            style={{ color: 'var(--text-primary)' }}
          >
            Command Centre
          </h1>
        </div>
      </motion.div>

      {/* ── Activity ticker ─────────────────────────────────── */}
      <ActivityTicker />

      {/* ── Section 2 — KPI Cards ───────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Total Revenue"
          numValue={kpiRevenue} prefix="£"
          sub={`${closedDeals.length} deal${closedDeals.length !== 1 ? 's' : ''} closed`}
          icon={TrendingUp}
          iconColor="var(--success)" iconBg="rgba(62,207,142,0.12)"
          delay={0.04}
        />
        <KpiCard
          label="Pipeline Value"
          numValue={kpiPipeline} prefix="£"
          sub={`${openDeals.length} open deal${openDeals.length !== 1 ? 's' : ''}`}
          icon={Layers}
          delay={0.08}
        />
        <KpiCard
          label="Active Creators"
          numValue={kpiActiveCreators}
          sub={`${activeDeals.length} deals in flight`}
          icon={Users}
          iconColor="#38bdf8" iconBg="rgba(56,189,248,0.12)"
          delay={0.12}
        />
        <KpiCard
          label="Commission Earned"
          numValue={kpiCommission} prefix="£"
          sub={`20% avg commission`}
          icon={CheckCircle2}
          iconColor="var(--warning)" iconBg="rgba(245,165,36,0.12)"
          delay={0.16}
        />
      </div>

      {/* ── Section 3 — Health Flags ────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.35 }}
        className="glass-card rounded-2xl overflow-hidden"
      >
        {/* Panel header */}
        <div
          className="flex items-center gap-2 px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <AlertTriangle size={15} strokeWidth={2} style={{ color: 'var(--warning)' }} />
          <span
            className="text-[10px] font-black uppercase tracking-[0.2em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Flags
          </span>
          <span
            className="ml-auto text-xs font-bold num px-2 py-0.5 rounded-full"
            style={{ background: 'rgba(245,165,36,0.12)', color: 'var(--warning)' }}
          >
            {DEMO_HEALTH_FLAGS.length}
          </span>
        </div>

        {/* Flag rows — ios-row style on mobile, left-border on desktop */}
        <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {DEMO_HEALTH_FLAGS.map((flag, i) => {
            const isCritical = flag.severity === 'critical';
            const flagColor = isCritical ? 'var(--danger)' : 'var(--warning)';
            return (
              <div
                key={`${flag.creator_id}-${i}`}
                className="ios-row px-4 py-3.5 md:px-5"
                style={{
                  /* Desktop: left border accent; mobile: dot only */
                  borderLeft: undefined,
                }}
              >
                {/* Severity dot (mobile-first, visible always) */}
                <div
                  className="w-2 h-2 rounded-full shrink-0 mt-0.5"
                  style={{ background: flagColor }}
                />

                <div className="flex-1 min-w-0">
                  <div
                    className="text-xs font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {flag.creator_name}
                  </div>
                  <div
                    className="text-xs mt-0.5 leading-relaxed"
                    style={{ color: 'var(--text-faint)' }}
                  >
                    {flag.flag}
                  </div>
                </div>
                <span
                  className="shrink-0 text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full"
                  style={
                    isCritical
                      ? { background: 'rgba(240,68,56,0.12)', color: 'var(--danger)' }
                      : { background: 'rgba(245,165,36,0.12)', color: 'var(--warning)' }
                  }
                >
                  {flag.severity}
                </span>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* ── Section 4 — AI Priorities ───────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.26, duration: 0.35 }}
        className="glass-card rounded-2xl overflow-hidden"
      >
        {/* Panel header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <span
            className="text-[10px] font-black uppercase tracking-[0.2em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Today's Priorities
          </span>

          {/* Refresh — icon-only on mobile, labelled on desktop */}
          <button
            onClick={fetchPriorities}
            disabled={aiLoading}
            className="flex items-center gap-1.5 rounded-lg transition-colors pressable"
            style={{
              background: 'var(--accent-dim)',
              color: 'var(--accent-text)',
              opacity: aiLoading ? 0.5 : 1,
              padding: '6px 8px',
            }}
            aria-label="Refresh priorities"
          >
            <RefreshCw
              size={13}
              strokeWidth={2.5}
              style={{ animation: aiLoading ? 'spin 1s linear infinite' : 'none' }}
            />
            <span className="hidden md:inline text-[10px] font-black uppercase tracking-wide">
              Refresh
            </span>
          </button>
        </div>

        {/* Content */}
        <AnimatePresence mode="wait">
          {aiLoading ? (
            <motion.div
              key="skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <PrioritySkeleton />
            </motion.div>
          ) : aiError ? (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-5 py-4"
            >
              <p className="text-xs" style={{ color: 'var(--danger)' }}>{aiError}</p>
            </motion.div>
          ) : priorities.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-5 py-4"
            >
              <p className="text-xs" style={{ color: 'var(--text-faint)' }}>No priorities loaded.</p>
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-5 py-4"
            >
              <ol className="space-y-0">
                {priorities.map((item, i) => (
                  <React.Fragment key={i}>
                    <li className="flex items-start gap-3 py-3">
                      <span
                        className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black num mt-0.5"
                        style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
                      >
                        {i + 1}
                      </span>
                      <span
                        className="text-sm leading-relaxed"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item}
                      </span>
                    </li>
                    {i < priorities.length - 1 && (
                      <div style={{ height: 1, background: 'var(--border)' }} />
                    )}
                  </React.Fragment>
                ))}
              </ol>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ── Section 5 — Creator Health Grid ─────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.32, duration: 0.35 }}
      >
        <div className="flex items-center gap-2 mb-4">
          <Users size={15} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
          <span
            className="text-[10px] font-black uppercase tracking-[0.2em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Roster Health
          </span>
        </div>

        {/* 2-col on mobile, 4-col on desktop */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {DEMO_CREATORS.map((creator, i) => {
            const tier = creator.tier ?? 'nano';
            const tierCfg = TIER_CONFIG[tier];
            const health = creator.health_score ?? 0;
            const totalFollowers = (creator.instagram_followers ?? 0) + (creator.tiktok_followers ?? 0);
            const engagement = creator.engagement_rate ?? 0;

            return (
              <motion.div
                key={creator.id}
                initial={{ opacity: 0, y: 14, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.32 + i * 0.06, type: 'spring', stiffness: 300, damping: 28 }}
                whileHover={{ y: -3, transition: { type: 'spring', stiffness: 420, damping: 22 } }}
                className="glass-card rounded-2xl p-4"
                style={{ cursor: 'default' }}
              >
                {/* Avatar + name */}
                <div className="flex items-center gap-3 mb-3">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ background: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length], color: '#fff' }}
                  >
                    {avatarInitial(creator.full_name)}
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {creator.full_name}
                    </div>
                    <div
                      className="text-[10px] truncate"
                      style={{ color: 'var(--text-faint)' }}
                    >
                      {creator.niche ?? '—'}
                    </div>
                  </div>
                </div>

                {/* Tier badge */}
                <div className="mb-3">
                  <span
                    className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full"
                    style={{ background: tierCfg.bg, color: tierCfg.color }}
                  >
                    {tierCfg.label}
                  </span>
                </div>

                {/* Health score */}
                <div className="mb-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className="text-[10px]"
                      style={{ color: 'var(--text-faint)' }}
                    >
                      Health
                    </span>
                    <span
                      className="syne text-sm font-black num"
                      style={{ color: healthColor(health) }}
                    >
                      {health}
                    </span>
                  </div>
                  <div className="xp-bar">
                    <div
                      className="xp-bar-fill"
                      style={{
                        width: `${health}%`,
                        background: healthColor(health),
                      }}
                    />
                  </div>
                </div>

                {/* Stats row */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <TrendingUp size={10} style={{ color: 'var(--text-faint)' }} />
                    <span
                      className="text-[10px] num"
                      style={{ color: 'var(--text-faint)' }}
                    >
                      {engagement.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className="text-[10px] num font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatFollowers(totalFollowers)}
                    </span>
                  </div>
                </div>

                {/* Platform handles */}
                <div className="flex items-center gap-2 mt-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                  {creator.instagram_handle && (
                    <div className="flex items-center gap-1">
                      <Instagram size={9} style={{ color: '#e1306c' }} />
                      <span className="text-[9px]" style={{ color: 'var(--text-faint)' }}>
                        {formatFollowers(creator.instagram_followers ?? 0)}
                      </span>
                    </div>
                  )}
                  {creator.tiktok_handle && (
                    <div className="flex items-center gap-1">
                      <Music2 size={9} style={{ color: '#ff0050' }} />
                      <span className="text-[9px]" style={{ color: 'var(--text-faint)' }}>
                        {formatFollowers(creator.tiktok_followers ?? 0)}
                      </span>
                    </div>
                  )}
                </div>
                {/* Manager tag */}
                {getManagerName(creator.manager_id) && (
                  <div className="mt-1.5 text-[9px] font-semibold truncate" style={{ color: 'var(--text-faint)' }}>
                    mgr: {getManagerName(creator.manager_id)}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* ── Section 6 — Recent Deals ─────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.42, duration: 0.35 }}
        className="glass-card rounded-2xl overflow-hidden"
      >
        {/* Panel header */}
        <div
          className="flex items-center gap-2 px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <Layers size={15} strokeWidth={1.8} style={{ color: 'var(--text-secondary)' }} />
          <span
            className="text-[10px] font-black uppercase tracking-[0.2em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Recent Deals
          </span>
        </div>

        {/* Mobile: ios-row card list */}
        <div className="md:hidden divide-y" style={{ borderColor: 'var(--border)' }}>
          {recentDeals.map((deal, i) => (
            <motion.div
              key={deal.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.44 + i * 0.06, duration: 0.28 }}
              className="ios-row px-4 py-3.5 pressable"
            >
              {/* Brand initials circle */}
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0"
                style={{
                  background: BRAND_GRADIENTS[i % BRAND_GRADIENTS.length],
                  color: '#fff',
                }}
              >
                {brandInitials(deal.brand_name)}
              </div>

              {/* Name + creators */}
              <div className="flex-1 min-w-0">
                <div
                  className="text-xs font-semibold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {deal.brand_name}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className="text-[10px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-full"
                    style={stageBadgeStyle(deal.stage)}
                  >
                    {stageLabel(deal.stage)}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                    {deal.creator_names.join(', ')}
                  </span>
                </div>
              </div>

              {/* Value right-aligned */}
              <span
                className="shrink-0 text-xs font-bold num"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatGBP(deal.deal_value)}
              </span>
            </motion.div>
          ))}
        </div>

        {/* Desktop: original row layout */}
        <div className="hidden md:block divide-y" style={{ borderColor: 'var(--border)' }}>
          {recentDeals.map((deal, i) => (
            <motion.div
              key={deal.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.44 + i * 0.06, duration: 0.28 }}
              className="flex items-center gap-4 px-5 py-3.5 cursor-default transition-colors"
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              {/* Brand + title */}
              <div className="flex-1 min-w-0">
                <div
                  className="text-xs font-semibold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {deal.brand_name}
                </div>
                <div
                  className="text-[11px] truncate mt-0.5"
                  style={{ color: 'var(--text-faint)' }}
                >
                  {deal.creator_names.join(', ')}
                </div>
              </div>

              {/* Stage badge */}
              <span
                className="shrink-0 text-[10px] font-black uppercase tracking-wide px-2.5 py-1 rounded-full"
                style={stageBadgeStyle(deal.stage)}
              >
                {stageLabel(deal.stage)}
              </span>

              {/* Value */}
              <span
                className="shrink-0 text-xs font-bold num"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatGBP(deal.deal_value)}
              </span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Bottom spacer */}
      <div className="mobile-nav-pad" />
    </div>
  );
}
