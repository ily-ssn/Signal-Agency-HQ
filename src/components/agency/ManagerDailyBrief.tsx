import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  RotateCw, TrendingUp, AlertTriangle, Zap, BookOpen,
  ChevronRight, Circle,
} from 'lucide-react';
import type { Profile, Deal } from '../../types';
import { DEAL_STAGES } from '../../types';
import { generateWithBrainStream } from '../../lib/brain';
import { getDeals, getCreators } from '../../lib/db';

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

const DAILY_BRIEF = {
  generatedAt: 'Signal AI · Generated today at 7:00 AM',
  headline: "3 deals need your attention. Maya's TikTok reach is up 28% this week.",

  activeDeals: [
    { brand: 'GlowSkin Beauty',  creator: 'Maya Thompson',  stage: 'negotiating',   value: 1400, action: 'Counter-offer pending',         urgency: 'high'   },
    { brand: 'FitFuel Nutrition', creator: 'Jordan Blake',   stage: 'contracted',    value: 600,  action: 'Brief delivery due Friday',      urgency: 'medium' },
    { brand: 'LuxeTravel Co.',   creator: 'Priya Sharma',   stage: 'content_live',  value: 2500, action: 'Awaiting payment (net 14)',       urgency: 'low'    },
  ],

  talentAlerts: [
    { creator: 'Maya Thompson',  alert: 'TikTok reach +28% this week — timing for rate renegotiation',              type: 'positive' },
    { creator: 'Jordan Blake',   alert: 'Engagement rate dropped to 3.1% — down from 4.8%. Monitor for 7 days.',   type: 'warning'  },
    { creator: 'Priya Sharma',   alert: 'Campaign going live today — check FTC disclosure and UTM links',           type: 'action'   },
  ],

  industryIntel: [
    'Instagram confirmed Reels with trending audio get 40% more Explore distribution in the first 24h.',
    'TikTok raised minimum CPM for creator marketplace — brand budgets shifting to direct outreach.',
    'Q3 brand budgets opening: beauty and travel categories showing 25% YoY increase in influencer spend.',
  ],

  followUpReminders: [
    { brand: 'StyleHaus',  lastContact: '7 days ago', action: 'Proposal sent — no response. Send polite chase.',  urgency: 'high'   },
    { brand: 'UrbanGear',  lastContact: '5 days ago', action: 'Awaiting contract review. Chase legal team.',       urgency: 'medium' },
  ],

  rateUpdate: {
    summary:   'UK micro-influencer IG reel rates up 8% this month. Beauty niche premium now at +25% vs category average.',
    benchmark: 'Micro IG reel: £450–1,600 | TikTok: £350–1,200',
  },
};

// ── Helpers ───────────────────────────────────────────────────
function initials(name: string): string {
  return name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
}

function stageBadgeStyle(stage: string): React.CSSProperties {
  const map: Record<string, React.CSSProperties> = {
    prospecting:     { background: 'rgba(148,163,184,0.12)', color: 'var(--text-secondary)' },
    pitched:         { background: 'rgba(96,165,250,0.12)',  color: '#60a5fa' },
    negotiating:     { background: 'rgba(245,165,36,0.12)',  color: 'var(--warning)' },
    contracted:      { background: 'rgba(207,247,35,0.15)',  color: 'var(--accent-text)' },
    brief_delivered: { background: 'rgba(207,247,35,0.12)', color: 'var(--accent-text)' },
    content_live:    { background: 'rgba(62,207,142,0.12)',  color: 'var(--success)' },
    payment_pending: { background: 'rgba(245,165,36,0.12)',  color: 'var(--warning)' },
    closed:          { background: 'rgba(148,163,184,0.08)', color: 'var(--text-secondary)' },
  };
  return map[stage] ?? { background: 'rgba(148,163,184,0.1)', color: 'var(--text-secondary)' };
}

function stageLabel(stage: string): string {
  return DEAL_STAGES.find(s => s.key === stage)?.short ?? stage;
}

const URGENCY_COLOR: Record<string, string> = {
  high:   'var(--danger)',
  medium: 'var(--warning)',
  low:    'var(--success)',
};

const ALERT_TYPE_STYLE: Record<string, React.CSSProperties> = {
  positive: { background: 'rgba(62,207,142,0.08)',  borderLeft: '3px solid var(--success)' },
  warning:  { background: 'rgba(245,165,36,0.08)',  borderLeft: '3px solid var(--warning)' },
  action:   { background: 'rgba(207,247,35,0.08)',  borderLeft: '3px solid var(--accent)'  },
};

