import { useState, useMemo, useEffect } from 'react';
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search, Plus, X, MapPin, Users, TrendingUp, Star,
  ChevronRight, MessageSquare, BookOpen, Zap, Calendar,
  BarChart2, Instagram, Activity,
} from 'lucide-react';
import {
  TIER_CONFIG, XP_LEVELS, DEAL_STAGES,
} from '../../types';
import type { Profile, Deal } from '../../types';
import { getCreators, getDeals } from '../../lib/db';
import { isLeadership } from '../../lib/permissions';
import BottomSheet from '../shared/BottomSheet';
import PlatformLogo from '../shared/PlatformLogo';
import HealthRing from '../shared/HealthRing';
import { nameToGradient } from '../../lib/avatarGradient';

// ── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number): string =>
  n >= 1_000_000
    ? (n / 1_000_000).toFixed(1) + 'M'
    : n >= 1_000
    ? (n / 1_000).toFixed(1) + 'K'
    : String(n);

function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

function healthColor(score: number): string {
  if (score > 70) return 'var(--success)';
  if (score > 50) return 'var(--warning)';
  return 'var(--danger)';
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const fn = () => setMobile(window.innerWidth < 768);
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }, []);
  return mobile;
}

// ── Filter chips config ───────────────────────────────────────────────────────

const TIER_FILTERS = ['All', 'Nano', 'Micro', 'Macro', 'Mega'] as const;
const NICHE_FILTERS = ['Beauty', 'Fitness', 'Fashion', 'Tech'] as const;
type FilterChip = (typeof TIER_FILTERS)[number] | (typeof NICHE_FILTERS)[number];
const ALL_FILTERS: FilterChip[] = [...TIER_FILTERS, ...NICHE_FILTERS];

// ── Sub-components ────────────────────────────────────────────────────────────

function Avatar({
  name,
  size = 48,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center flex-shrink-0 rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        background: nameToGradient(name),
        boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
      }}
    >
      <span
        className="syne font-bold text-white"
        style={{ fontSize: size * 0.33 }}
      >
        {getInitials(name)}
      </span>
    </div>
  );
}

function TierBadge({ tier }: { tier: NonNullable<Profile['tier']> }) {
  const cfg = TIER_CONFIG[tier];
  return (
    <span
      className="text-[10px] font-black uppercase tracking-[0.12em] px-2 py-0.5 rounded-full"
      style={{ color: cfg.color, background: cfg.bg }}
    >
      {cfg.label}
    </span>
  );
}


// ── Creator card ─────────────────────────────────────────────────────────────

