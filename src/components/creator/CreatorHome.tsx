import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  TrendingUp, TrendingDown, Bot, ArrowRight,
  Calendar, Zap, Target, BarChart2, BookOpen,
  RefreshCw, ChevronRight, Activity, MessageCircle, User,
  CheckCircle, Circle, Sparkles,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, ResponsiveContainer, Tooltip,
} from 'recharts';
import type { Profile, Deal, Opportunity } from '../../types';
import { XP_LEVELS } from '../../types';
import { getNotifications, getDeals, getOpportunities } from '../../lib/db';
import type { AppNotification } from '../../types';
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

// ── Profile completion ────────────────────────────────────────
interface CompletionItem { label: string; done: boolean; weight: number }

function getProfileCompletion(user: Profile): { pct: number; items: CompletionItem[] } {
  const items: CompletionItem[] = [
    { label: 'Add a profile photo',       done: Boolean(user.avatar_url),                                                         weight: 20 },
    { label: 'Write a bio',               done: Boolean(user.bio && user.bio.trim().length > 10),                                  weight: 20 },
    { label: 'Connect a social account',  done: Boolean(user.instagram_handle || user.tiktok_handle || user.youtube_handle),       weight: 20 },
    { label: 'Add your follower counts',  done: Boolean((user.instagram_followers ?? 0) + (user.tiktok_followers ?? 0) + (user.youtube_subscribers ?? 0) > 0), weight: 20 },
    { label: 'Set your niche',            done: Boolean(user.niche),                                                               weight: 10 },
    { label: 'Add your location',         done: Boolean(user.location),                                                            weight: 10 },
  ];
  const total = items.reduce((s, i) => s + i.weight, 0);
  const done  = items.filter(i => i.done).reduce((s, i) => s + i.weight, 0);
  return { pct: Math.round((done / total) * 100), items };
}

function ProfileCompletionBanner({ user, onNavigate }: { user: Profile; onNavigate: (p: string) => void }) {
  const { pct, items } = getProfileCompletion(user);
  const [dismissed, setDismissed] = useState(() =>
    localStorage.getItem(`signal_profile_banner_${user.id}`) === '1'
  );
  if (pct >= 100 || dismissed) return null;
  const missing = items.filter(i => !i.done);
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3 }}
      className="rounded-2xl overflow-hidden mb-4"
      style={{
        background: 'linear-gradient(135deg, rgba(99,102,241,0.18) 0%, rgba(139,92,246,0.12) 100%)',
        border: '1px solid rgba(99,102,241,0.3)',
      }}
    >
      {/* Progress bar */}
      <div style={{ height: 3, background: 'rgba(255,255,255,0.06)' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.9, ease: 'easeOut', delay: 0.2 }}
          style={{ height: '100%', background: 'linear-gradient(90deg, #6366f1, #8b5cf6)' }}
        />
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div style={{
              width: 38, height: 38, borderRadius: 12, flexShrink: 0,
              background: 'rgba(99,102,241,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Sparkles size={16} style={{ color: '#818cf8' }} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Your profile is {pct}% complete
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
                Complete it to get better brand matches
              </div>
            </div>
          </div>
          <button
            onClick={() => { localStorage.setItem(`signal_profile_banner_${user.id}`, '1'); setDismissed(true); }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-faint)', fontSize: 18, lineHeight: 1, padding: 2, flexShrink: 0 }}
          >
            ×
          </button>
        </div>
        {/* Missing items */}
        <div className="flex flex-wrap gap-2 mt-3">
          {missing.slice(0, 3).map(item => (
            <div
              key={item.label}
              className="flex items-center gap-1.5 text-xs rounded-full px-2.5 py-1"
              style={{ background: 'rgba(99,102,241,0.12)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.2)' }}
            >
              <Circle size={10} />
              {item.label}
            </div>
          ))}
        </div>
        <button
          onClick={() => onNavigate('settings')}
          className="pressable mt-3 w-full flex items-center justify-center gap-2 rounded-xl text-sm font-bold"
          style={{ height: 38, background: 'rgba(99,102,241,0.2)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.3)' }}
        >
          Complete my profile
          <ArrowRight size={14} />
        </button>
      </div>
    </motion.div>
  );
}

type ChartTab = 'instagram' | 'tiktok' | 'youtube';

