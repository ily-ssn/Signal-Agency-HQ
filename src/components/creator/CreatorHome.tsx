import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles, RefreshCw, ArrowRight, Calendar,
  MessageSquare, TrendingUp, Users, BarChart2, CheckCircle,
  BookOpen, Bell, ChevronRight, Zap, Target,
} from 'lucide-react';
import type { Profile } from '../../types';
import { XP_LEVELS } from '../../types';
import { DEMO_DEALS, DEMO_MESSAGES, DEMO_NOTIFICATIONS_CREATOR } from '../../data/demoSeed';

interface CreatorHomeProps {
  user: Profile;
  runAI: (prompt: string, system?: string) => Promise<string>;
}

// ── Helpers ───────────────────────────────────────────────────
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

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (d >= 1) return `${d}d ago`;
  if (h >= 1) return `${h}h ago`;
  return 'just now';
}

// ── Progress ring ─────────────────────────────────────────────
function ProgressRing({ pct, color = 'var(--accent)', size = 52 }: { pct: number; color?: string; size?: number }) {
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  const cx = size / 2;
  const cy = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.5" />
      <circle
        cx={cx} cy={cy} r={r} fill="none"
        stroke={color} strokeWidth="3.5"
        strokeDasharray={circ} strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${cx} ${cy})`}
        style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.4,0,0.2,1)' }}
      />
      <text
        x={cx} y={cy + 4}
        textAnchor="middle"
        fontSize="10"
        fontWeight="800"
        fill={color}
      >
        {pct}
      </text>
    </svg>
  );
}

// ── Notification type icon ────────────────────────────────────
function NotifIcon({ type }: { type: string }) {
  const map: Record<string, { icon: React.ReactNode; bg: string; color: string }> = {
    deal:    { icon: <Zap size={13} strokeWidth={2} />,       bg: 'rgba(99,102,241,0.15)',  color: '#818cf8' },
    warning: { icon: <Calendar size={13} strokeWidth={2} />,  bg: 'rgba(245,158,11,0.15)',  color: '#fbbf24' },
    info:    { icon: <MessageSquare size={13} strokeWidth={2} />, bg: 'rgba(14,165,233,0.15)', color: '#38bdf8' },
    success: { icon: <CheckCircle size={13} strokeWidth={2} />, bg: 'rgba(16,185,129,0.15)',  color: '#34d399' },
  };
  const cfg = map[type] ?? map.info;
  return (
    <div
      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
      style={{ background: cfg.bg, color: cfg.color }}
    >
      {cfg.icon}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function CreatorHome({ user, runAI }: CreatorHomeProps) {
  const [aiTip, setAiTip]         = useState('');
  const [aiLoading, setAiLoading] = useState(true);

  const firstName = user.full_name.split(' ')[0];
  const initials  = user.full_name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();

  // XP
  const levelKey  = (user.level ?? 'rising') as keyof typeof XP_LEVELS;
  const levelData = XP_LEVELS[levelKey];
  const xp        = user.xp ?? 1240;
  const pct       = Math.min(100, Math.round(((xp - levelData.min) / (levelData.max - levelData.min)) * 100));
  const levelKeys = Object.keys(XP_LEVELS) as (keyof typeof XP_LEVELS)[];
  const nextIdx   = levelKeys.indexOf(levelKey) + 1;
  const nextLevel = nextIdx < levelKeys.length ? XP_LEVELS[levelKeys[nextIdx]] : null;
  const xpToNext  = nextLevel ? nextLevel.min - xp : 0;

  // Health score
  const healthScore = user.health_score ?? 82;

  // Active deals
  const myDeals    = DEMO_DEALS.filter(d => d.creator_ids.includes('creator-maya'));
  const activeDeals = myDeals.filter(d => ['contracted', 'brief_delivered', 'content_live'].includes(d.stage));

  // Stats
  const igFollowers    = user.instagram_followers ?? 84200;
  const ttFollowers    = user.tiktok_followers   ?? 129000;
  const totalFollowers = igFollowers + ttFollowers;
  const engagementRate = user.engagement_rate ?? 5.3;

  // Notifications (last 3)
  const recentNotifs = DEMO_NOTIFICATIONS_CREATOR.slice(0, 3);

  // Upcoming deadlines (next 7 days)
  const upcomingDeadlines = myDeals
    .filter(d => d.deadline && daysUntil(d.deadline) >= 0 && daysUntil(d.deadline) <= 7)
    .sort((a, b) => daysUntil(a.deadline!) - daysUntil(b.deadline!));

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

  // Quick action chips
  const quickActions = [
    { label: 'View Deals',  icon: <Target size={14} strokeWidth={2} />,     action: () => {} },
    { label: 'Find Opps',   icon: <TrendingUp size={14} strokeWidth={2} />, action: () => {} },
    { label: 'My Growth',   icon: <BarChart2 size={14} strokeWidth={2} />,  action: () => {} },
    { label: 'Academy',     icon: <BookOpen size={14} strokeWidth={2} />,   action: () => {} },
  ];

  return (
    <div className="page-pad space-y-4 max-w-2xl mx-auto">

      {/* ── Hero card ─────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="glass-card rounded-2xl overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(99,102,241,0.22) 0%, rgba(139,92,246,0.18) 60%, rgba(99,102,241,0.08) 100%)',
          border: '1px solid rgba(99,102,241,0.25)',
          padding: '20px',
        }}
      >
        {/* Top row: avatar + name + health ring */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {/* Avatar */}
            <div
              className="rounded-full flex items-center justify-center shrink-0 syne font-black text-base"
              style={{
                width: 48,
                height: 48,
                background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                color: '#fff',
                boxShadow: '0 4px 16px rgba(99,102,241,0.4)',
              }}
            >
              {initials}
            </div>
            {/* Name + niche */}
            <div className="min-w-0">
              <div className="syne text-xl font-black leading-tight truncate" style={{ color: 'var(--text-primary)' }}>
                {user.full_name}
              </div>
              {user.niche && (
                <div
                  className="text-xs mt-0.5 font-medium truncate"
                  style={{ color: 'rgba(163,148,255,0.85)' }}
                >
                  {user.niche}
                </div>
              )}
            </div>
          </div>

          {/* Health score ring */}
          <div className="flex flex-col items-center gap-0.5 shrink-0">
            <ProgressRing pct={healthScore} color="#a78bfa" size={52} />
            <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'rgba(163,148,255,0.7)' }}>
              Score
            </div>
          </div>
        </div>

        {/* XP bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold" style={{ color: levelData.color }}>
              {levelData.label}
            </span>
            <span className="text-[11px] font-semibold" style={{ color: 'rgba(241,245,249,0.6)' }}>
              {xp.toLocaleString()} XP
              {nextLevel && (
                <span style={{ color: 'rgba(241,245,249,0.35)' }}>
                  {' '}· {xpToNext.toLocaleString()} to {nextLevel.label}
                </span>
              )}
            </span>
          </div>
          {/* XP track */}
          <div
            className="w-full rounded-full"
            style={{ height: 5, background: 'rgba(255,255,255,0.1)' }}
          >
            <motion.div
              className="h-full rounded-full"
              style={{
                background: `linear-gradient(90deg, ${levelData.color}, #a78bfa)`,
                boxShadow: `0 0 8px ${levelData.color}60`,
              }}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 1, ease: [0.4, 0, 0.2, 1] }}
            />
          </div>
        </div>
      </motion.div>

      {/* ── Stats row ─────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.08 }}
        className="grid grid-cols-3 gap-2.5"
      >
        {[
          { label: 'FOLLOWERS',   value: formatFollowers(totalFollowers) },
          { label: 'ACTIVE DEALS', value: String(activeDeals.length) },
          { label: 'ENGAGEMENT',  value: `${engagementRate}%` },
        ].map(stat => (
          <button
            key={stat.label}
            className="pressable glass-card rounded-2xl flex flex-col items-center justify-center py-4 px-2 text-center"
          >
            <div className="syne num text-xl font-black" style={{ color: 'var(--text-primary)' }}>
              {stat.value}
            </div>
            <div
              className="text-[9px] font-black uppercase tracking-[0.15em] mt-1 leading-tight"
              style={{ color: 'var(--text-faint)' }}
            >
              {stat.label}
            </div>
          </button>
        ))}
      </motion.div>

      {/* ── Quick actions ──────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.12 }}
      >
        <div
          className="flex gap-2 pb-1"
          style={{ overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
        >
          {quickActions.map(qa => (
            <button
              key={qa.label}
              onClick={qa.action}
              className="pressable pill flex items-center gap-2 whitespace-nowrap shrink-0"
              style={{
                background: 'var(--accent-dim)',
                color: 'var(--accent)',
                border: '1px solid rgba(99,102,241,0.2)',
                paddingLeft: 14,
                paddingRight: 14,
                paddingTop: 8,
                paddingBottom: 8,
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {qa.icon}
              {qa.label}
            </button>
          ))}
        </div>
      </motion.div>

      {/* ── Recent activity ────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.16 }}
        className="glass-card rounded-2xl overflow-hidden"
      >
        <div className="ios-section-header">
          <Bell size={13} strokeWidth={2} />
          Recent Activity
        </div>
        <div>
          {recentNotifs.map((notif) => (
            <button key={notif.id} className="ios-row w-full text-left">
              <NotifIcon type={notif.type} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {notif.title}
                  </span>
                  {!notif.is_read && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: 'var(--accent)' }}
                    />
                  )}
                </div>
                <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                  {notif.message}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                  {timeAgo(notif.created_at)}
                </span>
                <ChevronRight size={14} strokeWidth={2} style={{ color: 'var(--text-faint)' }} />
              </div>
            </button>
          ))}
        </div>
      </motion.div>

      {/* ── Upcoming deadlines ─────────────────────────────────── */}
      {upcomingDeadlines.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          className="glass-card rounded-2xl overflow-hidden"
        >
          <div className="ios-section-header">
            <Calendar size={13} strokeWidth={2} />
            Upcoming Deadlines
          </div>
          <div>
            {upcomingDeadlines.map((deal) => {
              const days = daysUntil(deal.deadline!);
              const isUrgent = days <= 2;
              const deadlineColor = isUrgent ? 'var(--danger)' : days <= 4 ? 'var(--warning)' : 'var(--text-secondary)';
              const brandInitial = deal.brand_name.charAt(0).toUpperCase();
              return (
                <div key={deal.id} className="ios-row">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 syne text-sm font-black"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                  >
                    {brandInitial}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {deal.title}
                    </div>
                    <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                      {deal.brand_name}
                    </div>
                  </div>
                  <div
                    className="text-xs font-bold shrink-0"
                    style={{ color: deadlineColor }}
                  >
                    {days === 0 ? 'Due today' : `Due in ${days}d`}
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ── AI performance tip ─────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.24 }}
        className="glass-card rounded-2xl p-5"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center"
              style={{ background: 'var(--accent-dim)' }}
            >
              <Sparkles size={13} strokeWidth={1.8} style={{ color: 'var(--accent)' }} />
            </div>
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
        <AnimatePresence mode="wait">
          {aiLoading ? (
            <motion.div
              key="skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2"
            >
              <div className="skeleton h-3 w-full rounded" />
              <div className="skeleton h-3 w-4/5 rounded" />
            </motion.div>
          ) : (
            <motion.p
              key="tip"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {aiTip || 'Post your next Reel between 6–8pm on Tuesday or Thursday — peak engagement windows for beauty audiences in your timezone.'}
            </motion.p>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Bottom nav spacing */}
      <div className="mobile-nav-pad" />
    </div>
  );
}
