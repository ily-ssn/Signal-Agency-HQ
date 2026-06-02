import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, Zap, Clock, Users, Tag, Copy } from 'lucide-react';
import type { Profile, Opportunity } from '../../types';
import { TIER_CONFIG } from '../../types';
import { getOpportunities } from '../../lib/db';
import { PlatformBadge } from '../shared/PlatformLogo';
import { generateWithBrainStream } from '../../lib/brain';

interface Props {
  user: Profile;
}

// ── Helpers ───────────────────────────────────────────────────
function formatPay(min: number, max: number): string {
  const fmt = (n: number) => `£${n.toLocaleString('en-GB')}`;
  return `${fmt(min)}–${fmt(max)}`;
}

function daysUntil(dateStr: string): number {
  const deadline = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  deadline.setHours(0, 0, 0, 0);
  return Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
}

function formatDeadline(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Render up to 5 dot indicators for spots remaining */
function SpotDots({ spotsLeft, total }: { spotsLeft: number; total: number }) {
  const max = Math.min(total, 5);
  const filled = Math.round((spotsLeft / total) * max);
  return (
    <span className="flex items-center gap-0.5 ml-0.5">
      {Array.from({ length: max }).map((_, i) => (
        <span
          key={i}
          style={{
            display: 'inline-block',
            width: 5,
            height: 5,
            borderRadius: '50%',
            background: i < filled ? 'var(--accent)' : 'rgba(255,255,255,0.12)',
          }}
        />
      ))}
    </span>
  );
}

type FilterChip = 'all' | 'niche' | 'closing';

// ── Stat card ─────────────────────────────────────────────────
function StatCard({
  value,
  label,
  accent,
}: {
  value: number | string;
  label: string;
  accent?: boolean;
}) {
  return (
    <div className="card-border px-3 py-2.5 flex flex-col gap-0.5" style={{ borderRadius: 12 }}>
      <span
        className="num text-lg font-black leading-none"
        style={{ color: accent ? 'var(--accent)' : 'var(--text-primary)' }}
      >
        {value}
      </span>
      <span className="text-[9px] uppercase tracking-wider leading-tight" style={{ color: 'var(--text-faint)' }}>
        {label}
      </span>
    </div>
  );
}

// ── Opportunity card ──────────────────────────────────────────
interface CardProps {
  opp: Opportunity;
  index: number;
  hasInterest: boolean;
  onToggle: (id: string) => void;
  pitchShown: boolean;
  pitchText: string;
  pitchLoading: boolean;
  pitchCopied: boolean;
  onDraftPitch: () => void;
  onCopyPitch: () => void;
  key?: React.Key;
}

function OpportunityCard({ opp, index, hasInterest, onToggle, pitchShown, pitchText, pitchLoading, pitchCopied, onDraftPitch, onCopyPitch }: CardProps) {
  const days = daysUntil(opp.deadline);
  const spotsLeft = opp.spots_available - opp.spots_taken;
  const allTaken = spotsLeft <= 0;
  const isUrgentSpots = spotsLeft > 0 && spotsLeft <= 2;
  const isUrgentDeadline = days < 7;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.06 }}
      className="card-border pressable flex flex-col"
      style={{ overflow: 'hidden' }}
    >
      {/* Urgency ribbon */}
      {(isUrgentDeadline || allTaken) && (
        <div
          className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider"
          style={{
            background: allTaken
              ? 'rgba(100,116,139,0.08)'
              : 'rgba(239,68,68,0.08)',
            color: allTaken ? 'var(--text-faint)' : 'var(--danger)',
          }}
        >
          {allTaken
            ? 'All spots filled'
            : `Closing in ${days} day${days === 1 ? '' : 's'}`}
        </div>
      )}

      <div className="p-4 flex flex-col flex-1 gap-3">
        {/* Brand + platform + pay */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <span
              className="text-[10px] font-black uppercase tracking-[0.12em]"
              style={{ color: 'var(--text-faint)' }}
            >
              {opp.brand_name}
            </span>
            <div className="mt-1.5">
              <PlatformBadge platform={opp.platform} />
            </div>
          </div>
          {/* Pay range — prominent Syne font */}
          <div
            className="syne text-base font-black shrink-0 text-right"
            style={{ color: 'var(--accent)' }}
          >
            {formatPay(opp.pay_min, opp.pay_max)}
          </div>
        </div>

        {/* Title */}
        <div
          className="syne text-sm font-bold leading-snug"
          style={{ color: 'var(--text-primary)' }}
        >
          {opp.title}
        </div>

        {/* Description — 2-line clamp */}
        <p
          className="text-xs leading-relaxed"
          style={{
            color: 'var(--text-secondary)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {opp.description}
        </p>

        {/* Deadline + spots */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {/* Deadline pill — red if urgent */}
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
            style={{
              background: isUrgentDeadline ? 'rgba(239,68,68,0.1)' : 'rgba(255,255,255,0.05)',
              color: isUrgentDeadline ? 'var(--danger)' : 'var(--text-faint)',
              border: isUrgentDeadline ? '1px solid rgba(239,68,68,0.2)' : '1px solid transparent',
            }}
          >
            <Clock size={9} strokeWidth={2} />
            {formatDeadline(opp.deadline)}
          </span>

          {/* Spots remaining with dot row */}
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold"
            style={{
              color: allTaken
                ? 'var(--text-faint)'
                : isUrgentSpots
                ? 'var(--warning)'
                : 'var(--text-faint)',
            }}
          >
            <Users size={9} strokeWidth={2} />
            {allTaken
              ? 'Full'
              : `${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left`}
            {!allTaken && (
              <SpotDots spotsLeft={spotsLeft} total={opp.spots_available} />
            )}
          </span>
        </div>

        {/* Niche tags */}
        {opp.required_niche && opp.required_niche.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {opp.required_niche.map((n) => (
              <span
                key={n}
                className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
              >
                {n}
              </span>
            ))}
          </div>
        )}

        {/* Tier tags */}
        {opp.required_tier && opp.required_tier.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {opp.required_tier.map((t) => {
              const cfg = TIER_CONFIG[t];
              return (
                <span
                  key={t}
                  className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                  style={{ background: cfg.bg, color: cfg.color }}
                >
                  {cfg.label}
                </span>
              );
            })}
          </div>
        )}

        <div className="flex-1" />

        {/* Draft Pitch button */}
        <div className="mt-1">
          <button
            onClick={onDraftPitch}
            disabled={pitchLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-opacity disabled:opacity-50"
            style={{ background: 'rgba(99,102,241,0.15)', color: '#6366f1', border: '1px solid rgba(99,102,241,0.25)' }}
          >
            <span>✦</span> {pitchLoading ? 'Thinking…' : pitchShown ? 'Hide Pitch' : 'Draft Pitch'}
          </button>
        </div>

        {/* AI Pitch panel */}
        {pitchShown && (
          <div className="mt-3 rounded-2xl p-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold text-white" style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>S</div>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
              {pitchLoading && <span className="ml-auto text-xs" style={{ color: 'var(--text-faint)' }}>thinking…</span>}
              {pitchText && !pitchLoading && (
                <button onClick={onCopyPitch} className="ml-auto flex items-center gap-1 text-xs font-semibold" style={{ color: pitchCopied ? 'var(--success)' : '#6366f1' }}>
                  <Copy size={11} />{pitchCopied ? 'Copied!' : 'Copy'}
                </button>
              )}
            </div>
            {pitchLoading && !pitchText && (
              <div className="space-y-2">
                {[1,2,3].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${90 - i*10}%` }} />)}
              </div>
            )}
            {pitchText && (
              <div className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                {pitchText}
                {pitchLoading && <span className="inline-block w-0.5 h-4 ml-0.5 animate-pulse" style={{ background: 'var(--accent)', verticalAlign: 'text-bottom' }} />}
              </div>
            )}
          </div>
        )}

        {/* CTA — full-width on mobile */}
        <div className="mt-1">
          <AnimatePresence mode="wait">
            {hasInterest ? (
              <motion.div
                key="sent"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.16 }}
                className="flex items-center gap-2 px-1 py-2"
              >
                <CheckCircle size={14} strokeWidth={2} style={{ color: 'var(--success)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--success)' }}>
                  Interest Sent
                </span>
              </motion.div>
            ) : (
              <motion.button
                key="cta"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.16 }}
                onClick={() => onToggle(opp.id)}
                disabled={allTaken}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                <Zap size={14} strokeWidth={2} />
                {allTaken ? 'Closed' : 'Express Interest'}
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function Opportunities({ user }: Props) {
  const [filter, setFilter] = useState<FilterChip>('all');
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [interested, setInterested] = useState<Set<string>>(new Set());

  // ── Pitch email state ──────────────────────────────────────
  const [pitchDealId, setPitchDealId] = useState<string | null>(null);
  const [pitchText, setPitchText] = useState<Record<string, string>>({});
  const [pitchLoading, setPitchLoading] = useState<Record<string, boolean>>({});
  const [pitchCopied, setPitchCopied] = useState<Record<string, boolean>>({});

  async function handleDraftPitch(opp: Opportunity) {
    if (pitchDealId === opp.id) { setPitchDealId(null); return; }
    setPitchDealId(opp.id);
    if (pitchText[opp.id]) return;
    setPitchLoading(prev => ({ ...prev, [opp.id]: true }));
    const totalFollowers = (user.instagram_followers ?? 0) + (user.tiktok_followers ?? 0);
    const prompt = `Creator profile: niche ${user.niche ?? 'lifestyle'}, ${totalFollowers.toLocaleString()} total followers (IG: ${(user.instagram_followers ?? 0).toLocaleString()}, TikTok: ${(user.tiktok_followers ?? 0).toLocaleString()}), engagement rate ${user.engagement_rate ?? 3.2}%. Opportunity: Brand ${opp.brand_name}, platform ${opp.platform}, budget £${opp.pay_min.toLocaleString()}–£${opp.pay_max.toLocaleString()}, campaign: ${opp.title}. Write a personalised pitch email. System: You are an expert influencer pitch writer. Write a short, personalised cold pitch email for this creator to this brand. Under 120 words, ready to send. Include subject line.`;
    generateWithBrainStream(
      prompt, user, [],
      (accumulated) => setPitchText(prev => ({ ...prev, [opp.id]: accumulated })),
      () => setPitchLoading(prev => ({ ...prev, [opp.id]: false })),
    );
  }

  async function copyPitch(id: string) {
    const text = pitchText[id];
    if (!text) return;
    try { await navigator.clipboard.writeText(text); } catch {}
    setPitchCopied(prev => ({ ...prev, [id]: true }));
    setTimeout(() => setPitchCopied(prev => ({ ...prev, [id]: false })), 2000);
  }

  useEffect(() => {
    let cancelled = false;
    getOpportunities(user.id).then(data => {
      if (!cancelled) {
        setOpportunities(data);
        setInterested(new Set(data.filter(o => o.has_expressed_interest).map(o => o.id)));
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [user.id]);

  const userNiche = user.niche ?? null;
  const userTier = user.tier ?? null;

  // Summary stats
  const totalOpps = opportunities.length;
  const eligible = opportunities.filter((o) => {
    const tierOk =
      !o.required_tier?.length ||
      (userTier !== null && o.required_tier.includes(userTier));
    return tierOk;
  }).length;
  const closingThisWeek = opportunities.filter((o) => {
    const d = daysUntil(o.deadline);
    return d >= 0 && d <= 7;
  }).length;

  // Filtered list
  const filtered = useMemo<Opportunity[]>(() => {
    switch (filter) {
      case 'niche':
        return opportunities.filter(
          (o) =>
            !o.required_niche?.length ||
            (userNiche !== null && o.required_niche.includes(userNiche))
        );
      case 'closing':
        return opportunities.filter((o) => {
          const d = daysUntil(o.deadline);
          return d >= 0 && d <= 7;
        });
      default:
        return opportunities;
    }
  }, [filter, userNiche, opportunities]);

  function toggleInterest(id: string) {
    setInterested((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const chips: { id: FilterChip; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'niche', label: 'My Niche' },
    { id: 'closing', label: 'Closing Soon' },
  ];

  return (
    <div className="page-pad max-w-5xl mx-auto space-y-5">
      {/* Header — compact on mobile */}
      <div>
        <h1 className="syne text-xl font-black leading-none" style={{ color: 'var(--text-primary)' }}>
          Opportunities
        </h1>
        <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
          Brand deals matched to your profile
        </p>
      </div>

      {/* Stats bar — 3 cols, compact */}
      <div className="grid grid-cols-3 gap-2">
        <StatCard value={totalOpps} label="Total" />
        <StatCard value={eligible} label="Eligible" accent />
        <StatCard value={closingThisWeek} label="Closing" />
      </div>

      {/* Filter chips — horizontal scroll, no wrap, hidden scrollbar */}
      <div
        className="flex items-center gap-2"
        style={{
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          paddingBottom: 2,
        }}
      >
        {chips.map((c) => (
          <button
            key={c.id}
            onClick={() => setFilter(c.id)}
            className="pill flex items-center gap-1.5 shrink-0 font-semibold transition-all"
            style={{
              minHeight: 36,
              paddingTop: 8,
              paddingBottom: 8,
              paddingLeft: 16,
              paddingRight: 16,
              background: filter === c.id ? 'var(--accent)' : 'var(--bg-surface)',
              color: filter === c.id ? '#fff' : 'var(--text-secondary)',
              border:
                filter === c.id
                  ? '1px solid transparent'
                  : '1px solid var(--border)',
              borderRadius: 9999,
              fontSize: 12,
            }}
          >
            {c.label}
            {c.id === 'closing' && closingThisWeek > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-full text-[9px] font-black"
                style={{
                  background:
                    filter === c.id ? 'rgba(255,255,255,0.2)' : 'var(--accent-dim)',
                  color: filter === c.id ? '#fff' : 'var(--accent)',
                }}
              >
                {closingThisWeek}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Cards grid — 1 col mobile, 2 col tablet+ */}
      <AnimatePresence mode="wait">
        {filtered.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="card-border p-12 flex flex-col items-center text-center"
          >
            <Tag size={28} strokeWidth={1.4} style={{ color: 'var(--text-faint)' }} />
            <p className="mt-3 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              No opportunities match this filter
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-faint)' }}>
              Try a different filter or check back soon.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key={filter}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            {filtered.map((opp, i) => (
              <OpportunityCard
                key={opp.id}
                opp={opp}
                index={i}
                hasInterest={interested.has(opp.id)}
                onToggle={toggleInterest}
                pitchShown={pitchDealId === opp.id}
                pitchText={pitchText[opp.id] ?? ''}
                pitchLoading={pitchLoading[opp.id] ?? false}
                pitchCopied={pitchCopied[opp.id] ?? false}
                onDraftPitch={() => handleDraftPitch(opp)}
                onCopyPitch={() => copyPitch(opp.id)}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mobile-nav-pad" />
    </div>
  );
}