function CreatorCard({
  creator,
  onClick,
  isMobile,
  allDeals,
}: {
  creator: Profile;
  onClick: () => void;
  isMobile: boolean;
  allDeals: Deal[];
}) {
  const hs = creator.health_score ?? 0;
  const hc = healthColor(hs);

  if (isMobile) {
    // Mobile: ios-row — avatar 44px left, name+handle middle, tier badge + engagement right
    const creatorDeals = allDeals.filter((d) => d.creator_ids.includes(creator.id));
    const totalEarnings = creatorDeals.reduce((s, d) => s + d.deal_value, 0);
    const earningsStr = totalEarnings >= 1000
      ? `£${(totalEarnings / 1000).toFixed(1)}k`
      : totalEarnings > 0 ? `£${totalEarnings}` : '—';

    return (
      <motion.div
        layout
        whileTap={{ scale: 0.97 }}
        onClick={onClick}
        className="ios-row pressable px-4 py-3 cursor-pointer"
        style={{
          borderBottom: '1px solid var(--border)',
          minHeight: 64,
        }}
      >
        {/* Avatar — 44px w-11 h-11 */}
        <Avatar name={creator.full_name} size={44} className="w-11 h-11 rounded-full" />

        {/* Middle: name + niche/handle */}
        <div className="flex-1 min-w-0">
          <div
            className="text-sm font-semibold line-clamp-1"
            style={{ color: 'var(--text-primary)' }}
          >
            {creator.full_name}
          </div>
          <div
            className="text-xs line-clamp-1 mt-0.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            {creator.niche ?? 'Creator'}
            {creator.location && (
              <span style={{ color: 'var(--text-faint)' }}> · {creator.location}</span>
            )}
          </div>
        </div>

        {/* Right: tier badge + earnings */}
        <div className="flex flex-col items-end gap-1 shrink-0">
          {creator.tier && <TierBadge tier={creator.tier} />}
          <span
            className="syne text-xs font-bold num"
            style={{ color: 'var(--text-primary)' }}
          >
            {earningsStr}
          </span>
        </div>
      </motion.div>
    );
  }

  // Desktop layout — flip card
  const tierCfg = creator.tier ? TIER_CONFIG[creator.tier] : null;
  const tierAccentBg = tierCfg
    ? `${tierCfg.color}10`
    : 'transparent';
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      style={{ perspective: 900, borderRadius: 16, minHeight: 220 }}
      onMouseEnter={() => setFlipped(true)}
      onMouseLeave={() => setFlipped(false)}
      onClick={onClick}
      className="pressable cursor-pointer"
    >
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
        style={{ transformStyle: 'preserve-3d', position: 'relative', borderRadius: 16 }}
      >
        {/* ── FRONT ─────────────────────────────────────────── */}
        <div
          className="card-border p-5"
          style={{
            borderRadius: 16,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            background: tierCfg ? `linear-gradient(135deg, ${tierAccentBg} 0%, transparent 60%)` : undefined,
          }}
        >
          {/* Top row */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <Avatar name={creator.full_name} size={48} />
              <div>
                <div className="syne font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                  {creator.full_name}
                </div>
                <div
                  className="text-xs mt-0.5 flex items-center gap-1.5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {creator.niche && <span>{creator.niche}</span>}
                  {creator.location && (
                    <>
                      <span style={{ color: 'var(--text-faint)' }}>·</span>
                      <MapPin size={10} style={{ color: 'var(--text-faint)' }} />
                      <span style={{ color: 'var(--text-faint)' }}>{creator.location}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
            {creator.tier && <TierBadge tier={creator.tier} />}
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="rounded-xl p-2.5 flex flex-col gap-1" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <div className="flex items-center gap-1">
                <PlatformLogo platform="instagram" size={12} />
                <span className="text-[9px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>IG</span>
              </div>
              <span className="syne font-bold text-xs num" style={{ color: 'var(--text-primary)' }}>
                {creator.instagram_followers ? fmt(creator.instagram_followers) : '—'}
              </span>
            </div>
            <div className="rounded-xl p-2.5 flex flex-col gap-1" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <div className="flex items-center gap-1">
                <PlatformLogo platform="tiktok" size={12} />
                <span className="text-[9px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>TT</span>
              </div>
              <span className="syne font-bold text-xs num" style={{ color: 'var(--text-primary)' }}>
                {creator.tiktok_followers ? fmt(creator.tiktok_followers) : '—'}
              </span>
            </div>
            <div className="rounded-xl p-2.5 flex flex-col gap-1" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <div className="flex items-center gap-1">
                <span className="status-dot accent-bg" />
                <span className="text-[9px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>Eng</span>
              </div>
              <span className="syne font-bold text-xs num" style={{ color: 'var(--text-primary)' }}>
                {creator.engagement_rate != null ? creator.engagement_rate.toFixed(1) + '%' : '—'}
              </span>
            </div>
          </div>

          {/* Health ring + footer */}
          <div className="flex items-center justify-between mt-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                {creator.manager_name ? (
                  <span><span style={{ color: 'var(--text-secondary)' }}>mgr: </span>{creator.manager_name}</span>
                ) : <span>Unassigned</span>}
              </div>
              {creator.xp != null && creator.level && (
                <div className="flex items-center gap-1 mt-0.5">
                  <Star size={9} style={{ color: XP_LEVELS[creator.level].color }} />
                  <span className="num text-[10px] font-bold" style={{ color: XP_LEVELS[creator.level].color }}>
                    {creator.xp.toLocaleString('en-GB')} XP
                  </span>
                </div>
              )}
            </div>
            <HealthRing score={hs} size={44} strokeWidth={4} />
          </div>
        </div>

        {/* ── BACK ──────────────────────────────────────────── */}
        <div
          className="card-border p-5 absolute inset-0 flex flex-col justify-between"
          style={{
            borderRadius: 16,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
            background: 'var(--bg-surface)',
          }}
        >
          <div>
            <div className="syne font-bold text-sm mb-1" style={{ color: 'var(--text-primary)' }}>{creator.full_name}</div>
            <div className="text-[10px] uppercase tracking-widest mb-3" style={{ color: 'var(--text-faint)' }}>Quick Stats</div>
            {[
              { label: 'Instagram', val: creator.instagram_followers ? fmt(creator.instagram_followers) : '—' },
              { label: 'TikTok', val: creator.tiktok_followers ? fmt(creator.tiktok_followers) : '—' },
              { label: 'Engagement', val: creator.engagement_rate != null ? creator.engagement_rate.toFixed(1) + '%' : '—' },
              { label: 'Health', val: String(hs) },
            ].map(row => (
              <div key={row.label} className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--border)' }}>
                <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{row.label}</span>
                <span className="text-xs font-bold num" style={{ color: 'var(--text-primary)' }}>{row.val}</span>
              </div>
            ))}
          </div>
          <div className="text-[10px] text-center mt-2" style={{ color: 'var(--accent-text)' }}>Click to open →</div>
        </div>
      </motion.div>
    </div>
  );
}

