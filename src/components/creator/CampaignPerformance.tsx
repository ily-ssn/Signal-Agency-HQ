import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BarChart2, TrendingUp, DollarSign, Award, ChevronRight,
  CheckCircle, Clock, X, Plus,
} from 'lucide-react';
import type { Profile } from '../../types';
import { PLATFORM_CONFIG } from '../../types';
import BottomSheet from '../shared/BottomSheet';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip,
} from 'recharts';

interface Props { user: Profile }

// ── Campaign data ─────────────────────────────────────────────

type PlatformKey = 'instagram' | 'tiktok' | 'youtube';

interface CampaignResult {
  id: string;
  brand: string;
  campaignName: string;
  platform: PlatformKey;
  postedDate: string;
  views: number;
  likes: number;
  comments: number;
  saves?: number;
  shares?: number;
  reach?: number;
  dealValue: number;
  status: 'submitted' | 'pending';
}

const DEMO_CAMPAIGNS: CampaignResult[] = [
  {
    id: 'camp-1',
    brand: 'GlowSkin',
    campaignName: 'GlowSkin Summer',
    platform: 'instagram',
    postedDate: '2026-04-15',
    views: 124000,
    likes: 8200,
    comments: 412,
    saves: 3100,
    shares: 891,
    reach: 98000,
    dealValue: 1000,
    status: 'submitted',
  },
  {
    id: 'camp-2',
    brand: 'FitFuel',
    campaignName: 'FitFuel Morning',
    platform: 'tiktok',
    postedDate: '2026-03-22',
    views: 287000,
    likes: 19400,
    comments: 2100,
    shares: 4300,
    reach: 241000,
    dealValue: 600,
    status: 'submitted',
  },
  {
    id: 'camp-3',
    brand: 'LuxeTravel',
    campaignName: 'LuxeTravel Teaser',
    platform: 'youtube',
    postedDate: '2026-05-01',
    views: 43000,
    likes: 2800,
    comments: 189,
    reach: 38000,
    dealValue: 2500,
    status: 'pending',
  },
];

// ── Helpers ───────────────────────────────────────────────────

