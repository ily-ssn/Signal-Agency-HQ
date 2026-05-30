import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  TrendingUp, TrendingDown, Bot, ArrowRight,
  Calendar, Zap, Target, BarChart2, BookOpen,
  RefreshCw, ChevronRight, Activity, MessageCircle, User,
} from 'lucide-react';
import {
  LineChart, Line, XAxis, ResponsiveContainer, Tooltip,
} from 'recharts';
import type { Profile } from '../../types';
import { XP_LEVELS } from '../../types';
import { DEMO_DEALS, DEMO_NOTIFICATIONS_CREATOR, DEMO_STAFF } from '../../data/demoSeed';
import PlatformLogo from '../shared/PlatformLogo';

interface CreatorHomeProps {
  user: Profile;
  runAI: (prompt: string, system?: string) => Promise<string>;
  onNavigate: (page: string) => void;
}

// ── Helpers ───────────────────────────────────────────────────
function daysUntil(dateStr: string): number {
  const deadline = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  deadline.setHours(0, 0, 0, 0);
  return Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
}

function formatCurrency(n: number): string {
  return `£${n.toLocaleString('en-GB')}`;
}

function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const h = Math.floor(diff / 3_600_000);
  const d = Math.floor(diff / 86_400_000);
  if (d >= 1) return `${d}d ago`;
  if (h >= 1) return `${h}h ago`;
  return 'just now';
}

