import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle, Zap } from 'lucide-react';
import type { Profile } from '../../types';
import { TIER_CONFIG, PLATFORM_CONFIG } from '../../types';
import { DEMO_OPPORTUNITIES } from '../../data/demoSeed';

interface OpportunitiesProps {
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

function formatDeadline(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// ── Platform label ────────────────────────────────────────────
function PlatformLabel({ platform }: { platform: string }) {
  const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG] ?? PLATFORM_CONFIG.multi;
  return (
    <div className="flex items-center gap-1.5">
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ background: cfg.color, display: 'inline-block' }}
      />
      <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{cfg.label}</span>
    </div>
  );
}

export default function Opportunities({ user }: OpportunitiesProps) {
  const [interested, setInterested] = useState<Set<string>>(new Set());

  const userNiche = user.niche ?? 'Beauty / Lifestyle';
  const userTier  = user.tier  ?? 'micro';

  const matched = DEMO_OPPORTUNITIES.filter(opp => {
    const nicheOk = !opp.required_niche?.length || opp.required_niche.includes(userNiche);
    const tierOk  = !opp.required_tier?.length  || opp.required_tier.includes(userTier as any);
    return nicheOk && tierOk;
  });

  const tierCfg = TIER_CONFIG[userTier as keyof typeof TIER_CONFIG];

  function toggleInterest(id: string) {
    setInterested(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <div className="px-4 py-5 max-w-2xl mx-auto space-y-5">

      {/* Header */}
      <div>
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>Opportunities</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>Curated brand deals for your profile</p>
      </div>

      {/* Match criteria */}
      <div
        className="flex flex-wrap items-center gap-2 px-4 py-3 rounded-xl"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
      >
        <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>Showing opportunities for</span>
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={{ background: tierCfg.bg, color: tierCfg.color }}
        >
          {tierCfg.label}
        </span>
        <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>creators in</span>
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
        >
          {userNiche}
        </span>
      </div>

      {/* Opportunity cards */}
      {matched.length === 0 ? (
        <div className="card-border p-10 text-center">
          <Zap size={28} className="mx-auto mb-3" strokeWidth={1.5} style={{ color: 'var(--text-faint)' }} />
          <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
            No opportunities available right now
          </p>
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
            Your manager will notify you when new opportunities match your criteria.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {matched.map((opp, i) => {
            const days      = daysUntil(opp.deadline);
            const spotsLeft = opp.spots_available - opp.spots_taken;
            const allTaken  = spotsLeft <= 0;
            const hasInterest = interested.has(opp.id);
            const tierCfgs = (opp.required_tier ?? []).map(t => TIER_CONFIG[t as keyof typeof TIER_CONFIG]);

            return (
              <motion.div
                key={opp.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.07 }}
                className="card-border p-5"
              >
                {/* Top row */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="syne text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      {opp.brand_name}
                    </div>
                    <PlatformLabel platform={opp.platform} />
                  </div>
                  <div className="num text-xl font-black shrink-0" style={{ color: 'var(--accent)' }}>
                    {formatCurrency(opp.pay_min)} &ndash; {formatCurrency(opp.pay_max)}
                  </div>
                </div>

                {/* Title + desc */}
                <div className="mb-3">
                  <div className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    {opp.title}
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {opp.description}
                  </p>
                </div>

                {/* Meta row */}
                <div className="flex flex-wrap items-center gap-3 mb-4">
                  <div className="flex items-center gap-1">
                    <span className="text-xs" style={{ color: days < 5 ? 'var(--danger)' : 'var(--text-faint)' }}>
                      Closes {formatDeadline(opp.deadline)}
                    </span>
                    <span className="text-[10px]" style={{ color: days < 5 ? 'var(--danger)' : 'var(--text-faint)' }}>
                      ({days}d)
                    </span>
                  </div>
                  {allTaken ? (
                    <span className="text-[10px] font-semibold" style={{ color: 'var(--text-faint)' }}>
                      All spots taken
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold" style={{ color: spotsLeft === 1 ? 'var(--warning)' : 'var(--text-faint)' }}>
                      {spotsLeft === 1 ? '1 spot remaining' : `${spotsLeft} spots remaining`}
                    </span>
                  )}
                  {tierCfgs.map((t, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: t.bg, color: t.color }}
                    >
                      {t.label}
                    </span>
                  ))}
                  {opp.required_niche?.map((n, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
                    >
                      {n}
                    </span>
                  ))}
                </div>

                {/* Action */}
                {hasInterest ? (
                  <div className="flex items-center gap-2">
                    <CheckCircle size={16} strokeWidth={2} style={{ color: '#10b981' }} />
                    <span className="text-sm font-semibold" style={{ color: '#10b981' }}>
                      Interest Registered
                    </span>
                  </div>
                ) : (
                  <button
                    onClick={() => toggleInterest(opp.id)}
                    disabled={allTaken}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ background: 'var(--accent)', color: '#fff' }}
                  >
                    <Zap size={14} strokeWidth={2} />
                    {allTaken ? 'Closed' : 'Express Interest'}
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      <div className="h-2" />
    </div>
  );
}
