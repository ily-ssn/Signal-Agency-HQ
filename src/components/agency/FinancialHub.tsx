import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  TrendingUp, TrendingDown, DollarSign, Clock, AlertCircle,
  ChevronDown, ArrowUpRight,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { Profile } from '../../types';
import { DEMO_FINANCIALS, DEMO_DEALS } from '../../data/demoSeed';

interface Props {
  user: Profile;
}

type DateRange = 'month' | 'quarter' | 'ytd';

// Build monthly revenue chart from real DEMO_DEALS data
function buildMonthlyRevenue() {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const buckets: Record<string, number> = {};
  // Go back 6 months
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets[`${d.getFullYear()}-${d.getMonth()}`] = 0;
  }
  for (const deal of DEMO_DEALS) {
    const d = new Date(deal.created_at);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (key in buckets) {
      buckets[key] += deal.deal_value;
    }
  }
  return Object.entries(buckets).map(([key, revenue], i, arr) => {
    const [year, month] = key.split('-').map(Number);
    const isLast = i === arr.length - 1;
    return { month: MONTHS[month], revenue, projected: isLast };
  });
}

// Outstanding deals = unpaid/partial payment status
const OUTSTANDING = DEMO_DEALS
  .filter(d => d.payment_status === 'pending' || d.payment_status === 'partial')
  .map(d => ({
    brand: d.brand_name,
    creator: d.creator_names[0] ?? '—',
    amount: d.creator_payout,
    due: d.deadline,
    status: d.payment_status as string,
  }))
  .slice(0, 5);

function fmt(n: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(n);
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const DATE_RANGE_LABELS: Record<DateRange, string> = {
  month: 'This Month',
  quarter: 'Last 3 Months',
  ytd: 'Year to Date',
};

function KPICard({
  label, value, sub, subUp, icon: Icon, accent, delay,
}: {
  label: string;
  value: string;
  sub?: string;
  subUp?: boolean;
  icon: React.ElementType;
  accent: string;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="card-border p-5"
    >
      <div className="flex items-start justify-between mb-3">
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em]"
          style={{ color: 'var(--text-secondary)' }}
        >
          {label}
        </div>
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ background: `${accent}18` }}
        >
          <Icon size={15} style={{ color: accent }} />
        </div>
      </div>
      <div className="num text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
        {value}
      </div>
      {sub && (
        <div className="flex items-center gap-1 mt-1.5">
          {subUp !== undefined && (
            subUp
              ? <TrendingUp size={11} style={{ color: 'var(--success)' }} />
              : <TrendingDown size={11} style={{ color: 'var(--danger)' }} />
          )}
          <span className="text-xs font-semibold" style={{ color: subUp ? 'var(--success)' : 'var(--text-faint)' }}>
            {sub}
          </span>
        </div>
      )}
    </motion.div>
  );
}

// Dark recharts tooltip
function CustomTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: { value: number; payload: { projected?: boolean } }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="px-3 py-2 rounded-xl text-xs shadow-xl"
      style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-hi)',
        color: 'var(--text-primary)',
      }}
    >
      <div className="font-bold mb-0.5">{label}</div>
      <div className="flex items-center gap-1.5">
        <div className="w-2 h-2 rounded-full" style={{ background: payload[0]?.payload.projected ? 'rgba(207,247,35,0.5)' : 'var(--accent)' }} />
        <span style={{ color: 'var(--text-secondary)' }}>
          {payload[0]?.payload.projected ? 'Projected: ' : 'Revenue: '}
        </span>
        <span className="font-bold">
          {fmt(payload[0]?.value ?? 0)}
        </span>
      </div>
    </div>
  );
}

