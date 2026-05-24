import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Sparkles, RefreshCw, ArrowRight, Calendar,
  MessageSquare, TrendingUp, Users, BarChart2, CheckCircle,
} from 'lucide-react';
import type { Profile } from '../../types';
import { XP_LEVELS, PLATFORM_CONFIG } from '../../types';
import { DEMO_DEALS, DEMO_MESSAGES, DEMO_GROWTH_DATA } from '../../data/demoSeed';

interface CreatorHomeProps {
  user: Profile;
  runAI: (prompt: string, system?: string) => Promise<string>;
}

// ── Helpers ───────────────────────────────────────────────────
function formatDateLong(d: Date): string {
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function daysUntil(dateStr: string): number {
  const deadline = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  deadline.setHours(0, 0, 0, 0);
  return Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
}

function formatCurrency(n: number): string {
  return `£${n.toLocaleString('en-GB')}`;
}

function formatFollowers(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K`;
  return String(n);
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

// ── Progress ring ─────────────────────────────────────────────
function ProgressRing({ pct, color = 'var(--accent)', size = 56 }: { pct: number; color?: string; size?: number }) {
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <svg width={size} height={size} viewBox="0 0 56 56">
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
      <circle
        cx="28" cy="28" r={r} fill="none"
        stroke={color} strokeWidth="3"
        strokeDasharray={circ} strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 28 28)"
        style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4,0,0.2,1)' }}
      />
    </svg>
  );
}

// ── Stage badge colors ────────────────────────────────────────
const STAGE_COLORS: Record<string, { bg: string; color: string; label: string }> = {
  contracted:      { bg: 'rgba(99,102,241,0.15)',  color: '#818cf8', label: 'Contracted'     },
  brief_delivered: { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8', label: 'Brief Live'     },
  content_live:    { bg: 'rgba(16,185,129,0.15)',  color: '#34d399', label: 'Content Live'   },
  payment_pending: { bg: 'rgba(245,158,11,0.15)',  color: '#fbbf24', label: 'Payment Pending'},
  closed:          { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Closed'         },
};

export default function CreatorHome({ user, runAI }: CreatorHomeProps) {
  const [aiTip, setAiTip]         = useState('');
  const [aiLoading, setAiLoading] = useState(true);

  const firstName = user.full_name.split(' ')[0];
  const today     = formatDateLong(new Date());

  // XP
  const levelKey  = (user.level ?? 'rising') as keyof typeof XP_LEVELS;
  const levelData = XP_LEVELS[levelKey];
  const xp        = user.xp ?? 1240;
  const pct       = Math.min(100, ((xp - levelData.min) / (levelData.max - levelData.min)) * 100);
  const levelKeys = Object.keys(XP_LEVELS) as (keyof typeof XP_LEVELS)[];
  const nextIdx   = levelKeys.indexOf(levelKey) + 1;
  const nextLevel = nextIdx < levelKeys.length ? XP_LEVELS[levelKeys[nextIdx]] : null;
  const xpToNext  = nextLevel ? nextLevel.min - xp : 0;

  // Active deal
  const myDeals = DEMO_DEALS.filter(d => d.creator_ids.includes('creator-maya'));
  const activeDeal = myDeals.find(d => ['contracted', 'brief_delivered', 'content_live'].includes(d.stage));

  // Pinned message
  const pinnedMsg = DEMO_MESSAGES.find(m => m.is_pinned);

  // Stats
  const igFollowers = user.instagram_followers ?? 84200;
  const ttFollowers = user.tiktok_followers   ?? 129000;
  const totalFollowers = igFollowers + ttFollowers;
  const dealsCompleted = myDeals.filter(d => d.stage === 'closed').length;

  async function fetchTip() {
    setAiLoading(true);
    setAiTip('');
    const tip = await runAI(
      'Give one specific, data-driven performance tip for a micro-influencer in Beauty/Lifestyle with 84K Instagram, 129K TikTok, 5.3% engagement. One sentence, direct and actionable.',
      'You are a talent manager at Signal Agency HQ.',
    );
    setAiTip(tip);
    setAiLoading(false);
  }

  useEffect(() => { fetchTip(); }, []);

  return (
    <div className="px-4 py-5 max-w-2xl mx-auto space-y-5">

      {/* Greeting */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          {getGreeting()}, {firstName}
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          {today}
        </p>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Here&apos;s what needs your attention today.
        </p>
      </motion.div>

      {/* Today's Focus */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.06 }}
        className="card-border p-5"
        style={{ borderLeft: '3px solid var(--accent)' }}
      >
        <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-2" style={{ color: 'var(--accent)' }}>
          Today&apos;s Focus
        </div>
        <p className="text-sm leading-relaxed mb-4" style={{ color: 'var(--text-primary)' }}>
          Flor&eacute;e Summer Glow Campaign brief is live — review it and confirm your shoot date with Craig before 28 May.
        </p>
        <button
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
          style={{ background: 'var(--accent)', color: '#fff' }}
        >
          View Deal
          <ArrowRight size={14} />
        </button>
      </motion.div>

      {/* XP / Level */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 }}
        className="card-border p-5"
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <div
              className="syne text-lg font-black"
              style={{ color: levelData.color }}
            >
              {levelData.label}
            </div>
            <div className="text-[10px] uppercase tracking-[0.15em] mt-0.5" style={{ color: 'var(--text-faint)' }}>Level</div>
          </div>
          <div className="text-right">
            <div className="num text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
              {xp.toLocaleString()}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>XP</div>
          </div>
        </div>
        <div className="xp-bar mb-2">
          <div className="xp-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        {nextLevel && (
          <div className="text-xs" style={{ color: 'var(--text-faint)' }}>
            <span className="num font-semibold" style={{ color: 'var(--text-secondary)' }}>{xpToNext.toLocaleString()} XP</span>
            {' '}to {nextLevel.label}
          </div>
        )}
      </motion.div>

      {/* Active deal card */}
      {activeDeal && (
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.14 }}
          className="card-border overflow-hidden"
        >
          {activeDeal.stage === 'content_live' && (
            <div className="px-5 py-2 text-xs font-semibold" style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--success)' }}>
              Content Live
            </div>
          )}
          <div className="p-5">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className="syne text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {activeDeal.brand_name}
                </div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {activeDeal.deliverables}
                </div>
              </div>
              {STAGE_COLORS[activeDeal.stage] && (
                <span
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0"
                  style={{
                    background: STAGE_COLORS[activeDeal.stage].bg,
                    color: STAGE_COLORS[activeDeal.stage].color,
                  }}
                >
                  {STAGE_COLORS[activeDeal.stage].label}
                </span>
              )}
            </div>

            <div className="flex items-center gap-4 text-sm mb-4">
              <div>
                <div className="num text-lg font-black" style={{ color: 'var(--accent)' }}>
                  {formatCurrency(activeDeal.creator_payout)}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>Your payout</div>
              </div>
              {activeDeal.deadline && (
                <div>
                  <div
                    className="num text-sm font-bold flex items-center gap-1"
                    style={{ color: daysUntil(activeDeal.deadline) < 7 ? 'var(--danger)' : 'var(--text-secondary)' }}
                  >
                    <Calendar size={13} strokeWidth={1.8} />
                    {daysUntil(activeDeal.deadline)} days remaining
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                    Due {new Date(activeDeal.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </div>
                </div>
              )}
            </div>

            <button
              className="text-sm font-semibold flex items-center gap-1 transition-opacity hover:opacity-80"
              style={{ color: 'var(--accent)' }}
            >
              View Full Brief <ArrowRight size={13} />
            </button>
          </div>
        </motion.div>
      )}

      {/* Quick stats */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.18 }}
        className="grid grid-cols-3 gap-3"
      >
        {[
          { icon: Users,     label: 'Total Followers',  value: formatFollowers(totalFollowers) },
          { icon: BarChart2, label: 'Engagement',        value: `${user.engagement_rate ?? 5.3}%` },
          { icon: CheckCircle,label: 'Deals Done',       value: String(dealsCompleted) },
        ].map(stat => (
          <div key={stat.label} className="card-border p-4 text-center">
            <stat.icon size={16} className="mx-auto mb-2" strokeWidth={1.8} style={{ color: 'var(--accent)' }} />
            <div className="num text-xl font-black" style={{ color: 'var(--text-primary)' }}>{stat.value}</div>
            <div className="text-[10px] mt-0.5 leading-tight" style={{ color: 'var(--text-faint)' }}>{stat.label}</div>
          </div>
        ))}
      </motion.div>

      {/* Manager message */}
      {pinnedMsg && (
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.22 }}
          className="card-border p-5"
        >
          <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-3" style={{ color: 'var(--text-faint)' }}>
            From Your Team
          </div>
          <div className="flex gap-3">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-sm font-bold"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
            >
              {pinnedMsg.sender_name.split(' ').map((p: string) => p[0]).join('').slice(0, 2).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {pinnedMsg.sender_name}
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                  {new Date(pinnedMsg.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </span>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {pinnedMsg.body}
              </p>
            </div>
          </div>
          <button
            className="mt-3 flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-70"
            style={{ color: 'var(--accent)' }}
          >
            <MessageSquare size={12} strokeWidth={1.8} />
            Reply
          </button>
        </motion.div>
      )}

      {/* AI performance tip */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.26 }}
        className="card-border p-5"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles size={15} strokeWidth={1.8} style={{ color: 'var(--accent)' }} />
            <span className="text-xs font-black uppercase tracking-[0.15em]" style={{ color: 'var(--text-faint)' }}>
              Performance Insight
            </span>
          </div>
          <button
            onClick={fetchTip}
            disabled={aiLoading}
            className="flex items-center gap-1 text-[10px] font-semibold transition-opacity hover:opacity-70 disabled:opacity-40"
            style={{ color: 'var(--text-faint)' }}
          >
            <RefreshCw size={11} strokeWidth={2} className={aiLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
        {aiLoading ? (
          <div className="space-y-2">
            <div className="skeleton h-3 w-full rounded" />
            <div className="skeleton h-3 w-4/5 rounded" />
          </div>
        ) : (
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {aiTip || 'Post your next Reel between 6–8pm on Tuesday or Thursday — peak engagement windows for beauty audiences in your timezone.'}
          </p>
        )}
      </motion.div>

      {/* Bottom spacing */}
      <div className="h-2" />
    </div>
  );
}
