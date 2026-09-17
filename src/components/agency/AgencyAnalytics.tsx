import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Users, TrendingUp, Percent, DollarSign, ChevronUp, ChevronDown,
  RefreshCw, Minus, Sparkles, Globe,
} from 'lucide-react';
import { generateWithBrainStream } from '../../lib/brain';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts';
import type { Profile, Deal } from '../../types';
import { getCreators, getDeals } from '../../lib/db';
import { tavilySearch, type TavilyResult } from '../../lib/apiClient';

interface Props {
  user: Profile;
}

type SortKey = 'full_name' | 'followers' | 'engagement_rate' | 'deals' | 'health_score';
type SortDir = 'asc' | 'desc';

function fmt(n: number) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(0)}K`;
  return String(n);
}

function fmtGBP(n: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(n);
}

// Pipeline stages for bar chart
function pipelineData(deals: Deal[]) {
  const stages: Record<string, number> = {};
  for (const deal of deals) {
    const label = deal.stage.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    stages[label] = (stages[label] ?? 0) + 1;
  }
  return Object.entries(stages).map(([stage, count]) => ({ stage, count }));
}

function CreatorTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="px-3 py-2 rounded-xl text-xs"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)', color: 'var(--text-primary)' }}
    >
      <div className="font-bold mb-0.5">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="num">{fmt(p.value)}</div>
      ))}
    </div>
  );
}

function PipelineTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="px-3 py-2 rounded-xl text-xs"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)', color: 'var(--text-primary)' }}
    >
      <div className="font-semibold mb-0.5">{label}</div>
      <div className="num">{payload[0]?.value} deal{payload[0]?.value !== 1 ? 's' : ''}</div>
    </div>
  );
}

function KPICard({ label, value, sub, icon: Icon, accent, delay }: {
  label: string; value: string; sub?: string;
  icon: React.ElementType; accent: string; delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="card-border p-5"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </div>
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${accent}20` }}>
          <Icon size={14} style={{ color: accent }} />
        </div>
      </div>
      <div className="num text-2xl font-black" style={{ color: 'var(--text-primary)' }}>{value}</div>
      {sub && (
        <div className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>{sub}</div>
      )}
    </motion.div>
  );
}