// ── Component ─────────────────────────────────────────────────
export default function ManagerDailyBrief({ user }: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const firstName = user.full_name.split(' ')[0];

  // ── DB data ───────────────────────────────────────────────
  const [deals, setDeals] = useState<Deal[]>([]);
  const [creators, setCreators] = useState<Profile[]>([]);

  useEffect(() => {
    Promise.all([getDeals(), getCreators()]).then(([d, c]) => {
      setDeals(d);
      setCreators(c);
    });
  }, []);

  // ── AI Brief state ────────────────────────────────────────
  const [briefText, setBriefText] = useState('');
  const [briefLoading, setBriefLoading] = useState(false);

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    const activeDeals = deals.filter(d => !['closed', 'prospecting'].includes(d.stage));
    const overdueDeals = deals.filter(d => d.deadline && new Date(d.deadline) < new Date() && d.stage !== 'closed');
    const pipelineValue = activeDeals.reduce((s, d) => s + d.deal_value, 0);
    const prompt = `Today is ${today}. Agency stats: ${activeDeals.length} active deals, ${overdueDeals.length} overdue deals${overdueDeals.length > 0 ? ` (${overdueDeals.map(d => d.brand_name).join(', ')})` : ''}, ${creators.length} creators on roster, pipeline value £${pipelineValue.toLocaleString()}. Generate a daily briefing. System: You are Signal Agency's AI assistant. Generate a crisp daily briefing for the agency manager. Include: top 3 priorities for today, any overdue deals, creator milestones to celebrate, and one strategic recommendation. Use bullet points. Max 200 words.`;
    setBriefLoading(true);
    generateWithBrainStream(
      prompt, user, [],
      (accumulated) => setBriefText(accumulated),
      () => setBriefLoading(false),
    );
  }, [deals, creators]);  // eslint-disable-line react-hooks/exhaustive-deps

  function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    setBriefText('');
    setBriefLoading(true);
    const today = new Date().toISOString().split('T')[0];
    const activeDeals = deals.filter(d => !['closed', 'prospecting'].includes(d.stage));
    const overdueDeals = deals.filter(d => d.deadline && new Date(d.deadline) < new Date() && d.stage !== 'closed');
    const pipelineValue = activeDeals.reduce((s, d) => s + d.deal_value, 0);
    const prompt = `Today is ${today}. Agency stats: ${activeDeals.length} active deals, ${overdueDeals.length} overdue deals, ${creators.length} creators, pipeline value £${pipelineValue.toLocaleString()}. Generate a daily briefing. System: You are Signal Agency's AI assistant. Generate a crisp daily briefing for the agency manager. Include: top 3 priorities for today, any overdue deals, creator milestones to celebrate, and one strategic recommendation. Use bullet points. Max 200 words.`;
    generateWithBrainStream(
      prompt, user, [],
      (accumulated) => setBriefText(accumulated),
      () => { setBriefLoading(false); setRefreshing(false); },
    );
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
              fontSize: 28,
              fontWeight: 700,
              color: 'var(--text-primary)',
              lineHeight: 1.1,
              margin: 0,
            }}
          >
            {TODAY_DATE}
          </h1>
          <p style={{ fontSize: 15, color: 'var(--text-secondary)', margin: '4px 0 0', fontWeight: 500 }}>
            Good morning, {firstName}
          </p>
          <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '2px 0 0' }}>
            {DAILY_BRIEF.generatedAt}
          </p>
        </div>

        <button
          className="pressable"
          onClick={handleRefresh}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            marginTop: 4,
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

      {/* ── Skeleton overlay ── */}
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
            {[90, 60, 75, 50].map((w, i) => (
              <div
                key={i}
                className="skeleton"
                style={{ height: 16, width: `${w}%`, borderRadius: 8 }}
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
            {/* ── AI Brief ── */}
            <div className="mb-7 rounded-2xl p-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderLeft: '3px solid var(--accent)' }}>
              <div className="flex items-center gap-2 mb-3">
                <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
                {briefLoading && <span className="ml-auto text-xs" style={{ color: 'var(--text-faint)' }}>thinking…</span>}
              </div>
              {briefLoading && !briefText && (
                <div className="space-y-2">
                  {[1,2,3].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${90 - i*10}%` }} />)}
                </div>
              )}
              {briefText && (
                <div className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                  {briefText}
                  {briefLoading && <span className="inline-block w-0.5 h-4 ml-0.5 animate-pulse" style={{ background: 'var(--accent)', verticalAlign: 'text-bottom' }} />}
                </div>
              )}
            </div>

            {/* ── Section 1: Deals ── */}
            <p className="ios-section-header">Deals This Week</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 8 }}>
              {DAILY_BRIEF.activeDeals.map((deal, i) => (
                <div
                  key={i}
                  className="card-border pressable"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '13px 14px',
                    borderRadius: 12,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                        {deal.brand}
                      </span>
                      <span
                        className="pill"
                        style={{
                          ...stageBadgeStyle(deal.stage),
                          fontSize: 10,
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: 99,
                          letterSpacing: '0.02em',
                        }}
                      >
                        {stageLabel(deal.stage)}
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0 0' }}>
                      {deal.creator}
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '3px 0 0' }}>
                      {deal.action}
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                    <span
                      className="num"
                      style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}
                    >
                      £{deal.value.toLocaleString('en-GB')}
                    </span>
                    <Circle
                      size={8}
                      fill={URGENCY_COLOR[deal.urgency]}
                      color={URGENCY_COLOR[deal.urgency]}
                    />
                  </div>
                </div>
              ))}
            </div>
            <button
              className="pressable"
              style={{
                fontSize: 13,
                color: 'var(--accent-text)',
                fontWeight: 600,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '6px 0',
                marginBottom: 28,
              }}
            >
              View Pipeline
            </button>

            {/* ── Section 2: Talent Alerts ── */}
            <p className="ios-section-header">Talent Alerts</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 28 }}>
              {DAILY_BRIEF.talentAlerts.map((item, i) => {
                const Icon =
                  item.type === 'positive' ? TrendingUp :
                  item.type === 'warning'  ? AlertTriangle :
                  Zap;

                const iconColor =
                  item.type === 'positive' ? 'var(--success)' :
                  item.type === 'warning'  ? 'var(--warning)' :
                  'var(--accent)';

                return (
                  <div
                    key={i}
                    className="ios-row"
                    style={{
                      ...ALERT_TYPE_STYLE[item.type],
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '12px 14px',
                      borderRadius: 12,
                    }}
                  >
                    {/* Avatar */}
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: '50%',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--text-secondary)',
                        flexShrink: 0,
                        letterSpacing: '0.02em',
                      }}
                    >
                      {initials(item.creator)}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                        {item.creator}
                      </p>
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0 0', lineHeight: 1.4 }}>
                        {item.alert}
                      </p>
                    </div>

                    <Icon size={16} color={iconColor} style={{ flexShrink: 0 }} />
                  </div>
                );
              })}
            </div>

            {/* ── Section 3: Industry Intel ── */}
            <p className="ios-section-header">Industry Intel</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {DAILY_BRIEF.industryIntel.map((item, i) => (
                <div
                  key={i}
                  className="ios-row"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <BookOpen size={15} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                    {item}
                  </p>
                </div>
              ))}
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 8, marginBottom: 28 }}>
              From Signal AI research
            </p>

            {/* ── Section 4: Follow-up Reminders ── */}
            <p className="ios-section-header">Follow-up Reminders</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 28 }}>
              {DAILY_BRIEF.followUpReminders.map((item, i) => {
                const isDanger = item.lastContact.startsWith('7') || parseInt(item.lastContact) >= 7;
                return (
                  <div
                    key={i}
                    className="card-border pressable"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '13px 14px',
                      borderRadius: 12,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                        {item.brand}
                      </p>
                      <p
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: isDanger ? 'var(--danger)' : 'var(--warning)',
                          margin: '2px 0 0',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        Last contact: {item.lastContact}
                      </p>
                      <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '3px 0 0' }}>
                        {item.action}
                      </p>
                    </div>
                    <ChevronRight size={16} color="var(--text-faint)" style={{ flexShrink: 0 }} />
                  </div>
                );
              })}
            </div>

            {/* ── Section 5: Rate Intelligence ── */}
            <p className="ios-section-header">Rate Intelligence</p>
            <div className="glass-card" style={{ marginBottom: 8, padding: '18px 20px' }}>
              <p
                className="syne"
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  margin: 0,
                  lineHeight: 1.5,
                }}
              >
                {DAILY_BRIEF.rateUpdate.summary}
              </p>
              <p
                className="num"
                style={{
                  fontSize: 13,
                  color: 'var(--accent-text)',
                  margin: '10px 0 0',
                  fontWeight: 600,
                  letterSpacing: '0.01em',
                }}
              >
                {DAILY_BRIEF.rateUpdate.benchmark}
              </p>
              <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '8px 0 0' }}>
                Updated today
              </p>
            </div>

            {/* bottom nav padding */}
            <div className="mobile-nav-pad" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
