import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle, Users, TrendingUp, RefreshCw,
  Layers, CheckCircle2, Instagram, Music2,
} from 'lucide-react';
import type { Profile } from '../../types';
import { TIER_CONFIG, DEAL_STAGES } from '../../types';
import {
  DEMO_CREATORS,
  DEMO_DEALS,
  DEMO_HEALTH_FLAGS,
  DEMO_FINANCIALS,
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
    prospecting:     { background: 'rgba(148,163,184,0.12)', color: '#94a3b8' },
    pitched:         { background: 'rgba(96,165,250,0.12)',  color: '#60a5fa' },
    negotiating:     { background: 'rgba(251,191,36,0.12)',  color: '#fbbf24' },
    contracted:      { background: 'rgba(99,102,241,0.15)',  color: '#818cf8' },
    brief_delivered: { background: 'rgba(167,139,250,0.12)', color: '#a78bfa' },
    content_live:    { background: 'rgba(16,185,129,0.12)',  color: '#10b981' },
    payment_pending: { background: 'rgba(245,158,11,0.12)',  color: '#f59e0b' },
    closed:          { background: 'rgba(148,163,184,0.08)', color: '#64748b' },
  };
  return map[stage] ?? { background: 'rgba(148,163,184,0.1)', color: '#94a3b8' };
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

// ── Avatar gradient ───────────────────────────────────────────
const AVATAR_GRADIENTS = [
  'linear-gradient(135deg,#6366f1,#8b5cf6)',
  'linear-gradient(135deg,#0ea5e9,#6366f1)',
  'linear-gradient(135deg,#ec4899,#8b5cf6)',
  'linear-gradient(135deg,#10b981,#0ea5e9)',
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
  value: string;
  sub: string;
  icon: React.ElementType;
  delay: number;
}

function KpiCard({ label, value, sub, icon: Icon, delay }: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      className="rounded-2xl p-5 card-border"
    >
      <div className="flex items-start justify-between">
        <div
          className="text-[10px] font-black uppercase tracking-widest"
          style={{ color: 'var(--text-secondary)' }}
        >
          {label}
        </div>
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center"
          style={{ background: 'var(--accent-dim)' }}
        >
          <Icon size={14} style={{ color: 'var(--accent)' }} strokeWidth={2} />
        </div>
      </div>
      <div
        className="syne text-3xl font-black mt-3 num"
        style={{ color: 'var(--text-primary)' }}
      >
        {value}
      </div>
      <div
        className="text-xs mt-1.5"
        style={{ color: 'var(--text-faint)' }}
      >
        {sub}
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function CommandCentre({ user: _user, runAI }: CommandCentreProps) {
  const [priorities, setPriorities] = useState<string[]>([]);
  const [aiLoading, setAiLoading]   = useState(false);
  const [aiError, setAiError]       = useState<string | null>(null);

  const AI_PROMPT =
    "Generate a concise list of 4 today's priority actions for a talent agency managing 4 creators. " +
    "Active deals: Florée Beauty (deadline June 10), Veloura Active (deadline June 12), Luma Skin (deadline June 5). " +
    "Pending: Maya Thompson analytics assignment review, Jordan Blake assignment needs revision. " +
    "Format as a numbered list, each item one sentence, direct and professional.";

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

  return (
    <div className="space-y-8 p-6">

      {/* ── Section 1 — Header ──────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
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
      </motion.div>

      {/* ── Section 2 — KPI Cards ───────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Revenue This Month"
          value="£7,600"
          sub="+46% vs last month"
          icon={TrendingUp}
          delay={0.04}
        />
        <KpiCard
          label="Pipeline Value"
          value="£8,750"
          sub="4 open deals"
          icon={Layers}
          delay={0.08}
        />
        <KpiCard
          label="Active Creators"
          value="4"
          sub="2 posting this week"
          icon={Users}
          delay={0.12}
        />
        <KpiCard
          label="Commission Earned"
          value="£1,520"
          sub="This month"
          icon={CheckCircle2}
          delay={0.16}
        />
      </div>

      {/* ── Section 3 — Health Flags ────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.35 }}
        className="card-border rounded-2xl overflow-hidden"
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
            style={{ background: 'rgba(245,158,11,0.12)', color: 'var(--warning)' }}
          >
            {DEMO_HEALTH_FLAGS.length}
          </span>
        </div>

        {/* Flag rows */}
        <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {DEMO_HEALTH_FLAGS.map((flag, i) => (
            <div
              key={`${flag.creator_id}-${i}`}
              className="flex items-start gap-4 px-5 py-3.5"
              style={{
                borderLeft: `3px solid ${flag.severity === 'critical' ? 'var(--danger)' : 'var(--warning)'}`,
              }}
            >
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
                  flag.severity === 'critical'
                    ? { background: 'rgba(239,68,68,0.12)', color: 'var(--danger)' }
                    : { background: 'rgba(245,158,11,0.12)', color: 'var(--warning)' }
                }
              >
                {flag.severity}
              </span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* ── Section 4 — AI Priorities ───────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.26, duration: 0.35 }}
        className="card-border rounded-2xl overflow-hidden"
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
          <button
            onClick={fetchPriorities}
            disabled={aiLoading}
            className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide px-3 py-1.5 rounded-lg transition-colors"
            style={{
              background: 'var(--accent-dim)',
              color: 'var(--accent)',
              opacity: aiLoading ? 0.5 : 1,
            }}
          >
            <RefreshCw
              size={11}
              strokeWidth={2.5}
              style={{ animation: aiLoading ? 'spin 1s linear infinite' : 'none' }}
            />
            Refresh
          </button>
        </div>

        {/* Content */}
        <div className="px-5 py-4">
          {aiLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map(n => (
                <div key={n} className="flex items-start gap-3">
                  <div className="skeleton w-5 h-4 rounded shrink-0 mt-0.5" />
                  <div className="skeleton flex-1 h-4 rounded" />
                </div>
              ))}
            </div>
          ) : aiError ? (
            <p className="text-xs" style={{ color: 'var(--danger)' }}>{aiError}</p>
          ) : priorities.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-faint)' }}>No priorities loaded.</p>
          ) : (
            <ol className="space-y-3">
              {priorities.map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span
                    className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black num mt-0.5"
                    style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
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
              ))}
            </ol>
          )}
        </div>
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {DEMO_CREATORS.map((creator, i) => {
            const tier = creator.tier ?? 'nano';
            const tierCfg = TIER_CONFIG[tier];
            const health = creator.health_score ?? 0;
            const totalFollowers = (creator.instagram_followers ?? 0) + (creator.tiktok_followers ?? 0);
            const engagement = creator.engagement_rate ?? 0;

            return (
              <motion.div
                key={creator.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.32 + i * 0.06, duration: 0.3 }}
                className="card-border rounded-2xl p-4"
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
                      className="text-xs font-bold num"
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
        className="card-border rounded-2xl overflow-hidden"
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

        {/* Deals list */}
        <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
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
      <div className="h-2" />
    </div>
  );
}
