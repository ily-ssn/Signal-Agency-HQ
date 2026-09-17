import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  RotateCw, TrendingUp, TrendingDown, Zap,
  Instagram, Music2,
} from 'lucide-react';
import type { Profile, Deal } from '../../types';
import { getDeals } from '../../lib/db';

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

// ── Helpers ───────────────────────────────────────────────────
function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 100) / 10}K`;
  return String(n);
}

function daysUntil(deadline: string): number {
  const d = new Date(deadline);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - now.getTime()) / 86_400_000);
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
  const [deals, setDeals] = useState<Deal[]>([]);
  const firstName = user.full_name.split(' ')[0];

  const healthScore = user.health_score ?? 0;
  const igFollowers = user.instagram_followers ?? 0;
  const ttFollowers = user.tiktok_followers ?? 0;
  const engRate = user.engagement_rate ?? 0;

  useEffect(() => {
    getDeals({ creatorId: user.id }).then(setDeals).catch(() => null);
  }, [user.id]);

  function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    getDeals({ creatorId: user.id }).then(setDeals).catch(() => null);
    setTimeout(() => setRefreshing(false), 1500);
  }

  // Campaign status: active deals with upcoming deadlines
  const activeCampaigns = deals
    .filter(d => d.deadline && ['contracted', 'content_due', 'in_review', 'live'].includes(d.stage))
    .map(d => ({
      brand: d.brand_name,
      dueIn: daysUntil(d.deadline!),
      stage: d.stage,
      deliverable: d.deliverables,
    }))
    .sort((a, b) => a.dueIn - b.dueIn)
    .slice(0, 3);

  // Income computed from deals
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const earnedThisMonth = deals
    .filter(d => d.payment_status === 'paid' && d.deadline && new Date(d.deadline) >= monthStart)
    .reduce((s, d) => s + (d.creator_payout ?? 0), 0);
  const pending = deals
    .filter(d => d.payment_status === 'pending')
    .reduce((s, d) => s + (d.creator_payout ?? 0), 0);
  const nextDeal = deals
    .filter(d => d.payment_status === 'pending' && d.creator_payout > 0)
    .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))[0];

  const hasIncome = earnedThisMonth > 0 || pending > 0;
  const hasCampaigns = activeCampaigns.length > 0;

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
            {hasCampaigns
              ? `You have ${activeCampaigns.length} active campaign${activeCampaigns.length > 1 ? 's' : ''} in progress.`
              : 'Your Signal HQ is ready. Start landing your first campaign.'}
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
                  <HealthRing score={healthScore} />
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
                        {igFollowers > 0 ? formatFollowers(igFollowers) : '—'}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Instagram
                    </span>
                  </div>

                  {/* TikTok */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Music2 size={13} color="#ff0050" />
                      <span className="num" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {ttFollowers > 0 ? formatFollowers(ttFollowers) : '—'}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      TikTok
                    </span>
                  </div>

                  {/* Engagement Rate */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <TrendingUp size={13} color="var(--success)" />
                      <span className="num" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {engRate > 0 ? `${engRate}%` : '—'}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Avg ER
                    </span>
                  </div>
                </div>
              </div>

              {/* Score badge */}
              <div
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  marginTop: 14,
                  background: healthScore >= 75
                    ? 'rgba(62,207,142,0.1)'
                    : healthScore >= 50
                    ? 'rgba(245,165,36,0.1)'
                    : 'rgba(240,68,56,0.1)',
                  border: `1px solid ${healthScore >= 75
                    ? 'rgba(62,207,142,0.2)'
                    : healthScore >= 50
                    ? 'rgba(245,165,36,0.2)'
                    : 'rgba(240,68,56,0.2)'}`,
                  borderRadius: 99, padding: '4px 10px',
                }}
              >
                {healthScore >= 50
                  ? <TrendingUp size={11} color={healthScore >= 75 ? 'var(--success)' : 'var(--warning)'} />
                  : <TrendingDown size={11} color="var(--danger)" />
                }
                <span style={{
                  fontSize: 11, fontWeight: 600,
                  color: healthScore >= 75
                    ? 'var(--success)'
                    : healthScore >= 50
                    ? 'var(--warning)'
                    : 'var(--danger)',
                }}>
                  {healthScore > 0 ? `Score ${healthScore}/100` : 'Complete your profile to get a score'}
                </span>
              </div>
            </div>

            {/* ── Campaign Status ── */}
            <p className="ios-section-header">Campaign Status</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 28 }}>
              {hasCampaigns ? activeCampaigns.map((campaign, i) => {
                const isDanger = campaign.dueIn <= 3;
                const isWarning = !isDanger && campaign.dueIn <= 7;
                const dueColor = isDanger
                  ? 'var(--danger)'
                  : isWarning
                  ? 'var(--warning)'
                  : 'var(--text-faint)';
                const ctaLabel = campaign.dueIn <= 7 ? 'Submit Content' : 'View Brief';
                const dueLabel = campaign.dueIn < 0
                  ? 'Overdue'
                  : campaign.dueIn === 0
                  ? 'Due today'
                  : `Due in ${campaign.dueIn}d`;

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
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
                        <span className="num" style={{ fontSize: 12, fontWeight: 700, color: dueColor, whiteSpace: 'nowrap' }}>
                          {dueLabel}
                        </span>
                        <button
                          className="pressable"
                          style={{
                            fontSize: 11, fontWeight: 700, color: 'var(--accent-text)',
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
              }) : (
                <div
                  className="card-border"
                  style={{
                    borderRadius: 12, padding: '24px 20px',
                    textAlign: 'center',
                  }}
                >
                  <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: 0 }}>
                    No active campaigns yet — browse Opportunities to land your first deal.
                  </p>
                </div>
              )}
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
                <p className="num syne" style={{ fontSize: 18, fontWeight: 800, color: hasIncome ? 'var(--success)' : 'var(--text-faint)', margin: 0 }}>
                  {hasIncome ? `£${earnedThisMonth.toLocaleString('en-GB')}` : '£0'}
                </p>
              </div>

              <div style={{ padding: '16px 14px', borderRight: '1px solid var(--border)' }}>
                <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Pending
                </p>
                <p className="num syne" style={{ fontSize: 18, fontWeight: 800, color: pending > 0 ? 'var(--warning)' : 'var(--text-faint)', margin: 0 }}>
                  £{pending.toLocaleString('en-GB')}
                </p>
              </div>

              <div style={{ padding: '16px 14px' }}>
                <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Next
                </p>
                {nextDeal ? (
                  <>
                    <p className="num syne" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                      £{nextDeal.creator_payout.toLocaleString('en-GB')}
                    </p>
                    <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '4px 0 0' }}>
                      {nextDeal.brand_name}
                    </p>
                    {nextDeal.deadline && (
                      <p style={{ fontSize: 10, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                        {new Date(nextDeal.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="num syne" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-faint)', margin: 0 }}>
                    —
                  </p>
                )}
              </div>
            </div>

            {/* ── Growth Opportunity ── */}
            <p className="ios-section-header">Growth Opportunity</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="card-border" style={{ borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <Zap size={14} color="var(--accent)" />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-text)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Signal AI Tip
                  </span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
                  {igFollowers > 0 || ttFollowers > 0
                    ? `Keep your posting cadence consistent to grow your audience. Brands on Signal look for creators with high engagement — complete your profile with your niche and audience data to unlock better matches.`
                    : `Connect your social accounts in your profile to unlock personalised growth tips and get matched with brands that fit your audience.`
                  }
                </p>
              </div>

              <div className="card-border" style={{ borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <TrendingUp size={14} color="var(--success)" />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--success)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Next Step
                  </span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
                  {!hasCampaigns
                    ? `Head to Opportunities to browse live brand briefs. Apply to campaigns that match your niche — your first deal unlocks the full Signal dashboard.`
                    : `You have active campaigns — keep your content submissions on time to build a strong completion rate. Brands reward reliable creators with repeat partnerships.`
                  }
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