// ── Stage badge ───────────────────────────────────────────────
const STAGE_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  pitched:         { label: 'Pitched',    color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' },
  negotiating:     { label: 'Negotiating',color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
  contracted:      { label: 'Contracted', color: '#6366f1', bg: 'rgba(99,102,241,0.15)' },
  brief_delivered: { label: 'Brief In',   color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
  content_live:    { label: 'Live',       color: '#10b981', bg: 'rgba(16,185,129,0.18)' },
  closed:          { label: 'Closed',     color: '#475569', bg: 'rgba(71,85,105,0.12)' },
};

function StageBadge({ stage }: { stage: string }) {
  const cfg = STAGE_LABELS[stage] ?? { label: stage, color: '#94a3b8', bg: 'rgba(148,163,184,0.1)' };
  return (
    <span
      className="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap"
      style={{ color: cfg.color, background: cfg.bg }}
    >
      {cfg.label}
    </span>
  );
}

// ── Follower chart data ────────────────────────────────────────
const CHART_DATA = {
  instagram: [
    { w: 'W1', v: 76400 }, { w: 'W2', v: 77800 }, { w: 'W3', v: 79100 },
    { w: 'W4', v: 80500 }, { w: 'W5', v: 81200 }, { w: 'W6', v: 82600 },
    { w: 'W7', v: 83400 }, { w: 'W8', v: 84200 },
  ],
  tiktok: [
    { w: 'W1', v: 110000 }, { w: 'W2', v: 114000 }, { w: 'W3', v: 117500 },
    { w: 'W4', v: 119000 }, { w: 'W5', v: 121000 }, { w: 'W6', v: 124000 },
    { w: 'W7', v: 126500 }, { w: 'W8', v: 129000 },
  ],
  youtube: [
    { w: 'W1', v: 5100 }, { w: 'W2', v: 5200 }, { w: 'W3', v: 5350 },
    { w: 'W4', v: 5500 }, { w: 'W5', v: 5650 }, { w: 'W6', v: 5800 },
    { w: 'W7', v: 6000 }, { w: 'W8', v: 6200 },
  ],
};

type ChartTab = 'instagram' | 'tiktok' | 'youtube';

const CHART_TABS: { key: ChartTab; label: string }[] = [
  { key: 'instagram', label: 'IG' },
  { key: 'tiktok',   label: 'TT' },
  { key: 'youtube',  label: 'YT' },
];

// ── Recent activity (hardcoded) ───────────────────────────────
const ACTIVITY_ITEMS = [
  { id: 'a1', dot: '#6366f1', text: 'Deal stage updated — Florée Summer Glow moved to Contracted', time: '2h ago' },
  { id: 'a2', dot: '#10b981', text: '+120 XP earned from Academy module completion', time: '5h ago' },
  { id: 'a3', dot: '#f59e0b', text: 'New opportunity matched — Glossy Lab (£1,800)', time: '1d ago' },
  { id: 'a4', dot: '#38bdf8', text: 'Craig replied in the Florée brief thread', time: '1d ago' },
  { id: 'a5', dot: '#6366f1', text: 'Veloura Performance Drop brief delivered', time: '2d ago' },
];

// ── Opportunities (hardcoded) ─────────────────────────────────
const OPPORTUNITIES = [
  {
    id: 'op1', brand: 'Glossy Lab', niche: 'Beauty', platform: 'instagram',
    payMin: 1600, payMax: 2200, deadline: '2026-06-18',
  },
  {
    id: 'op2', brand: 'Sol & Skin', niche: 'Skincare', platform: 'tiktok',
    payMin: 900, payMax: 1400, deadline: '2026-06-25',
  },
  {
    id: 'op3', brand: 'Aura Wellness', niche: 'Lifestyle', platform: 'multi',
    payMin: 2000, payMax: 3000, deadline: '2026-07-02',
  },
];

// ── Custom chart tooltip ───────────────────────────────────────
function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ value: number }> }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="text-xs font-bold px-2 py-1 rounded-md"
      style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-hi)',
        color: 'var(--text-primary)',
      }}
    >
      {formatFollowers(payload[0].value)}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function CreatorHome({ user, runAI, onNavigate }: CreatorHomeProps) {
  const [aiTip, setAiTip]       = useState('');
  const [aiLoading, setAiLoading] = useState(true);
  const [chartTab, setChartTab]  = useState<ChartTab>('instagram');

  const firstName = user.full_name.split(' ')[0];
  const initials  = user.full_name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();

  // XP
  const levelKey  = (user.level ?? 'rising') as keyof typeof XP_LEVELS;
  const levelData = XP_LEVELS[levelKey];
  const xp        = user.xp ?? 1240;
  const xpPct     = Math.min(100, Math.round(((xp - levelData.min) / (levelData.max - levelData.min)) * 100));
  const levelKeys = Object.keys(XP_LEVELS) as (keyof typeof XP_LEVELS)[];
  const nextIdx   = levelKeys.indexOf(levelKey) + 1;
  const nextLevel = nextIdx < levelKeys.length ? XP_LEVELS[levelKeys[nextIdx]] : null;
  const xpToNext  = nextLevel ? nextLevel.min - xp : 0;

  const healthScore = user.health_score ?? 82;

  // Deals
  const myDeals     = DEMO_DEALS.filter(d => d.creator_ids.includes(user.id));
  const activeDeals = myDeals.filter(d =>
    ['contracted', 'brief_delivered', 'content_live', 'negotiating'].includes(d.stage),
  );

  // Stats
  const igFollowers    = user.instagram_followers ?? 84_200;
  const ttFollowers    = user.tiktok_followers    ?? 129_000;
  const ytSubs         = user.youtube_subscribers ?? 6_200;
  const totalFollowers = igFollowers + ttFollowers + ytSubs;
  const engagementRate = user.engagement_rate ?? 5.3;
  const monthlyEarnings = activeDeals.reduce((s, d) => s + (d.creator_payout ?? 0), 0);

  // Manager
  const manager = DEMO_STAFF.find(s => s.id === user.manager_id) ?? null;
  const managerInitials = manager ? manager.full_name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() : 'AG';

  // Upcoming deadlines
  const upcomingDeadlines = myDeals
    .filter(d => d.deadline && daysUntil(d.deadline) >= 0 && daysUntil(d.deadline) <= 14)
    .sort((a, b) => daysUntil(a.deadline!) - daysUntil(b.deadline!))
    .slice(0, 3);

  async function fetchTip() {
    setAiLoading(true);
    setAiTip('');
    const tip = await runAI(
      'Give one specific, data-driven performance tip for a micro-influencer in Beauty/Lifestyle with 84K Instagram, 129K TikTok, 5.3% engagement. One sentence, direct and actionable.',
      'You are a talent manager at Signal Agency HQ.',
    );
    setAiTip(tip);
    setAiLoading(false);
  }

  useEffect(() => { fetchTip(); }, []);

  // ── Stat cards ────────────────────────────────────────────────
  const statCards = [
    {
      label: 'TOTAL FOLLOWERS',
      value: formatFollowers(totalFollowers),
      sub: (
        <span className="flex items-center gap-1 mt-1">
          <PlatformLogo platform="instagram" size={13} />
          <PlatformLogo platform="tiktok"    size={13} />
          <PlatformLogo platform="youtube"   size={13} />
        </span>
      ),
      trend: null,
    },
    {
      label: 'ENGAGEMENT RATE',
      value: `${engagementRate}%`,
      sub: null,
      trend: 'up' as const,
      trendVal: '+0.7%',
    },
    {
      label: 'ACTIVE DEALS',
      value: String(activeDeals.length),
      sub: <span className="text-[10px]" style={{ color: 'var(--accent)' }}>view all</span>,
      trend: null,
    },
    {
      label: 'MONTHLY EARNINGS',
      value: formatCurrency(monthlyEarnings),
      sub: <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>pending payout</span>,
      trend: null,
    },
  ];

  return (
    <div className="page-pad" style={{ paddingBottom: 80 }}>

      {/* ── Page title row ────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="flex items-center justify-between mb-4"
      >
        <div>
          <div className="syne text-lg font-black" style={{ color: 'var(--text-primary)' }}>
            Hey, {firstName}
          </div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
        </div>
        {/* Avatar + health pill */}
        <div className="flex items-center gap-2 shrink-0">
          <span
            className="text-[10px] font-bold px-2.5 py-1 rounded-full"
            style={{
              background: healthScore >= 75 ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
              color: healthScore >= 75 ? 'var(--success)' : 'var(--warning)',
              border: `1px solid ${healthScore >= 75 ? 'rgba(16,185,129,0.25)' : 'rgba(245,158,11,0.25)'}`,
            }}
          >
            Score {healthScore}
          </span>
          <div
            className="rounded-full flex items-center justify-center syne font-black text-sm shrink-0"
            style={{
              width: 34, height: 34,
              background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
              color: '#fff',
            }}
          >
            {initials}
          </div>
        </div>
      </motion.div>

      {/* ── 4-col stat bar ────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.05 }}
        className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4"
      >
        {statCards.map((card, i) => (
          <div
            key={card.label}
            className="rounded-xl flex flex-col justify-between"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              padding: '12px 14px',
              minHeight: 72,
            }}
          >
            <div
              className="text-[9px] font-black uppercase tracking-[0.14em] mb-1.5"
              style={{ color: 'var(--text-faint)' }}
            >
              {card.label}
            </div>
            <div className="flex items-end justify-between gap-1">
              <div className="syne font-black text-xl leading-none" style={{ color: 'var(--text-primary)' }}>
                {card.value}
              </div>
              {card.trend && (
                <span
                  className="flex items-center gap-0.5 text-[10px] font-bold mb-0.5"
                  style={{ color: card.trend === 'up' ? 'var(--success)' : 'var(--danger)' }}
                >
                  {card.trend === 'up'
                    ? <TrendingUp size={10} strokeWidth={2.5} />
                    : <TrendingDown size={10} strokeWidth={2.5} />}
                  {card.trendVal}
                </span>
              )}
            </div>
            {card.sub && <div className="mt-1">{card.sub}</div>}
          </div>
        ))}
      </motion.div>

      {/* ── Main 2+1 grid ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* ══ LEFT COLUMN (spans 2) ═══════════════════════════ */}
        <div className="md:col-span-2 flex flex-col gap-4">

          {/* ── Follower growth chart ─────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.08 }}
            className="rounded-xl overflow-hidden"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
          >
            {/* Chart header */}
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
              <span
                className="text-[10px] font-black uppercase tracking-[0.14em]"
                style={{ color: 'var(--text-faint)' }}
              >
                Follower Growth — 8 Weeks
              </span>
              <div className="flex items-center gap-1">
                {CHART_TABS.map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => setChartTab(tab.key)}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md transition-all"
                    style={{
                      background: chartTab === tab.key ? 'var(--accent-dim)' : 'transparent',
                      color: chartTab === tab.key ? 'var(--accent)' : 'var(--text-faint)',
                      border: `1px solid ${chartTab === tab.key ? 'rgba(99,102,241,0.3)' : 'transparent'}`,
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ height: 160, paddingLeft: 4, paddingRight: 8, paddingBottom: 8 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={CHART_DATA[chartTab]} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <XAxis
                    dataKey="w"
                    tick={{ fontSize: 9, fill: 'var(--text-faint)', fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={false} />
                  <Line
                    type="monotone"
                    dataKey="v"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    dot={{ r: 3, fill: 'var(--accent)', strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: 'var(--accent)', strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* ── Active deals ──────────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.11 }}
            className="rounded-xl overflow-hidden"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
          >
            {/* Section header */}
            <div className="flex items-center justify-between px-4 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
              <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
                Active Deals
              </span>
              <button onClick={() => onNavigate('deals')} className="flex items-center gap-0.5 text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                View all <ArrowRight size={10} strokeWidth={2.5} />
              </button>
            </div>

            {/* Deal rows */}
            {activeDeals.slice(0, 3).map(deal => (
              <button
                key={deal.id}
                onClick={() => onNavigate('deals')}
                className="w-full flex items-center gap-3 px-4 text-left transition-colors hover:opacity-80"
                style={{ height: 48, borderBottom: '1px solid var(--border)' }}
              >
                {/* Brand initial */}
                <div
                  className="rounded-lg flex items-center justify-center syne font-black text-sm shrink-0"
                  style={{ width: 32, height: 32, background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                >
                  {deal.brand_name.charAt(0)}
                </div>
                {/* Title */}
                <div className="flex-1 min-w-0">
                  <div
                    className="text-sm font-semibold truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {deal.title}
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--text-faint)' }}>
                    {deal.brand_name}
                  </div>
                </div>
                {/* Stage + value */}
                <div className="flex items-center gap-2 shrink-0">
                  <StageBadge stage={deal.stage} />
                  <span className="syne font-black text-sm" style={{ color: 'var(--accent)' }}>
                    {formatCurrency(deal.creator_payout)}
                  </span>
                </div>
              </button>
            ))}

            {/* CTA */}
            <div className="px-4 py-2.5">
              <button
                onClick={() => onNavigate('opportunities')}
                className="w-full text-center text-xs font-bold py-2 rounded-lg transition-all"
                style={{
                  background: 'var(--accent-dim)',
                  color: 'var(--accent)',
                  border: '1px solid rgba(99,102,241,0.2)',
                }}
              >
                New opportunity available — Express Interest
              </button>
            </div>
          </motion.div>

          {/* ── Upcoming deadlines ────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.14 }}
            className="rounded-xl overflow-hidden"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
          >
            <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
              <Calendar size={11} strokeWidth={2.5} style={{ color: 'var(--text-faint)' }} />
              <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
                Upcoming Deadlines
              </span>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <div className="px-4 py-3 text-xs" style={{ color: 'var(--text-faint)' }}>
                No deadlines in the next 14 days.
              </div>
            ) : (
              upcomingDeadlines.map((deal, idx) => {
                const days = daysUntil(deal.deadline!);
                const color = days <= 2 ? 'var(--danger)' : days <= 6 ? 'var(--warning)' : 'var(--text-secondary)';
                return (
                  <div
                    key={deal.id}
                    className="flex items-center gap-3 px-4"
                    style={{
                      height: 44,
                      borderBottom: idx < upcomingDeadlines.length - 1 ? '1px solid var(--border)' : undefined,
                    }}
                  >
                    <div
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: color }}
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {deal.brand_name}
                      </span>
                      <span className="text-xs ml-1.5" style={{ color: 'var(--text-secondary)' }}>
                        {deal.deliverables?.split(',').at(0)?.trim() || '—'}
                      </span>
                    </div>
                    <span className="text-xs font-bold shrink-0" style={{ color }}>
                      {days === 0 ? 'Today' : `${days}d`}
                    </span>
                  </div>
                );
              })
            )}
          </motion.div>

          {/* ── Matched opportunities (horizontal grid) ───────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.17 }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
                Matched Opportunities
              </span>
              <button onClick={() => onNavigate('opportunities')} className="flex items-center gap-0.5 text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                View all <ArrowRight size={10} strokeWidth={2.5} />
              </button>
            </div>
            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                overflowX: 'auto',
              }}
            >
              {OPPORTUNITIES.map(op => {
                const days = daysUntil(op.deadline);
                const urgentColor = days <= 7 ? 'var(--warning)' : 'var(--text-faint)';
                return (
                  <div
                    key={op.id}
                    className="rounded-xl flex flex-col gap-2.5"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      padding: '12px 14px',
                      minWidth: 190,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <PlatformLogo platform={op.platform} size={20} />
                      <div>
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>{op.brand}</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{op.niche}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="syne font-black text-sm" style={{ color: 'var(--accent)' }}>
                        {formatCurrency(op.payMin)}–{formatCurrency(op.payMax)}
                      </span>
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                        style={{ color: urgentColor, background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}
                      >
                        {days}d left
                      </span>
                    </div>
                    <button
                      className="w-full text-center text-[10px] font-bold py-1.5 rounded-lg"
                      style={{
                        background: 'var(--accent-dim)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(99,102,241,0.2)',
                      }}
                    >
                      Express Interest
                    </button>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* ══ RIGHT COLUMN ════════════════════════════════════ */}
        <div className="flex flex-col gap-4">

          {/* ── Your Manager card ─────────────────────────────── */}
          {manager && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.07 }}
              className="rounded-xl overflow-hidden"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
            >
              <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
                <User size={11} strokeWidth={2.5} style={{ color: 'var(--text-faint)' }} />
                <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
                  Your Manager
                </span>
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <div
                  className="rounded-xl flex items-center justify-center syne font-black text-sm shrink-0"
                  style={{
                    width: 40, height: 40,
                    background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                    color: '#fff',
                  }}
                >
                  {managerInitials}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {manager.full_name}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                    {manager.location ?? 'Signal Agency HQ'}
                  </div>
                </div>
                <button
                  onClick={() => onNavigate('comms')}
                  className="flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1.5 rounded-lg shrink-0"
                  style={{
                    background: 'var(--accent-dim)',
                    color: 'var(--accent)',
                    border: '1px solid rgba(99,102,241,0.25)',
                  }}
                >
                  <MessageCircle size={10} strokeWidth={2.5} />
                  Message
                </button>
              </div>
              <div className="px-4 pb-3 flex gap-2">
                {[
                  { label: 'Active Deals', val: String(activeDeals.length) },
                  { label: 'Total Earned', val: `£${myDeals.filter(d => d.stage === 'closed').reduce((s, d) => s + d.creator_payout, 0).toLocaleString()}` },
                  { label: 'Health Score', val: String(healthScore) },
                ].map(stat => (
                  <div key={stat.label} className="flex-1 text-center rounded-lg py-1.5 px-1" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                    <div className="text-[9px] font-black uppercase tracking-wide mb-0.5" style={{ color: 'var(--text-faint)' }}>{stat.label}</div>
                    <div className="syne font-black text-sm" style={{ color: 'var(--text-primary)' }}>{stat.val}</div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* ── XP & level ───────────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.09 }}
            className="rounded-xl"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              padding: '12px 14px',
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-[10px] font-black px-2 py-0.5 rounded-full"
                  style={{ background: levelData.color + '22', color: levelData.color }}
                >
                  {levelData.label}
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                  {xp.toLocaleString()} XP
                </span>
              </div>
              <span
                className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                style={{
                  background: healthScore >= 75 ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
                  color: healthScore >= 75 ? 'var(--success)' : 'var(--warning)',
                }}
              >
                Health {healthScore}
              </span>
            </div>
            {/* XP bar */}
            <div className="w-full rounded-full" style={{ height: 4, background: 'rgba(255,255,255,0.08)' }}>
              <motion.div
                className="h-full rounded-full"
                style={{ background: levelData.color }}
                initial={{ width: 0 }}
                animate={{ width: `${xpPct}%` }}
                transition={{ duration: 1, ease: [0.4, 0, 0.2, 1] }}
              />
            </div>
            {nextLevel && (
              <div className="text-[9px] mt-1.5" style={{ color: 'var(--text-faint)' }}>
                {xpToNext.toLocaleString()} XP to {nextLevel.label}
              </div>
            )}
          </motion.div>

          {/* ── Platform breakdown ────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.12 }}
            className="rounded-xl overflow-hidden"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
          >
            <div className="px-4 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
              <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
                Platform Breakdown
              </span>
            </div>

            {[
              {
                platform: 'instagram', name: 'Instagram',
                stat: formatFollowers(igFollowers), sub: `${engagementRate}% ER`,
                delta: '+1.9%', deltaUp: true,
              },
              {
                platform: 'tiktok', name: 'TikTok',
                stat: formatFollowers(ttFollowers), sub: '4.1% ER',
                delta: '+2.3%', deltaUp: true,
              },
              {
                platform: 'youtube', name: 'YouTube',
                stat: formatFollowers(ytSubs), sub: '42K views/mo',
                delta: '+8.6%', deltaUp: true,
              },
              {
                platform: 'x', name: 'X / Twitter',
                stat: '12.4K', sub: null,
                delta: '-0.4%', deltaUp: false,
              },
            ].map((row, idx, arr) => (
              <div
                key={row.platform}
                className="flex items-center gap-3 px-4"
                style={{
                  height: 46,
                  borderBottom: idx < arr.length - 1 ? '1px solid var(--border)' : undefined,
                }}
              >
                <PlatformLogo platform={row.platform} size={24} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {row.stat}
                  </div>
                  {row.sub && (
                    <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                      {row.sub}
                    </div>
                  )}
                </div>
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                  style={{
                    color: row.deltaUp ? 'var(--success)' : 'var(--danger)',
                    background: row.deltaUp ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                  }}
                >
                  {row.delta}
                </span>
              </div>
            ))}
          </motion.div>

          {/* ── Recent activity ───────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.15 }}
            className="rounded-xl overflow-hidden"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
          >
            <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
              <Activity size={11} strokeWidth={2.5} style={{ color: 'var(--text-faint)' }} />
              <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
                Recent Activity
              </span>
            </div>
            {ACTIVITY_ITEMS.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-start gap-2.5 px-4"
                style={{
                  paddingTop: 8,
                  paddingBottom: 8,
                  borderBottom: idx < ACTIVITY_ITEMS.length - 1 ? '1px solid var(--border)' : undefined,
                  minHeight: 36,
                }}
              >
                <div
                  className="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5"
                  style={{ background: item.dot }}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    {item.text}
                  </div>
                </div>
                <div className="text-[9px] shrink-0 mt-0.5" style={{ color: 'var(--text-faint)' }}>
                  {item.time}
                </div>
              </div>
            ))}
          </motion.div>

          {/* ── Quick actions ─────────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.17 }}
            className="grid grid-cols-2 gap-2"
          >
            {[
              { label: 'View Deals',   icon: <Target size={13} strokeWidth={2} />,    color: '#6366f1', page: 'deals' },
              { label: 'Find Opps',    icon: <TrendingUp size={13} strokeWidth={2} />, color: '#10b981', page: 'opportunities' },
              { label: 'My Growth',    icon: <BarChart2 size={13} strokeWidth={2} />,  color: '#f59e0b', page: 'growth' },
              { label: 'Academy',      icon: <BookOpen size={13} strokeWidth={2} />,   color: '#38bdf8', page: 'academy' },
            ].map(qa => (
              <button
                key={qa.label}
                onClick={() => onNavigate(qa.page)}
                className="flex items-center gap-2 text-xs font-semibold px-3 py-2.5 rounded-xl transition-opacity hover:opacity-80"
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span style={{ color: qa.color }}>{qa.icon}</span>
                {qa.label}
              </button>
            ))}
          </motion.div>

          {/* ── AI daily tip ──────────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.19 }}
            className="rounded-xl"
            style={{
              background: 'linear-gradient(135deg, rgba(99,102,241,0.12) 0%, rgba(139,92,246,0.08) 100%)',
              border: '1px solid rgba(99,102,241,0.2)',
              padding: '12px 14px',
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <div
                  className="w-5 h-5 rounded-md flex items-center justify-center"
                  style={{ background: 'var(--accent-dim)' }}
                >
                  <Bot size={11} strokeWidth={2} style={{ color: 'var(--accent)' }} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-[0.12em]" style={{ color: 'var(--accent)' }}>
                  Signal AI
                </span>
              </div>
              <button
                onClick={fetchTip}
                disabled={aiLoading}
                className="transition-opacity hover:opacity-70 disabled:opacity-40"
              >
                <RefreshCw size={11} strokeWidth={2} className={aiLoading ? 'animate-spin' : ''} style={{ color: 'var(--text-faint)' }} />
              </button>
            </div>

            <AnimatePresence mode="wait">
              {aiLoading ? (
                <motion.div
                  key="skeleton"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-1.5"
                >
                  <div className="skeleton h-2.5 w-full rounded" />
                  <div className="skeleton h-2.5 w-4/5 rounded" />
                </motion.div>
              ) : (
                <motion.p
                  key="tip"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {aiTip || 'Post your next Reel between 6–8pm on Tuesday or Thursday — peak engagement windows for beauty audiences in your timezone.'}
                </motion.p>
              )}
            </AnimatePresence>

            <button
              onClick={() => onNavigate('ai-assistant')}
              className="mt-2.5 flex items-center gap-1 text-[10px] font-bold"
              style={{ color: 'var(--accent)' }}
            >
              Ask AI <ArrowRight size={10} strokeWidth={2.5} />
            </button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