function fmtNum(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(0)}k`;
  return String(n);
}

function fmtCurrency(n: number): string {
  return `£${n.toLocaleString('en-GB')}`;
}

function fmtDate(str: string): string {
  return new Date(str).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function calcER(c: CampaignResult): number {
  const reach = c.reach ?? c.views;
  if (!reach) return 0;
  return ((c.likes + c.comments) / reach) * 100;
}

function calcCPM(c: CampaignResult): number {
  const reach = c.reach ?? c.views;
  if (!reach) return 0;
  return (c.dealValue / reach) * 1000;
}

function calcCPE(c: CampaignResult): number {
  const engagements = c.likes + c.comments;
  if (!engagements) return 0;
  return c.dealValue / engagements;
}

// ── Platform badge ────────────────────────────────────────────

function PlatformBadge({ platform }: { platform: PlatformKey }) {
  const cfg = PLATFORM_CONFIG[platform];
  return (
    <span
      className="pill text-[10px] font-bold uppercase tracking-wide shrink-0"
      style={{ background: 'var(--bg-elevated)', color: cfg.color, border: '1px solid var(--border)' }}
    >
      {cfg.label}
    </span>
  );
}

// ── Summary stat card ─────────────────────────────────────────

interface StatCardProps {
  label: string;
  value: string;
  icon: React.ReactNode;
  accent?: boolean;
}

function StatCard({ label, value, icon, accent }: StatCardProps) {
  return (
    <div className="glass-card rounded-2xl p-4 flex flex-col gap-2">
      <div
        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: accent ? 'var(--accent-dim)' : 'var(--bg-elevated)' }}
      >
        <span style={{ color: accent ? 'var(--accent)' : 'var(--text-faint)' }}>{icon}</span>
      </div>
      <div>
        <div className="syne num text-xl font-black" style={{ color: 'var(--text-primary)' }}>{value}</div>
        <div className="text-[10px] mt-0.5 uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>{label}</div>
      </div>
    </div>
  );
}

// ── Custom chart tooltip ──────────────────────────────────────

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-xl px-3 py-2 text-xs font-semibold"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
    >
      <div style={{ color: 'var(--text-faint)', marginBottom: 2 }}>{label}</div>
      <div>{fmtNum(payload[0].value)} views</div>
    </div>
  );
}

// ── Metric pill ───────────────────────────────────────────────

function MetricPill({ label, value }: { label: string; value: string }) {
  return (
    <span
      className="pill text-xs font-semibold"
      style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
    >
      <span style={{ color: 'var(--text-faint)', fontSize: 10 }}>{label} </span>
      {value}
    </span>
  );
}

// ── Metric row (2-col grid item) ──────────────────────────────

function MetricItem({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div
      className="rounded-xl p-3"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
    >
      <div className="syne num text-base font-black" style={{ color: 'var(--text-primary)' }}>{value}</div>
      {sub && <div className="text-[10px]" style={{ color: 'var(--accent)' }}>{sub}</div>}
      <div className="text-[10px] mt-0.5 uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>{label}</div>
    </div>
  );
}

// ── Log form ──────────────────────────────────────────────────

interface LogFormProps { onClose: () => void }
function LogForm({ onClose }: LogFormProps) {
  const [vals, setVals] = useState({ brand: '', campaign: '', views: '', likes: '', comments: '', saves: '', shares: '', reach: '', dealValue: '' });
  const [submitted, setSubmitted] = useState(false);

  function field(key: keyof typeof vals, label: string, placeholder?: string) {
    return (
      <div>
        <label className="text-[11px] font-semibold uppercase tracking-wide mb-1.5 block" style={{ color: 'var(--text-faint)' }}>
          {label}
        </label>
        <input
          type={key === 'brand' || key === 'campaign' ? 'text' : 'number'}
          value={vals[key]}
          onChange={e => setVals(p => ({ ...p, [key]: e.target.value }))}
          placeholder={placeholder ?? label}
          className="w-full px-4 rounded-xl outline-none"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            color: 'var(--text-primary)',
            fontSize: 16,
            height: 48,
          }}
        />
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-4 px-5 py-10">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center"
          style={{ background: 'rgba(16,185,129,0.15)' }}
        >
          <CheckCircle size={30} style={{ color: 'var(--success)' }} />
        </div>
        <p className="syne text-base font-black" style={{ color: 'var(--success)' }}>Campaign logged</p>
        <p className="text-sm text-center" style={{ color: 'var(--text-secondary)' }}>
          Your results have been saved and will appear in your performance history.
        </p>
        <button
          onClick={onClose}
          className="pressable px-8 py-3 rounded-xl text-sm font-semibold"
          style={{ background: 'var(--accent)', color: '#fff' }}
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <div className="px-5 pb-8 space-y-4">
      <div className="ios-section-header">Campaign Info</div>
      {field('brand', 'Brand Name', 'e.g. GlowSkin')}
      {field('campaign', 'Campaign Name', 'e.g. Summer Reel')}
      {field('dealValue', 'Deal Value (GBP)', 'e.g. 1000')}
      <div className="ios-section-header">Post Metrics</div>
      <div className="grid grid-cols-2 gap-3">
        {field('views', 'Views')}
        {field('reach', 'Reach')}
        {field('likes', 'Likes')}
        {field('comments', 'Comments')}
        {field('saves', 'Saves')}
        {field('shares', 'Shares')}
      </div>
      <button
        onClick={() => setSubmitted(true)}
        disabled={!vals.brand.trim() || !vals.views}
        className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-40"
        style={{ background: 'var(--accent)', color: '#fff', height: 52 }}
      >
        <Plus size={15} strokeWidth={2} />
        Log Campaign
      </button>
    </div>
  );
}

// ── Campaign detail sheet content ─────────────────────────────

interface DetailProps {
  campaign: CampaignResult;
  onLog: () => void;
  onClose: () => void;
}

function CampaignDetailContent({ campaign: c, onLog }: DetailProps) {
  const er = calcER(c);
  const cpm = calcCPM(c);
  const cpe = calcCPE(c);
  const reach = c.reach ?? c.views;

  return (
    <div className="flex flex-col">
      <div className="px-5 pb-6 space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3 pt-2">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center syne font-black text-lg shrink-0"
            style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
          >
            {c.brand.charAt(0)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="syne text-lg font-black" style={{ color: 'var(--text-primary)' }}>{c.brand}</div>
            <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>{c.campaignName}</div>
          </div>
          <PlatformBadge platform={c.platform} />
        </div>

        <div className="text-xs" style={{ color: 'var(--text-faint)' }}>
          Posted {fmtDate(c.postedDate)}
        </div>

        {/* Full metrics grid */}
        <div>
          <div className="ios-section-header">Post Metrics</div>
          <div className="grid grid-cols-2 gap-2.5">
            <MetricItem label="Views" value={fmtNum(c.views)} />
            <MetricItem label="Reach" value={fmtNum(reach)} />
            <MetricItem label="Likes" value={fmtNum(c.likes)} />
            <MetricItem label="Comments" value={fmtNum(c.comments)} />
            {c.saves != null && <MetricItem label="Saves" value={fmtNum(c.saves)} />}
            {c.shares != null && <MetricItem label="Shares" value={fmtNum(c.shares)} />}
            <MetricItem
              label="Eng. Rate"
              value={`${er.toFixed(2)}%`}
              sub={er >= 3 ? 'Above avg' : 'Below avg'}
            />
          </div>
        </div>

        {/* ROI section */}
        <div>
          <div className="ios-section-header">ROI Breakdown</div>
          <div className="glass-card rounded-2xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Deal value paid</span>
              <span className="syne num font-black text-sm" style={{ color: 'var(--text-primary)' }}>
                {fmtCurrency(c.dealValue)}
              </span>
            </div>
            <div
              className="w-full"
              style={{ height: 1, background: 'var(--border)' }}
            />
            <div className="flex justify-between items-center">
              <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>CPM (cost per 1k reach)</span>
              <span className="syne num font-black text-sm" style={{ color: 'var(--text-primary)' }}>
                {fmtCurrency(Math.round(cpm))}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>CPE (cost per engagement)</span>
              <span className="syne num font-black text-sm" style={{ color: 'var(--text-primary)' }}>
                {fmtCurrency(parseFloat(cpe.toFixed(2)))}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky bottom */}
      <div
        className="px-5 pt-3 pb-6"
        style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-base)' }}
      >
        <button
          onClick={onLog}
          className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
          style={{ background: 'var(--accent)', color: '#fff', height: 52 }}
        >
          <Plus size={15} strokeWidth={2} />
          Log New Campaign
        </button>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────

export default function CampaignPerformance({ user: _user }: Props) {
  const [detailCampaign, setDetailCampaign] = useState<CampaignResult | null>(null);
  const [logOpen, setLogOpen] = useState(false);

  // Summary stats
  const submitted = DEMO_CAMPAIGNS.filter(c => c.status === 'submitted');
  const totalReach = submitted.reduce((s, c) => s + (c.reach ?? c.views), 0);
  const avgER = submitted.length
    ? submitted.reduce((s, c) => s + calcER(c), 0) / submitted.length
    : 0;
  const totalEarned = DEMO_CAMPAIGNS.reduce((s, c) => s + c.dealValue, 0);

  const chartData = DEMO_CAMPAIGNS.map(c => ({
    name: c.brand,
    views: c.views,
  }));

  return (
    <div className="page-pad max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div>
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          Campaign Results
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Your post-campaign performance
        </p>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="Total Reach"
          value={fmtNum(totalReach)}
          icon={<TrendingUp size={16} strokeWidth={2} />}
          accent
        />
        <StatCard
          label="Avg Eng. Rate"
          value={`${avgER.toFixed(1)}%`}
          icon={<BarChart2 size={16} strokeWidth={2} />}
        />
        <StatCard
          label="Total Earned"
          value={fmtCurrency(totalEarned)}
          icon={<DollarSign size={16} strokeWidth={2} />}
          accent
        />
        <StatCard
          label="Campaigns"
          value={String(DEMO_CAMPAIGNS.length)}
          icon={<Award size={16} strokeWidth={2} />}
        />
      </div>

      {/* Engagement bar chart */}
      <div
        className="glass-card rounded-2xl p-4"
        style={{ border: '1px solid var(--border)' }}
      >
        <div className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: 'var(--text-faint)' }}>
          Views by Campaign
        </div>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={chartData} barCategoryGap="30%">
            <XAxis
              dataKey="name"
              tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={fmtNum}
              tick={{ fill: 'var(--text-faint)', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(99,102,241,0.06)' }} />
            <Bar dataKey="views" fill="var(--accent)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Campaign list */}
      <div className="space-y-3">
        <div className="ios-section-header">All Campaigns</div>
        {DEMO_CAMPAIGNS.map((c, i) => {
          const er = calcER(c);
          const isSubmitted = c.status === 'submitted';

          return (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: i * 0.07 }}
            >
              <button
                onClick={() => setDetailCampaign(c)}
                className="pressable card-border w-full text-left rounded-2xl p-4 space-y-3"
                style={{ background: 'var(--bg-surface)' }}
              >
                {/* Top row */}
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center syne font-black text-base shrink-0"
                    style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
                  >
                    {c.brand.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="syne text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {c.brand}
                      </span>
                      <PlatformBadge platform={c.platform} />
                    </div>
                    <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                      {c.campaignName}
                    </div>
                  </div>
                  <ChevronRight size={16} strokeWidth={2} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                </div>

                {/* Metric pills */}
                <div className="flex flex-wrap gap-1.5">
                  <MetricPill label="Views" value={fmtNum(c.views)} />
                  <MetricPill label="Likes" value={fmtNum(c.likes)} />
                  <MetricPill label="ER" value={`${er.toFixed(1)}%`} />
                  {c.reach && <MetricPill label="Reach" value={fmtNum(c.reach)} />}
                </div>

                {/* Status + date */}
                <div className="flex items-center justify-between">
                  <span
                    className="pill text-[11px] font-bold"
                    style={{
                      background: isSubmitted ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
                      color: isSubmitted ? 'var(--success)' : 'var(--warning)',
                      border: `1px solid ${isSubmitted ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`,
                    }}
                  >
                    {isSubmitted ? (
                      <span className="flex items-center gap-1">
                        <CheckCircle size={10} strokeWidth={2.5} />
                        Submitted
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <Clock size={10} strokeWidth={2.5} />
                        Pending Submission
                      </span>
                    )}
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                    {fmtDate(c.postedDate)}
                  </span>
                </div>
              </button>
            </motion.div>
          );
        })}
      </div>

      <div className="mobile-nav-pad" />

      {/* Campaign detail BottomSheet */}
      <BottomSheet
        open={!!detailCampaign}
        onClose={() => setDetailCampaign(null)}
        title={detailCampaign?.campaignName ?? 'Campaign Details'}
        snapPoints="full"
      >
        {detailCampaign && (
          <CampaignDetailContent
            campaign={detailCampaign}
            onLog={() => { setDetailCampaign(null); setLogOpen(true); }}
            onClose={() => setDetailCampaign(null)}
          />
        )}
      </BottomSheet>

      {/* Log new campaign BottomSheet */}
      <BottomSheet
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title="Log New Campaign"
        snapPoints="full"
      >
        <LogForm onClose={() => setLogOpen(false)} />
      </BottomSheet>
    </div>
  );
}