export default function AgencyAnalytics({ user }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('health_score');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [summaryText, setSummaryText] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [intelResults, setIntelResults] = useState<TavilyResult[]>([]);
  const [intelLoading, setIntelLoading] = useState(false);
  const [creators, setCreators] = useState<Profile[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);

  useEffect(() => {
    getCreators().then(setCreators).catch(() => null);
    getDeals().then(setDeals).catch(() => null);
  }, []);

  const totalFollowers = creators.reduce(
    (s, c) => s + (c.instagram_followers ?? 0) + (c.tiktok_followers ?? 0),
    0,
  );
  const avgEngagement = creators.length
    ? creators.reduce((s, c) => s + (c.engagement_rate ?? 0), 0) / creators.length
    : 0;

  const closedDeals = deals.filter(d => d.stage === 'closed' || d.payment_status === 'paid').length;
  const dealCloseRate = deals.length ? Math.round((closedDeals / deals.length) * 100) : 0;
  const avgDealValue = deals.length
    ? Math.round(deals.reduce((s, d) => s + d.deal_value, 0) / deals.length)
    : 0;

  async function handleSummary() {
    setSummaryLoading(true);
    setSummaryText('');
    const query = `Agency executive summary request. Roster: ${creators.length} creators, ${fmt(totalFollowers)} combined followers, ${avgEngagement.toFixed(1)}% avg engagement. Deals: ${deals.length} total, ${dealCloseRate}% close rate, avg deal £${avgDealValue.toLocaleString()}. Top performer: ${creators[0]?.full_name ?? 'N/A'}. Write a concise 3-paragraph executive summary covering: (1) overall roster health, (2) deal pipeline status, (3) one priority action for this week.`;
    await generateWithBrainStream(query, user, [], (accumulated) => {
      setSummaryText(accumulated);
    }, () => {
      setSummaryLoading(false);
    });
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const dealsPerCreator = (creatorId: string) =>
    deals.filter(d => d.creator_ids.includes(creatorId)).length;

  const sortedCreators = [...creators].sort((a, b) => {
    let av: number | string = 0;
    let bv: number | string = 0;
    switch (sortKey) {
      case 'full_name':
        av = a.full_name; bv = b.full_name;
        break;
      case 'followers':
        av = (a.instagram_followers ?? 0) + (a.tiktok_followers ?? 0);
        bv = (b.instagram_followers ?? 0) + (b.tiktok_followers ?? 0);
        break;
      case 'engagement_rate':
        av = a.engagement_rate ?? 0; bv = b.engagement_rate ?? 0;
        break;
      case 'deals':
        av = dealsPerCreator(a.id); bv = dealsPerCreator(b.id);
        break;
      case 'health_score':
        av = a.health_score ?? 0; bv = b.health_score ?? 0;
        break;
    }
    if (typeof av === 'string' && typeof bv === 'string') {
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    }
    return sortDir === 'asc' ? (av as number) - (bv as number) : (bv as number) - (av as number);
  });

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) return <Minus size={10} style={{ color: 'var(--text-faint)', opacity: 0.4 }} />;
    return sortDir === 'asc'
      ? <ChevronUp size={11} style={{ color: 'var(--accent-text)' }} />
      : <ChevronDown size={11} style={{ color: 'var(--accent-text)' }} />;
  }

  function healthColor(score: number) {
    if (score >= 75) return 'var(--success)';
    if (score >= 50) return 'var(--warning)';
    return 'var(--danger)';
  }

  const pipeline = pipelineData(deals);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          Analytics & Intelligence
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Roster performance, deal velocity and industry signals
        </p>
      </div>

      {/* Executive Summary */}
      <div className="card-border p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles size={14} style={{ color: 'var(--accent-text)' }} />
            <span className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
              Executive Summary
            </span>
          </div>
          <button
            onClick={handleSummary}
            disabled={summaryLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
            style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)', border: '1px solid rgba(207,247,35,0.25)' }}
          >
            <span>✦</span> {summaryLoading ? 'Generating…' : summaryText ? 'Refresh' : 'Generate'}
          </button>
        </div>
        {summaryLoading && !summaryText && (
          <div className="space-y-2">
            {[1,2,3].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${90-i*10}%` }} />)}
          </div>
        )}
        {summaryText ? (
          <div className="rounded-xl p-4" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
              {summaryLoading && <span className="ml-auto text-[10px]" style={{ color: 'var(--text-faint)' }}>writing…</span>}
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
              {summaryText}
              {summaryLoading && <span className="inline-block w-0.5 h-4 ml-0.5 animate-pulse" style={{ background: 'var(--accent)', verticalAlign: 'text-bottom' }} />}
            </p>
          </div>
        ) : !summaryLoading ? (
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Generate an AI-written executive summary of your agency's current performance.</p>
        ) : null}
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPICard label="Roster Followers" value={fmt(totalFollowers)} sub="Across IG + TikTok" icon={Users} accent="var(--accent)" delay={0} />
        <KPICard label="Avg Engagement" value={`${avgEngagement.toFixed(2)}%`} sub="All creators" icon={Percent} accent="var(--accent)" delay={0.06} />
        <KPICard label="Deal Close Rate" value={`${dealCloseRate}%`} sub="YTD" icon={TrendingUp} accent="var(--success)" delay={0.12} />
        <KPICard label="Avg Deal Value" value={fmtGBP(avgDealValue)} sub="Across all deals" icon={DollarSign} accent="var(--warning)" delay={0.18} />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Follower growth */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.24 }}
          className="card-border p-5"
        >
          <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--text-secondary)' }}>
            Follower Growth
          </div>
          <div className="text-xs mb-4" style={{ color: 'var(--text-faint)' }}>
            Instagram + TikTok combined
          </div>

          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={[]}>
              <defs>
                <linearGradient id="igGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="ttGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
              <XAxis
                dataKey="date"
                tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={v => fmt(v)}
              />
              <Tooltip content={<CreatorTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.06)' }} />
              <Area
                type="monotone"
                dataKey="ig_followers"
                stroke="var(--accent)"
                strokeWidth={2}
                fill="url(#igGrad)"
                dot={false}
              />
              <Area
                type="monotone"
                dataKey="tt_followers"
                stroke="var(--accent)"
                strokeWidth={2}
                fill="url(#ttGrad)"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>

          <div className="flex gap-4 mt-2">
            <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-faint)' }}>
              <div className="w-2.5 h-0.5 rounded" style={{ background: 'var(--accent)' }} />
              Instagram
            </div>
            <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-faint)' }}>
              <div className="w-2.5 h-0.5 rounded" style={{ background: 'var(--accent)' }} />
              TikTok
            </div>
          </div>
        </motion.div>

        {/* Deal pipeline velocity */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="card-border p-5"
        >
          <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--text-secondary)' }}>
            Deal Pipeline Velocity
          </div>
          <div className="text-xs mb-4" style={{ color: 'var(--text-faint)' }}>
            Deals per stage
          </div>

          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={pipeline} barSize={20}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
              <XAxis
                dataKey="stage"
                tick={{ fill: 'var(--text-faint)', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                interval={0}
                angle={-25}
                textAnchor="end"
                height={44}
              />
              <YAxis
                tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<PipelineTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
              <Bar dataKey="count" fill="var(--accent)" radius={[5, 5, 0, 0]} fillOpacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Creator performance table */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.36 }}
        className="card-border overflow-hidden mb-6"
      >
        <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
            Creator Performance
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="table-auto w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--bg-elevated)' }}>
                {([
                  { key: 'full_name' as SortKey, label: 'Creator' },
                  { key: null, label: 'Platform(s)' },
                  { key: 'followers' as SortKey, label: 'Followers' },
                  { key: 'engagement_rate' as SortKey, label: 'Engagement' },
                  { key: 'deals' as SortKey, label: 'Deals' },
                  { key: 'health_score' as SortKey, label: 'Health Score' },
                ]).map(col => (
                  <th
                    key={col.label}
                    className="px-4 py-3 text-left whitespace-nowrap select-none"
                    style={{ cursor: col.key ? 'pointer' : 'default' }}
                    onClick={() => col.key && toggleSort(col.key)}
                  >
                    <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.15em]" style={{ color: 'var(--text-faint)' }}>
                      {col.label}
                      {col.key && <SortIcon col={col.key} />}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedCreators.map((creator, i) => {
                const totalF = (creator.instagram_followers ?? 0) + (creator.tiktok_followers ?? 0);
                const deals = dealsPerCreator(creator.id);
                const hs = creator.health_score ?? 0;
                return (
                  <tr
                    key={creator.id}
                    style={{ borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}
                  >
                    {/* Creator */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                          style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
                        >
                          {creator.full_name.split(' ').map(n => n[0]).join('').toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                            {creator.full_name}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                            {creator.niche}
                          </div>
                        </div>
                      </div>
                    </td>
                    {/* Platforms */}
                    <td className="px-4 py-3">
                      <div className="flex gap-1 flex-wrap">
                        {creator.instagram_handle && (
                          <span className="text-[9px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ background: 'rgba(233,30,99,0.12)', color: '#e91e63' }}>
                            IG
                          </span>
                        )}
                        {creator.tiktok_handle && (
                          <span className="text-[9px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ background: 'rgba(255,0,80,0.1)', color: '#ff0050' }}>
                            TT
                          </span>
                        )}
                      </div>
                    </td>
                    {/* Followers */}
                    <td className="px-4 py-3 num font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                      {fmt(totalF)}
                    </td>
                    {/* Engagement */}
                    <td className="px-4 py-3">
                      <span className="num font-semibold" style={{ color: (creator.engagement_rate ?? 0) >= 5 ? 'var(--success)' : 'var(--text-secondary)' }}>
                        {(creator.engagement_rate ?? 0).toFixed(1)}%
                      </span>
                    </td>
                    {/* Deals */}
                    <td className="px-4 py-3 num" style={{ color: 'var(--text-secondary)' }}>
                      {deals}
                    </td>
                    {/* Health score */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 xp-bar">
                          <div
                            className="xp-bar-fill"
                            style={{
                              width: `${hs}%`,
                              background: healthColor(hs),
                            }}
                          />
                        </div>
                        <span className="num text-xs font-bold" style={{ color: healthColor(hs) }}>
                          {hs}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* AI Industry Intel card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.42 }}
        className="card-border p-5"
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--text-secondary)' }}>
              Industry Intelligence
            </div>
            <h3 className="syne text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              {intelResults.length > 0 ? 'Live Market Signals' : 'Influencer Market Signals'}
            </h3>
          </div>
          <button
            disabled={intelLoading}
            onClick={async () => {
              setIntelLoading(true);
              const results = await tavilySearch('UK influencer marketing brand deals TikTok Instagram 2026');
              setIntelResults(results);
              setIntelLoading(false);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
            onMouseEnter={e => { if (!intelLoading) e.currentTarget.style.color = 'var(--text-primary)'; }}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
          >
            {intelLoading
              ? <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}><RefreshCw size={12} /></motion.div>
              : <><RefreshCw size={12} /><Globe size={10} /></>
            }
            {intelLoading ? 'Fetching…' : intelResults.length > 0 ? 'Refresh' : 'Live Refresh'}
          </button>
        </div>

        {/* Live Tavily results */}
        {intelResults.length > 0 ? (
          <div className="space-y-3">
            {intelResults.map((r, i) => (
              <a
                key={i}
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl p-4 transition-colors"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', textDecoration: 'none' }}
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: 'var(--accent)' }} />
                  <div>
                    <div className="text-xs font-bold mb-1" style={{ color: 'var(--text-primary)' }}>{r.title}</div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {r.content}
                    </p>
                  </div>
                </div>
              </a>
            ))}
            <div className="text-[10px] flex items-center gap-1.5" style={{ color: 'var(--text-faint)' }}>
              <Globe size={10} /> Live from the web via Tavily
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {[
              {
                heading: 'Micro-influencer demand at 3-year high',
                body: 'Brands continue to shift budget toward micro and nano creators (10K–100K followers), citing 3–5x higher engagement per pound spent versus macro campaigns. Beauty and wellness verticals are leading this shift in Q2 2026.',
              },
              {
                heading: 'TikTok Shop integration accelerating deal structures',
                body: 'Performance-linked deals — where creators earn a commission on tracked sales — now account for an estimated 28% of brand partnership contracts in the UK. Agencies that negotiate hybrid flat-fee plus performance models are seeing 15–20% higher total deal value.',
              },
              {
                heading: 'Long-form content rebounding on Instagram',
                body: 'After years of short-form dominance, Instagram Reels over 60 seconds are showing 22% higher save rates in the lifestyle and fashion verticals. Brands are beginning to request "educational-style" Reels that drive saves over raw reach, indicating a shift in campaign KPI priorities.',
              },
            ].map((item, i) => (
              <div
                key={i}
                className="rounded-xl p-4"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: 'var(--accent)' }} />
                  <div>
                    <div className="text-xs font-bold mb-1" style={{ color: 'var(--text-primary)' }}>{item.heading}</div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{item.body}</p>
                  </div>
                </div>
              </div>
            ))}
            <div className="mt-1 text-[10px]" style={{ color: 'var(--text-faint)' }}>
              Curated signals · Hit Live Refresh to pull real-time data
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
