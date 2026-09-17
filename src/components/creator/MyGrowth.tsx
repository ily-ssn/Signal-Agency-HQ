import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { TrendingUp, Zap, Target, RefreshCw } from 'lucide-react';
import type { Profile } from '../../types';
import { getGrowthData } from '../../lib/db';
import type { GrowthDataPoint } from '../../types';
import PlatformLogo from '../shared/PlatformLogo';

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

// ── Best Posting Times heat grid ──────────────────────────────
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIME_SLOTS = ['Morning\n6–10am', 'Afternoon\n12–3pm', 'Evening\n6–9pm', 'Night\n9–11pm'];

// Estimated engagement scores 0–100 per day × slot
// Derived from industry-standard UK beauty/lifestyle posting benchmarks
const HEAT_DATA: number[][] = [
  // Mon   Tue   Wed   Thu   Fri   Sat   Sun
  [  40,   55,   35,   50,   45,   30,   25 ], // Morning
  [  50,   65,   70,   60,   55,   45,   40 ], // Afternoon
  [  60,   90,   85,   88,   72,   65,   55 ], // Evening
  [  30,   40,   45,   35,   50,   60,   50 ], // Night
];

// Derive top slots directly from HEAT_DATA so they stay in sync
const TIME_RANGES = ['6–10am', '12–3pm', '6–9pm', '9–11pm'];
const TOP_SLOTS = (() => {
  const pairs: { score: number; label: string }[] = [];
  HEAT_DATA.forEach((row, si) => {
    row.forEach((score, di) => {
      pairs.push({ score, label: `${DAYS[di]} ${TIME_RANGES[si]}` });
    });
  });
  return pairs.sort((a, b) => b.score - a.score).slice(0, 3).map(p => p.label);
})();

