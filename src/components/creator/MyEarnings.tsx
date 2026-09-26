import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  DollarSign, TrendingUp, Clock, BarChart2, Filter, Sparkles,
} from 'lucide-react';
import { generateWithBrain, OFFLINE_NOTE } from '../../lib/brain';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import type { Profile, Deal, DealStage } from '../../types';
import { StatStrip } from '../shared/ui';
import { PLATFORM_CONFIG } from '../../types';
import { getCreatorPayouts, getMyPayouts, type Payout } from '../../lib/db';
import { formatPence } from '../../lib/commission';

interface Props {
  user: Profile;
}

// ── Helpers ───────────────────────────────────────────────────
function formatCurrency(n: number): string {
  return `£${n.toLocaleString('en-GB')}`;
}

function formatDate(str: string): string {
  return new Date(str).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getMonthKey(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}

// ── Stage color coding ────────────────────────────────────────
type StageGroup = 'closed' | 'payment_pending' | 'content_live' | 'other';

function stageGroup(stage: DealStage): StageGroup {
  if (stage === 'closed') return 'closed';
  if (stage === 'payment_pending') return 'payment_pending';
  if (stage === 'content_live') return 'content_live';
  return 'other';
}

const STAGE_BADGE: Record<DealStage, { bg: string; color: string; label: string }> = {
  prospecting:     { bg: 'rgba(100,116,139,0.12)', color: 'var(--text-secondary)', label: 'Prospecting'     },
  pitched:         { bg: 'rgba(100,116,139,0.12)', color: 'var(--text-secondary)', label: 'Pitched'         },
  negotiating:     { bg: 'rgba(245,165,36,0.12)',  color: 'var(--warning)', label: 'Negotiating'     },
  contracted:      { bg: 'rgba(207,247,35,0.15)',  color: 'var(--accent-text)', label: 'Contracted'      },
  brief_delivered: { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8', label: 'Brief Delivered' },
  content_live:    { bg: 'rgba(207,247,35,0.15)',  color: 'var(--accent-text)', label: 'Content Live'    },
  payment_pending: { bg: 'rgba(245,165,36,0.15)',  color: 'var(--warning)', label: 'Payment Pending' },
  closed:          { bg: 'rgba(62,207,142,0.15)',  color: 'var(--success)', label: 'Paid'            },
};

const GROUP_INDICATOR: Record<StageGroup, string> = {
  closed:          'var(--success)',
  payment_pending: 'var(--warning)',
  content_live:    'var(--accent)',
  other:           'var(--text-faint)',
};

// ── Filter tabs ───────────────────────────────────────────────
type EarningsFilter = 'all' | 'paid' | 'pending' | 'inprogress';

const FILTERS: { key: EarningsFilter; label: string }[] = [
  { key: 'all',        label: 'All'         },
  { key: 'paid',       label: 'Paid'        },
  { key: 'pending',    label: 'Pending'     },
  { key: 'inprogress', label: 'In Progress' },
];

function filterDeals(deals: Deal[], filter: EarningsFilter): Deal[] {
  if (filter === 'all')        return deals;
  if (filter === 'paid')       return deals.filter(d => d.stage === 'closed');
  if (filter === 'pending')    return deals.filter(d => d.stage === 'payment_pending');
  if (filter === 'inprogress') return deals.filter(d =>
    !['closed', 'payment_pending', 'prospecting', 'pitched'].includes(d.stage)
  );
  return deals;
}

// ── Custom Tooltip ────────────────────────────────────────────
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-hi)',
        borderRadius: 10,
        padding: '8px 14px',
      }}
    >
      <div style={{ color: 'var(--text-faint)', fontSize: 11, marginBottom: 2 }}>{label}</div>
      <div style={{ color: 'var(--accent-text)', fontWeight: 700, fontSize: 14 }}>
        {formatCurrency(payload[0].value)}
      </div>
    </div>
  );
}

// ── Brand logo circle ─────────────────────────────────────────
function BrandCircle({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      style={{
        width: 36,
        height: 36,
        borderRadius: '50%',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        fontSize: 11,
        fontWeight: 700,
        color: 'var(--text-secondary)',
        letterSpacing: '0.05em',
      }}
    >
      {initials}
    </div>
  );
}

