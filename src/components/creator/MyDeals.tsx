import React, { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase, Download, Upload, X, CheckCircle, Paperclip,
  ThumbsUp, ThumbsDown, Link, FileText, ChevronRight, ChevronDown,
  AlertCircle, TrendingUp, DollarSign, Clock, ArrowUpDown,
} from 'lucide-react';
import type { Profile, Deal, DealStage } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import { Page, PageHeader, PageSkeleton, EmptyState, Button, StatStrip, CenteredState } from '../shared/ui';
import { PLATFORM_CONFIG } from '../../types';
import { getDeals, submitContent, getCreatorBriefs } from '../../lib/db';
import PlatformLogo from '../shared/PlatformLogo';
import BottomSheet from '../shared/BottomSheet';
import { supabase, isSupabaseConfigured } from '../../lib/supabaseClient';
import { generateWithBrain } from '../../lib/brain';

interface MyDealsProps {
  user: Profile;
  onNavigate?: (page: CreatorPage, id?: string | null) => void;
  /**
   * The campaign addressed by the URL, or null for the list.
   *
   * A campaign is a real page at /dashboard/campaigns/<id>, so it can be
   * linked to, refreshed, and left with the browser's own Back button.
   */
  openId?: string | null;
}

// ── Helpers ───────────────────────────────────────────────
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
const STAGE_CFG: Partial<Record<DealStage, { bg: string; color: string; label: string; border: string; progress: number }>> = {
  contracted:      { bg: 'rgba(207,247,35,0.15)',  color: 'var(--accent-text)', label: 'Contracted',      border: 'var(--accent)', progress: 50 },
  brief_delivered: { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8', label: 'Brief Delivered', border: '#0ea5e9', progress: 65 },
  content_live:    { bg: 'rgba(62,207,142,0.15)',  color: 'var(--success)', label: 'Content Live',    border: 'var(--success)', progress: 80 },
  payment_pending: { bg: 'rgba(245,165,36,0.15)',  color: 'var(--warning)', label: 'Payment Pending', border: 'var(--warning)', progress: 90 },
  closed:          { bg: 'rgba(100,116,139,0.12)', color: 'var(--text-secondary)', label: 'Completed',       border: 'var(--text-faint)', progress: 100 },
  prospecting:     { bg: 'rgba(100,116,139,0.12)', color: 'var(--text-secondary)', label: 'Outreach',        border: 'var(--text-faint)', progress: 20 },
  pitched:         { bg: 'rgba(100,116,139,0.12)', color: 'var(--text-secondary)', label: 'Pitched',         border: 'var(--text-faint)', progress: 30 },
  negotiating:     { bg: 'rgba(245,165,36,0.12)',  color: 'var(--warning)', label: 'Negotiation',     border: 'var(--warning)', progress: 40 },
};

// ── Filter tabs ───────────────────────────────────────────────
const NEW_FILTER_TABS = [
  { key: 'all',         label: 'All' },
  { key: 'active',      label: 'Active' },
  { key: 'negotiation', label: 'Negotiation' },
  { key: 'completed',   label: 'Completed' },
] as const;
type NewFilterKey = typeof NEW_FILTER_TABS[number]['key'];

// ── Legacy filter (for pending) ───────────────────────────────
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

// ── Sort options ──────────────────────────────────────────────
type SortKey = 'amount-desc' | 'deadline-asc';

// ── Brand initial circle ──────────────────────────────────────
/**
 * The brand's mark, falling back to its initial.
 *
 * `deals.brand_logo` was already in the data and this ignored it, so a list
 * of campaigns was a column of identical grey circles with one letter in
 * each — you had to read every row to find the one you wanted. A logo is
 * recognised at a glance; that is the entire job of this component.
 */
function BrandCircle({ name, logo, size = 40 }: { name: string; logo?: string | null; size?: number }) {
  const initial = name.charAt(0).toUpperCase();
  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0 syne font-black overflow-hidden"
      style={{
        width: size,
        height: size,
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        color: 'var(--text-primary)',
        fontSize: size * 0.36,
      }}
    >
      {logo
        ? <img src={logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : initial}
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

// ── Inline compact progress bar ───────────────────────────────
function CompactProgress({ stage }: { stage: DealStage }) {
  const cfg = STAGE_CFG[stage];
  const pct = cfg?.progress ?? 20;
  return (
    <div className="w-full rounded-full" style={{ height: 3, background: 'var(--bg-elevated)' }}>
      <div
        className="h-full rounded-full"
        style={{ width: `${pct}%`, background: cfg?.color ?? 'var(--accent)', transition: 'width 0.6s ease' }}
      />
    </div>
  );
}

// ── Deadline chip ─────────────────────────────────────────────
function DeadlineChip({ deadline }: { deadline: string }) {
  const days = daysUntil(deadline);
  const isOverdue = days < 0;
  const isUrgent = days >= 0 && days <= 5;
  const color = isOverdue ? 'var(--danger)' : isUrgent ? 'var(--warning)' : 'var(--text-faint)';
  const bg = isOverdue ? 'rgba(240,68,56,0.12)' : isUrgent ? 'rgba(245,165,36,0.12)' : 'var(--bg-elevated)';
  return (
    <span
      className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
      style={{ background: bg, color, border: `1px solid ${isOverdue ? 'rgba(240,68,56,0.25)' : isUrgent ? 'rgba(245,165,36,0.25)' : 'var(--border)'}` }}
    >
      {isOverdue ? 'Overdue' : `${days}d`}
    </span>
  );
}

// ── Expandable deal card (desktop-first rich card) ─────────────
interface RichDealCardProps {
  deal: Deal;
  stage: DealStage;
  proofSubmitted: boolean;
  onSubmitProof: () => void;
  onTap: () => void;
  isMobile: boolean;
  index: number;
}
function RichDealCard({ deal, stage, proofSubmitted, onSubmitProof, onTap, isMobile, index }: RichDealCardProps) {
  const [expanded, setExpanded] = useState(false);
  const cfg = STAGE_CFG[stage];

  const deliverables = typeof deal.deliverables === 'string'
    ? deal.deliverables.split(',').map(s => s.trim()).filter(Boolean)
    : [];

  const briefExcerpt = (deal.notes ?? deal.deliverables ?? '').slice(0, 150);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.07 }}
      className="glass-card rounded-2xl overflow-hidden pressable"
      style={{ borderLeft: `3px solid ${cfg?.border ?? 'var(--border)'}` }}
      onClick={isMobile ? onTap : undefined}
    >
      {stage === 'content_live' && (
        <div className="px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ background: 'rgba(62,207,142,0.1)', color: 'var(--success)' }}>
          Live
        </div>
      )}

      <div className={isMobile ? 'p-3' : 'p-4'}>
        {/* Top row: avatar + info + status */}
        <div className="flex items-center gap-2.5">
          <BrandCircle name={deal.brand_name} logo={deal.brand_logo} size={isMobile ? 36 : 42} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <PlatformLogo platform={deal.platform} size={12} />
              <span className="syne text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {deal.brand_name}
              </span>
            </div>
            <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>{deal.title}</p>
          </div>
          {cfg && (
            <span
              className="pill shrink-0 text-[10px]"
              style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}30` }}
            >
              {cfg.label}
            </span>
          )}
        </div>

        {/* Bottom row: payout + deadline + chevron */}
        <div className="flex items-center justify-between mt-2 gap-2">
          <span className={`syne num font-black ${isMobile ? 'text-base' : 'text-lg'}`} style={{ color: 'var(--accent-text)' }}>
            {formatCurrency(deal.creator_payout)}
          </span>
          <div className="flex items-center gap-2">
            {deal.deadline && <DeadlineChip deadline={deal.deadline} />}
            {!isMobile && (
              <button
                onClick={e => { e.stopPropagation(); setExpanded(v => !v); }}
                className="flex items-center justify-center rounded-lg transition-colors"
                style={{
                  width: 28, height: 28,
                  background: expanded ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  color: expanded ? 'var(--accent-text)' : 'var(--text-faint)',
                }}
              >
                <ChevronDown size={14} strokeWidth={2} style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
              </button>
            )}
            {isMobile && <ChevronRight size={14} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />}
          </div>
        </div>

        {/* Progress bar */}
        <div className={isMobile ? 'mt-2' : 'mt-3'}>
          <CompactProgress stage={stage} />
        </div>
      </div>

      {/* Expandable panel — desktop only */}
      {!isMobile && (
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              style={{ overflow: 'hidden' }}
            >
              <div
                className="px-4 pb-4 pt-2 space-y-3"
                style={{ borderTop: '1px solid var(--border)' }}
              >
                {/* Brief excerpt */}
                {briefExcerpt && (
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {briefExcerpt}{briefExcerpt.length >= 150 ? '…' : ''}
                  </p>
                )}

                {/* Deliverables pills */}
                {deliverables.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {deliverables.map((d, i) => (
                      <span
                        key={i}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-2 flex-wrap" onClick={e => e.stopPropagation()}>
                  {deal.brief_url && (
                    <button
                      onClick={() => window.open(deal.brief_url!, '_blank')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                    >
                      <Download size={12} strokeWidth={2} />
                      View Brief
                    </button>
                  )}
                  {PROOF_STAGES.includes(stage) && !proofSubmitted && (
                    <button
                      onClick={onSubmitProof}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                      style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                    >
                      <FileText size={12} strokeWidth={2} />
                      Submit Proof
                    </button>
                  )}
                  {proofSubmitted && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold" style={{ color: 'var(--success)' }}>
                      <CheckCircle size={12} strokeWidth={2} />
                      Submitted
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </motion.div>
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
    <div className="flex flex-col" style={{ height: '100%', minHeight: 0 }}>
      <div className="px-5 pb-4 space-y-5 flex-1" style={{ overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}>
        <div className="flex items-center gap-3 pt-2">
          <BrandCircle name={deal.brand_name} logo={deal.brand_logo} size={48} />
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

        <div className="glass-card rounded-xl p-4">
          <StageProgressBar stage={stage} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="glass-card rounded-xl p-4">
            <div className="syne num text-2xl font-black" style={{ color: 'var(--accent-text)' }}>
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

        <div>
          <div className="ios-section-header">Content Requirements</div>
          <div className="glass-card rounded-xl p-4">
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {deal.deliverables}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PlatformLogo platform={deal.platform} size={16} />
          <span className="text-sm font-medium capitalize" style={{ color: 'var(--text-secondary)' }}>
            {deal.platform}
          </span>
        </div>

        {PROOF_STAGES.includes(stage) && !proofSubmitted && (
          <div>
            <div className="ios-section-header">Submit Content / Proof</div>
            <div
              className="rounded-xl flex flex-col items-center justify-center gap-2 py-6"
              style={{ border: '1.5px dashed var(--border)', background: 'var(--bg-surface)' }}
            >
              <Upload size={22} style={{ color: 'var(--text-faint)' }} />
              <span className="text-xs font-medium" style={{ color: 'var(--text-faint)' }}>
                Tap "Submit Proof" below to add your post URL
              </span>
            </div>
          </div>
        )}
      </div>

      <div
        className="px-5 pt-3 space-y-2.5"
        style={{
          borderTop: '1px solid var(--border)',
          paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
          background: 'var(--bg-base)',
          flexShrink: 0,
        }}
      >
        {deal.brief_url && (
          <button
            onClick={() => window.open(deal.brief_url!, '_blank')}
            className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)', height: 52 }}
          >
            <Download size={15} strokeWidth={2} />
            Download Brief
          </button>
        )}
        {PROOF_STAGES.includes(stage) && !proofSubmitted && (
          <button
            onClick={() => { onClose(); onOpenProof(); }}
            className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--on-accent)', height: 52 }}
          >
            <FileText size={15} strokeWidth={2} />
            Submit Proof of Post
          </button>
        )}
        {proofSubmitted && (
          <div
            className="w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{ background: 'rgba(62,207,142,0.12)', color: 'var(--success)', height: 52 }}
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
  creatorId: string;
  onSubmit: (id: string) => void;
  onClose: () => void;
}

/**
 * Submit work for review.
 *
 * This used to be a 1.4 second setTimeout followed by "Proof submitted!" —
 * nothing was written, and no reviewer ever saw it. It writes a real row to
 * content_approvals now, attached to the brief for this campaign where one
 * exists, and it reports a failure instead of celebrating.
 */
function ProofSheetContent({ deal, creatorId, onSubmit, onClose }: ProofSheetProps) {
  const [url, setUrl]         = useState('');
  const [notes, setNotes]     = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState('');

  async function handleProofSubmit() {
    if (!url.trim() || busy) return;
    setBusy(true);
    setError('');

    // Attach the brief for this campaign when there is one. Without it the
    // reviewer sees a link with no idea what it was meant to satisfy.
    const briefs = await getCreatorBriefs(creatorId).catch(() => []);
    const brief = briefs.find(b => b.deal_id === deal.id) ?? null;

    const res = await submitContent(creatorId, brief?.id ?? null, url, notes);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? "That didn't submit."); return; }

    setSubmitted(true);
    setTimeout(() => { onSubmit(deal.id); onClose(); }, 1400);
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-4 px-5 pb-10 pt-4">
        <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: 'rgba(62,207,142,0.15)' }}>
          <CheckCircle size={32} style={{ color: 'var(--success)' }} />
        </div>
        <p className="text-base font-semibold" style={{ color: 'var(--success)' }}>Proof submitted!</p>
        <p className="text-sm text-center" style={{ color: 'var(--text-secondary)' }}>
          Signal will review it and let you know.
        </p>
      </div>
    );
  }

  return (
    <div className="px-5 pb-8 space-y-4">
      <div className="text-xs font-semibold pt-2" style={{ color: 'var(--text-secondary)' }}>
        Submitting for <span style={{ color: 'var(--text-primary)' }}>{deal.brand_name}</span>
      </div>
      <div className="relative">
        <Link
          size={15}
          style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)', pointerEvents: 'none' }}
        />
        <input
          type="url"
          value={url}
          onChange={e => setUrl(e.target.value)}
          placeholder="Post URL (required)"
          className="w-full pl-10 pr-4 rounded-xl outline-none"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-primary)', fontSize: 16, height: 52 }}
        />
      </div>
      <textarea
        value={notes}
        onChange={e => setNotes(e.target.value)}
        rows={3}
        placeholder="Optional notes for your manager..."
        className="w-full p-4 rounded-xl resize-none outline-none"
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-primary)', fontSize: 16, minHeight: 80 }}
      />
      {error && (
        <p role="alert" className="text-sm" style={{ color: 'var(--danger)', lineHeight: 1.5 }}>
          {error}
        </p>
      )}
      <button
        onClick={() => void handleProofSubmit()}
        disabled={!url.trim() || busy}
        className="pressable w-full flex items-center justify-center gap-2 py-4 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-40"
        style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
      >
        <Upload size={15} strokeWidth={2} />
        {busy ? 'Submitting…' : 'Submit for review'}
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
        style={{ background: 'rgba(240,68,56,0.06)', border: '1px solid rgba(240,68,56,0.2)' }}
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
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-primary)', fontSize: 16, minHeight: 80 }}
        />
        <div className="flex flex-col gap-2">
          <button
            onClick={() => onConfirm(reason)}
            className="pressable w-full flex items-center justify-center rounded-xl text-sm font-semibold"
            style={{ background: 'rgba(240,68,56,0.15)', color: 'var(--danger)', border: '1px solid rgba(240,68,56,0.3)', height: 52 }}
          >
            Decline Deal
          </button>
          <button
            onClick={onCancel}
            className="pressable w-full flex items-center justify-center rounded-xl text-sm font-medium"
            style={{ color: 'var(--text-faint)', border: '1px solid var(--border)', height: 52 }}
          >
            Cancel
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function MyDeals({ user, onNavigate, openId = null }: MyDealsProps) {
  const [allMyDeals, setAllMyDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [dealStages, setDealStages] = useState<Record<string, DealStage>>({});
  const isMobile = useIsMobile();

  useEffect(() => {
    let cancelled = false;
    getDeals({ creatorId: user.id }).then(data => {
      if (!cancelled) {
        setAllMyDeals(data);
        setDealStages(Object.fromEntries(data.map(d => [d.id, d.stage])));
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [user.id]);

  // New filter tabs
  const [newFilter, setNewFilter] = useState<NewFilterKey>('all');

  // Legacy active filter tab (for pending sheet)
  const [activeFilter, setActiveFilter] = useState<FilterKey>('active');

  // Sort state
  const [sortKey, setSortKey] = useState<SortKey>('amount-desc');

  // Pending approval flow
  const [declinedIds, setDeclinedIds]   = useState<Set<string>>(new Set());
  const [decliningId, setDecliningId]   = useState<string | null>(null);


  // Proof sheet state
  const [proofDeal, setProofDeal]       = useState<Deal | null>(null);
  const [proofSubmittedIds, setProofSubmittedIds] = useState<Set<string>>(new Set());

  // Realtime deal update toast
  const [realtimeToast, setRealtimeToast] = useState<string | null>(null);

  // AI Contract Review
  const [aiReviewDealId, setAiReviewDealId] = useState<string | null>(null);
  const [aiReviewResults, setAiReviewResults] = useState<Record<string, string>>({});
  const [aiReviewLoading, setAiReviewLoading] = useState<Record<string, boolean>>({});

  async function handleAIReview(deal: Deal, e: React.MouseEvent) {
    e.stopPropagation();
    if (aiReviewDealId === deal.id) { setAiReviewDealId(null); return; }
    setAiReviewDealId(deal.id);
    if (aiReviewResults[deal.id]) return;
    setAiReviewLoading(prev => ({ ...prev, [deal.id]: true }));
    const prompt = `Review this influencer brand deal:\nBrand: ${deal.brand_name}\nDeliverables: ${deal.deliverables}\nPayment status: ${deal.payment_status ?? deal.stage}\nDeadline: ${deal.deadline ?? 'Not specified'}\nNotes: ${deal.notes ?? 'None'}\n\nIdentify any red flags, risky terms, or concerns. System: You are a UK influencer contract expert. Analyse this deal and identify any red flags, risky terms, or concerns. Be concise — bullet points. Flag: payment terms, exclusivity, usage rights, unrealistic deadlines, missing kill fee clauses. Keep under 150 words.`;
    try {
      const result = await generateWithBrain(prompt, user);
      setAiReviewResults(prev => ({ ...prev, [deal.id]: result.text }));
    } catch {
      setAiReviewResults(prev => ({ ...prev, [deal.id]: 'Unable to analyse this deal right now.' }));
    } finally {
      setAiReviewLoading(prev => ({ ...prev, [deal.id]: false }));
    }
  }

  function showRealtimeToast(msg: string) {
    setRealtimeToast(msg);
    setTimeout(() => setRealtimeToast(null), 4000);
  }

  useEffect(() => {
    if (!isSupabaseConfigured) return; // demo mode — no realtime
    const channel = supabase
      .channel('deals-realtime')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'deals',
          filter: `creator_ids=cs.{${user.id}}`,
        },
        (payload) => {
          const updated = payload.new as Deal;
          setDealStages(prev => ({ ...prev, [updated.id]: updated.stage }));
          showRealtimeToast(`Deal updated: ${updated.brand_name} is now ${updated.stage.replace('_', ' ')}`);
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.id]);

  const activeDeals  = allMyDeals.filter(d => ACTIVE_STAGES.includes(dealStages[d.id] ?? d.stage));
  const pastDeals    = allMyDeals.filter(d => PAST_STAGES.includes(dealStages[d.id] ?? d.stage));
  const pendingDeals = allMyDeals.filter(d => {
    const stage = dealStages[d.id] ?? d.stage;
    return PENDING_STAGES.includes(stage) && !declinedIds.has(d.id);
  });
  const negotiationDeals = allMyDeals.filter(d => (dealStages[d.id] ?? d.stage) === 'negotiating');

  // Summary stats
  const totalDealValue = allMyDeals.reduce((s, d) => s + d.creator_payout, 0);
  const avgDealValue = allMyDeals.length > 0 ? Math.round(totalDealValue / allMyDeals.length) : 0;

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
    if (isMobile) openDeal(deal.id);
  }

  // Deals filtered by new tab
  const newFilteredDeals = (() => {
    let list: Deal[];
    switch (newFilter) {
      case 'active':      list = activeDeals; break;
      case 'negotiation': list = negotiationDeals; break;
      case 'completed':   list = pastDeals; break;
      default:            list = allMyDeals.filter(d => !declinedIds.has(d.id)); break;
    }
    // Sort
    return [...list].sort((a, b) => {
      if (sortKey === 'amount-desc') return b.creator_payout - a.creator_payout;
      if (sortKey === 'deadline-asc') {
        const da = a.deadline ? new Date(a.deadline).getTime() : Infinity;
        const db = b.deadline ? new Date(b.deadline).getTime() : Infinity;
        return da - db;
      }
      return 0;
    });
  })();

  // Both the desktop detail pane and the mobile sheet read this one value.
  const selectedDealId = openId;
  const selectedDeal = openId ? allMyDeals.find(d => d.id === openId) ?? null : null;
  const openDeal  = useCallback((id: string | null) => onNavigate?.('deals', id), [onNavigate]);

  // Loading and empty are DIFFERENT states. This used to guard only the
  // empty case, so during the fetch it fell through to the main render with
  // an empty array and told the creator "No deals here" — a statement about
  // their own data that was not true yet.
  if (loading) {
    return (
      <Page>
        <PageHeader title="Campaigns" subtitle="Your campaigns and brand partnerships" />
        <PageSkeleton rows={3} />
      </Page>
    );
  }

  if (allMyDeals.length === 0) {
    return (
      <Page>
        <PageHeader title="Campaigns" subtitle="Your campaigns and brand partnerships" />
        <CenteredState>
          <EmptyState
            icon={Briefcase}
            title="No campaigns yet"
            body="When Signal matches you with a brand, the campaign and its brief appear here."
            action={onNavigate && (
              <Button onClick={() => onNavigate('opportunities')}>
                Browse opportunities
                <ArrowUpDown size={14} strokeWidth={2.5} style={{ transform: 'rotate(45deg)' }} />
              </Button>
            )}
          />
        </CenteredState>
      </Page>
    );
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto space-y-5" style={{ maxWidth: 1180 }}>

      {/* Titled to match the navigation. The sidebar said Campaigns and the
          page said "My Deals", which reads as having clicked the wrong thing. */}
      <PageHeader title="Campaigns" subtitle="Your campaigns and brand partnerships" />

      {/* Active campaigns leads: it is the number that answers "what am I
          working on". The other three are context, not four equal claims. */}
      <StatStrip
        primary={{ label: 'Active campaigns', value: activeDeals.length }}
        stats={[
          { label: 'Pending review', value: pendingDeals.length,
            tone: pendingDeals.length > 0 ? 'warning' : 'default' },
          { label: 'Total value', value: formatCurrency(totalDealValue), tone: 'success' },
          { label: 'Average', value: formatCurrency(avgDealValue) },
        ]}
      />

      {/* Pending alert banner */}
      <AnimatePresence>
        {pendingDeals.length > 0 && (
          <motion.button
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            onClick={() => setNewFilter('all')}
            className="pressable w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left"
            style={{ background: 'rgba(245,165,36,0.1)', border: '1px solid rgba(245,165,36,0.3)' }}
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(245,165,36,0.2)' }}>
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

      {/* Filter tabs + Sort */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div
          className="flex gap-2"
          style={{ overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
        >
          {NEW_FILTER_TABS.map(tab => {
            const isActive = newFilter === tab.key;
            const count =
              tab.key === 'active'      ? activeDeals.length :
              tab.key === 'negotiation' ? negotiationDeals.length :
              tab.key === 'completed'   ? pastDeals.length :
              allMyDeals.filter(d => !declinedIds.has(d.id)).length;
            return (
              <button
                key={tab.key}
                onClick={() => setNewFilter(tab.key)}
                className="pill whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
                style={{
                  background: isActive ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: isActive ? 'var(--on-accent)' : 'var(--text-faint)',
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

        {/* Sort dropdown */}
        <div className="relative shrink-0">
          <select
            value={sortKey}
            onChange={e => setSortKey(e.target.value as SortKey)}
            className="appearance-none text-xs font-semibold pl-7 pr-3 py-1.5 rounded-xl outline-none"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            <option value="amount-desc">Amount: High→Low</option>
            <option value="deadline-asc">Deadline: Soonest</option>
          </select>
          <ArrowUpDown size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)', pointerEvents: 'none' }} />
        </div>
      </div>

      {/* Desktop split panel */}
      <div className="hidden md:flex gap-0 rounded-2xl overflow-hidden" style={{ border: '1px solid var(--border)', minHeight: 480 }}>
        {/* Left: deal list */}
        <div className="w-72 shrink-0 flex flex-col" style={{ borderRight: '1px solid var(--border)', background: 'var(--bg-surface)' }}>
          <div className="p-3 flex-1 overflow-y-auto space-y-0.5">
            {newFilteredDeals.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12">
                <Briefcase size={24} style={{ color: 'var(--text-faint)' }} />
                <p className="text-xs" style={{ color: 'var(--text-faint)' }}>No deals here</p>
              </div>
            ) : newFilteredDeals.map((deal, i) => {
              const stage = dealStages[deal.id] ?? deal.stage;
              const cfg = STAGE_CFG[stage];
              const isSelected = selectedDealId === deal.id;
              return (
                <motion.button
                  key={deal.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04 }}
                  onClick={() => openDeal(isSelected ? null : deal.id)}
                  className="w-full text-left px-3 py-3 rounded-xl transition-colors"
                  style={{
                    background: isSelected ? 'var(--accent-dim)' : 'transparent',
                    borderLeft: `3px solid ${isSelected ? 'var(--accent)' : (cfg?.border ?? 'transparent')}`,
                  }}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <BrandCircle name={deal.brand_name} logo={deal.brand_logo} size={28} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{deal.brand_name}</div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--text-faint)' }}>{deal.title}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pl-9">
                    {cfg && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: cfg.bg, color: cfg.color }}>{cfg.label}</span>}
                    <span className="syne num text-xs font-black ml-auto" style={{ color: 'var(--accent-text)' }}>{formatCurrency(deal.creator_payout)}</span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
        {/* Right: deal detail */}
        <div className="flex-1 overflow-y-auto">
          {selectedDeal ? (
            <DealDetailContent
              deal={selectedDeal}
              stage={dealStages[selectedDeal.id] ?? selectedDeal.stage}
              proofSubmitted={proofSubmittedIds.has(selectedDeal.id)}
              onSubmitProof={(id) => handleSubmitDeal(id)}
              onOpenProof={() => setProofDeal(selectedDeal)}
              onClose={() => openDeal(null)}
            />
          ) : (
            <div className="flex flex-col items-center justify-center h-full gap-3" style={{ color: 'var(--text-faint)' }}>
              <Briefcase size={32} strokeWidth={1.5} />
              <p className="text-sm">Select a deal to view details</p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile deal cards */}
      <AnimatePresence mode="wait">
        <motion.div
          key={newFilter}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22 }}
          className="md:hidden"
        >
          {newFilteredDeals.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 flex flex-col items-center gap-2 text-center">
              <Briefcase size={28} style={{ color: 'var(--text-faint)' }} />
              <p className="text-sm font-medium" style={{ color: 'var(--text-faint)' }}>No deals in this category</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {newFilteredDeals.map((deal, i) => {
                const stage = dealStages[deal.id] ?? deal.stage;
                const isPending = PENDING_STAGES.includes(stage);

                if (isPending) {
                  // Render pending approval card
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
                      style={{ border: '1px solid rgba(245,165,36,0.3)', background: 'rgba(245,165,36,0.04)' }}
                    >
                      <div className="px-5 py-1.5 text-[10px] font-bold" style={{ background: 'rgba(245,165,36,0.12)', color: 'var(--warning)' }}>
                        Awaiting your response
                      </div>
                      <div className="p-5">
                        <div className="flex items-center gap-3 mb-4">
                          <BrandCircle name={deal.brand_name} logo={deal.brand_logo} size={44} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-0.5">
                              <PlatformLogo platform={deal.platform} size={14} />
                              <span className="syne text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                                {deal.brand_name}
                              </span>
                            </div>
                            <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>{deal.title}</p>
                          </div>
                          {stageCfg && (
                            <span className="pill shrink-0" style={{ background: stageCfg.bg, color: stageCfg.color, border: `1px solid ${stageCfg.border}30` }}>
                              {stageCfg.label}
                            </span>
                          )}
                        </div>
                        <div className="syne num text-2xl font-black mb-4" style={{ color: 'var(--warning)' }}>
                          {formatCurrency(deal.creator_payout)}
                        </div>
                        <div className="flex flex-col gap-2">
                          <button
                            onClick={() => handleAcceptDeal(deal.id)}
                            className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
                            style={{ background: 'rgba(62,207,142,0.15)', color: 'var(--success)', border: '1px solid rgba(62,207,142,0.3)', height: 52 }}
                          >
                            <ThumbsUp size={14} strokeWidth={2} />
                            Accept Deal
                          </button>
                          <button
                            onClick={() => setDecliningId(isDeclinePanelOpen ? null : deal.id)}
                            className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
                            style={{ background: 'rgba(240,68,56,0.1)', color: 'var(--danger)', border: '1px solid rgba(240,68,56,0.25)', height: 52 }}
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
                }

                if (PAST_STAGES.includes(stage)) {
                  // History card
                  return (
                    <motion.div
                      key={deal.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.05 }}
                      className="pressable glass-card rounded-2xl px-4 py-4 flex items-center gap-3"
                      style={{ minHeight: 72, borderLeft: '3px solid var(--text-faint)' }}
                    >
                      <BrandCircle name={deal.brand_name} logo={deal.brand_logo} size={40} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <PlatformLogo platform={deal.platform} size={14} />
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
                        <span className="text-[10px] font-bold px-2 py-1 rounded-full" style={{ background: 'rgba(62,207,142,0.12)', color: 'var(--success)' }}>
                          Paid
                        </span>
                      </div>
                    </motion.div>
                  );
                }

                // Active/negotiating rich card
                return (
                  <React.Fragment key={deal.id}>
                    <RichDealCard
                      deal={deal}
                      stage={stage}
                      proofSubmitted={proofSubmittedIds.has(deal.id)}
                      onSubmitProof={() => setProofDeal(deal)}
                      onTap={() => handleDealTap(deal)}
                      isMobile={isMobile}
                      index={i}
                    />
                    {/* AI Contract Review */}
                    <div className="flex px-1 pb-1 -mt-1">
                      <button
                        onClick={(e) => handleAIReview(deal, e)}
                        disabled={aiReviewLoading[deal.id]}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-opacity disabled:opacity-50"
                        style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)', border: '1px solid rgba(207,247,35,0.25)' }}
                      >
                        <span>✦</span> {aiReviewLoading[deal.id] ? 'Thinking…' : aiReviewDealId === deal.id ? 'Close' : 'AI Review'}
                      </button>
                    </div>
                    <AnimatePresence>
                      {aiReviewDealId === deal.id && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          style={{ overflow: 'hidden' }}
                        >
                          <div className="mx-1 mb-2 rounded-2xl p-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                            <div className="flex items-center gap-2 mb-3">
                              <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
                              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
                              {aiReviewLoading[deal.id] && <span className="ml-auto text-xs" style={{ color: 'var(--text-faint)' }}>thinking…</span>}
                            </div>
                            {aiReviewLoading[deal.id] && !aiReviewResults[deal.id] && (
                              <div className="space-y-2">
                                {[1,2,3].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${90 - i*10}%` }} />)}
                              </div>
                            )}
                            {aiReviewResults[deal.id] && (
                              <div className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                                {aiReviewResults[deal.id]}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mobile-nav-pad md:hidden" />

      {/* Deal detail BottomSheet (mobile) */}
      <BottomSheet
        open={isMobile && !!selectedDeal}
        onClose={() => openDeal(null)}
        title={selectedDeal?.title ?? 'Campaign'}
        snapPoints="full"
      >
        {selectedDeal && (
          <DealDetailContent
            deal={selectedDeal}
            stage={dealStages[selectedDeal.id] ?? selectedDeal.stage}
            proofSubmitted={proofSubmittedIds.has(selectedDeal.id)}
            onSubmitProof={handleProofSubmitted}
            onOpenProof={() => { openDeal(null); setProofDeal(selectedDeal); }}
            onClose={() => openDeal(null)}
          />
        )}
      </BottomSheet>

      {/* Proof submission BottomSheet */}
      <BottomSheet
        open={!!proofDeal}
        onClose={() => setProofDeal(null)}
        title="Submit Proof of Post"
        snapPoints="full"
      >
        {proofDeal && (
          <ProofSheetContent
            deal={proofDeal}
            creatorId={user.id}
            onSubmit={handleProofSubmitted}
            onClose={() => setProofDeal(null)}
          />
        )}
      </BottomSheet>

      {/* Realtime deal update toast */}
      <AnimatePresence>
        {realtimeToast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            style={{
              position: 'fixed',
              bottom: 'calc(var(--tab-bar-height, 72px) + 16px)',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 99,
              background: 'rgba(14,14,22,0.95)',
              border: '1px solid rgba(207,247,35,0.3)',
              borderRadius: 12,
              padding: '10px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              backdropFilter: 'blur(20px)',
              boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            }}
          >
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', flexShrink: 0 }} />
            {realtimeToast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