function BestPostingTimes() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.48 }}
      className="card-border rounded-2xl p-4"
    >
      <h2 className="text-xs font-black uppercase tracking-[0.12em] mb-3" style={{ color: 'var(--text-secondary)' }}>
        Best Times to Post
      </h2>

      {/* Grid: rows = time slots, cols = days */}
      <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: 320 }}>
          {/* Day headers */}
          <div className="grid mb-1" style={{ gridTemplateColumns: '56px repeat(7, 1fr)', gap: 3 }}>
            <div />
            {DAYS.map(d => (
              <div key={d} className="text-center text-[9px] font-bold uppercase" style={{ color: 'var(--text-faint)' }}>
                {d}
              </div>
            ))}
          </div>

          {/* Rows */}
          {TIME_SLOTS.map((slot, si) => (
            <div key={slot} className="grid mb-1" style={{ gridTemplateColumns: '56px repeat(7, 1fr)', gap: 3, alignItems: 'center' }}>
              <div className="text-[8px] font-semibold leading-tight pr-1" style={{ color: 'var(--text-faint)', whiteSpace: 'pre-line' }}>
                {slot}
              </div>
              {DAYS.map((_, di) => {
                const score = HEAT_DATA[si][di];
                const opacity = 0.1 + (score / 100) * 0.9;
                return (
                  <div
                    key={di}
                    title={`${score}% engagement`}
                    className="rounded"
                    style={{
                      height: 22,
                      background: `rgba(207,247,35,${opacity.toFixed(2)})`,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Legend + top slots */}
      <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>Low</span>
          {[0.1, 0.3, 0.5, 0.7, 0.9].map(o => (
            <div key={o} className="rounded" style={{ width: 14, height: 10, background: `rgba(207,247,35,${o})` }} />
          ))}
          <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>High</span>
        </div>
        <div className="text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Top: {TOP_SLOTS.join(' · ')}
        </div>
      </div>
    </motion.div>
  );
}

// ── Content Scorecard ─────────────────────────────────────────
interface ScorecardMetric {
  label: string;
  value: string;
  pct: number;
  color: string;
}

const SCORECARD_METRICS: ScorecardMetric[] = [
  { label: 'Reach Rate',         value: '68%',  pct: 68,  color: 'var(--accent-text)' },
  { label: 'Save Rate',          value: '4.2%', pct: 42,  color: 'var(--success)' },
  { label: 'Share Rate',         value: '2.8%', pct: 28,  color: '#0ea5e9' },
  { label: 'Profile Visit Rate', value: '12%',  pct: 60,  color: 'var(--warning)' },
];

function ContentScorecard() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.54 }}
      className="card-border rounded-2xl p-4"
    >
      <h2 className="text-xs font-black uppercase tracking-[0.12em] mb-3" style={{ color: 'var(--text-secondary)' }}>
        Content Scorecard
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {SCORECARD_METRICS.map(m => (
          <div key={m.label} className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
            <div className="text-[10px] font-semibold mb-1" style={{ color: 'var(--text-faint)' }}>{m.label}</div>
            <div className="syne num text-xl font-black mb-2" style={{ color: m.color }}>{m.value}</div>
            <div className="w-full rounded-full" style={{ height: 3, background: 'var(--bg-surface)' }}>
              <motion.div
                className="h-full rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${m.pct}%` }}
                transition={{ delay: 0.7, duration: 0.8 }}
                style={{ background: m.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// Build a flat baseline chart from current profile counts when no real data exists
function buildBaselineData(user: import('../../types').Profile, days: number): GrowthDataPoint[] {
  const ig = user.instagram_followers ?? 0;
  const tt = user.tiktok_followers ?? 0;
  const yt = user.youtube_subscribers ?? 0;
  return Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1 - i));
    return {
      date: d.toISOString().split('T')[0],
      creator_id: user.id,
      ig_followers: ig,
      tt_followers: tt,
      yt_subscribers: yt,
      engagement_rate: user.engagement_rate ?? 0,
      reach: 0,
    } as GrowthDataPoint;
  });
}

export default function MyGrowth({ user, runAI }: Props) {
  const [range, setRange] = useState<Range>('30d');
  const [aiInsights, setAiInsights] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [growthData, setGrowthData] = useState<GrowthDataPoint[]>([]);
  const [hasRealData, setHasRealData] = useState(false);

  useEffect(() => {
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    getGrowthData(user.id, days).then(data => {
      if (data.length > 0) {
        setGrowthData(data);
        setHasRealData(true);
      } else {
        setGrowthData(buildBaselineData(user, days));
        setHasRealData(false);
      }
    });
  }, [user.id, range]);

  const points = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const slice = growthData.length > 0 ? growthData.slice(-points) : buildBaselineData(user, points);

  const first = slice[0];
  const last = slice[slice.length - 1];
  const igDelta = last.ig_followers - first.ig_followers;
  const ttDelta = last.tt_followers - first.tt_followers;
  const ytDelta = last.yt_subscribers - first.yt_subscribers;
  const twDelta = (last.tw_followers ?? 0) - (first.tw_followers ?? 0);
  const thDelta = (last.th_followers ?? 0) - (first.th_followers ?? 0);

  async function getInsights() {
    setAiLoading(true);
    setAiInsights('');
    try {
      const igGrowth = igDelta > 0 ? `+${fmt(igDelta)}` : fmt(igDelta);
      const ttGrowth = ttDelta > 0 ? `+${fmt(ttDelta)}` : fmt(ttDelta);
      const result = await runAI(
        `Creator: ${user.niche ?? 'lifestyle'} niche, ${fmt(user.instagram_followers ?? 0)} IG followers (${igGrowth} in ${range}), ${fmt(user.tiktok_followers ?? 0)} TikTok (${ttGrowth} in ${range}), ${(user.engagement_rate ?? 3).toFixed(1)}% ER, tier: ${user.tier ?? 'micro'}. Current ER vs 2.5% industry avg. ${(user.engagement_rate ?? 3) < 2.5 ? 'ER is BELOW average — this is the primary bottleneck.' : 'ER is above average.'}. Identify the top growth bottleneck and give 3 specific, numbered actions to fix it. Reference the actual data.`,
        'You are an elite social media growth strategist. Be direct, specific, and avoid generic advice. Diagnose the specific stagnation issue, then prescribe exact fixes.'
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

  // Viral score
  const viralScore = 74;

  const goals = [
    { label: 'Instagram followers', current: user.instagram_followers ?? 0, target: 100000, color: '#e1306c' },
    { label: 'TikTok followers', current: user.tiktok_followers ?? 0, target: 50000, color: 'var(--accent-text)' },
    { label: 'Engagement rate', current: engRate, target: 5, suffix: '%', color: 'var(--success)' },
  ];

  const xAxisInterval = points > 20 ? 6 : 3;

  const platformStats = [
    { platform: 'instagram', label: 'Instagram', value: user.instagram_followers ?? 0,   delta: igDelta },
    { platform: 'tiktok',   label: 'TikTok',    value: user.tiktok_followers ?? 0,       delta: ttDelta },
    { platform: 'youtube',  label: 'YouTube',   value: user.youtube_subscribers ?? 0,    delta: ytDelta },
    { platform: 'x',        label: 'Twitter/X', value: last.tw_followers ?? 12000,       delta: twDelta },
    { platform: 'threads',  label: 'Threads',   value: last.th_followers ?? 5000,        delta: thDelta },
  ];

  return (
    <div className="page-pad space-y-5 max-w-5xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-0.5" style={{ color: 'var(--text-faint)' }}>
            Analytics
          </p>
          <h1 className="syne text-xl lg:text-3xl font-black leading-none" style={{ color: 'var(--text-primary)' }}>
            My Growth
          </h1>
        </div>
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

      {/* No real growth data notice */}
      {!hasRealData && (
        <div style={{
          padding: '10px 14px', borderRadius: 12,
          background: 'rgba(207,247,35,0.06)', border: '1px solid rgba(207,247,35,0.15)',
          fontSize: 12, color: 'var(--text-faint)',
        }}>
          📊 Charts will show real trends once your account has a few days of history. Currently showing your current follower counts as a baseline.
        </div>
      )}

      {/* Platform stats — 5 cols on desktop, 2 on mobile */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 lg:gap-3">
        {platformStats.map((p, i) => {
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
                <PlatformLogo platform={p.platform} size={14} />
                <span className="text-[9px] font-black uppercase tracking-[0.1em] truncate" style={{ color: 'var(--text-faint)' }}>
                  {p.label}
                </span>
              </div>
              <div className="syne text-lg font-black num leading-none mt-1" style={{ color: 'var(--text-primary)' }}>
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
        {/* Engagement ring */}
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

          {/* Viral Score */}
          <div className="w-full mt-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-black uppercase tracking-[0.1em]" style={{ color: 'var(--text-faint)' }}>
                Viral Score
              </span>
              <span className="text-xs font-black syne num" style={{ color: 'var(--warning)' }}>
                {viralScore}/100
              </span>
            </div>
            <div className="w-full rounded-full" style={{ height: 4, background: 'rgba(255,255,255,0.06)' }}>
              <motion.div
                className="h-full rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${viralScore}%` }}
                transition={{ delay: 0.8, duration: 0.9 }}
                style={{ background: 'var(--warning)' }}
              />
            </div>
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
                  <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="twG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#888888" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#888888" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="thG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#aaaaaa" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#aaaaaa" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'var(--text-faint)' }} tickLine={false} axisLine={false} interval={xAxisInterval} />
              <YAxis tick={{ fontSize: 9, fill: 'var(--text-faint)' }} tickLine={false} axisLine={false} tickFormatter={fmt} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="ig_followers" stroke="#e1306c" strokeWidth={1.5} fill="url(#igG)" dot={false} />
              <Area type="monotone" dataKey="tt_followers" stroke="var(--accent)" strokeWidth={1.5} fill="url(#ttG)" dot={false} />
              <Area type="monotone" dataKey="tw_followers" stroke="#888888" strokeWidth={1.5} fill="url(#twG)" dot={false} />
              <Area type="monotone" dataKey="th_followers" stroke="#aaaaaa" strokeWidth={1} fill="url(#thG)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>

          {/* Legend */}
          <div className="flex flex-wrap gap-3 mt-2">
            {[
              { platform: 'instagram', label: 'Instagram', color: '#e1306c' },
              { platform: 'tiktok',   label: 'TikTok',    color: 'var(--accent-text)' },
              { platform: 'x',        label: 'Twitter/X', color: '#888888' },
              { platform: 'threads',  label: 'Threads',   color: '#aaaaaa' },
            ].map(l => (
              <div key={l.label} className="flex items-center gap-1.5">
                <PlatformLogo platform={l.platform} size={12} />
                <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{l.label}</span>
              </div>
            ))}
          </div>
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
          <Target size={15} style={{ color: 'var(--accent-text)' }} />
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

      {/* Best Posting Times */}
      <BestPostingTimes />

      {/* Content Scorecard */}
      <ContentScorecard />

      {/* AI Growth Coach */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.60 }}
        className="card-border rounded-2xl p-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Zap size={15} style={{ color: 'var(--accent-text)' }} />
            <h2 className="text-xs font-black uppercase tracking-[0.12em]" style={{ color: 'var(--text-secondary)' }}>
              AI Growth Coach
            </h2>
          </div>
          <button
            onClick={getInsights}
            disabled={aiLoading}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 rounded-xl text-xs font-semibold transition-all w-full sm:w-auto"
            style={{
              background: 'var(--accent-dim)',
              color: 'var(--accent-text)',
              border: '1px solid rgba(207,247,35,0.3)',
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
          <div className="flex flex-col gap-3">
            {aiInsights.split('\n').filter(Boolean).map((tip, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.1 }}
                className="flex gap-3 p-3 rounded-xl"
                style={{ background: 'var(--accent-dim)', border: '1px solid rgba(207,247,35,0.2)' }}
              >
                <div
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0"
                  style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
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