// ── Platform dot ──────────────────────────────────────────────
function PlatformDot({ platform }: { platform: string }) {
  const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG] ?? PLATFORM_CONFIG.multi;
  return (
    <span
      style={{
        display: 'inline-block',
        width: 7,
        height: 7,
        borderRadius: '50%',
        background: cfg.color,
        flexShrink: 0,
      }}
    />
  );
}

// ── Stat card ─────────────────────────────────────────────────
interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent?: boolean;
  delay?: number;
}
function StatCard({ icon, label, value, accent, delay = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      className="card-border pressable p-4 flex flex-col gap-2"
    >
      <div
        style={{
          width: 32,
          height: 32,
          borderRadius: 9,
          background: accent ? 'var(--accent-dim)' : 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </div>
      <div>
        <div
          className="syne num text-xl font-black"
          style={{ color: accent ? 'var(--accent-text)' : 'var(--text-primary)' }}
        >
          {value}
        </div>
        <div
          className="text-[10px] uppercase tracking-wide mt-0.5"
          style={{ color: 'var(--text-faint)' }}
        >
          {label}
        </div>
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function MyEarnings({ user }: Props) {
  const [filter, setFilter] = useState<EarningsFilter>('all');
  const [forecastText, setForecastText] = useState('');
  const [forecastLoading, setForecastLoading] = useState(false);
  const [allDeals, setAllDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  // The actual payment records (022). The figures above are what the deals
  // ADD UP TO; these are what Signal has said it owes and whether it has
  // gone. "Has it been paid?" is the question this page is really opened for,
  // and until there were payout rows it could not be answered here at all.
  const [payouts, setPayouts] = useState<Payout[]>([]);

  useEffect(() => {
    let cancelled = false;
    getCreatorPayouts(user.id).then(d => {
      if (!cancelled) { setAllDeals(d); setLoading(false); }
    });
    getMyPayouts(user.id).then(p => { if (!cancelled) setPayouts(p); });
    return () => { cancelled = true; };
  }, [user.id]);

  async function handleForecast(earned: number, pending: number, pipeline: number, avg: number, closed: number, total: number) {
    setForecastLoading(true);
    setForecastText('');
    try {
      const res = await generateWithBrain(
        `Creator earnings summary: Total earned £${earned.toLocaleString()}, pending £${pending.toLocaleString()}, pipeline £${pipeline.toLocaleString()}, avg deal £${avg.toLocaleString()}, ${closed} closed deals, ${total} total deals. Niche: ${user.niche ?? 'lifestyle'}. Forecast earnings for the next 3 months and give 2 specific actions to increase deal value.`,
        user
      );
      // A forecast of somebody's money must not be a pre-written paragraph
      // wearing the same clothes as live analysis.
      setForecastText(res.offline ? `${OFFLINE_NOTE}\n\n${res.text}` : res.text);
    } catch {
      setForecastText('Unable to load forecast right now.');
    } finally {
      setForecastLoading(false);
    }
  }

  // Sort by created_at desc
  const sortedDeals = [...allDeals].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const filteredDeals = filterDeals(sortedDeals, filter);

  // Stats
  const closedDeals    = allDeals.filter(d => d.stage === 'closed');
  const pendingDeals   = allDeals.filter(d => ['payment_pending', 'content_live'].includes(d.stage));
  const pipelineDeals  = allDeals.filter(d =>
    !['closed', 'prospecting', 'pitched'].includes(d.stage)
  );

  // Payout records are the receipt of what Signal owes and has sent (022).
  // Where they exist they are the truth: a deal can still read "contracted"
  // while its payout is already owed, which showed "Pending £0" directly
  // under "£720 · Awaiting payment".
  const owedFromPayouts = payouts.filter(p => ['owed', 'scheduled', 'failed'].includes(p.status))
    .reduce((s, p) => s + (p.net_pence ?? 0) / 100, 0);
  const sentFromPayouts = payouts.filter(p => p.status === 'sent')
    .reduce((s, p) => s + (p.net_pence ?? 0) / 100, 0);
  const totalEarned  = Math.max(closedDeals.reduce((s, d) => s + d.creator_payout, 0), sentFromPayouts);
  const totalPending = Math.max(pendingDeals.reduce((s, d) => s + d.creator_payout, 0), owedFromPayouts);
  const totalPipeline = pipelineDeals.reduce((s, d) => s + d.creator_payout, 0);
  const avgDealValue  = allDeals.length
    ? Math.round(allDeals.reduce((s, d) => s + d.creator_payout, 0) / allDeals.length)
    : 0;

  // Monthly chart data
  const monthMap = new Map<string, number>();
  // Maintain insertion order by iterating sorted chronologically
  const chronological = [...allDeals].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  for (const deal of chronological) {
    const key = getMonthKey(deal.created_at);
    monthMap.set(key, (monthMap.get(key) ?? 0) + deal.creator_payout);
  }
  const chartData = Array.from(monthMap.entries()).map(([month, total]) => ({ month, total }));

  // Agency commission — use first deal's pct as representative (all demo deals are 20%)
  const commissionPct = allDeals[0]?.agency_commission_pct ?? 20;
  const creatorPct = 100 - commissionPct;

  if (loading) {
    return (
      <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180 }}>
        <h1 className="syne text-2xl font-black mb-1" style={{ color: 'var(--text-primary)' }}>
          My Earnings
        </h1>
        <div className="space-y-3 mt-6">
          {[1,2,3].map(i => <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: 'var(--bg-surface)' }} />)}
        </div>
      </div>
    );
  }

  if (allDeals.length === 0) {
    return (
      <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180 }}>
        <h1 className="syne text-2xl font-black mb-1" style={{ color: 'var(--text-primary)' }}>
          My Earnings
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-faint)' }}>
          Your deal payouts and financial overview
        </p>
        <div className="flex flex-col items-center gap-3 mt-16" style={{ color: 'var(--text-faint)' }}>
          <DollarSign size={40} strokeWidth={1.4} />
          <p className="text-sm">No earnings yet. Your deal payouts will appear here.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto space-y-6" style={{ maxWidth: 1180 }}>

      {/* Header */}
      <div>
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          My Earnings
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Your deal payouts and financial overview
        </p>
      </div>

      {payouts.length > 0 && (
        <div
          style={{
            padding: 'var(--s-4)', background: 'var(--bg-surface)',
            border: '1px solid var(--border)', borderRadius: 'var(--r-lg)',
          }}
        >
          <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 var(--s-3)' }}>
            Payments
          </h2>
          <div style={{ display: 'grid', gap: 'var(--s-2)' }}>
            {payouts.map(p => (
              <div
                key={p.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 'var(--s-3)', flexWrap: 'wrap',
                  padding: 'var(--s-3)', background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                }}
              >
                <div style={{ flex: '1 1 160px', minWidth: 0 }}>
                  <p className="num" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    {formatPence(p.net_pence, p.currency)}
                  </p>
                  <p className="num" style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                    from {formatPence(p.gross_fee_pence, p.currency)} · Signal&rsquo;s {p.commission_pct}%
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{
                    fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
                    padding: '2px 7px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)',
                    color: p.status === 'sent' ? 'var(--success)'
                      : p.status === 'failed' ? 'var(--danger)' : 'var(--warning)',
                  }}>
                    {p.status === 'sent' ? 'Paid' : p.status === 'failed' ? 'Payment failed' : 'Awaiting payment'}
                  </span>
                  {p.sent_at && (
                    <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '4px 0 0' }}>
                      {new Date(p.sent_at).toLocaleDateString('en-GB')}
                      {p.reference && ` · ${p.reference}`}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Total earned leads — it is the figure a creator actually opens this
          page for. Pending and pipeline are context; four equal cards gave
          them all the same weight. */}
      <StatStrip
        primary={{ label: 'Total earned', value: formatCurrency(totalEarned), tone: 'success' }}
        stats={[
          { label: 'Pending', value: formatCurrency(totalPending),
            tone: totalPending > 0 ? 'warning' : 'default' },
          { label: 'Pipeline', value: formatCurrency(totalPipeline) },
          { label: 'Average deal', value: formatCurrency(avgDealValue) },
        ]}
      />

      {/* Monthly bar chart */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.22 }}
        className="card-border p-5"
      >
        <div className="syne text-sm font-black mb-4" style={{ color: 'var(--text-primary)' }}>
          Monthly Earnings
        </div>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={chartData} barSize={28}>
            <XAxis
              dataKey="month"
              tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              // Whole pounds under £1k, one decimal above: "£0k, £0k, £1k" repeated ticks.
              tickFormatter={v => v >= 1000 ? `£${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : `£${Math.round(v)}`}
              allowDecimals={false}
              width={38}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
            <Bar dataKey="total" radius={[6, 6, 0, 0]}>
              {chartData.map((_, idx) => (
                <Cell key={idx} fill="var(--accent)" fillOpacity={0.75} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </motion.div>

      {/* Filter tabs — horizontal pill row, no wrap, 40px min-height */}
      <div
        className="flex items-center gap-2 overflow-x-auto"
        style={{ scrollbarWidth: 'none' }}
      >
        <Filter size={13} className="shrink-0" style={{ color: 'var(--text-faint)' }} />
        {FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className="pill shrink-0 transition-colors"
            style={{
              minHeight: 40,
              paddingLeft: 16,
              paddingRight: 16,
              borderColor: filter === f.key ? 'var(--accent)' : 'var(--border)',
              background: filter === f.key ? 'var(--accent-dim)' : 'transparent',
              color: filter === f.key ? 'var(--accent-text)' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Earnings list */}
      <section>
        <div className="space-y-3">
          <AnimatePresence mode="popLayout">
            {filteredDeals.map((deal, i) => {
              const badge = STAGE_BADGE[deal.stage];
              const group = stageGroup(deal.stage);
              const platformCfg = PLATFORM_CONFIG[deal.platform as keyof typeof PLATFORM_CONFIG] ?? PLATFORM_CONFIG.multi;

              return (
                <motion.div
                  key={deal.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.22, delay: i * 0.05 }}
                  className="ios-row pressable px-4 py-3 card-border"
                  style={{
                    borderLeft: `3px solid ${GROUP_INDICATOR[group]}`,
                    minHeight: 64,
                  }}
                >
                  {/* Brand logo circle — 36px */}
                  <BrandCircle name={deal.brand_name} />

                  {/* Brand name + deal title in middle */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span
                        className="text-sm font-semibold line-clamp-1"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {deal.brand_name}
                      </span>
                      <PlatformDot platform={deal.platform} />
                    </div>
                    <div
                      className="text-xs line-clamp-1"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {deal.title}
                    </div>
                    {deal.deadline && (
                      <div
                        className="text-[10px] mt-0.5"
                        style={{ color: 'var(--text-faint)' }}
                      >
                        {formatDate(deal.deadline)}
                      </div>
                    )}
                  </div>

                  {/* Payout + status badge on right */}
                  <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                    <div
                      className="syne text-base font-black num"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatCurrency(deal.creator_payout)}
                    </div>
                    {badge && (
                      <span
                        className="pill"
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          background: badge.bg,
                          color: badge.color,
                          padding: '2px 10px',
                        }}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {filteredDeals.length === 0 && (
            <div
              className="flex flex-col items-center gap-2 py-10"
              style={{ color: 'var(--text-faint)' }}
            >
              <DollarSign size={28} strokeWidth={1.4} />
              <p className="text-sm">No deals match this filter.</p>
            </div>
          )}
        </div>
      </section>

      {/* Agency commission note */}
      <div
        className="px-4 py-3 rounded-xl text-xs"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          color: 'var(--text-faint)',
        }}
      >
        Agency commission: {commissionPct}% — Your cut is{' '}
        <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
          {creatorPct}%
        </span>{' '}
        of deal value
      </div>

      {/* AI Earnings Forecast */}
      <div className="card-border p-4 rounded-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles size={14} style={{ color: 'var(--accent-text)' }} />
            <span className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
              Earnings Forecast
            </span>
          </div>
          <button
            onClick={() => handleForecast(totalEarned, totalPending, totalPipeline, avgDealValue, closedDeals.length, allDeals.length)}
            disabled={forecastLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-opacity disabled:opacity-50"
            style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)', border: '1px solid rgba(207,247,35,0.25)' }}
          >
            <span>✦</span> {forecastLoading ? 'Thinking…' : forecastText ? 'Refresh' : 'Forecast'}
          </button>
        </div>
        {forecastLoading && !forecastText && (
          <div className="space-y-2">
            {[1,2,3].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${90-i*10}%` }} />)}
          </div>
        )}
        {forecastText && (
          <div className="rounded-xl p-3" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>{forecastText}</p>
          </div>
        )}
        {!forecastLoading && !forecastText && (
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Get a 3-month earnings forecast based on your pipeline data.</p>
        )}
      </div>

      <div className="mobile-nav-pad" />
    </div>
  );
}
