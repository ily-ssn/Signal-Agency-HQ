import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Zap, ChevronDown, ChevronUp, Send, CheckCircle, XCircle, Users, Activity, TrendingUp, Sparkles } from 'lucide-react';
import { generateWithBrain } from '../../lib/brain';
import BottomSheet from '../shared/BottomSheet';
import PlatformLogo, { PlatformBadge } from '../shared/PlatformLogo';
import { DEMO_CREATORS, DEMO_OPPORTUNITIES } from '../../data/demoSeed';
import type { Profile } from '../../types';
import { TIER_CONFIG } from '../../types';
import type { Opportunity } from '../../types';

interface Props { user: Profile }

function scoreMatch(creator: Profile, opp: Opportunity): number {
  let score = 40;
  // Niche match (25 pts)
  if (opp.required_niche?.length && creator.niche && opp.required_niche.some(n => creator.niche!.toLowerCase().includes(n.toLowerCase()))) score += 25;
  // Tier match (20 pts)
  if (!opp.required_tier?.length || (creator.tier && opp.required_tier.includes(creator.tier))) score += 20;
  // Engagement rate bonus (up to 10 pts)
  const er = creator.engagement_rate ?? 0;
  if (er >= 6) score += 10;
  else if (er >= 4) score += 6;
  else if (er >= 2) score += 3;
  // Health score bonus (up to 10 pts)
  const hs = creator.health_score ?? 0;
  if (hs >= 80) score += 10;
  else if (hs >= 60) score += 6;
  else if (hs >= 40) score += 3;
  // Platform match (5 pts)
  const platHandles: Record<string, boolean> = {
    instagram: !!creator.instagram_handle,
    tiktok:    !!creator.tiktok_handle,
    youtube:   !!creator.youtube_handle,
  };
  if (opp.platform && platHandles[opp.platform]) score += 5;
  // Urgency boost (5 pts)
  const days = Math.ceil((new Date(opp.deadline).getTime() - Date.now()) / 86400000);
  if (days > 0 && days < 7) score += 5;
  return Math.min(score, 100);
}

interface MatchResult {
  creator: Profile;
  score: number;
  nicheMatch: boolean;
  tierMatch: boolean;
  urgencyBoost: boolean;
}

interface DetailState {
  open: boolean;
  creator: Profile | null;
  opp: Opportunity | null;
  match: MatchResult | null;
}

function getInitials(name: string): string {
  return name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
}

