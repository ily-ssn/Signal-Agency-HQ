import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase, Download, Upload, X, CheckCircle, Paperclip,
  ThumbsUp, ThumbsDown, Link, FileText, ChevronRight,
  AlertCircle,
} from 'lucide-react';
import type { Profile, Deal, DealStage } from '../../types';
import { PLATFORM_CONFIG } from '../../types';
import { DEMO_DEALS } from '../../data/demoSeed';
import BottomSheet from '../shared/BottomSheet';

interface MyDealsProps {
  user: Profile;
}

// ── Helpers ───────────────────────────────────────────────────
function formatCurrency(n: number): string {
  return `£${n.toLocaleString('en-GB')}`;
}

function daysUntil(dateStr: string): number {
  const deadline = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  deadline.setHours(0, 0, 0, 0);
  return Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
}

function formatDate(str: string): string {
  return new Date(str).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function useIsMobile(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
}

// ── Stage config ──────────────────────────────────────────────
const STAGE_CFG: Partial<Record<DealStage, { bg: string; color: string; label: string; border: string }>> = {
  contracted:      { bg: 'rgba(99,102,241,0.15)',  color: '#818cf8', label: 'Contracted',      border: '#6366f1' },
  brief_delivered: { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8', label: 'Brief Delivered', border: '#0ea5e9' },
  content_live:    { bg: 'rgba(16,185,129,0.15)',  color: '#34d399', label: 'Content Live',    border: '#10b981' },
  payment_pending: { bg: 'rgba(245,158,11,0.15)',  color: '#fbbf24', label: 'Payment Pending', border: '#f59e0b' },
  closed:          { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Closed',          border: '#475569' },
  prospecting:     { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Prospecting',     border: '#475569' },
  pitched:         { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Pitched',         border: '#475569' },
  negotiating:     { bg: 'rgba(245,158,11,0.12)',  color: '#fbbf24', label: 'Negotiating',     border: '#f59e0b' },
};

const FILTER_TABS = [
  { key: 'active',  label: 'In Progress' },
  { key: 'pending', label: 'Pending' },
  { key: 'history', label: 'History' },
] as const;
type FilterKey = typeof FILTER_TABS[number]['key'];

const ACTIVE_STAGES: DealStage[]  = ['contracted', 'brief_delivered', 'content_live', 'payment_pending'];
const PAST_STAGES: DealStage[]    = ['closed'];
const PENDING_STAGES: DealStage[] = ['prospecting', 'pitched'];
const PROOF_STAGES: DealStage[]   = ['brief_delivered', 'content_live'];

// ── Platform dot ──────────────────────────────────────────────
function PlatformDot({ platform }: { platform: string }) {
  const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG] ?? PLATFORM_CONFIG.multi;
  return (
    <span
      className="w-2 h-2 rounded-full shrink-0"
      style={{ background: cfg.color, display: 'inline-block' }}
    />
  );
}

// ── Brand initial circle ──────────────────────────────────────
function BrandCircle({ name, size = 40 }: { name: string; size?: number }) {
  const initial = name.charAt(0).toUpperCase();
  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0 syne font-black"
      style={{
        width: size,
        height: size,
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        color: 'var(--text-primary)',
        fontSize: size * 0.36,
      }}
    >
      {initial}
    </div>
  );
}

// ── Stage progress bar ────────────────────────────────────────
const STAGE_ORDER: DealStage[] = ['prospecting', 'pitched', 'negotiating', 'contracted', 'brief_delivered', 'content_live', 'payment_pending', 'closed'];
function StageProgressBar({ stage }: { stage: DealStage }) {
  const idx = STAGE_ORDER.indexOf(stage);
  const pct = Math.round(((idx + 1) / STAGE_ORDER.length) * 100);
  const cfg = STAGE_CFG[stage];
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-semibold" style={{ color: cfg?.color ?? 'var(--text-secondary)' }}>
          {cfg?.label ?? stage}
        </span>
        <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{pct}%</span>
      </div>
      <div className="w-full rounded-full" style={{ height: 4, background: 'var(--bg-elevated)' }}>
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: cfg?.color ?? 'var(--accent)', transition: 'width 0.6s ease' }}
        />
      </div>
    </div>
  );
}