export default function FinancialHub({ user }: Props) {
  const [dateRange, setDateRange] = useState<DateRange>('month');
  const [rangeOpen, setRangeOpen] = useState(false);

  const fin = DEMO_FINANCIALS;
  const MONTHLY_DATA = buildMonthlyRevenue();
  const changeVsLast = Math.round(
    ((fin.revenue_this_month - fin.revenue_last_month) / fin.revenue_last_month) * 100,
  );

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
            Financial Hub
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Revenue, commissions and outstanding payments
          </p>
        </div>

        {/* Date range selector */}
        <div className="relative">
          <button
            onClick={() => setRangeOpen(o => !o)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
            }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--border-hi)')}
            onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}
          >
            {DATE_RANGE_LABELS[dateRange]}
            <ChevronDown size={14} style={{ color: 'var(--text-faint)' }} />
          </button>

          {rangeOpen && (
            <div
              className="absolute right-0 top-11 w-44 rounded-xl overflow-hidden z-20"
              style={{
                background: 'rgba(14,14,22,0.99)',
                border: '1px solid var(--border-hi)',
              }}
            >
              {(Object.entries(DATE_RANGE_LABELS) as [DateRange, string][]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => { setDateRange(key); setRangeOpen(false); }}
                  className="w-full text-left px-4 py-2.5 text-sm transition-colors"
                  style={{
                    color: dateRange === key ? 'var(--accent)' : 'var(--text-secondary)',
                    background: dateRange === key ? 'var(--accent-dim)' : 'transparent',
                  }}
                  onMouseEnter={e => { if (dateRange !== key) e.currentTarget.style.background = 'var(--bg-elevated)'; }}
                  onMouseLeave={e => { if (dateRange !== key) e.currentTarget.style.background = 'transparent'; }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPICard
          label="Revenue This Month"
          value={fmt(fin.revenue_this_month)}
          sub={`+${changeVsLast}% vs last month`}
          subUp
          icon={TrendingUp}
          accent="var(--accent)"
          delay={0}
        />
        <KPICard
          label="Commission Earned"
          value={fmt(fin.commission_earned)}
          sub="20% agency split"
          icon={DollarSign}
          accent="var(--success)"
          delay={0.06}
        />
        <KPICard
          label="Outstanding"
          value={fmt(fin.outstanding_payments)}
          sub="3 invoices pending"
          icon={Clock}
          accent="var(--warning)"
          delay={0.12}
        />
        <KPICard
          label="Pipeline"
          value={fmt(fin.pipeline_value)}
          sub="Active opportunities"
          icon={ArrowUpRight}
          accent="var(--accent)"
          delay={0.18}
        />
      </div>

      {/* Revenue chart */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.24 }}
        className="card-border p-5 mb-6"
      >
        <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-4" style={{ color: 'var(--text-secondary)' }}>
          Revenue — 6 Month Trend
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={MONTHLY_DATA} barSize={24}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.04)" />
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
              tickFormatter={v => `£${(v / 1000).toFixed(0)}k`}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
            <Bar
              dataKey="revenue"
              radius={[6, 6, 0, 0]}
              fill="var(--accent)"
              fillOpacity={0.9}
            />
          </BarChart>
        </ResponsiveContainer>
        <div className="flex items-center gap-2 mt-2">
          <div className="w-2 h-2 rounded-full" style={{ background: 'var(--accent)' }} />
          <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
            Actual revenue — Jun is projected
          </span>
        </div>
      </motion.div>

      {/* Commission table + outstanding in 2-col on lg */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Commission breakdown */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="card-border overflow-hidden"
        >
          <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
            <div className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
              Commission Breakdown
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="table-auto w-full text-sm">
              <thead>
                <tr style={{ background: 'var(--bg-elevated)' }}>
                  {['Creator', 'Total Earned', 'YTD', 'Split', 'Status'].map(h => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-[0.15em] whitespace-nowrap"
                      style={{ color: 'var(--text-faint)' }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fin.creator_payouts.map((p, i) => (
                  <tr
                    key={p.creator_id}
                    style={{
                      borderTop: i > 0 ? '1px solid var(--border)' : 'none',
                    }}
                  >
                    <td className="px-4 py-3 font-medium whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                      {p.creator_name}
                    </td>
                    <td className="px-4 py-3 num whitespace-nowrap" style={{ color: 'var(--accent-text)' }}>
                      {fmt(p.total_earned)}
                    </td>
                    <td className="px-4 py-3 num whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {fmt(p.ytd)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
                      >
                        {p.commission_split}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full"
                        style={{ background: 'rgba(62,207,142,0.1)', color: 'var(--success)' }}
                      >
                        Active
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* Outstanding payments */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.36 }}
          className="card-border overflow-hidden"
        >
          <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <div className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                Outstanding Payments
              </div>
              <div
                className="num text-xs font-bold"
                style={{ color: 'var(--warning)' }}
              >
                {fmt(OUTSTANDING.reduce((s, o) => s + o.amount, 0))} total
              </div>
            </div>
          </div>

          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {OUTSTANDING.map((item, i) => (
              <div
                key={i}
                className="px-5 py-4 flex items-center gap-3"
                style={{ borderColor: 'var(--border)' }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: 'rgba(245,165,36,0.1)' }}
                >
                  <AlertCircle size={14} style={{ color: 'var(--warning)' }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {item.brand}
                  </div>
                  <div className="text-xs truncate" style={{ color: 'var(--text-faint)' }}>
                    {item.creator} · Due {fmtDate(item.due)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {fmt(item.amount)}
                  </span>
                  <button
                    className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide transition-colors"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                    onMouseEnter={e => {
                      e.currentTarget.style.background = 'rgba(207,247,35,0.12)';
                      e.currentTarget.style.color = 'var(--accent)';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.background = 'var(--bg-elevated)';
                      e.currentTarget.style.color = 'var(--text-secondary)';
                    }}
                  >
                    Chase
                  </button>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