const CHART_TABS: { key: ChartTab; label: string }[] = [
  { key: 'instagram', label: 'IG' },
  { key: 'tiktok',   label: 'TT' },
  { key: 'youtube',  label: 'YT' },
];

// Build an 8-week follower progression ending at the current value
function buildFollowerChart(finalValue: number, weeks = 8): { w: string; v: number }[] {
  if (!finalValue) return Array.from({ length: weeks }, (_, i) => ({ w: `W${i + 1}`, v: 0 }));
  const start = Math.round(finalValue * 0.88);
  return Array.from({ length: weeks }, (_, i) => {
    const progress = i / (weeks - 1);
    const noise = Math.sin(i * 2.7 + 1.3) * 0.012;
    return { w: `W${i + 1}`, v: Math.round(start + (finalValue - start) * Math.max(0, Math.min(1, progress + noise))) };
  });
}

const NOTIF_DOT: Record<string, string> = {
  deal: '#6366f1', payment: '#10b981', training: '#38bdf8',
  growth: '#a78bfa', negotiation: '#f59e0b', content: '#ec4899',
};

// ── Animated counter hook ─────────────────────────────────────
function useCountUp(target: number, durationMs = 1100, delayMs = 0): number {
  const [current, setCurrent] = useState(0);
  const rafRef = useRef<number>(0);
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    timeout = setTimeout(() => {
      let startTs: number | null = null;
      function tick(ts: number) {
        if (!startTs) startTs = ts;
        const elapsed = ts - startTs;
        const t = Math.min(elapsed / durationMs, 1);
        const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
        setCurrent(Math.round(target * eased));
        if (t < 1) rafRef.current = requestAnimationFrame(tick);
      }
      rafRef.current = requestAnimationFrame(tick);
    }, delayMs);
    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(rafRef.current);
    };
  }, [target, durationMs, delayMs]);
  return current;
}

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

// ── Mini spark bars (reference 1 signal-strength style) ───────
function MiniSparkBars({ color, up = true }: { color: string; up?: boolean }) {
  const bars = up ? [28, 45, 38, 62, 55, 78, 100] : [100, 82, 90, 65, 72, 50, 38];
  const maxH = 16;
  return (
    <svg width={30} height={maxH} style={{ opacity: 0.7, flexShrink: 0 }}>
      {bars.map((h, i) => {
        const barH = Math.max(3, (h / 100) * maxH);
        return (
          <rect key={i} x={i * 4.5} y={maxH - barH} width={3.5} height={barH} rx={1.5} fill={color} />
        );
      })}
    </svg>
  );
}

