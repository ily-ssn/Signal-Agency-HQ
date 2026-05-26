import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { Instagram, Music2, Youtube, TrendingUp, Zap, Target, RefreshCw } from 'lucide-react';
import type { Profile } from '../../types';
import { DEMO_GROWTH_DATA } from '../../data/demoSeed';

interface Props {
  user: Profile;
  runAI: (p: string, s?: string) => Promise<string>;
}

type Range = '7d' | '30d' | '90d';

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl px-3 py-2 text-xs shadow-2xl"
      style={{ background: 'rgba(14,14,22,0.97)', border: '1px solid var(--border-hi)' }}>
      <div className="font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span style={{ color: 'var(--text-primary)' }}>
            {typeof p.value === 'number' && p.value > 100 ? fmt(p.value) : `${p.value}`}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function MyGrowth({ user, runAI }: Props) {
  const [range, setRange] = useState<Range>('30d');
  const [aiInsights, setAiInsights] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const points = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const slice = DEMO_GROWTH_DATA.slice(-points);

  const first = slice[0];
  const last = slice[slice.length - 1];
  const igDelta = last.ig_followers - first.ig_followers;
  const ttDelta = last.tt_followers - first.tt_followers;
  const ytDelta = last.yt_subscribers - first.yt_subscribers;

  async function getInsights() {
    setAiLoading(true);
    setAiInsights('');
    try {
      const result = await runAI(
        `Creator profile: ${user.niche ?? 'lifestyle'} niche, ${fmt(user.instagram_followers ?? 0)} IG followers, ${(user.engagement_rate ?? 3).toFixed(1)}% engagement, tier: ${user.tier ?? 'micro'}. Give 3 specific, actionable tips to grow faster.`,
        'You are an elite social media growth strategist. Be direct, specific, and avoid generic advice. Each tip should be one sentence.'
      );
      setAiInsights(result);
    } catch {
      setAiInsights('Unable to load insights right now.');
    } finally {
      setAiLoading(false);
    }
  }

  const engRate = user.engagement_rate ?? 3.2;
  const ringCirc = 175.9;
  const ringOffset = ringCirc * (1 - Math.min(engRate / 10, 1));

  const goals = [
    { label: 'Instagram followers', current: user.instagram_followers ?? 0, target: 100000, color: '#e1306c' },
    { label: 'TikTok followers', current: user.tiktok_followers ?? 0, target: 50000, color: '#6366f1' },
    { label: 'Engagement rate', current: engRate, target: 5, suffix: '%', color: '#10b981' },
  ];

  const xAxisInterval = points > 20 ? 6 : 3;

  return (
    <div className="page-pad space-y-5 max-w-5xl mx-auto">

      {/* Header — title left, range toggle right, compact on mobile */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-0.5" style={{ color: 'var(--text-faint)' }}>
            Analytics
          </p>
          <h1 className="syne text-xl lg:text-3xl font-black leading-none" style={{ color: 'var(--text-primary)' }}>
            My Growth
          </h1>
        </div>
        {/* Range pill switcher */}
        <div className="flex items-center gap-0.5 rounded-xl p-1 shrink-0" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
          {(['7d', '30d', '90d'] as Range[]).map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all"
              style={{
                background: range === r ? 'var(--accent)' : 'transparent',
                color: range === r ? '#fff' : 'var(--text-faint)',
              }}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Platform stats — 3 cols, compact 70px height */}
      <div className="grid grid-cols-3 gap-2 lg:gap-3">
        {[
          { icon: Instagram, label: 'Instagram', value: user.instagram_followers ?? 0, delta: igDelta, color: '#e1306c' },
          { icon: Music2, label: 'TikTok', value: user.tiktok_followers ?? 0, delta: ttDelta, color: '#6366f1' },
          { icon: Youtube, label: 'YouTube', value: user.youtube_subscribers ?? 0, delta: ytDelta, color: '#ff0000' },
        ].map((p, i) => {
          const Icon = p.icon;
          const isPos = p.delta >= 0;
          return (
            <motion.div
              key={p.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="card-border rounded-2xl p-3 flex flex-col justify-between"
              style={{ minHeight: 70 }}
            >
              <div className="flex items-center gap-1.5">
                {/* Platform color dot — no icon on mobile to save space */}
                <div
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: p.color }}
                />
                <span className="text-[9px] font-black uppercase tracking-[0.1em] truncate" style={{ color: 'var(--text-faint)' }}>
                  {p.label}
                </span>
              </div>
              <div className="syne text-lg font-black num leading-none" style={{ color: 'var(--text-primary)' }}>
                {fmt(p.value)}
              </div>
              <div className="text-[10px] font-semibold num" style={{ color: isPos ? 'var(--success)' : 'var(--danger)' }}>
                {isPos ? '+' : ''}{fmt(p.delta)}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Engagement ring + follower growth chart */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Engagement ring — 80px on mobile */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="card-border rounded-2xl p-4 flex flex-col items-center justify-center gap-2"
        >
          <span className="text-[10px] font-black uppercase tracking-[0.15em]" style={{ color: 'var(--text-faint)' }}>
            Engagement Rate
          </span>
          <svg width="80" height="80" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="28" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="7" />
            <circle
              cx="40" cy="40" r="28"
              fill="none"
              stroke="var(--success)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 40 40)"
              style={{ transition: 'stroke-dashoffset 1s ease' }}
            />
            <text x="40" y="45" textAnchor="middle" fill="var(--text-primary)" fontSize="13" fontWeight="700" fontFamily="Syne,sans-serif">
              {engRate.toFixed(1)}%
            </text>
          </svg>
          <div className="text-center">
            <div className="text-xs font-semibold" style={{ color: 'var(--success)' }}>
              {engRate >= 4 ? 'Excellent' : engRate >= 2.5 ? 'Good' : 'Needs Work'}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>industry avg 2.5%</div>
          </div>
        </motion.div>

        {/* Follower growth chart */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28 }}
          className="card-border rounded-2xl p-4 lg:col-span-2"
        >
          <h2 className="text-xs font-black uppercase tracking-[0.12em] mb-3" style={{ color: 'var(--text-secondary)' }}>
            Follower Growth
          </h2>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={slice} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="igG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#e1306c" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#e1306c" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="ttG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'var(--text-faint)' }} tickLine={false} axisLine={false} interval={xAxisInterval} />
              <YAxis tick={{ fontSize: 9, fill: 'var(--text-faint)' }} tickLine={false} axisLine={false} tickFormatter={fmt} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="ig_followers" stroke="#e1306c" strokeWidth={1.5} fill="url(#igG)" dot={false} />
              <Area type="monotone" dataKey="tt_followers" stroke="#6366f1" strokeWidth={1.5} fill="url(#ttG)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Engagement over time */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.34 }}
        className="card-border rounded-2xl p-4"
      >
        <h2 className="text-xs font-black uppercase tracking-[0.12em] mb-3" style={{ color: 'var(--text-secondary)' }}>
          Engagement Rate Over Time
        </h2>
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={slice} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'var(--text-faint)' }} tickLine={false} axisLine={false} interval={xAxisInterval} />
            <YAxis tick={{ fontSize: 9, fill: 'var(--text-faint)' }} tickLine={false} axisLine={false} tickFormatter={v => `${v}%`} />
            <Tooltip content={<CustomTooltip />} />
            <Line type="monotone" dataKey="engagement_rate" stroke="var(--success)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </motion.div>

      {/* Goals */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.40 }}
        className="card-border rounded-2xl p-4"
      >
        <div className="flex items-center gap-2 mb-4">
          <Target size={15} style={{ color: 'var(--accent)' }} />
          <h2 className="text-xs font-black uppercase tracking-[0.12em]" style={{ color: 'var(--text-secondary)' }}>
            Goals
          </h2>
        </div>
        <div className="space-y-4">
          {goals.map(g => {
            const pct = Math.min((g.current / g.target) * 100, 100);
            return (
              <div key={g.label}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{g.label}</span>
                  <span className="text-xs num font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {g.suffix ? g.current.toFixed(1) + g.suffix : fmt(g.current)} / {g.suffix ? g.target + g.suffix : fmt(g.target)}
                  </span>
                </div>
                {/* Progress bar — 5px tall for better touch feel */}
                <div className="xp-bar" style={{ height: 5, borderRadius: 3 }}>
                  <motion.div
                    className="xp-bar-fill"
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ delay: 0.5, duration: 0.8 }}
                    style={{ background: g.color, height: '100%', borderRadius: 3 }}
                  />
                </div>
                <div className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>{pct.toFixed(0)}% complete</div>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* AI Growth Coach */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.46 }}
        className="card-border rounded-2xl p-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Zap size={15} style={{ color: 'var(--accent)' }} />
            <h2 className="text-xs font-black uppercase tracking-[0.12em]" style={{ color: 'var(--text-secondary)' }}>
              AI Growth Coach
            </h2>
          </div>
          {/* Full-width on mobile, auto on sm+ */}
          <button
            onClick={getInsights}
            disabled={aiLoading}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 rounded-xl text-xs font-semibold transition-all w-full sm:w-auto"
            style={{
              background: 'var(--accent-dim)',
              color: 'var(--accent)',
              border: '1px solid rgba(99,102,241,0.3)',
              opacity: aiLoading ? 0.7 : 1,
            }}
          >
            <RefreshCw size={12} strokeWidth={2} className={aiLoading ? 'animate-spin' : ''} />
            {aiLoading ? 'Thinking...' : aiInsights ? 'Refresh' : 'Get Insights'}
          </button>
        </div>

        {aiLoading && (
          <div className="space-y-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="skeleton h-4 rounded" style={{ width: `${70 + i * 8}%` }} />
            ))}
          </div>
        )}

        {!aiLoading && aiInsights && (
          /* Tips stack vertically on all sizes */
          <div className="flex flex-col gap-3">
            {aiInsights.split('\n').filter(Boolean).map((tip, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.1 }}
                className="flex gap-3 p-3 rounded-xl"
                style={{ background: 'var(--accent-dim)', border: '1px solid rgba(99,102,241,0.2)' }}
              >
                <div
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0"
                  style={{ background: 'var(--accent)', color: '#fff' }}
                >
                  {i + 1}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>{tip.replace(/^\d+\.\s*/, '')}</p>
              </motion.div>
            ))}
          </div>
        )}

        {!aiLoading && !aiInsights && (
          <p className="text-sm text-center py-4" style={{ color: 'var(--text-faint)' }}>
            Get personalised tips based on your growth data
          </p>
        )}
      </motion.div>

      <div className="mobile-nav-pad" />
    </div>
  );
}