// ── Health breakdown bars ─────────────────────────────────────────────────────

function HealthBreakdown({ creator, allDeals }: { creator: Profile; allDeals: Deal[] }) {
  const eng = creator.engagement_rate ?? 0;
  const engScore = Math.min(100, (eng / 8) * 100);
  const trainingScore = creator.xp != null ? Math.min(100, (creator.xp / 1500) * 100) : 20;
  const deals = allDeals.filter((d) => d.creator_ids.includes(creator.id));
  const activeDeals = deals.filter((d) => !['closed'].includes(d.stage)).length;
  const dealScore = Math.min(100, activeDeals * 33);
  const postingScore = creator.health_score != null ? Math.min(100, creator.health_score) : 50;

  const bars = [
    { label: 'Engagement', pct: Math.round(engScore), weight: '40%', color: 'var(--accent-text)' },
    { label: 'Training', pct: Math.round(trainingScore), weight: '20%', color: 'var(--accent-text)' },
    { label: 'Deal Activity', pct: Math.round(dealScore), weight: '10%', color: 'var(--success)' },
    { label: 'Posting', pct: Math.round(postingScore), weight: '30%', color: 'var(--warning)' },
  ];

  return (
    <div className="space-y-2.5">
      {bars.map((b) => (
        <div key={b.label}>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {b.label}{' '}
              <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                ({b.weight})
              </span>
            </span>
            <span className="num text-[11px] font-bold" style={{ color: b.color }}>
              {b.pct}
            </span>
          </div>
          <div className="h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.06)' }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${b.pct}%`, background: b.color, transition: 'width 0.5s ease' }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Detail panel tabs ─────────────────────────────────────────────────────────

type PanelTab = 'overview' | 'deals' | 'training' | 'notes';

function PanelOverview({ creator, allDeals }: { creator: Profile; allDeals: Deal[] }) {
  const level = creator.level ? XP_LEVELS[creator.level] : null;
  const xp = creator.xp ?? 0;
  const xpPct = level ? Math.round(((xp - level.min) / (level.max - level.min + 1)) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Stats grid */}
      <div>
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em] mb-3"
          style={{ color: 'var(--text-secondary)' }}
        >
          Platform Stats
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              label: 'IG Followers',
              val: creator.instagram_followers ? fmt(creator.instagram_followers) : '—',
              color: '#e1306c',
            },
            {
              label: 'TT Followers',
              val: creator.tiktok_followers ? fmt(creator.tiktok_followers) : '—',
              color: 'var(--text-primary)',
            },
            {
              label: 'Engagement Rate',
              val: creator.engagement_rate != null ? creator.engagement_rate + '%' : '—',
              color: 'var(--accent-text)',
            },
            {
              label: 'Health Score',
              val: String(creator.health_score ?? '—'),
              color: healthColor(creator.health_score ?? 0),
            },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-xl p-3"
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
            >
              <div className="text-[10px] uppercase tracking-widest mb-1" style={{ color: 'var(--text-faint)' }}>
                {s.label}
              </div>
              <div className="syne font-bold num text-base" style={{ color: s.color }}>
                {s.val}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* XP bar */}
      {level && (
        <div>
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em] mb-2"
            style={{ color: 'var(--text-secondary)' }}
          >
            XP Progress
          </div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-semibold" style={{ color: level.color }}>
              {level.label}
            </span>
            <span className="num text-xs" style={{ color: 'var(--text-secondary)' }}>
              {xp.toLocaleString('en-GB')} / {level.max.toLocaleString('en-GB')} XP
            </span>
          </div>
          <div className="xp-bar">
            <div className="xp-bar-fill" style={{ width: `${xpPct}%` }} />
          </div>
        </div>
      )}

      {/* Meta */}
      <div>
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em] mb-3"
          style={{ color: 'var(--text-secondary)' }}
        >
          Details
        </div>
        <div className="space-y-2">
          {[
            { icon: MapPin, label: 'Location', val: creator.location },
            { icon: Users, label: 'Manager', val: creator.manager_name },
            {
              icon: Calendar,
              label: 'Joined',
              val: creator.joined_at
                ? new Date(creator.joined_at).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : null,
            },
          ]
            .filter((r) => r.val)
            .map(({ icon: Icon, label, val }) => (
              <div key={label} className="flex items-center gap-2.5">
                <Icon size={13} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {label}:
                </span>
                <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  {val}
                </span>
              </div>
            ))}
        </div>
      </div>

      {/* Health breakdown */}
      <div>
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em] mb-3"
          style={{ color: 'var(--text-secondary)' }}
        >
          Health Breakdown
        </div>
        <HealthBreakdown creator={creator} allDeals={allDeals} />
        <p className="text-[10px] mt-2" style={{ color: 'var(--text-faint)' }}>
          health = (engagement 40%) + (training 20%) + (deal activity 10%) + (posting 30%)
        </p>
      </div>
    </div>
  );
}