// ── Main component ────────────────────────────────────────────
export default function CreatorHome({ user, runAI, onNavigate }: CreatorHomeProps) {
  const [aiTip, setAiTip]         = useState('');
  const [aiLoading, setAiLoading] = useState(true);
  const [chartTab, setChartTab]   = useState<ChartTab>('instagram');
  const [recentNotifs, setRecentNotifs] = useState<AppNotification[]>([]);
  const [myDeals, setMyDeals]     = useState<Deal[]>([]);
  const [recentOpps, setRecentOpps] = useState<Opportunity[]>([]);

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
  const activeDeals = myDeals.filter(d =>
    ['contracted', 'brief_delivered', 'content_live', 'negotiating'].includes(d.stage),
  );

  // Stats — from user profile, with sane fallbacks
  const igFollowers    = user.instagram_followers ?? 0;
  const ttFollowers    = user.tiktok_followers    ?? 0;
  const ytSubs         = user.youtube_subscribers ?? 0;
  const totalFollowers = igFollowers + ttFollowers + ytSubs;
  const engagementRate = user.engagement_rate ?? 0;
  const monthlyEarnings = activeDeals.reduce((s, d) => s + (d.creator_payout ?? 0), 0);

  // Animated counters — count up from 0 on mount with staggered delays
  const animTotal    = useCountUp(totalFollowers,     1200, 100);
  const animER10     = useCountUp(Math.round(engagementRate * 10), 900, 220);
  const animDeals    = useCountUp(activeDeals.length,  700, 340);
  const animEarnings = useCountUp(monthlyEarnings,    1300,  60);

  // Chart data — generated from actual profile follower counts
  const chartData: Record<ChartTab, { w: string; v: number }[]> = {
    instagram: buildFollowerChart(igFollowers),
    tiktok:    buildFollowerChart(ttFollowers),
    youtube:   buildFollowerChart(ytSubs),
  };

  // Activity — real notifications only
  const activityItems = recentNotifs.slice(0, 5).map(n => ({
    id: n.id,
    dot: NOTIF_DOT[n.type] ?? '#6366f1',
    text: n.title + (n.message ? ` — ${n.message}` : ''),
    time: timeAgo(n.created_at),
  }));

  // Manager — not loaded from db for now
  const manager = null;
  const managerInitials = 'AG';

  // Upcoming deadlines
  const upcomingDeadlines = myDeals
    .filter(d => d.deadline && daysUntil(d.deadline) >= 0 && daysUntil(d.deadline) <= 14)
    .sort((a, b) => daysUntil(a.deadline!) - daysUntil(b.deadline!))
    .slice(0, 3);

  async function fetchTip() {
    setAiLoading(true);
    setAiTip('');
    const tip = await runAI(
      `Give one specific, data-driven performance tip for a ${user.tier ?? 'micro'}-influencer in ${user.niche ?? 'Lifestyle'} with ${formatFollowers(igFollowers)} Instagram, ${formatFollowers(ttFollowers)} TikTok, ${engagementRate.toFixed(1)}% engagement rate. One sentence, direct and actionable.`,
      'You are a talent manager at Signal Agency HQ.',
    );
    setAiTip(tip);
    setAiLoading(false);
  }

  useEffect(() => { fetchTip(); }, []);

  useEffect(() => {
    let cancelled = false;
    getNotifications(user.id, 5).then(n => { if (!cancelled) setRecentNotifs(n); });
    return () => { cancelled = true; };
  }, [user.id]);

  useEffect(() => {
    let cancelled = false;
    getDeals({ creatorId: user.id }).then(d => { if (!cancelled) setMyDeals(d); });
    return () => { cancelled = true; };
  }, [user.id]);

  useEffect(() => {
    let cancelled = false;
    getOpportunities(user.id).then(d => { if (!cancelled) setRecentOpps(d.slice(0, 3)); });
    return () => { cancelled = true; };
  }, [user.id]);

  // ── Stat cards ────────────────────────────────────────────────
  const statCards = [
    {
      label: 'TOTAL FOLLOWERS',
      value: formatFollowers(animTotal),
      accent: '#6366f1',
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
      value: `${(animER10 / 10).toFixed(1)}%`,
      accent: '#10b981',
      sub: null,
      trend: 'up' as const,
      trendVal: '+0.7%',
    },
    {
      label: 'ACTIVE DEALS',
      value: String(animDeals),
      accent: '#f59e0b',
      sub: <span className="text-[10px]" style={{ color: 'var(--accent)' }}>view all</span>,
      trend: null,
    },
    {
      label: 'MONTHLY EARNINGS',
      value: formatCurrency(animEarnings),
      accent: '#38bdf8',
      sub: <span className="text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>pending payout</span>,
      trend: 'up' as const,
      trendVal: '+18%',
    },
  ];

  return (
    <div className="page-pad" style={{ paddingBottom: 80 }}>

      {/* ── Hero greeting ─────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32 }}
        className="mb-6"
      >
        {/* Date — above, uppercase, small */}
        <div
          className="text-[11px] font-bold uppercase mb-2"
          style={{ color: 'rgba(255,255,255,0.3)', letterSpacing: '0.14em' }}
        >
          {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}
        </div>

        <div className="flex items-end justify-between gap-4">
          <div>
            {/* Big greeting — name in accent colour */}
            <h1
              className="syne font-black"
              style={{
                fontSize: 'clamp(34px, 4vw, 52px)',
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                color: 'var(--text-primary)',
              }}
            >
              Hey, <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.15, duration: 0.4 }}
                style={{ color: 'var(--accent)' }}
              >{firstName}.</motion.span>
            </h1>

            {/* Sub-stats dot row */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.4 }}
              className="flex items-center gap-2 mt-2 text-xs"
              style={{ color: 'rgba(255,255,255,0.35)' }}
            >
              <span>{formatFollowers(animTotal)} followers</span>
              <span style={{ opacity: 0.5 }}>·</span>
              <span>{animDeals} active deals</span>
              <span style={{ opacity: 0.5 }}>·</span>
              <span>{formatCurrency(animEarnings)} earned</span>
            </motion.div>
          </div>

          {/* Score + Plan My Day */}
          <div className="flex items-center gap-2 shrink-0">
            <motion.span
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 24, delay: 0.2 }}
              className="text-[10px] font-bold px-2.5 py-1 rounded-full"
              style={{
                background: healthScore >= 75 ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                color: healthScore >= 75 ? 'var(--success)' : 'var(--warning)',
                border: `1px solid ${healthScore >= 75 ? 'rgba(16,185,129,0.25)' : 'rgba(245,158,11,0.25)'}`,
              }}
            >
              Score {healthScore}
            </motion.span>
            <motion.button
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 24, delay: 0.3 }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onNavigate('daily-brief')}
              className="hidden md:flex items-center gap-2 text-xs font-bold px-4 rounded-xl"
              style={{
                height: 38,
                background: 'var(--text-primary)',
                color: 'var(--bg-base)',
                border: 'none',
                cursor: 'pointer',
                letterSpacing: '-0.01em',
              }}
            >
              <Calendar size={13} strokeWidth={2.5} />
              Plan My Day
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* ── Profile completion banner ─────────────────────────── */}
      <ProfileCompletionBanner user={user} onNavigate={onNavigate} />

      {/* ── 4-col stat bar ────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {statCards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26, delay: 0.05 + i * 0.08 }}
            whileHover={{ y: -3, scale: 1.01, transition: { type: 'spring', stiffness: 400, damping: 20 } }}
            className="rounded-2xl flex flex-col justify-between cursor-default"
            style={{
              background: `radial-gradient(ellipse at 10% 10%, ${card.accent}20 0%, var(--bg-surface) 65%)`,
              border: `1px solid ${card.accent}38`,
              padding: '14px 16px',
              minHeight: 108,
              position: 'relative',
              overflow: 'hidden',
              boxShadow: `0 4px 24px rgba(0,0,0,0.32), inset 0 1px 0 rgba(255,255,255,0.06)`,
            }}
          >
            {/* Bottom-right accent bloom */}
            <div style={{
              position: 'absolute', bottom: -28, right: -20,
              width: 90, height: 90, borderRadius: '50%',
              background: card.accent, opacity: 0.12,
              filter: 'blur(28px)', pointerEvents: 'none',
            }} />

            {/* Top row: label + mini spark bars */}
            <div className="flex items-start justify-between gap-2">
              <div className="text-[9px] font-black uppercase tracking-[0.12em]" style={{ color: 'var(--text-faint)' }}>
                {card.label}
              </div>
              <MiniSparkBars color={card.accent} up={card.trend !== 'down'} />
            </div>

            {/* Hero number + delta badge */}
            <div className="flex items-end justify-between gap-1 mt-2">
              <motion.div
                className="syne font-black leading-none"
                style={{ color: 'var(--text-primary)', fontSize: 28, letterSpacing: '-0.02em' }}
                animate={{ scale: [1, 1.04, 1] }}
                transition={{ duration: 0.4, delay: 0.5 + i * 0.08 }}
              >
                {card.value}
              </motion.div>
              {card.trend && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.8 + i * 0.08, type: 'spring', stiffness: 400, damping: 20 }}
                  className="flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full mb-0.5"
                  style={{
                    background: card.trend === 'up' ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                    color: card.trend === 'up' ? '#10b981' : '#ef4444',
                    border: `1px solid ${card.trend === 'up' ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                    flexShrink: 0,
                  }}
                >
                  {card.trend === 'up' ? '↑' : '↓'} {card.trendVal}
                </motion.span>
              )}
            </div>
            {card.sub && <div className="mt-1.5">{card.sub}</div>}
          </motion.div>
        ))}
      </div>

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
                className="text-xs font-semibold"
                style={{ color: 'var(--text-secondary)', letterSpacing: '0.02em' }}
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
            <div style={{ height: 172, paddingLeft: 4, paddingRight: 8, paddingBottom: 8, position: 'relative' }}>
              {/* Large translucent hero number behind the chart (reference 4 style) */}
              <div
                className="syne font-black"
                style={{
                  position: 'absolute', bottom: 32, left: 16,
                  fontSize: 56, letterSpacing: '-0.04em', lineHeight: 1,
                  color: 'var(--accent)', opacity: 0.07,
                  pointerEvents: 'none', userSelect: 'none',
                }}
              >
                {formatFollowers(chartData[chartTab]?.[chartData[chartTab].length - 1]?.v ?? 0)}
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData[chartTab]} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id={`cg-${chartTab}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="w"
                    tick={{ fontSize: 9, fill: 'var(--text-faint)', fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--accent)', strokeWidth: 1, strokeDasharray: '3 3', opacity: 0.4 }} />
                  <Area
                    type="monotone"
                    dataKey="v"
                    stroke="var(--accent)"
                    strokeWidth={2.5}
                    fill={`url(#cg-${chartTab})`}
                    dot={{ r: 4, fill: '#0d0d14', stroke: 'var(--accent)', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: 'var(--accent)', strokeWidth: 0, filter: 'drop-shadow(0 0 6px var(--accent))' }}
                  />
                </AreaChart>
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
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
                Active Deals
              </span>
              <button onClick={() => onNavigate('deals')} className="flex items-center gap-0.5 text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                View all <ArrowRight size={10} strokeWidth={2.5} />
              </button>
            </div>

            {/* Deal rows or empty state */}
            {activeDeals.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  <Target size={18} strokeWidth={1.5} style={{ color: 'var(--text-faint)' }} />
                </div>
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    No active campaigns yet
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('opportunities')}
                  className="flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl transition-all"
                  style={{
                    background: 'var(--accent-dim)',
                    color: 'var(--accent)',
                    border: '1px solid rgba(99,102,241,0.25)',
                  }}
                >
                  Browse Opportunities
                  <ArrowRight size={12} strokeWidth={2.5} />
                </button>
              </div>
            ) : (
              <>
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
                      style={{
                        width: 32, height: 32,
                        background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(139,92,246,0.15))',
                        border: '1px solid rgba(99,102,241,0.25)',
                        color: '#a5b4fc',
                      }}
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
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-bold py-2.5 rounded-lg transition-all"
                    style={{
                      background: 'linear-gradient(135deg, rgba(99,102,241,0.18), rgba(139,92,246,0.12))',
                      color: 'var(--accent)',
                      border: '1px solid rgba(99,102,241,0.3)',
                    }}
                  >
                    <Zap size={11} strokeWidth={2.5} />
                    New opportunity — Express Interest
                    <ArrowRight size={11} strokeWidth={2.5} />
                  </button>
                </div>
              </>
            )}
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
              <Calendar size={11} strokeWidth={2} style={{ color: 'var(--text-secondary)' }} />
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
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
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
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
              {recentOpps.map(op => {
                const days = daysUntil(op.deadline);
                const urgentColor = days <= 2 ? 'var(--danger)' : days <= 7 ? 'var(--warning)' : 'var(--text-faint)';
                const urgentBg = days <= 2 ? 'rgba(239,68,68,0.12)' : days <= 7 ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.05)';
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
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>{op.brand_name}</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{op.title}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="syne font-black text-sm" style={{ color: 'var(--accent)' }}>
                        {formatCurrency(op.pay_min)}–{formatCurrency(op.pay_max)}
                      </span>
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                        style={{ color: urgentColor, background: urgentBg, border: `1px solid ${urgentColor}40` }}
                      >
                        {days <= 0 ? 'Today' : `${days}d left`}
                      </span>
                    </div>
                    <button
                      onClick={() => onNavigate('opportunities')}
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
                <User size={11} strokeWidth={2} style={{ color: 'var(--text-secondary)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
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
                  onClick={() => onNavigate('notifications')}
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
            className="rounded-xl overflow-hidden"
            style={{
              background: `radial-gradient(ellipse at 100% 0%, ${levelData.color}28 0%, var(--bg-surface) 60%)`,
              border: `1px solid ${levelData.color}38`,
              padding: '14px 16px',
              position: 'relative',
            }}
          >
            {/* Background glow */}
            <div style={{
              position: 'absolute', top: -20, right: -20,
              width: 80, height: 80, borderRadius: '50%',
              background: levelData.color, opacity: 0.12,
              filter: 'blur(28px)', pointerEvents: 'none',
            }} />

            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={13} strokeWidth={2} style={{ color: levelData.color }} />
                <span
                  className="text-sm font-black"
                  style={{ color: levelData.color, letterSpacing: '-0.01em' }}
                >
                  {levelData.label}
                </span>
                <span className="text-[10px] font-semibold" style={{ color: 'var(--text-faint)' }}>
                  {xp.toLocaleString()} XP
                </span>
              </div>
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  background: healthScore >= 75 ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                  color: healthScore >= 75 ? 'var(--success)' : 'var(--warning)',
                  border: `1px solid ${healthScore >= 75 ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`,
                }}
              >
                Health {healthScore}
              </span>
            </div>

            {/* XP bar */}
            <div className="w-full rounded-full" style={{ height: 5, background: 'rgba(255,255,255,0.08)' }}>
              <motion.div
                className="h-full rounded-full"
                style={{ background: `linear-gradient(90deg, ${levelData.color}cc, ${levelData.color})` }}
                initial={{ width: 0 }}
                animate={{ width: `${xpPct}%` }}
                transition={{ duration: 1.2, ease: [0.4, 0, 0.2, 1] }}
              />
            </div>
            {nextLevel && (
              <div className="text-[10px] mt-2 font-medium" style={{ color: 'var(--text-faint)' }}>
                {xpToNext.toLocaleString()} XP to <span style={{ color: levelData.color }}>{nextLevel.label}</span>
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
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
                Platform Breakdown
              </span>
            </div>

            {[
              igFollowers > 0 && {
                platform: 'instagram', name: 'Instagram',
                stat: formatFollowers(igFollowers),
                sub: engagementRate > 0 ? `${engagementRate.toFixed(1)}% ER` : null,
                handle: user.instagram_handle,
              },
              ttFollowers > 0 && {
                platform: 'tiktok', name: 'TikTok',
                stat: formatFollowers(ttFollowers),
                sub: null,
                handle: user.tiktok_handle,
              },
              ytSubs > 0 && {
                platform: 'youtube', name: 'YouTube',
                stat: formatFollowers(ytSubs),
                sub: null,
                handle: user.youtube_handle,
              },
            ].filter(Boolean).map((row: any, idx, arr) => (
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
                  {row.handle && (
                    <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                      {row.handle}
                    </div>
                  )}
                </div>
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
              <Activity size={11} strokeWidth={2} style={{ color: 'var(--text-secondary)' }} />
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
                Recent Activity
              </span>
            </div>
            {activityItems.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 28, delay: 0.3 + idx * 0.06 }}
                className="flex items-start gap-2.5 px-4"
                style={{
                  paddingTop: 8,
                  paddingBottom: 8,
                  borderBottom: idx < activityItems.length - 1 ? '1px solid var(--border)' : undefined,
                  minHeight: 36,
                }}
              >
                <div
                  className="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5"
                  style={{ background: item.dot }}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] leading-snug line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                    {item.text}
                  </div>
                </div>
                <div className="text-[9px] shrink-0 mt-0.5" style={{ color: 'var(--text-faint)' }}>
                  {item.time}
                </div>
              </motion.div>
            ))}
          </motion.div>

          {/* ── Quick actions ─────────────────────────────────── */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'View Deals',   icon: <Target size={13} strokeWidth={2} />,     color: '#6366f1', page: 'deals' },
              { label: 'Find Opps',    icon: <TrendingUp size={13} strokeWidth={2} />,  color: '#10b981', page: 'opportunities' },
              { label: 'My Growth',    icon: <BarChart2 size={13} strokeWidth={2} />,   color: '#f59e0b', page: 'growth' },
              { label: 'Academy',      icon: <BookOpen size={13} strokeWidth={2} />,    color: '#38bdf8', page: 'academy' },
            ].map((qa, i) => (
              <motion.button
                key={qa.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26, delay: 0.38 + i * 0.07 }}
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate(qa.page)}
                className="flex items-center gap-2 text-xs font-semibold px-3 py-2.5 rounded-xl"
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <span style={{ color: qa.color }}>{qa.icon}</span>
                {qa.label}
              </motion.button>
            ))}
          </div>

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
