import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase, Download, Upload, X, CheckCircle, Paperclip,
} from 'lucide-react';
import type { Profile, Deal, DealStage } from '../../types';
import { PLATFORM_CONFIG } from '../../types';
import { DEMO_DEALS } from '../../data/demoSeed';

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

// ── Stage config ──────────────────────────────────────────────
const STAGE_CFG: Partial<Record<DealStage, { bg: string; color: string; label: string }>> = {
  contracted:      { bg: 'rgba(99,102,241,0.15)',  color: '#818cf8', label: 'Contracted'      },
  brief_delivered: { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8', label: 'Brief Delivered' },
  content_live:    { bg: 'rgba(16,185,129,0.15)',  color: '#34d399', label: 'Content Live'    },
  payment_pending: { bg: 'rgba(245,158,11,0.15)',  color: '#fbbf24', label: 'Payment Pending' },
  closed:          { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Closed'          },
  prospecting:     { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Prospecting'     },
  pitched:         { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Pitched'         },
  negotiating:     { bg: 'rgba(245,158,11,0.12)',  color: '#fbbf24', label: 'Negotiating'     },
};

const ACTIVE_STAGES: DealStage[] = ['contracted', 'brief_delivered', 'content_live', 'payment_pending'];
const PAST_STAGES: DealStage[]   = ['closed'];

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

// ── Submit modal ──────────────────────────────────────────────
interface SubmitModalProps {
  deal: Deal;
  onClose: () => void;
  onSubmit: (id: string) => void;
}
function SubmitModal({ deal, onClose, onSubmit }: SubmitModalProps) {
  const [text, setText]       = useState('');
  const [fileName, setFileName] = useState('');
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit() {
    setSubmitted(true);
    setTimeout(() => {
      onSubmit(deal.id);
      onClose();
    }, 1200);
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        className="w-full max-w-md rounded-2xl p-6"
        style={{ background: '#0e0e16', border: '1px solid var(--border-hi)' }}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="syne text-base font-bold" style={{ color: 'var(--text-primary)' }}>Submit Content</div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>{deal.brand_name}</div>
          </div>
          <button onClick={onClose} className="mt-0.5">
            <X size={16} style={{ color: 'var(--text-faint)' }} />
          </button>
        </div>

        {submitted ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <CheckCircle size={36} style={{ color: 'var(--success)' }} />
            <p className="text-sm font-semibold" style={{ color: 'var(--success)' }}>Submitted successfully</p>
          </div>
        ) : (
          <>
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              rows={4}
              placeholder="Describe your submission or paste a link..."
              className="w-full text-sm p-3 rounded-xl resize-none outline-none"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
              }}
            />
            <label
              className="mt-3 flex items-center gap-2 px-4 py-2.5 rounded-xl cursor-pointer text-sm font-medium w-full"
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            >
              <Paperclip size={14} strokeWidth={1.8} />
              {fileName || 'Attach file (optional)'}
              <input
                type="file"
                className="hidden"
                onChange={e => setFileName(e.target.files?.[0]?.name ?? '')}
              />
            </label>
            <button
              onClick={handleSubmit}
              disabled={!text.trim()}
              className="mt-4 w-full py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-85 disabled:opacity-40"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              Submit
            </button>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function MyDeals({ user }: MyDealsProps) {
  const allMyDeals = DEMO_DEALS.filter(d => d.creator_ids.includes('creator-maya'));
  const [dealStages, setDealStages] = useState<Record<string, DealStage>>(
    () => Object.fromEntries(allMyDeals.map(d => [d.id, d.stage]))
  );
  const [submitModalDeal, setSubmitModalDeal] = useState<Deal | null>(null);

  const activeDeals = allMyDeals.filter(d => ACTIVE_STAGES.includes(dealStages[d.id] ?? d.stage));
  const pastDeals   = allMyDeals.filter(d => PAST_STAGES.includes(dealStages[d.id] ?? d.stage));

  // Earnings
  const thisMonthEarnings = activeDeals
    .filter(d => ['content_live', 'contracted'].includes(dealStages[d.id] ?? d.stage))
    .reduce((s, d) => s + d.creator_payout, 0);
  const allTimeEarnings = 6720; // from DEMO_FINANCIALS

  function handleSubmitDeal(id: string) {
    setDealStages(prev => ({ ...prev, [id]: 'payment_pending' }));
  }

  return (
    <div className="px-4 py-5 max-w-2xl mx-auto space-y-6">

      {/* Header */}
      <div>
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>My Deals</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>Your campaigns and brand partnerships</p>
      </div>

      {/* Earnings summary */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'This Month',    value: formatCurrency(thisMonthEarnings) },
          { label: 'This Year',     value: formatCurrency(8480)              },
          { label: 'All Time',      value: formatCurrency(allTimeEarnings)   },
        ].map(e => (
          <div key={e.label} className="card-border p-4">
            <div className="num text-lg font-black" style={{ color: 'var(--accent)' }}>{e.value}</div>
            <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-faint)' }}>{e.label}</div>
          </div>
        ))}
      </div>

      {/* Active deals */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <span className="syne text-sm font-black" style={{ color: 'var(--text-primary)' }}>In Progress</span>
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-bold"
            style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
          >
            {activeDeals.length}
          </span>
        </div>

        <div className="space-y-4">
          {activeDeals.map((deal, i) => {
            const stage = dealStages[deal.id] ?? deal.stage;
            const stageCfg = STAGE_CFG[stage];
            const days = deal.deadline ? daysUntil(deal.deadline) : null;
            const isLive = stage === 'content_live';
            const pctCut = Math.round((deal.creator_payout / deal.deal_value) * 100);

            return (
              <motion.div
                key={deal.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.07 }}
                className="card-border overflow-hidden"
              >
                {isLive && (
                  <div className="px-5 py-1.5 text-xs font-semibold" style={{ background: 'rgba(16,185,129,0.1)', color: 'var(--success)' }}>
                    Content Live
                  </div>
                )}
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <PlatformDot platform={deal.platform} />
                        <span className="syne text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {deal.brand_name}
                        </span>
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{deal.deliverables}</p>
                    </div>
                    {stageCfg && (
                      <span
                        className="text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0"
                        style={{ background: stageCfg.bg, color: stageCfg.color }}
                      >
                        {stageCfg.label}
                      </span>
                    )}
                  </div>

                  <div className="flex items-end justify-between mb-4">
                    <div>
                      <div className="num text-xl font-black" style={{ color: 'var(--accent)' }}>
                        {formatCurrency(deal.creator_payout)}
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                        {pctCut}% creator cut
                      </div>
                    </div>
                    {deal.deadline && days !== null && (
                      <div className="text-right">
                        <div
                          className="num text-sm font-bold"
                          style={{ color: days < 7 ? 'var(--danger)' : 'var(--text-secondary)' }}
                        >
                          {days < 0 ? 'Overdue' : `${days}d remaining`}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                          Due {formatDate(deal.deadline)}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {deal.brief_url && (
                      <button
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors"
                        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                      >
                        <Download size={12} strokeWidth={2} />
                        Download Brief
                      </button>
                    )}
                    {stage !== 'payment_pending' && stage !== 'content_live' && (
                      <button
                        onClick={() => setSubmitModalDeal(deal)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-opacity hover:opacity-80"
                        style={{ background: 'var(--accent)', color: '#fff' }}
                      >
                        <Upload size={12} strokeWidth={2} />
                        Submit Content
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Past deals */}
      {pastDeals.length > 0 && (
        <section>
          <div className="syne text-sm font-black mb-3" style={{ color: 'var(--text-primary)' }}>History</div>
          <div className="space-y-2">
            {pastDeals.map((deal, i) => (
              <motion.div
                key={deal.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: i * 0.05 }}
                className="card-border px-5 py-4 flex items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <PlatformDot platform={deal.platform} />
                    <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {deal.brand_name}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-faint)' }}>{deal.deliverables}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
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
          </div>
        </section>
      )}

      <div className="h-2" />

      {/* Submit modal */}
      <AnimatePresence>
        {submitModalDeal && (
          <SubmitModal
            deal={submitModalDeal}
            onClose={() => setSubmitModalDeal(null)}
            onSubmit={handleSubmitDeal}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