function PanelDeals({ creator, allDeals }: { creator: Profile; allDeals: Deal[] }) {
  const deals = allDeals.filter((d) => d.creator_ids.includes(creator.id));
  if (deals.length === 0) {
    return (
      <div className="text-center py-12" style={{ color: 'var(--text-faint)' }}>
        <BarChart2 size={32} className="mx-auto mb-3 opacity-30" />
        <p className="text-sm">No deals assigned</p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {deals.map((deal) => {
        const stageObj = DEAL_STAGES.find((s) => s.key === deal.stage);
        return (
          <div
            key={deal.id}
            className="rounded-xl p-3"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
          >
            <div className="flex items-start justify-between gap-2 mb-1">
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {deal.brand_name}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {deal.title}
                </div>
              </div>
              <div className="syne font-bold text-sm num" style={{ color: 'var(--accent-text)' }}>
                £{deal.deal_value.toLocaleString('en-GB')}
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-2">
              <span
                className="text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded-full"
                style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)' }}
              >
                {stageObj?.short ?? deal.stage}
              </span>
              {deal.deadline && (
                <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                  Due {new Date(deal.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PanelTraining({ creator }: { creator: Profile }) {
  const totalXp = creator.xp ?? 0;
  const level = creator.level ? XP_LEVELS[creator.level] : null;
  return (
    <div className="space-y-4">
      <div
        className="rounded-xl p-4"
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-3 mb-3">
          <div
            className="rounded-lg flex items-center justify-center"
            style={{ width: 36, height: 36, background: 'var(--accent)' }}
          >
            <BookOpen size={16} className="text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Creator Onboarding
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Completed
            </div>
          </div>
          <div className="ml-auto">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(62,207,142,0.15)', color: 'var(--success)' }}>
              100%
            </span>
          </div>
        </div>
        <div className="h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.06)' }}>
          <div className="h-full rounded-full" style={{ width: '100%', background: 'var(--success)' }} />
        </div>
      </div>

      <div
        className="rounded-xl p-4"
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-3 mb-3">
          <div
            className="rounded-lg flex items-center justify-center"
            style={{ width: 36, height: 36, background: 'linear-gradient(135deg,#0ea5e9,var(--accent))' }}
          >
            <TrendingUp size={16} className="text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Brand Deal Bootcamp
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              In progress
            </div>
          </div>
          <div className="ml-auto">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)' }}>
              50%
            </span>
          </div>
        </div>
        <div className="h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.06)' }}>
          <div className="h-full rounded-full" style={{ width: '50%', background: 'var(--accent)' }} />
        </div>
      </div>

      <div
        className="rounded-xl p-4 text-center"
        style={{ background: 'rgba(207,247,35,0.05)', border: '1px dashed rgba(207,247,35,0.2)' }}
      >
        <Zap size={20} className="mx-auto mb-2 opacity-40" style={{ color: 'var(--accent-text)' }} />
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {totalXp.toLocaleString('en-GB')} XP earned across all programs
        </p>
        {level && (
          <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>
            Current level: {level.label}
          </p>
        )}
      </div>
    </div>
  );
}

function PanelNotes({ creatorId }: { creatorId: string }) {
  const key = `signal_notes_${creatorId}`;
  const [notes, setNotes] = useState(() => localStorage.getItem(key) ?? '');
  const [saved, setSaved] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setNotes(e.target.value);
    localStorage.setItem(key, e.target.value);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em]"
          style={{ color: 'var(--text-secondary)' }}
        >
          Manager Notes
        </div>
        {saved && (
          <span className="text-[10px] font-semibold" style={{ color: 'var(--success)' }}>
            Saved
          </span>
        )}
      </div>
      <textarea
        value={notes}
        onChange={handleChange}
        placeholder="Add notes about this creator..."
        rows={8}
        className="w-full rounded-xl p-3 text-sm resize-none outline-none"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          color: 'var(--text-primary)',
          fontFamily: 'DM Sans, system-ui, sans-serif',
        }}
      />
      <p className="text-[10px] mt-2" style={{ color: 'var(--text-faint)' }}>
        Saved to this device.
      </p>
    </div>
  );
}

// ── Detail panel content (shared between slide-in and BottomSheet) ────────────

function CreatorDetailContent({
  creator,
  onClose,
  runAI,
  onNavigate,
  allDeals,
}: {
  creator: Profile;
  onClose: () => void;
  runAI: (p: string, s?: string) => Promise<string>;
  onNavigate?: (page: string) => void;
  allDeals: Deal[];
}) {
  const [activeTab, setActiveTab] = useState<PanelTab>('overview');
  const [pitchLoading, setPitchLoading] = useState(false);
  const [pitchText, setPitchText] = useState('');

  const TABS: { id: PanelTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'deals', label: 'Deals' },
    { id: 'training', label: 'Training' },
    { id: 'notes', label: 'Notes' },
  ];

  async function handleGeneratePitch() {
    setPitchLoading(true);
    const prompt = `Generate a compelling brand pitch for ${creator.full_name}, a ${creator.tier} ${creator.niche} creator with ${creator.instagram_followers ? fmt(creator.instagram_followers) : '0'} Instagram followers, ${creator.tiktok_followers ? fmt(creator.tiktok_followers) : '0'} TikTok followers, and a ${creator.engagement_rate ?? 0}% engagement rate. Keep it concise, professional, and highlight their unique value proposition for brands.`;
    try {
      const result = await runAI(prompt, 'You are a talent agency strategist.');
      setPitchText(result);
    } finally {
      setPitchLoading(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Header */}
      <div className="p-5 flex-shrink-0" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <Avatar name={creator.full_name} size={56} />
            <div>
              <div className="syne font-bold text-base" style={{ color: 'var(--text-primary)' }}>
                {creator.full_name}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {creator.niche ?? 'Creator'}
              </div>
              <div className="mt-1.5">
                {creator.tier && <TierBadge tier={creator.tier} />}
              </div>
            </div>
          </div>
          <HealthRing score={creator.health_score ?? 0} />
        </div>

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className="flex-shrink-0 flex-1 text-[11px] font-semibold py-1.5 rounded-lg transition-all"
              style={{
                background: activeTab === t.id ? 'rgba(207,247,35,0.2)' : 'transparent',
                color: activeTab === t.id ? 'var(--accent)' : 'var(--text-faint)',
                border: activeTab === t.id ? '1px solid rgba(207,247,35,0.3)' : '1px solid transparent',
                cursor: 'pointer',
                minWidth: 64,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === 'overview' && <PanelOverview creator={creator} allDeals={allDeals} />}
            {activeTab === 'deals' && <PanelDeals creator={creator} allDeals={allDeals} />}
            {activeTab === 'training' && <PanelTraining creator={creator} />}
            {activeTab === 'notes' && <PanelNotes creatorId={creator.id} />}
          </motion.div>
        </AnimatePresence>

        {/* AI Pitch result */}
        <AnimatePresence>
          {pitchText && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 rounded-xl p-4"
              style={{ background: 'rgba(207,247,35,0.08)', border: '1px solid rgba(207,247,35,0.2)' }}
            >
              <div
                className="text-[10px] font-black uppercase tracking-[0.2em] mb-2"
                style={{ color: 'var(--accent-text)' }}
              >
                Generated Pitch
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {pitchText}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer actions */}
      <div
        className="p-4 flex-shrink-0 flex gap-2"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <button
          onClick={() => { onClose(); onNavigate?.('comms'); }}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)', cursor: 'pointer' }}
        >
          <MessageSquare size={12} />
          Message
        </button>
        <button
          onClick={() => setActiveTab('training')}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold"
          style={{ background: activeTab === 'training' ? 'rgba(207,247,35,0.12)' : 'var(--bg-elevated)', border: `1px solid ${activeTab === 'training' ? 'rgba(207,247,35,0.3)' : 'var(--border)'}`, color: activeTab === 'training' ? 'var(--accent)' : 'var(--text-secondary)', cursor: 'pointer' }}
        >
          <BookOpen size={12} />
          Training
        </button>
        <button
          onClick={handleGeneratePitch}
          disabled={pitchLoading}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold accent-bg text-white"
          style={{ cursor: 'pointer', opacity: pitchLoading ? 0.6 : 1 }}
        >
          <Zap size={12} />
          {pitchLoading ? 'Generating...' : 'Gen Pitch'}
        </button>
      </div>
    </div>
  );
}

// ── Desktop slide-in panel ────────────────────────────────────────────────────

function CreatorDetailPanel({
  creator,
  onClose,
  runAI,
  onNavigate,
  allDeals,
}: {
  creator: Profile;
  onClose: () => void;
  runAI: (p: string, s?: string) => Promise<string>;
  onNavigate?: (page: string) => void;
  allDeals: Deal[];
}) {
  return (
    <motion.div
      initial={{ x: '100%', opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: '100%', opacity: 0 }}
      transition={{ type: 'spring', damping: 28, stiffness: 300 }}
      className="fixed right-0 top-0 bottom-0 flex flex-col"
      style={{
        width: 384,
        background: 'var(--bg-surface)',
        borderLeft: '1px solid var(--border)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        zIndex: 50,
      }}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 z-10 rounded-lg flex items-center justify-center"
        style={{
          width: 28,
          height: 28,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          color: 'var(--text-faint)',
          cursor: 'pointer',
        }}
      >
        <X size={14} />
      </button>

      <CreatorDetailContent creator={creator} onClose={onClose} runAI={runAI} onNavigate={onNavigate} allDeals={allDeals} />
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function CreatorRoster({
  user,
  runAI,
  onNavigate,
}: {
  user: Profile;
  runAI: (p: string, s?: string) => Promise<string>;
  onNavigate?: (page: string) => void;
}) {
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterChip>('All');
  const [selectedCreator, setSelectedCreator] = useState<Profile | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [creators, setCreators] = useState<Profile[]>([]);
  const [allDeals, setAllDeals] = useState<Deal[]>([]);
  const [rosterLoading, setRosterLoading] = useState(true);

  useEffect(() => {
    Promise.all([getCreators(), getDeals()]).then(([c, d]) => {
      setCreators(c);
      setAllDeals(d);
      setRosterLoading(false);
    }).catch(() => setRosterLoading(false));
  }, []);

  const filtered = useMemo(() => {
    let list = [...creators];

    if (activeFilter !== 'All') {
      const f = activeFilter.toLowerCase();
      if (['nano', 'micro', 'macro', 'mega'].includes(f)) {
        list = list.filter((c) => c.tier === f);
      } else {
        list = list.filter((c) =>
          c.niche?.toLowerCase().includes(f)
        );
      }
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.full_name.toLowerCase().includes(q) ||
          c.niche?.toLowerCase().includes(q) ||
          c.location?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [search, activeFilter]);

  return (
    <div className="page-pad">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Agency Management
          </div>
          <h1 className="syne font-black text-2xl mt-1" style={{ color: 'var(--text-primary)' }}>
            Creator Roster
          </h1>
        </div>
        {/* Add button — desktop only */}
        {isLeadership(user) && (
          <button
            onClick={() => setAddOpen(true)}
            className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white accent-bg"
            style={{ cursor: 'pointer' }}
          >
            <Plus size={14} />
            Add Creator
          </button>
        )}
      </div>

      {/* Search — full-width sticky on mobile */}
      <div className="mb-3">
        <div
          className="flex items-center gap-2 px-3 rounded-2xl"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            paddingTop: 10,
            paddingBottom: 10,
          }}
        >
          <Search size={15} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search creators..."
            className="bg-transparent outline-none text-base flex-1 py-0.5"
            style={{ color: 'var(--text-primary)', fontSize: 16 }}
          />
        </div>
      </div>

      {/* Filter chips — horizontal scroll row, pill style, no wrapping */}
      <div
        className="flex gap-2 overflow-x-auto pb-3 mb-5"
        style={{ scrollbarWidth: 'none' }}
      >
        {ALL_FILTERS.map((chip) => (
          <button
            key={chip}
            onClick={() => setActiveFilter(chip)}
            className="pill flex-shrink-0 transition-all"
            style={{
              background: activeFilter === chip ? 'var(--accent)' : 'var(--bg-surface)',
              color: activeFilter === chip ? '#fff' : 'var(--text-faint)',
              border: activeFilter === chip ? '1px solid var(--accent)' : '1px solid var(--border)',
              cursor: 'pointer',
            }}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Creator list — ios-row list on mobile, grid on desktop */}
      {isMobile ? (
        <div
          className="glass-card rounded-2xl overflow-hidden"
        >
          {filtered.map((creator) => (
            <div key={creator.id}>
              <CreatorCard
                creator={creator}
                onClick={() => setSelectedCreator(creator)}
                isMobile={isMobile}
                allDeals={allDeals}
              />
            </div>
          ))}
          {filtered.length === 0 && (
            <div
              className="text-center py-16"
              style={{ color: 'var(--text-faint)' }}
            >
              <Users size={40} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">No creators match your filters</p>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((creator) => (
            <div key={creator.id}>
              <CreatorCard
                creator={creator}
                onClick={() => setSelectedCreator(creator)}
                isMobile={isMobile}
                allDeals={allDeals}
              />
            </div>
          ))}
          {filtered.length === 0 && (
            <div
              className="col-span-3 text-center py-16"
              style={{ color: 'var(--text-faint)' }}
            >
              <Users size={40} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">No creators match your filters</p>
            </div>
          )}
        </div>
      )}

      <div className="mobile-nav-pad" />

      {/* Mobile: BottomSheet detail / Desktop: slide-in panel */}
      {isMobile ? (
        <BottomSheet
          open={!!selectedCreator}
          onClose={() => setSelectedCreator(null)}
          snapPoints="full"
        >
          {selectedCreator && (
            <CreatorDetailContent
              creator={selectedCreator}
              onClose={() => setSelectedCreator(null)}
              runAI={runAI}
              onNavigate={onNavigate}
              allDeals={allDeals}
            />
          )}
        </BottomSheet>
      ) : (
        <AnimatePresence>
          {selectedCreator && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedCreator(null)}
                className="fixed inset-0"
                style={{ background: 'rgba(0,0,0,0.5)', zIndex: 40 }}
              />
              <CreatorDetailPanel
                creator={selectedCreator}
                onClose={() => setSelectedCreator(null)}
                runAI={runAI}
                onNavigate={onNavigate}
                allDeals={allDeals}
              />
            </>
          )}
        </AnimatePresence>
      )}

      {/* Add Creator sheet */}
      <AddCreatorSheet open={addOpen} onClose={() => setAddOpen(false)} user={user} />
    </div>
  );
}

// ── Add Creator sheet ─────────────────────────────────────────────────────────

function AddCreatorSheet({ open, onClose, user: _user }: { open: boolean; onClose: () => void; user: Profile }) {
  const [form, setForm] = useState({ full_name: '', email: '', niche: '', tier: 'micro', instagram: '', tiktok: '' });
  const [saved, setSaved] = useState(false);

  function handleSave() {
    if (!form.full_name.trim() || !form.email.trim()) return;
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
      setForm({ full_name: '', email: '', niche: '', tier: 'micro', instagram: '', tiktok: '' });
    }, 1800);
  }

  const fieldStyle: React.CSSProperties = {
    width: '100%', background: 'var(--bg-elevated)', border: '1px solid var(--border)',
    borderRadius: 10, padding: '9px 12px', color: 'var(--text-primary)',
    fontSize: 13, fontFamily: 'DM Sans, system-ui, sans-serif', outline: 'none',
    boxSizing: 'border-box',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: 10, fontWeight: 900, textTransform: 'uppercase',
    letterSpacing: '0.18em', color: 'var(--text-secondary)', marginBottom: 5,
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Add Creator">
      <div style={{ padding: '20px 20px 40px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={labelStyle}>Full Name *</label>
            <input style={fieldStyle} placeholder="Maya Thompson" value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
          </div>
          <div>
            <label style={labelStyle}>Email *</label>
            <input style={fieldStyle} type="email" placeholder="maya@email.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={labelStyle}>Niche</label>
            <input style={fieldStyle} placeholder="Beauty / Lifestyle" value={form.niche} onChange={e => setForm(f => ({ ...f, niche: e.target.value }))} />
          </div>
          <div>
            <label style={labelStyle}>Tier</label>
            <select style={{ ...fieldStyle, appearance: 'none', cursor: 'pointer' }} value={form.tier} onChange={e => setForm(f => ({ ...f, tier: e.target.value }))}>
              {['nano','micro','macro','mega'].map(t => (
                <option key={t} value={t} style={{ background: '#111111' }}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={labelStyle}>Instagram Handle</label>
            <input style={fieldStyle} placeholder="@handle" value={form.instagram} onChange={e => setForm(f => ({ ...f, instagram: e.target.value }))} />
          </div>
          <div>
            <label style={labelStyle}>TikTok Handle</label>
            <input style={fieldStyle} placeholder="@handle" value={form.tiktok} onChange={e => setForm(f => ({ ...f, tiktok: e.target.value }))} />
          </div>
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={handleSave}
          disabled={saved}
          style={{
            width: '100%', height: 52, borderRadius: 16, border: 'none', cursor: 'pointer',
            background: saved ? 'rgba(62,207,142,0.15)' : 'var(--accent)',
            color: saved ? 'var(--success)' : '#fff',
            fontSize: 15, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          }}
        >
          {saved ? '✓ Invite Sent' : 'Send Invite'}
        </motion.button>
        <p style={{ fontSize: 10, color: 'var(--text-faint)', textAlign: 'center', margin: 0 }}>
          An invite link will be sent with instructions to set up their creator account.
        </p>
      </div>
    </BottomSheet>
  );
}