function formatFollowers(n?: number): string {
  if (!n) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

const AVATAR_GRADIENTS = [
  'var(--accent)',
  'linear-gradient(135deg,var(--accent),#f97316)',
  'linear-gradient(135deg,var(--success),#06b6d4)',
  'linear-gradient(135deg,var(--warning),var(--danger))',
];

function avatarGradient(id: string): string {
  const idx = id.charCodeAt(id.length - 1) % AVATAR_GRADIENTS.length;
  return AVATAR_GRADIENTS[idx];
}

function ScorePill({ score }: { score: number }) {
  const color = score >= 80 ? 'var(--success)' : score >= 60 ? 'var(--warning)' : 'var(--text-faint)';
  const bg = score >= 80 ? 'rgba(62,207,142,0.12)' : score >= 60 ? 'rgba(245,165,36,0.12)' : 'rgba(71,85,105,0.18)';
  return (
    <span
      className="pill"
      style={{ color, background: bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.02em' }}
    >
      {score}% match
    </span>
  );
}

export default function SmartMatch({ user }: Props) {
  const [ran, setRan] = useState(true); // auto-run on mount
  const [lastRun, setLastRun] = useState<Date | null>(new Date());
  const [pitchedKeys, setPitchedKeys] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('signal_pitched_matches') ?? '[]')); }
    catch { return new Set(); }
  });
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [detail, setDetail] = useState<DetailState>({ open: false, creator: null, opp: null, match: null });
  const [aiFitKey, setAiFitKey] = useState<string | null>(null);
  const [aiFitTexts, setAiFitTexts] = useState<Record<string, string>>({});
  const [aiFitLoading, setAiFitLoading] = useState<Record<string, boolean>>({});

  async function handleAIFit(creator: Profile, opp: Opportunity, mr: MatchResult) {
    const key = `${creator.id}-${opp.id}`;
    if (aiFitKey === key) { setAiFitKey(null); return; }
    setAiFitKey(key);
    if (aiFitTexts[key]) return;
    setAiFitLoading(prev => ({ ...prev, [key]: true }));
    try {
      const res = await generateWithBrain(
        `Evaluate fit: Creator ${creator.full_name}, ${creator.niche} niche, ${formatFollowers(creator.instagram_followers)} IG followers, ${(creator.engagement_rate ?? 3).toFixed(1)}% ER, tier: ${creator.tier ?? 'micro'}. Brand opportunity: ${opp.brand_name} — ${opp.title}, £${opp.pay_min.toLocaleString()}–£${opp.pay_max.toLocaleString()}, platform: ${opp.platform}. Score: ${mr.score}%. Write 2 sentences: one on why this is a good or bad fit, one negotiation angle.`,
        user
      );
      setAiFitTexts(prev => ({ ...prev, [key]: res.text }));
    } catch {
      setAiFitTexts(prev => ({ ...prev, [key]: 'Unable to assess fit right now.' }));
    } finally {
      setAiFitLoading(prev => ({ ...prev, [key]: false }));
    }
  }

  const openOpps = DEMO_OPPORTUNITIES.filter(o => o.spots_available > o.spots_taken);

  const runMatching = useCallback(() => {
    setRan(true);
    setLastRun(new Date());
  }, []);

  const toggleCollapse = (oppId: string) => {
    setCollapsed(prev => ({ ...prev, [oppId]: !prev[oppId] }));
  };

  const getMatchResults = (opp: Opportunity): MatchResult[] => {
    return DEMO_CREATORS
      .map(creator => {
        const nicheMatch = !!(opp.required_niche?.length && creator.niche && opp.required_niche.some(n => creator.niche!.includes(n)));
        const tierMatch = !opp.required_tier?.length || !!(creator.tier && opp.required_tier.includes(creator.tier));
        const days = Math.ceil((new Date(opp.deadline).getTime() - Date.now()) / 86400000);
        const urgencyBoost = days < 7;
        const score = scoreMatch(creator, opp);
        return { creator, score, nicheMatch, tierMatch, urgencyBoost };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  };

  const openDetail = (creator: Profile, opp: Opportunity, match: MatchResult) => {
    setDetail({ open: true, creator, opp, match });
  };

  const closeDetail = () => setDetail(prev => ({ ...prev, open: false }));

  const daysUntil = (deadline: string) => {
    return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
  };

  const formatLastRun = (d: Date | null) => {
    if (!d) return '';
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diff < 10) return 'just now';
    if (diff < 60) return `${diff}s ago`;
    return `${Math.floor(diff / 60)}m ago`;
  };

  const totalFollowers = (c: Profile) =>
    (c.instagram_followers ?? 0) + (c.tiktok_followers ?? 0) + (c.youtube_subscribers ?? 0);

  return (
    <div className="page-pad mobile-nav-pad" style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
      {/* Header */}
      <div style={{ paddingTop: 24, paddingBottom: 20 }}>
        <div className="flex items-center gap-2" style={{ marginBottom: 4 }}>
          <Zap size={20} color="var(--accent)" strokeWidth={2.2} />
          <h1 className="syne" style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Smart Match
          </h1>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, margin: 0 }}>
          AI-ranked creator–opportunity pairings
        </p>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 28 }}>
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={runMatching}
          style={{
            width: '100%',
            height: 48,
            background: 'var(--accent)',
            color: 'var(--on-accent)',
            border: 'none',
            borderRadius: 14,
            fontSize: 15,
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            letterSpacing: '0.01em',
          }}
        >
          <Zap size={16} strokeWidth={2.5} />
          {ran ? 'Re-run Matching' : 'Run Matching'}
        </motion.button>
        {lastRun && (
          <p style={{ color: 'var(--text-faint)', fontSize: 12, textAlign: 'center', margin: 0 }}>
            Last run: {formatLastRun(lastRun)}
          </p>
        )}
      </div>

      {/* Results */}
      <AnimatePresence>
        {ran && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
          >
            {openOpps.length === 0 ? (
              <div
                className="card-border"
                style={{ borderRadius: 16, padding: 32, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 14 }}
              >
                No open opportunities with available spots right now.
              </div>
            ) : (
              openOpps.map(opp => {
                const results = getMatchResults(opp);
                const isCollapsed = collapsed[opp.id];
                const days = daysUntil(opp.deadline);
                return (
                  <div key={opp.id}>
                    {/* Opportunity header */}
                    <motion.div
                      className="card-border pressable"
                      whileTap={{ scale: 0.99 }}
                      onClick={() => toggleCollapse(opp.id)}
                      style={{
                        borderRadius: 16,
                        padding: 16,
                        cursor: 'pointer',
                        background: 'var(--bg-surface)',
                        marginBottom: 2,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                            <span className="syne" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                              {opp.brand_name}
                            </span>
                            <PlatformBadge platform={opp.platform} size={12} />
                          </div>
                          <p style={{ color: 'var(--text-secondary)', fontSize: 13, margin: '0 0 8px' }}>
                            {opp.title}
                          </p>
                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                            <span className="num" style={{ color: 'var(--text-primary)', fontSize: 13, fontWeight: 700 }}>
                              £{opp.pay_min.toLocaleString()}–£{opp.pay_max.toLocaleString()}
                            </span>
                            <span style={{ color: days <= 7 ? 'var(--danger)' : 'var(--text-faint)', fontSize: 12 }}>
                              {days <= 0 ? 'Deadline passed' : `${days}d left`}
                            </span>
                            <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
                              {opp.spots_available - opp.spots_taken} spot{opp.spots_available - opp.spots_taken !== 1 ? 's' : ''} open
                            </span>
                          </div>
                        </div>
                        <div style={{ color: 'var(--text-faint)', flexShrink: 0, marginTop: 2 }}>
                          {isCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
                        </div>
                      </div>
                    </motion.div>

                    {/* Creator matches */}
                    <AnimatePresence>
                      {!isCollapsed && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.25 }}
                          style={{ overflow: 'hidden' }}
                        >
                          <div
                            className="card-border"
                            style={{
                              borderRadius: '0 0 16px 16px',
                              background: 'var(--bg-surface)',
                              borderTop: 'none',
                            }}
                          >
                            {results.map((mr, idx) => (
                              <React.Fragment key={mr.creator.id}>
                              <motion.div
                                className="ios-row pressable"
                                whileTap={{ scale: 0.98 }}
                                onClick={() => openDetail(mr.creator, opp, mr)}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 12,
                                  padding: '12px 16px',
                                  cursor: 'pointer',
                                  borderBottom: idx < results.length - 1 ? '1px solid var(--border)' : 'none',
                                }}
                              >
                                {/* Avatar */}
                                <div
                                  style={{
                                    width: 40,
                                    height: 40,
                                    borderRadius: 12,
                                    background: avatarGradient(mr.creator.id),
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: 13,
                                    fontWeight: 800,
                                    color: '#fff',
                                    flexShrink: 0,
                                    letterSpacing: '0.02em',
                                  }}
                                >
                                  {getInitials(mr.creator.full_name)}
                                </div>

                                {/* Name + niche */}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                                    {mr.creator.full_name}
                                  </p>
                                  {mr.creator.niche && (
                                    <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--text-faint)' }}>
                                      {mr.creator.niche}
                                    </p>
                                  )}
                                </div>

                                {/* Score + pitch */}
                                {(() => {
                                  const pitchKey = `${mr.creator.id}-${opp.id}`;
                                  const isPitched = pitchedKeys.has(pitchKey);
                                  return (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                      <ScorePill score={mr.score} />
                                      <motion.button
                                        whileTap={{ scale: 0.92 }}
                                        onClick={e => { e.stopPropagation(); handleAIFit(mr.creator, opp, mr); }}
                                        style={{
                                          height: 28,
                                          paddingInline: 8,
                                          background: aiFitKey === `${mr.creator.id}-${opp.id}` ? 'rgba(207,247,35,0.15)' : 'transparent',
                                          border: '1px solid rgba(207,247,35,0.4)',
                                          borderRadius: 8,
                                          color: 'var(--accent-text)',
                                          fontSize: 11,
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 3,
                                        }}
                                      >
                                        <Sparkles size={9} />✦ Fit
                                      </motion.button>
                                      {isPitched ? (
                                        <span style={{ height: 28, paddingInline: 10, display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--success)', background: 'rgba(62,207,142,0.1)', border: '1px solid rgba(62,207,142,0.25)', borderRadius: 8 }}>
                                          <CheckCircle size={10} strokeWidth={2.5} /> Pitched
                                        </span>
                                      ) : (
                                        <motion.button
                                          whileTap={{ scale: 0.92 }}
                                          onClick={e => { e.stopPropagation(); openDetail(mr.creator, opp, mr); }}
                                          style={{
                                            height: 28,
                                            paddingInline: 10,
                                            background: 'transparent',
                                            border: '1px solid var(--accent)',
                                            borderRadius: 8,
                                            color: 'var(--accent-text)',
                                            fontSize: 11,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 4,
                                          }}
                                        >
                                          <Send size={10} strokeWidth={2.5} />
                                          Pitch
                                        </motion.button>
                                      )}
                                    </div>
                                  );
                                })()}
                              </motion.div>
                              {/* AI Fit panel */}
                              {aiFitKey === `${mr.creator.id}-${opp.id}` && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  style={{ padding: '0 16px 12px', overflow: 'hidden' }}
                                >
                                  <div className="rounded-xl p-3" style={{ background: 'rgba(207,247,35,0.06)', border: '1px solid rgba(207,247,35,0.18)' }}>
                                    <div className="flex items-center gap-2 mb-1.5">
                                      <div className="w-4 h-4 rounded flex items-center justify-center text-[9px] font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
                                      <span className="text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>AI Fit Analysis</span>
                                    </div>
                                    {aiFitLoading[`${mr.creator.id}-${opp.id}`] && (
                                      <div className="space-y-1.5">
                                        {[1,2].map(i => <div key={i} className="animate-pulse" style={{ height: 11, borderRadius: 5, background: 'rgba(207,247,35,0.15)', width: `${80-i*15}%` }} />)}
                                      </div>
                                    )}
                                    {aiFitTexts[`${mr.creator.id}-${opp.id}`] && (
                                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)', margin: 0 }}>{aiFitTexts[`${mr.creator.id}-${opp.id}`]}</p>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                              </React.Fragment>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* No results yet prompt */}
      {!ran && (
        <div
          style={{
            textAlign: 'center',
            padding: '48px 24px',
            color: 'var(--text-faint)',
            fontSize: 14,
          }}
        >
          <Zap size={36} color="var(--accent)" style={{ opacity: 0.35, marginBottom: 12 }} />
          <p style={{ margin: 0 }}>Run matching to see AI-ranked creator–opportunity pairings</p>
        </div>
      )}

      {/* Detail BottomSheet */}
      <BottomSheet
        open={detail.open}
        onClose={closeDetail}
        snapPoints="full"
        title={detail.creator ? `${detail.creator.full_name}` : undefined}
      >
        {detail.creator && detail.opp && detail.match && (() => {
          const c = detail.creator;
          const m = detail.match;
          const scoreColor = m.score >= 80 ? 'var(--success)' : m.score >= 60 ? 'var(--warning)' : 'var(--text-faint)';
          const tierCfg = c.tier ? TIER_CONFIG[c.tier] : null;
          const totalF = totalFollowers(c);

          return (
            <div style={{ padding: '20px 20px 32px' }}>
              {/* Avatar + tier */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, marginBottom: 24 }}>
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 20,
                    background: avatarGradient(c.id),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 22,
                    fontWeight: 800,
                    color: '#fff',
                  }}
                >
                  {getInitials(c.full_name)}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <h2 className="syne" style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>
                    {c.full_name}
                  </h2>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {tierCfg && (
                      <span
                        className="pill"
                        style={{ fontSize: 11, color: tierCfg.color, background: tierCfg.bg, fontWeight: 700 }}
                      >
                        {tierCfg.label}
                      </span>
                    )}
                    {c.niche && (
                      <span className="pill" style={{ fontSize: 11, color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}>
                        {c.niche}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Match score large display */}
              <div
                className="card-border"
                style={{
                  borderRadius: 16,
                  padding: '20px 16px',
                  textAlign: 'center',
                  marginBottom: 16,
                  background: 'var(--bg-surface)',
                }}
              >
                <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Match Score
                </p>
                <span
                  className="syne num"
                  style={{ fontSize: 52, fontWeight: 900, color: scoreColor, lineHeight: 1 }}
                >
                  {m.score}
                </span>
                <span style={{ fontSize: 20, color: scoreColor, fontWeight: 700 }}>%</span>
                <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                  vs {detail.opp.brand_name} — {detail.opp.title}
                </p>
              </div>

              {/* Score breakdown */}
              <div className="card-border" style={{ borderRadius: 16, overflow: 'hidden', marginBottom: 16, background: 'var(--bg-surface)' }}>
                <div className="ios-section-header" style={{ padding: '10px 16px 6px', fontSize: 11, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Score Breakdown
                </div>
                {[
                  {
                    label: 'Niche Fit',
                    hit: m.nicheMatch,
                    pts: m.nicheMatch ? 25 : 0,
                    desc: m.nicheMatch ? `Matches required niche` : 'Niche not aligned',
                  },
                  {
                    label: 'Tier Match',
                    hit: m.tierMatch,
                    pts: m.tierMatch ? 20 : 0,
                    desc: m.tierMatch ? `Tier qualifies` : 'Tier not in required range',
                  },
                  {
                    label: 'Urgency Boost',
                    hit: m.urgencyBoost,
                    pts: m.urgencyBoost ? 5 : 0,
                    desc: m.urgencyBoost ? 'Deadline within 7 days' : 'No urgency bonus',
                  },
                  {
                    label: 'Base Score',
                    hit: true,
                    pts: 50,
                    desc: 'All creators start at 50',
                  },
                ].map((row, i, arr) => (
                  <div
                    key={row.label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '11px 16px',
                      borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none',
                    }}
                  >
                    {row.hit
                      ? <CheckCircle size={16} color="var(--success)" strokeWidth={2} style={{ flexShrink: 0 }} />
                      : <XCircle size={16} color="var(--danger)" style={{ opacity: 0.5, flexShrink: 0 }} strokeWidth={2} />
                    }
                    <div style={{ flex: 1 }}>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{row.label}</p>
                      <p style={{ margin: '1px 0 0', fontSize: 11, color: 'var(--text-faint)' }}>{row.desc}</p>
                    </div>
                    <span
                      className="num"
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: row.pts > 0 ? 'var(--success)' : 'var(--text-faint)',
                      }}
                    >
                      +{row.pts}
                    </span>
                  </div>
                ))}
              </div>

              {/* Creator stats */}
              <div className="card-border" style={{ borderRadius: 16, overflow: 'hidden', marginBottom: 24, background: 'var(--bg-surface)' }}>
                <div className="ios-section-header" style={{ padding: '10px 16px 6px', fontSize: 11, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Creator Stats
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 0 }}>
                  {[
                    { icon: <Users size={14} color="var(--accent)" />, label: 'Followers', value: formatFollowers(totalF) },
                    { icon: <Activity size={14} color="var(--success)" />, label: 'Engagement', value: c.engagement_rate ? `${c.engagement_rate}%` : '—' },
                    { icon: <TrendingUp size={14} color="var(--warning)" />, label: 'Health', value: c.health_score ? `${c.health_score}` : '—' },
                  ].map((stat, i) => (
                    <div
                      key={stat.label}
                      style={{
                        padding: '14px 12px',
                        textAlign: 'center',
                        borderRight: i < 2 ? '1px solid var(--border)' : 'none',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>{stat.icon}</div>
                      <div className="num syne" style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 2 }}>
                        {stat.value}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Send Pitch */}
              {(() => {
                const pitchKey = `${detail.creator!.id}-${detail.opp!.id}`;
                const isPitched = pitchedKeys.has(pitchKey);
                return (
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      if (isPitched) return;
                      const next = new Set(pitchedKeys).add(pitchKey);
                      setPitchedKeys(next);
                      localStorage.setItem('signal_pitched_matches', JSON.stringify(Array.from(next)));
                      closeDetail();
                    }}
                    style={{
                      width: '100%',
                      height: 52,
                      background: isPitched ? 'rgba(62,207,142,0.12)' : 'var(--accent)',
                      color: isPitched ? 'var(--success)' : '#fff',
                      border: isPitched ? '1px solid rgba(62,207,142,0.3)' : 'none',
                      borderRadius: 16,
                      fontSize: 16,
                      fontWeight: 700,
                      cursor: isPitched ? 'default' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    {isPitched ? <CheckCircle size={16} strokeWidth={2.5} /> : <Send size={16} strokeWidth={2.5} />}
                    {isPitched ? 'Pitch Sent' : 'Send Pitch'}
                  </motion.button>
                );
              })()}
            </div>
          );
        })()}
      </BottomSheet>
    </div>
  );
}
