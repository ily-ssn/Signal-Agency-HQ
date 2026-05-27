import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  RotateCw, TrendingUp, TrendingDown, Zap,
  Instagram, Music2,
} from 'lucide-react';
import type { Profile } from '../../types';

// ── Props ─────────────────────────────────────────────────────
interface Props {
  user: Profile;
}

// ── Static data ───────────────────────────────────────────────
const TODAY_DATE = new Date().toLocaleDateString('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const CREATOR_BRIEF = {
  generatedAt: 'Signal AI · Generated today',
  greeting: 'Your reach is trending up. One campaign due this week.',

  accountHealth: {
    score: 82,
    trend: 'up',
    trendPct: '+12%',
    instagramFollowers: 84200,
    instagramTrend: '+1,240 this week',
    tiktokFollowers: 129000,
    tiktokTrend: '+3,800 this week',
    engagementRate: 5.3,
    engagementTrend: 'up',
  },

  contentPerformance: {
    topPost: {
      platform: 'tiktok',
      description: 'GRWM morning routine',
      views: '287K',
      er: '6.8%',
      postedDaysAgo: 4,
    },
    insight:
      'Your morning routine format outperformed your average by 3.2x. Post more in this style this week.',
  },

  campaignStatus: [
    {
      brand: 'GlowSkin Beauty',
      dueIn: 3,
      stage: 'content_due',
      deliverable: '1x IG Reel + 3x Stories',
      action: 'Create and submit for approval',
    },
    {
      brand: 'FitFuel Nutrition',
      dueIn: 12,
      stage: 'contracted',
      deliverable: '2x TikTok videos',
      action: 'Brief delivered — awaiting your content',
    },
  ],

  income: {
    earnedThisMonth: 2140,
    pending: 1000,
    nextPayment: { brand: 'LuxeTravel Co.', amount: 2375, dueDate: '10 Jun 2026' },
  },

  growthOpportunity: {
    tip: "You're 3 weeks away from hitting 90K on TikTok. This is the ideal time to renegotiate your FitFuel rate — brands pay 20-30% more in the 85K-100K window.",
    trendFormat:
      'Trending this week in beauty: "morning shed routine" format. Your audience is 72% female 18-28 — high match.',
  },
};