// ── Deal detail sheet content ─────────────────────────────────
interface DealDetailProps {
  deal: Deal;
  stage: DealStage;
  proofSubmitted: boolean;
  onSubmitProof: (id: string) => void;
  onOpenProof: () => void;
  onClose: () => void;
}
function DealDetailContent({ deal, stage, proofSubmitted, onOpenProof, onClose }: DealDetailProps) {
  const cfg    = STAGE_CFG[stage];
  const days   = deal.deadline ? daysUntil(deal.deadline) : null;
  const pctCut = Math.round((deal.creator_payout / deal.deal_value) * 100);
  const isOverdue = days !== null && days < 0;

  return (
    <div className="flex flex-col" style={{ minHeight: 0 }}>
      {/* Scrollable content */}
      <div className="px-5 pb-4 space-y-5 flex-1">
        {/* Brand + title */}
        <div className="flex items-center gap-3 pt-2">
          <BrandCircle name={deal.brand_name} size={48} />
          <div className="flex-1 min-w-0">
            <div className="syne text-lg font-black truncate" style={{ color: 'var(--text-primary)' }}>
              {deal.brand_name}
            </div>
            <div className="text-sm mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
              {deal.title}
            </div>
          </div>
          {cfg && (
            <span
              className="pill shrink-0"
              style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}20` }}
            >
              {cfg.label}
            </span>
          )}
        </div>

        {/* Stage progress */}
        <div className="glass-card rounded-xl p-4">
          <StageProgressBar stage={stage} />
        </div>

        {/* Payout + deadline */}
        <div className="grid grid-cols-2 gap-3">
          <div className="glass-card rounded-xl p-4">
            <div className="syne num text-2xl font-black" style={{ color: 'var(--accent)' }}>
              {formatCurrency(deal.creator_payout)}
            </div>
            <div className="text-[10px] mt-0.5 uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
              Your payout · {pctCut}% cut
            </div>
          </div>
          {deal.deadline && days !== null && (
            <div className="glass-card rounded-xl p-4">
              <div
                className="syne num text-2xl font-black"
                style={{ color: isOverdue ? 'var(--danger)' : days <= 3 ? 'var(--warning)' : 'var(--text-primary)' }}
              >
                {isOverdue ? 'Overdue' : `${days}d`}
              </div>
              <div className="text-[10px] mt-0.5 uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
                Due {formatDate(deal.deadline)}
              </div>
            </div>
          )}
        </div>

        {/* Deliverables / content requirements */}
        <div>
          <div className="ios-section-header">Content Requirements</div>
          <div className="glass-card rounded-xl p-4">
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {deal.deliverables}
            </p>
          </div>
        </div>

        {/* Platform */}
        <div className="flex items-center gap-2">
          <PlatformDot platform={deal.platform} />
          <span className="text-sm font-medium capitalize" style={{ color: 'var(--text-secondary)' }}>
            {deal.platform}
          </span>
        </div>

        {/* Submit Content/Proof section */}
        {PROOF_STAGES.includes(stage) && !proofSubmitted && (
          <div>
            <div className="ios-section-header">Submit Content / Proof</div>
            <div
              className="rounded-xl flex flex-col items-center justify-center gap-2 py-6"
              style={{
                border: '1.5px dashed var(--border)',
                background: 'var(--bg-surface)',
              }}
            >
              <Upload size={22} style={{ color: 'var(--text-faint)' }} />
              <span className="text-xs font-medium" style={{ color: 'var(--text-faint)' }}>
                Tap "Submit Proof" below to add your post URL
              </span>
              <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                Supported: post links, screenshots, video links
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Sticky action buttons at bottom of sheet */}
      <div
        className="px-5 pt-3 space-y-2.5"
        style={{
          borderTop: '1px solid var(--border)',
          paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
          background: 'var(--bg-base)',
        }}
      >
        {deal.brief_url && (
          <button
            className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
              height: 52,
            }}
          >
            <Download size={15} strokeWidth={2} />
            Download Brief
          </button>
        )}
        {PROOF_STAGES.includes(stage) && !proofSubmitted && (
          <button
            onClick={() => { onClose(); onOpenProof(); }}
            className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: '#fff', height: 52 }}
          >
            <FileText size={15} strokeWidth={2} />
            Submit Proof of Post
          </button>
        )}
        {proofSubmitted && (
          <div
            className="w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--success)', height: 52 }}
          >
            <CheckCircle size={15} strokeWidth={2} />
            Proof Submitted
          </div>
        )}
      </div>
    </div>
  );
}

// ── Proof submission sheet content ────────────────────────────
interface ProofSheetProps {
  deal: Deal;
  onSubmit: (id: string) => void;
  onClose: () => void;
}
function ProofSheetContent({ deal, onSubmit, onClose }: ProofSheetProps) {
  const [url, setUrl]         = useState('');
  const [notes, setNotes]     = useState('');
  const [submitted, setSubmitted] = useState(false);

  function handleProofSubmit() {
    if (!url.trim()) return;
    setSubmitted(true);
    setTimeout(() => {
      onSubmit(deal.id);
      onClose();
    }, 1400);
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-4 px-5 pb-10 pt-4">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center"
          style={{ background: 'rgba(16,185,129,0.15)' }}
        >
          <CheckCircle size={32} style={{ color: 'var(--success)' }} />
        </div>
        <p className="text-base font-semibold" style={{ color: 'var(--success)' }}>Proof submitted!</p>
        <p className="text-sm text-center" style={{ color: 'var(--text-secondary)' }}>
          Your manager will review and advance this deal.
        </p>
      </div>
    );
  }

  return (
    <div className="px-5 pb-8 space-y-4">
      <div className="text-xs font-semibold pt-2" style={{ color: 'var(--text-secondary)' }}>
        Submitting for <span style={{ color: 'var(--text-primary)' }}>{deal.brand_name}</span>
      </div>

      {/* URL input */}
      <div className="relative">
        <Link
          size={15}
          style={{
            position: 'absolute', left: 14, top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-faint)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="url"
          value={url}
          onChange={e => setUrl(e.target.value)}
          placeholder="Post URL (required)"
          className="w-full pl-10 pr-4 rounded-xl outline-none"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            color: 'var(--text-primary)',
            fontSize: 16, /* prevent iOS zoom */
            height: 52,
          }}
        />
      </div>

      {/* Notes */}
      <textarea
        value={notes}
        onChange={e => setNotes(e.target.value)}
        rows={3}
        placeholder="Optional notes for your manager..."
        className="w-full p-4 rounded-xl resize-none outline-none"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          color: 'var(--text-primary)',
          fontSize: 16, /* prevent iOS zoom */
          minHeight: 80,
        }}
      />

      {/* Submit */}
      <button
        onClick={handleProofSubmit}
        disabled={!url.trim()}
        className="pressable w-full flex items-center justify-center gap-2 py-4 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-40"
        style={{ background: 'var(--accent)', color: '#fff' }}
      >
        <Upload size={15} strokeWidth={2} />
        Submit Proof
      </button>
    </div>
  );
}

// ── Decline reason panel ──────────────────────────────────────
interface DeclinePanelProps {
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}
function DeclinePanel({ onConfirm, onCancel }: DeclinePanelProps) {
  const [reason, setReason] = useState('');
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2 }}
      style={{ overflow: 'hidden' }}
    >
      <div
        className="mx-4 mb-3 p-4 rounded-xl"
        style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)' }}
      >
        <div className="text-xs font-semibold mb-2" style={{ color: 'var(--danger)' }}>
          Reason for declining (optional)
        </div>
        <textarea
          value={reason}
          onChange={e => setReason(e.target.value)}
          rows={3}
          placeholder="e.g. not a good fit, rates too low..."
          className="w-full p-3 rounded-lg resize-none outline-none mb-3"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            color: 'var(--text-primary)',
            fontSize: 16, /* prevent iOS zoom */
            minHeight: 80,
          }}
        />
        <div className="flex flex-col gap-2">
          <button
            onClick={() => onConfirm(reason)}
            className="pressable w-full flex items-center justify-center rounded-xl text-sm font-semibold"
            style={{
              background: 'rgba(239,68,68,0.15)',
              color: 'var(--danger)',
              border: '1px solid rgba(239,68,68,0.3)',
              height: 52,
            }}
          >
            Decline Deal
          </button>
          <button
            onClick={onCancel}
            className="pressable w-full flex items-center justify-center rounded-xl text-sm font-medium"
            style={{
              color: 'var(--text-faint)',
              border: '1px solid var(--border)',
              height: 52,
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function MyDeals({ user }: MyDealsProps) {
  const allMyDeals = DEMO_DEALS.filter(d => d.creator_ids.includes('creator-maya'));
  const [dealStages, setDealStages] = useState<Record<string, DealStage>>(
    () => Object.fromEntries(allMyDeals.map(d => [d.id, d.stage]))
  );
  const isMobile = useIsMobile();

  // Active filter tab
  const [activeFilter, setActiveFilter] = useState<FilterKey>('active');

  // Pending approval flow
  const [declinedIds, setDeclinedIds]   = useState<Set<string>>(new Set());
  const [decliningId, setDecliningId]   = useState<string | null>(null);

  // Deal detail sheet (mobile)
  const [detailDeal, setDetailDeal]     = useState<Deal | null>(null);

  // Proof sheet state
  const [proofDeal, setProofDeal]       = useState<Deal | null>(null);
  const [proofSubmittedIds, setProofSubmittedIds] = useState<Set<string>>(new Set());

  const activeDeals  = allMyDeals.filter(d => ACTIVE_STAGES.includes(dealStages[d.id] ?? d.stage));
  const pastDeals    = allMyDeals.filter(d => PAST_STAGES.includes(dealStages[d.id] ?? d.stage));
  const pendingDeals = allMyDeals.filter(d => {
    const stage = dealStages[d.id] ?? d.stage;
    return PENDING_STAGES.includes(stage) && !declinedIds.has(d.id);
  });

  // Earnings
  const thisMonthEarnings = activeDeals
    .filter(d => ['content_live', 'contracted'].includes(dealStages[d.id] ?? d.stage))
    .reduce((s, d) => s + d.creator_payout, 0);

  function handleSubmitDeal(id: string) {
    setDealStages(prev => ({ ...prev, [id]: 'payment_pending' }));
  }

  function handleAcceptDeal(id: string) {
    setDealStages(prev => ({ ...prev, [id]: 'negotiating' }));
  }

  function handleDeclineConfirm(id: string, _reason: string) {
    setDecliningId(null);
    setDeclinedIds(prev => new Set([...prev, id]));
  }

  function handleProofSubmitted(id: string) {
    setProofSubmittedIds(prev => new Set([...prev, id]));
    setProofDeal(null);
    setDealStages(prev => ({ ...prev, [id]: 'payment_pending' }));
  }

  function handleDealTap(deal: Deal) {
    if (isMobile) {
      setDetailDeal(deal);
    }
  }

  // Computed list by active filter tab
  const visibleDeals =
    activeFilter === 'active'  ? activeDeals :
    activeFilter === 'pending' ? pendingDeals :
    pastDeals;

  return (
    <div className="page-pad max-w-2xl mx-auto space-y-5">

      {/* Header */}
      <div>
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>My Deals</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>Your campaigns and brand partnerships</p>
      </div>

      {/* Earnings summary */}
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { label: 'This Month', value: formatCurrency(thisMonthEarnings) },
          { label: 'This Year',  value: formatCurrency(8480)              },
          { label: 'All Time',   value: formatCurrency(6720)              },
        ].map(e => (
          <div key={e.label} className="glass-card rounded-2xl p-4">
            <div className="syne num text-lg font-black" style={{ color: 'var(--accent)' }}>{e.value}</div>
            <div className="text-[10px] mt-0.5 uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>{e.label}</div>
          </div>
        ))}
      </div>

      {/* Pending alert banner */}
      <AnimatePresence>
        {pendingDeals.length > 0 && (
          <motion.button
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            onClick={() => setActiveFilter('pending')}
            className="pressable w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left"
            style={{
              background: 'rgba(245,158,11,0.1)',
              border: '1px solid rgba(245,158,11,0.3)',
            }}
          >
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              style={{ background: 'rgba(245,158,11,0.2)' }}
            >
              <AlertCircle size={15} strokeWidth={2} style={{ color: 'var(--warning)' }} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-bold" style={{ color: 'var(--warning)' }}>
                {pendingDeals.length} deal{pendingDeals.length > 1 ? 's' : ''} need{pendingDeals.length === 1 ? 's' : ''} your response
              </span>
            </div>
            <ChevronRight size={15} strokeWidth={2} style={{ color: 'var(--warning)' }} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Filter tabs — horizontal scroll pills */}
      <div
        className="flex gap-2"
        style={{ overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
      >
        {FILTER_TABS.map(tab => {
          const isActive = activeFilter === tab.key;
          const count =
            tab.key === 'active'  ? activeDeals.length :
            tab.key === 'pending' ? pendingDeals.length :
            pastDeals.length;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key)}
              className="pill whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all"
              style={{
                background: isActive ? 'var(--accent)' : 'var(--bg-elevated)',
                color: isActive ? '#fff' : 'var(--text-faint)',
                border: isActive ? '1px solid transparent' : '1px solid var(--border)',
                fontWeight: isActive ? 700 : 500,
              }}
            >
              {tab.label}
              {count > 0 && (
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                  style={{
                    background: isActive ? 'rgba(255,255,255,0.2)' : 'var(--bg-surface)',
                    color: isActive ? '#fff' : 'var(--text-faint)',
                  }}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Pending approval deals ───────────────────────────── */}
      <AnimatePresence mode="wait">
        {activeFilter === 'pending' && (
          <motion.div
            key="pending"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="space-y-3"
          >
            {pendingDeals.length === 0 ? (
              <div className="glass-card rounded-2xl p-8 flex flex-col items-center gap-2 text-center">
                <CheckCircle size={28} style={{ color: 'var(--text-faint)' }} />
                <p className="text-sm font-medium" style={{ color: 'var(--text-faint)' }}>No pending deals</p>
              </div>
            ) : (
              pendingDeals.map((deal, i) => {
                const stage = dealStages[deal.id] ?? deal.stage;
                const stageCfg = STAGE_CFG[stage];
                const isDeclinePanelOpen = decliningId === deal.id;

                return (
                  <motion.div
                    key={deal.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.22, delay: i * 0.06 }}
                    className="rounded-2xl overflow-hidden"
                    style={{
                      border: '1px solid rgba(245,158,11,0.3)',
                      background: 'rgba(245,158,11,0.04)',
                    }}
                  >
                    {/* Highlight bar */}
                    <div
                      className="px-5 py-1.5 text-[10px] font-bold"
                      style={{ background: 'rgba(245,158,11,0.12)', color: 'var(--warning)' }}
                    >
                      Awaiting your response
                    </div>

                    <div className="p-5">
                      {/* Brand row */}
                      <div className="flex items-center gap-3 mb-4">
                        <BrandCircle name={deal.brand_name} size={44} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <PlatformDot platform={deal.platform} />
                            <span className="syne text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {deal.brand_name}
                            </span>
                          </div>
                          <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                            {deal.title}
                          </p>
                          <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-faint)' }}>
                            {deal.deliverables}
                          </p>
                        </div>
                        {stageCfg && (
                          <span
                            className="pill shrink-0"
                            style={{ background: stageCfg.bg, color: stageCfg.color, border: `1px solid ${stageCfg.border}30` }}
                          >
                            {stageCfg.label}
                          </span>
                        )}
                      </div>

                      <div className="syne num text-2xl font-black mb-4" style={{ color: 'var(--warning)' }}>
                        {formatCurrency(deal.creator_payout)}
                      </div>

                      {/* Accept / Decline — full-width, 52px touch targets */}
                      <div className="flex flex-col gap-2">
                        <button
                          onClick={() => handleAcceptDeal(deal.id)}
                          className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
                          style={{
                            background: 'rgba(16,185,129,0.15)',
                            color: 'var(--success)',
                            border: '1px solid rgba(16,185,129,0.3)',
                            height: 52,
                          }}
                        >
                          <ThumbsUp size={14} strokeWidth={2} />
                          Accept Deal
                        </button>
                        <button
                          onClick={() => setDecliningId(isDeclinePanelOpen ? null : deal.id)}
                          className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
                          style={{
                            background: 'rgba(239,68,68,0.1)',
                            color: 'var(--danger)',
                            border: '1px solid rgba(239,68,68,0.25)',
                            height: 52,
                          }}
                        >
                          <ThumbsDown size={14} strokeWidth={2} />
                          Decline
                        </button>
                      </div>
                    </div>

                    <AnimatePresence>
                      {isDeclinePanelOpen && (
                        <DeclinePanel
                          onConfirm={(reason) => handleDeclineConfirm(deal.id, reason)}
                          onCancel={() => setDecliningId(null)}
                        />
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })
            )}
          </motion.div>
        )}

        {/* ── Active deals ─────────────────────────────────────── */}
        {activeFilter === 'active' && (
          <motion.div
            key="active"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="space-y-3"
          >
            {activeDeals.length === 0 && (
              <div className="glass-card rounded-2xl p-8 flex flex-col items-center gap-2 text-center">
                <Briefcase size={28} style={{ color: 'var(--text-faint)' }} />
                <p className="text-sm font-medium" style={{ color: 'var(--text-faint)' }}>No active deals yet</p>
              </div>
            )}
            {activeDeals.map((deal, i) => {
              const stage    = dealStages[deal.id] ?? deal.stage;
              const stageCfg = STAGE_CFG[stage];
              const days     = deal.deadline ? daysUntil(deal.deadline) : null;
              const pctCut   = Math.round((deal.creator_payout / deal.deal_value) * 100);

              return (
                <motion.div
                  key={deal.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.07 }}
                >
                  {/* Card — tappable on mobile to open detail sheet */}
                  <div
                    className="pressable glass-card rounded-2xl overflow-hidden"
                    style={{ borderLeft: `3px solid ${stageCfg?.border ?? 'var(--border)'}` }}
                    onClick={() => handleDealTap(deal)}
                    role={isMobile ? 'button' : undefined}
                    tabIndex={isMobile ? 0 : undefined}
                  >
                    {stage === 'content_live' && (
                      <div className="px-5 py-1.5 text-xs font-semibold" style={{ background: 'rgba(16,185,129,0.1)', color: 'var(--success)' }}>
                        Content Live
                      </div>
                    )}
                    <div className="p-4" style={{ minHeight: 80 }}>
                      {/* Top row: brand name + status badge */}
                      <div className="flex items-center gap-3">
                        <BrandCircle name={deal.brand_name} size={40} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <PlatformDot platform={deal.platform} />
                            <span className="syne text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {deal.brand_name}
                            </span>
                          </div>
                          {/* Title in bold */}
                          <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {deal.title}
                          </p>
                        </div>
                        {stageCfg && (
                          <span
                            className="pill shrink-0"
                            style={{ background: stageCfg.bg, color: stageCfg.color, border: `1px solid ${stageCfg.border}30` }}
                          >
                            {stageCfg.label}
                          </span>
                        )}
                      </div>

                      {/* Bottom row: value + deadline (smaller text) */}
                      <div className="flex items-center justify-between mt-2.5 gap-2">
                        <div className="flex items-center gap-3">
                          <div>
                            <span className="syne num text-base font-black" style={{ color: 'var(--accent)' }}>
                              {formatCurrency(deal.creator_payout)}
                            </span>
                            <span className="text-[10px] ml-1" style={{ color: 'var(--text-faint)' }}>
                              {pctCut}%
                            </span>
                          </div>
                          {deal.deadline && days !== null && (
                            <div
                              className="text-xs font-semibold"
                              style={{ color: days < 0 ? 'var(--danger)' : days <= 3 ? 'var(--warning)' : 'var(--text-faint)' }}
                            >
                              {days < 0 ? 'Overdue' : `${days}d left`}
                            </div>
                          )}
                        </div>
                        {!isMobile && (
                          <div className="flex items-center gap-2 flex-wrap" onClick={e => e.stopPropagation()}>
                            {deal.brief_url && (
                              <button
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                              >
                                <Download size={12} strokeWidth={2} />
                                Brief
                              </button>
                            )}
                            {PROOF_STAGES.includes(stage) && !proofSubmittedIds.has(deal.id) && (
                              <button
                                onClick={() => setProofDeal(deal)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                                style={{ background: 'var(--accent)', color: '#fff' }}
                              >
                                <FileText size={12} strokeWidth={2} />
                                Submit Proof
                              </button>
                            )}
                            {proofSubmittedIds.has(deal.id) && (
                              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold" style={{ color: 'var(--success)' }}>
                                <CheckCircle size={12} strokeWidth={2} />
                                Submitted
                              </div>
                            )}
                          </div>
                        )}

                        {isMobile && (
                          <ChevronRight size={16} strokeWidth={2} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}

        {/* ── History ──────────────────────────────────────────── */}
        {activeFilter === 'history' && (
          <motion.div
            key="history"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="space-y-2"
          >
            {pastDeals.length === 0 && (
              <div className="glass-card rounded-2xl p-8 flex flex-col items-center gap-2 text-center">
                <Briefcase size={28} style={{ color: 'var(--text-faint)' }} />
                <p className="text-sm font-medium" style={{ color: 'var(--text-faint)' }}>No completed deals yet</p>
              </div>
            )}
            {pastDeals.map((deal, i) => (
              <motion.div
                key={deal.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: i * 0.05 }}
                className="pressable glass-card rounded-2xl px-4 py-4 flex items-center gap-3"
                style={{ minHeight: 72, borderLeft: '3px solid var(--text-faint)' }}
              >
                <BrandCircle name={deal.brand_name} size={40} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <PlatformDot platform={deal.platform} />
                    <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {deal.brand_name}
                    </span>
                  </div>
                  <div className="text-xs truncate" style={{ color: 'var(--text-faint)' }}>{deal.deliverables}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="syne num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {formatCurrency(deal.creator_payout)}
                    </div>
                    {deal.deadline && (
                      <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{formatDate(deal.deadline)}</div>
                    )}
                  </div>
                  <span
                    className="text-[10px] font-bold px-2 py-1 rounded-full"
                    style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--success)' }}
                  >
                    Paid
                  </span>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mobile-nav-pad" />

      {/* ── Deal detail BottomSheet (mobile) ─────────────────── */}
      <BottomSheet
        open={!!detailDeal}
        onClose={() => setDetailDeal(null)}
        title={detailDeal?.title ?? 'Deal Details'}
        snapPoints="full"
      >
        {detailDeal && (
          <DealDetailContent
            deal={detailDeal}
            stage={dealStages[detailDeal.id] ?? detailDeal.stage}
            proofSubmitted={proofSubmittedIds.has(detailDeal.id)}
            onSubmitProof={handleProofSubmitted}
            onOpenProof={() => { setDetailDeal(null); setProofDeal(detailDeal); }}
            onClose={() => setDetailDeal(null)}
          />
        )}
      </BottomSheet>

      {/* ── Proof submission BottomSheet ──────────────────────── */}
      <BottomSheet
        open={!!proofDeal}
        onClose={() => setProofDeal(null)}
        title="Submit Proof of Post"
        snapPoints="full"
      >
        {proofDeal && (
          <ProofSheetContent
            deal={proofDeal}
            onSubmit={handleProofSubmitted}
            onClose={() => setProofDeal(null)}
          />
        )}
      </BottomSheet>
    </div>
  );
}