// ── Helpers ───────────────────────────────────────────────────
function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 100) / 10}K`;
  return String(n);
}

// ── Health Score Ring ─────────────────────────────────────────
function HealthRing({ score }: { score: number }) {
  const SIZE = 64;
  const STROKE = 5;
  const R = (SIZE - STROKE) / 2;
  const CIRC = 2 * Math.PI * R;
  const [animated, setAnimated] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setAnimated(score), 120);
    return () => clearTimeout(t);
  }, [score]);

  const dashoffset = CIRC - (animated / 100) * CIRC;
  const color =
    score >= 75 ? 'var(--success)' : score >= 50 ? 'var(--warning)' : 'var(--danger)';

  return (
    <div style={{ position: 'relative', width: SIZE, height: SIZE, flexShrink: 0 }}>
      <svg width={SIZE} height={SIZE} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={SIZE / 2} cy={SIZE / 2} r={R}
          fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={STROKE}
        />
        <circle
          cx={SIZE / 2} cy={SIZE / 2} r={R}
          fill="none" stroke={color} strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={dashoffset}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.4,0,0.2,1)' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <span className="num syne" style={{ fontSize: 18, fontWeight: 800, color, lineHeight: 1 }}>
          {animated}
        </span>
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────
export default function CreatorDailyBrief({ user }: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const firstName = user.full_name.split(' ')[0];
  const { accountHealth, contentPerformance, campaignStatus, income, growthOpportunity } =
    CREATOR_BRIEF;

  function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1500);
  }

  return (
    <div className="page-pad" style={{ paddingTop: 0 }}>
      {/* ── Header ── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          paddingTop: 24,
          paddingBottom: 20,
        }}
      >
        <div>
          <h1
            className="syne"
            style={{
              fontSize: 26,
              fontWeight: 700,
              color: 'var(--text-primary)',
              lineHeight: 1.15,
              margin: 0,
            }}
          >
            Good morning, {firstName}
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '5px 0 0', lineHeight: 1.5 }}>
            {CREATOR_BRIEF.greeting}
          </p>
          <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '3px 0 0' }}>
            {TODAY_DATE}
          </p>
        </div>

        <button
          className="pressable"
          onClick={handleRefresh}
          style={{
            width: 36, height: 36,
            borderRadius: '50%',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', flexShrink: 0, marginTop: 4,
          }}
          aria-label="Refresh briefing"
        >
          <RotateCw
            size={15}
            color="var(--text-secondary)"
            style={{
              transition: 'transform 0.6s ease',
              transform: refreshing ? 'rotate(360deg)' : 'rotate(0deg)',
            }}
          />
        </button>
      </motion.div>

      {/* ── Skeleton ── */}
      <AnimatePresence>
        {refreshing && (
          <motion.div
            key="skeleton"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}
          >
            {[85, 55, 70, 45, 80].map((w, i) => (
              <div
                key={i}
                className="skeleton"
                style={{ height: 15, width: `${w}%`, borderRadius: 8 }}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {!refreshing && (
          <motion.div
            key="content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            {/* ── Health Score Card ── */}
            <div className="glass-card" style={{ marginBottom: 28, padding: '18px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                <div>
                  <HealthRing score={accountHealth.score} />
                  <p
                    style={{
                      fontSize: 10, color: 'var(--text-faint)',
                      textAlign: 'center', margin: '5px 0 0',
                      letterSpacing: '0.04em', textTransform: 'uppercase',
                    }}
                  >
                    Health
                  </p>
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {/* Instagram */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Instagram size={13} color="#e1306c" />
                      <span className="num" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {formatFollowers(accountHealth.instagramFollowers)}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--success)' }}>
                      {accountHealth.instagramTrend}
                    </span>
                  </div>

                  {/* TikTok */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Music2 size={13} color="#ff0050" />
                      <span className="num" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {formatFollowers(accountHealth.tiktokFollowers)}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--success)' }}>
                      {accountHealth.tiktokTrend}
                    </span>
                  </div>

                  {/* Engagement Rate */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {accountHealth.engagementTrend === 'up'
                        ? <TrendingUp size={13} color="var(--success)" />
                        : <TrendingDown size={13} color="var(--danger)" />
                      }
                      <span className="num" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {accountHealth.engagementRate}%
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Avg ER
                    </span>
                  </div>
                </div>
              </div>

              {/* Trend badge */}
              <div
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  marginTop: 14,
                  background: 'rgba(16,185,129,0.1)',
                  border: '1px solid rgba(16,185,129,0.2)',
                  borderRadius: 99, padding: '4px 10px',
                }}
              >
                <TrendingUp size={11} color="var(--success)" />
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--success)' }}>
                  {accountHealth.trendPct} vs last week
                </span>
              </div>
            </div>

            {/* ── Top Content Card ── */}
            <p className="ios-section-header">Top Content This Week</p>
            <div className="card-border" style={{ borderRadius: 12, padding: '14px 16px', marginBottom: 28 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span
                  style={{
                    fontSize: 10, fontWeight: 700, color: '#ff0050',
                    background: 'rgba(255,0,80,0.1)',
                    border: '1px solid rgba(255,0,80,0.2)',
                    borderRadius: 99, padding: '2px 8px',
                    textTransform: 'uppercase', letterSpacing: '0.04em',
                  }}
                >
                  TikTok
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                  Top post — {contentPerformance.topPost.postedDaysAgo}d ago
                </span>
              </div>
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                {contentPerformance.topPost.description}
              </p>
              <div style={{ display: 'flex', gap: 16, marginBottom: 10 }}>
                <span className="num" style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>
                  {contentPerformance.topPost.views} views
                </span>
                <span className="num" style={{ fontSize: 13, color: 'var(--success)', fontWeight: 600 }}>
                  {contentPerformance.topPost.er} ER
                </span>
              </div>
              <div style={{ background: 'var(--accent-dim)', borderRadius: 8, padding: '10px 12px' }}>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, fontStyle: 'italic', lineHeight: 1.5 }}>
                  {contentPerformance.insight}
                </p>
              </div>
            </div>

            {/* ── Campaign Status ── */}
            <p className="ios-section-header">Campaign Status</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 28 }}>
              {campaignStatus.map((campaign, i) => {
                const isDanger = campaign.dueIn <= 3;
                const isWarning = !isDanger && campaign.dueIn <= 7;
                const dueColor = isDanger
                  ? 'var(--danger)'
                  : isWarning
                  ? 'var(--warning)'
                  : 'var(--text-faint)';
                const ctaLabel = campaign.dueIn <= 7 ? 'Submit Content' : 'View Brief';

                return (
                  <div
                    key={i}
                    className="card-border pressable"
                    style={{ borderRadius: 12, padding: '14px 16px' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                          {campaign.brand}
                        </p>
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                          {campaign.deliverable}
                        </p>
                        <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                          {campaign.action}
                        </p>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
                        <span className="num" style={{ fontSize: 12, fontWeight: 700, color: dueColor, whiteSpace: 'nowrap' }}>
                          Due in {campaign.dueIn}d
                        </span>
                        <button
                          className="pressable"
                          style={{
                            fontSize: 11, fontWeight: 700, color: 'var(--accent)',
                            background: 'none',
                            border: '1px solid var(--accent)',
                            borderRadius: 8, padding: '0 10px', height: 36,
                            cursor: 'pointer', whiteSpace: 'nowrap', letterSpacing: '0.01em',
                          }}
                        >
                          {ctaLabel}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── Income Tracker ── */}
            <p className="ios-section-header">Income</p>
            <div
              className="glass-card"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: 0,
                marginBottom: 28,
                padding: 0,
                overflow: 'hidden',
              }}
            >
              <div style={{ padding: '16px 14px', borderRight: '1px solid var(--border)' }}>
                <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  This Month
                </p>
                <p className="num syne" style={{ fontSize: 18, fontWeight: 800, color: 'var(--success)', margin: 0 }}>
                  £{income.earnedThisMonth.toLocaleString('en-GB')}
                </p>
              </div>

              <div style={{ padding: '16px 14px', borderRight: '1px solid var(--border)' }}>
                <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Pending
                </p>
                <p className="num syne" style={{ fontSize: 18, fontWeight: 800, color: 'var(--warning)', margin: 0 }}>
                  £{income.pending.toLocaleString('en-GB')}
                </p>
              </div>

              <div style={{ padding: '16px 14px' }}>
                <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Next
                </p>
                <p className="num syne" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  £{income.nextPayment.amount.toLocaleString('en-GB')}
                </p>
                <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '4px 0 0' }}>
                  {income.nextPayment.brand}
                </p>
                <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                  {income.nextPayment.dueDate}
                </p>
              </div>
            </div>

            {/* ── Growth Opportunity ── */}
            <p className="ios-section-header">Growth Opportunity</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="card-border" style={{ borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <Zap size={14} color="var(--accent)" />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Signal AI Tip
                  </span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
                  {growthOpportunity.tip}
                </p>
              </div>

              <div className="card-border" style={{ borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <TrendingUp size={14} color="var(--success)" />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--success)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Trending Format
                  </span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
                  {growthOpportunity.trendFormat}
                </p>
              </div>
            </div>

            <div className="mobile-nav-pad" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
