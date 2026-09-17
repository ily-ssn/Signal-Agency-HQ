import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen, ClipboardCheck, Plus, ChevronDown, ChevronUp,
  Lock, Unlock, CheckCircle, Circle, X, AlertTriangle,
  Star, Layers, Edit3, Eye, ChevronRight, MoreVertical,
} from 'lucide-react';
import type { Profile, Program, Module, Assignment } from '../../types';
import { DEMO_PENDING_ASSIGNMENTS } from '../../data/demoSeed';
import { CURRICULUM_PROGRAMS, CURRICULUM_MODULES } from '../../data/curriculum';

interface Props {
  user: Profile;
  runAI?: (prompt: string, system?: string) => Promise<string>;
}

type Tab = 'programs' | 'reviews';

// ── Four-point sparkle (hero decoration) ──────────────────────
function SparkleStar({ size, style }: { size: number; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={style} fill="white" aria-hidden>
      <path d="M50 0 C55 35 65 45 100 50 C65 55 55 65 50 100 C45 65 35 55 0 50 C35 45 45 35 50 0Z" />
    </svg>
  );
}

const CAT_ICONS = [
  { bg: 'rgba(207,247,35,0.12)', color: 'var(--accent-text)' },
  { bg: 'rgba(236,72,153,0.12)', color: 'var(--accent-text)' },
  { bg: 'rgba(56,189,248,0.12)', color: '#0ea5e9' },
];
const TAG_STYLES = [
  { bg: 'rgba(62,207,142,0.12)',  color: 'var(--success)' },
  { bg: 'rgba(207,247,35,0.12)',  color: 'var(--accent-text)' },
  { bg: 'rgba(236,72,153,0.12)',  color: 'var(--accent-text)' },
  { bg: 'rgba(245,165,36,0.12)',  color: 'var(--warning)' },
];

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  return `${m}m ago`;
}

function statusBadge(status: string) {
  switch (status) {
    case 'approved':
      return { label: 'Approved', color: 'var(--success)', bg: 'rgba(62,207,142,0.12)' };
    case 'needs_revision':
      return { label: 'Needs Revision', color: 'var(--warning)', bg: 'rgba(245,165,36,0.12)' };
    default:
      return { label: 'Submitted', color: 'var(--accent-text)', bg: 'rgba(207,247,35,0.12)' };
  }
}

export default function TrainingAdmin({ user }: Props) {
  const [tab, setTab] = useState<Tab>('programs');
  const [programs] = useState<Program[]>(CURRICULUM_PROGRAMS);
  const [expandedProgram, setExpandedProgram] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>(DEMO_PENDING_ASSIGNMENTS);
  const [showCreateProgram, setShowCreateProgram] = useState(false);
  const [feedbackTargets, setFeedbackTargets] = useState<Record<string, boolean>>({});
  const [feedbackTexts, setFeedbackTexts] = useState<Record<string, string>>({});
  const [expandedContent, setExpandedContent] = useState<Record<string, boolean>>({});

  // New program form state
  const [newProgram, setNewProgram] = useState({
    title: '',
    description: '',
    is_mandatory: false,
  });

  const programModules = (programId: string) =>
    CURRICULUM_MODULES.filter(m => m.program_id === programId);

  function toggleExpand(id: string) {
    setExpandedProgram(prev => (prev === id ? null : id));
  }

  function approveAssignment(id: string) {
    setAssignments(prev =>
      prev.map(a => a.id === id ? { ...a, status: 'approved' as const } : a),
    );
  }

  function showFeedbackFor(id: string) {
    setFeedbackTargets(prev => ({ ...prev, [id]: true }));
  }

  function sendFeedback(id: string) {
    const text = feedbackTexts[id];
    if (!text?.trim()) return;
    setAssignments(prev =>
      prev.map(a =>
        a.id === id
          ? { ...a, status: 'needs_revision' as const, feedback: text }
          : a,
      ),
    );
    setFeedbackTargets(prev => ({ ...prev, [id]: false }));
    setFeedbackTexts(prev => ({ ...prev, [id]: '' }));
  }

  function toggleContentExpand(id: string) {
    setExpandedContent(prev => ({ ...prev, [id]: !prev[id] }));
  }

  const pendingCount = assignments.filter(a => a.status === 'submitted').length;
  const totalModules = programs.reduce((s, p) => s + (p.module_count ?? 0), 0);
  const mandatoryCount = programs.filter(p => p.is_mandatory).length;
  const reviewedCount = assignments.filter(a => a.status !== 'submitted').length;
  const reviewPct = assignments.length ? Math.round((reviewedCount / assignments.length) * 100) : 0;
  const monthLabel = new Date().toLocaleString('en-GB', { month: 'short' });
  const chartBars = [42, 70, 34, 88].map((h, i) => ({ h, lite: i === 3 }));

  return (
    <div className="p-4 md:p-6 mx-auto" style={{ maxWidth: 1180 }}>
      {/* Tab pills */}
      <div
        className="inline-flex p-1 rounded-full mb-5"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
      >
        {([
          { id: 'programs' as Tab, label: 'Programs', Icon: BookOpen },
          { id: 'reviews' as Tab, label: 'Reviews', Icon: ClipboardCheck, badge: pendingCount },
        ]).map(({ id, label, Icon, badge }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="relative flex items-center gap-1.5 rounded-full text-sm font-bold transition-all"
            style={{
              height: 34, padding: '0 18px',
              background: tab === id ? 'var(--accent)' : 'transparent',
              color: tab === id ? '#fff' : 'var(--text-faint)',
            }}
          >
            <Icon size={14} />
            {label}
            {badge ? (
              <span
                className="ml-0.5 w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center"
                style={{
                  background: tab === id ? 'rgba(255,255,255,0.25)' : 'var(--accent)',
                  color: '#fff',
                }}
              >
                {badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* ── Programs tab ─────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {tab === 'programs' && (
          <motion.div
            key="programs"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_330px] gap-6 items-start">

              {/* ════ LEFT COLUMN ════ */}
              <div className="space-y-6 min-w-0">

                {/* Hero banner */}
                <div style={{
                  position: 'relative', overflow: 'hidden',
                  borderRadius: 20, padding: '36px 36px 32px',
                  background: 'linear-gradient(120deg, #8b7cf6 0%, #6d5ae8 45%, #5b46e0 100%)',
                }}>
                  <SparkleStar size={64} style={{ position: 'absolute', top: 28, right: 110, opacity: 0.9 }} />
                  <SparkleStar size={26} style={{ position: 'absolute', top: 96, right: 64, opacity: 0.55 }} />
                  <SparkleStar size={16} style={{ position: 'absolute', bottom: 30, right: 210, opacity: 0.4 }} />
                  <div style={{
                    fontSize: 11, fontWeight: 800, letterSpacing: '0.18em',
                    color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase', marginBottom: 12,
                  }}>
                    Academy Admin
                  </div>
                  <h2 style={{
                    fontSize: 26, fontWeight: 700, lineHeight: 1.25, color: '#fff',
                    maxWidth: 440, marginBottom: 22,
                  }}>
                    Build Programs That Sharpen Your Creators' Skills
                  </h2>
                  <button
                    onClick={() => setShowCreateProgram(true)}
                    className="pressable"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 10,
                      height: 42, padding: '0 8px 0 20px', borderRadius: 999,
                      background: '#141414', color: '#fff', border: 'none', cursor: 'pointer',
                      fontSize: 13, fontWeight: 700,
                    }}
                  >
                    Create Program
                    <span style={{
                      width: 28, height: 28, borderRadius: '50%', background: '#fff',
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Plus size={13} color="#141414" strokeWidth={2.5} />
                    </span>
                  </button>
                </div>

                {/* Overview cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Total Programs', value: programs.length, sub: `${mandatoryCount} mandatory` },
                    { label: 'Total Modules',  value: totalModules,    sub: 'across all programs' },
                    { label: 'Pending Reviews', value: pendingCount,   sub: 'awaiting your action' },
                  ].map((stat, i) => {
                    const cat = CAT_ICONS[i % CAT_ICONS.length];
                    return (
                      <div key={stat.label} style={{
                        display: 'flex', alignItems: 'center', gap: 12,
                        background: 'var(--bg-surface)', border: '1px solid var(--border)',
                        borderRadius: 14, padding: '14px 14px',
                      }}>
                        <div style={{
                          width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                          background: cat.bg, color: cat.color,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          {i === 2 ? <ClipboardCheck size={18} strokeWidth={2} /> : i === 1 ? <Layers size={18} strokeWidth={2} /> : <BookOpen size={18} strokeWidth={2} />}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 11, color: 'var(--text-faint)', marginBottom: 2 }}>{stat.sub}</div>
                          <div className="flex items-baseline gap-1.5">
                            <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{stat.value}</span>
                            <span className="truncate" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>{stat.label}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* All Programs — Coursue course cards */}
                <div>
                  <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>All Programs</h3>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-faint)' }}>{programs.length} total</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {programs.map((prog, i) => {
                      const tag = TAG_STYLES[i % TAG_STYLES.length];
                      const isExpanded = expandedProgram === prog.id;
                      return (
                        <motion.div
                          key={prog.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.05 }}
                          style={{
                            background: 'var(--bg-surface)', border: '1px solid var(--border)',
                            borderRadius: 14, padding: 10,
                          }}
                        >
                          {/* Thumbnail */}
                          <div style={{
                            position: 'relative', height: 120, borderRadius: 10,
                            background: prog.thumbnail_color, overflow: 'hidden', marginBottom: 12,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                          }}>
                            <BookOpen size={26} style={{ color: 'rgba(255,255,255,0.85)' }} />
                            {prog.is_mandatory && (
                              <span style={{
                                position: 'absolute', top: 10, left: 10,
                                fontSize: 9, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase',
                                background: 'rgba(0,0,0,0.45)', color: '#fff',
                                padding: '4px 9px', borderRadius: 999,
                              }}>
                                Mandatory
                              </span>
                            )}
                            <button
                              className="pressable"
                              style={{
                                position: 'absolute', top: 10, right: 10,
                                width: 28, height: 28, borderRadius: '50%',
                                background: 'rgba(255,255,255,0.92)', border: 'none', cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                              }}
                            >
                              <Edit3 size={12} style={{ color: '#141414' }} />
                            </button>
                          </div>
                          {/* Tag pill */}
                          <span style={{
                            display: 'inline-block', fontSize: 9.5, fontWeight: 800,
                            letterSpacing: '0.08em', textTransform: 'uppercase',
                            background: tag.bg, color: tag.color,
                            padding: '4px 10px', borderRadius: 999, marginBottom: 8,
                          }}>
                            {prog.module_count} modules
                          </span>
                          {/* Title */}
                          <p style={{
                            fontSize: 13.5, fontWeight: 700, lineHeight: 1.4, color: 'var(--text-primary)',
                            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                            overflow: 'hidden', minHeight: 38, marginBottom: 6,
                          } as React.CSSProperties}>
                            {prog.title}
                          </p>
                          <p style={{
                            fontSize: 11.5, lineHeight: 1.45, color: 'var(--text-faint)',
                            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                            overflow: 'hidden', marginBottom: 12,
                          } as React.CSSProperties}>
                            {prog.description}
                          </p>

                          {/* View modules toggle */}
                          <button
                            onClick={() => toggleExpand(prog.id)}
                            style={{
                              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                              borderTop: '1px solid var(--border)', paddingTop: 10,
                              background: 'transparent', border: 'none', cursor: 'pointer',
                              fontSize: 12, fontWeight: 700, color: 'var(--accent-text)',
                            }}
                          >
                            <Eye size={13} />
                            {isExpanded ? 'Hide Modules' : 'View Modules'}
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>

                          {/* Expanded modules */}
                          <AnimatePresence>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="mt-3 rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
                                  {programModules(prog.id).length > 0 ? (
                                    programModules(prog.id).map((mod, idx, arr) => (
                                      <div
                                        key={mod.id}
                                        className="flex items-center gap-2.5 px-3 py-2.5"
                                        style={{
                                          borderBottom: idx < arr.length - 1 ? '1px solid var(--border)' : 'none',
                                          background: 'var(--bg-elevated)',
                                        }}
                                      >
                                        <div
                                          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0"
                                          style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
                                        >
                                          {mod.order_index}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                          <div className="text-[11.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                            {mod.title}
                                          </div>
                                        </div>
                                        <span className="flex items-center gap-1 text-[9.5px] font-semibold shrink-0" style={{ color: 'var(--warning)' }}>
                                          <Star size={9} />
                                          {mod.xp_reward}
                                        </span>
                                        {mod.is_locked
                                          ? <Lock size={11} style={{ color: 'var(--text-faint)' }} />
                                          : <Unlock size={11} style={{ color: 'var(--success)' }} />}
                                      </div>
                                    ))
                                  ) : (
                                    <div className="px-3 py-4 text-center text-[11px]" style={{ color: 'var(--text-faint)' }}>
                                      No modules yet.
                                    </div>
                                  )}
                                  <button
                                    className="w-full flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-semibold"
                                    style={{ background: 'var(--bg-elevated)', color: 'var(--accent-text)', borderTop: '1px solid var(--border)' }}
                                  >
                                    <Plus size={11} />
                                    Add Module
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Submissions table */}
                <div>
                  <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Recent Submissions</h3>
                    <span
                      onClick={() => setTab('reviews')}
                      style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-text)', cursor: 'pointer' }}
                    >
                      See all
                    </span>
                  </div>
                  <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
                    <div style={{
                      display: 'grid', gridTemplateColumns: '1.4fr 1fr 1.6fr 64px',
                      padding: '12px 18px', borderBottom: '1px solid var(--border)',
                    }}>
                      {['Creator', 'Status', 'Lesson', 'Action'].map(h => (
                        <span key={h} style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{h}</span>
                      ))}
                    </div>
                    {assignments.length === 0 ? (
                      <div style={{ padding: '22px 18px', fontSize: 12.5, color: 'var(--text-faint)' }}>
                        No submissions yet — creator assignments will appear here.
                      </div>
                    ) : assignments.slice(0, 4).map((a, i, arr) => {
                      const badge = statusBadge(a.status);
                      const initials = a.creator_name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
                      return (
                        <div key={a.id} style={{
                          display: 'grid', gridTemplateColumns: '1.4fr 1fr 1.6fr 64px',
                          alignItems: 'center', padding: '14px 18px',
                          borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none',
                        }}>
                          <div className="flex items-center gap-2.5" style={{ minWidth: 0 }}>
                            <div style={{
                              width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                              background: 'var(--accent)',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: 'var(--on-accent)', fontSize: 11, fontWeight: 800,
                            }}>{initials}</div>
                            <div className="truncate" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>{a.creator_name}</div>
                          </div>
                          <div>
                            <span style={{
                              display: 'inline-block', fontSize: 9.5, fontWeight: 800,
                              letterSpacing: '0.04em', textTransform: 'uppercase',
                              background: badge.bg, color: badge.color,
                              padding: '4px 10px', borderRadius: 999,
                            }}>
                              {badge.label}
                            </span>
                          </div>
                          <div className="truncate" style={{ fontSize: 12.5, color: 'var(--text-secondary)', paddingRight: 12 }}>
                            {a.lesson_title}
                          </div>
                          <button
                            onClick={() => setTab('reviews')}
                            style={{
                              width: 30, height: 30, borderRadius: '50%',
                              background: 'transparent', border: '1px solid var(--border)',
                              color: 'var(--text-secondary)', cursor: 'pointer',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}
                          >
                            <ChevronRight size={14} strokeWidth={2.2} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ════ RIGHT COLUMN ════ */}
              <div className="space-y-6">

                {/* Statistic card */}
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 20 }}>
                  <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Statistic</h3>
                    <MoreVertical size={15} style={{ color: 'var(--text-faint)' }} />
                  </div>

                  <div className="flex justify-center" style={{ marginBottom: 14 }}>
                    <div style={{ position: 'relative', width: 116, height: 116 }}>
                      <svg width={116} height={116} viewBox="0 0 116 116">
                        <circle cx="58" cy="58" r="52" fill="none" stroke="var(--border)" strokeWidth="5" />
                        <circle
                          cx="58" cy="58" r="52" fill="none"
                          stroke="var(--accent)" strokeWidth="5" strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 52}
                          strokeDashoffset={2 * Math.PI * 52 * (1 - reviewPct / 100)}
                          transform="rotate(-90 58 58)"
                          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4,0,0.2,1)' }}
                        />
                      </svg>
                      <div style={{
                        position: 'absolute', inset: 14, borderRadius: '50%',
                        background: 'var(--bg-elevated)',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                        color: 'var(--text-primary)',
                      }}>
                        <span style={{ fontSize: 24, fontWeight: 800 }}>{reviewPct}%</span>
                        <span style={{ fontSize: 9, color: 'var(--text-faint)' }}>reviewed</span>
                      </div>
                    </div>
                  </div>

                  <p style={{ textAlign: 'center', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                    Academy Health 🔥
                  </p>
                  <p style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--text-faint)', marginBottom: 20 }}>
                    {pendingCount > 0 ? `${pendingCount} submission${pendingCount !== 1 ? 's' : ''} need your review` : 'All caught up — nice work!'}
                  </p>

                  <div style={{ background: 'var(--bg-elevated)', borderRadius: 12, padding: '16px 14px 10px' }}>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: 96 }}>
                        {[60, 40, 20].map(v => (
                          <span key={v} style={{ fontSize: 9, color: 'var(--text-faint)' }}>{v}</span>
                        ))}
                      </div>
                      <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: 96 }}>
                        {chartBars.map((bar, i) => (
                          <div key={i} style={{
                            width: 22, height: `${bar.h}%`, borderRadius: 7,
                            background: bar.lite ? 'var(--accent-dim)' : 'var(--accent)',
                          }} />
                        ))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 8, paddingLeft: 22 }}>
                      {[`1-10 ${monthLabel}`, `11-20 ${monthLabel}`, `21-30 ${monthLabel}`].map(l => (
                        <span key={l} style={{ fontSize: 9, color: 'var(--text-faint)' }}>{l}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pending Reviews card */}
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 20 }}>
                  <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Pending Reviews</h3>
                    <span style={{
                      fontSize: 11, fontWeight: 800, color: 'var(--on-accent)',
                      background: 'var(--accent)', padding: '2px 9px', borderRadius: 999,
                    }}>{pendingCount}</span>
                  </div>

                  {assignments.filter(a => a.status === 'submitted').length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--text-faint)', marginBottom: 16 }}>
                      Nothing waiting — you're all caught up.
                    </p>
                  ) : assignments.filter(a => a.status === 'submitted').slice(0, 3).map(a => {
                    const initials = a.creator_name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
                    return (
                      <div key={a.id} className="flex items-center justify-between" style={{ marginBottom: 14 }}>
                        <div className="flex items-center gap-2.5" style={{ minWidth: 0 }}>
                          <div style={{
                            width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                            background: 'linear-gradient(135deg,var(--warning),var(--accent))',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: '#fff', fontSize: 13, fontWeight: 800,
                          }}>{initials}</div>
                          <div style={{ minWidth: 0 }}>
                            <div className="truncate" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{a.creator_name}</div>
                            <div className="truncate" style={{ fontSize: 11, color: 'var(--text-faint)' }}>{a.lesson_title}</div>
                          </div>
                        </div>
                        <button
                          onClick={() => setTab('reviews')}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5,
                            height: 28, padding: '0 12px', borderRadius: 999,
                            background: 'transparent', border: '1px solid var(--border)',
                            color: 'var(--text-secondary)', cursor: 'pointer',
                            fontSize: 11, fontWeight: 700, flexShrink: 0,
                          }}
                        >
                          Review
                        </button>
                      </div>
                    );
                  })}

                  <button
                    onClick={() => setTab('reviews')}
                    style={{
                      width: '100%', height: 38, borderRadius: 10,
                      background: 'var(--accent-dim)', border: 'none',
                      color: 'var(--accent-text)', cursor: 'pointer',
                      fontSize: 12.5, fontWeight: 700,
                    }}
                  >
                    See All
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Reviews tab ─────────────────────────────────────── */}
        {tab === 'reviews' && (
          <motion.div
            key="reviews"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {assignments.map((a, i) => {
              const badge = statusBadge(a.status);
              const isExpanded = expandedContent[a.id];
              const isFeedbackOpen = feedbackTargets[a.id];
              const contentPreview = (a.content ?? '').slice(0, 160);
              const hasMore = (a.content ?? '').length > 160;

              return (
                <motion.div
                  key={a.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.07 }}
                  className="card-border p-5 overflow-hidden"
                  style={{
                    borderLeft: a.status === 'needs_revision'
                      ? '3px solid var(--danger)'
                      : a.status === 'approved'
                        ? '3px solid var(--success)'
                        : '3px solid var(--accent)',
                  }}
                >
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                          {a.creator_name}
                        </span>
                        <span
                          className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full"
                          style={{ color: badge.color, background: badge.bg }}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
                        {a.lesson_title} · Submitted {timeAgo(a.submitted_at)}
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  {a.content && (
                    <div
                      className="rounded-xl p-3 mb-4 text-sm leading-relaxed"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {isExpanded ? a.content : contentPreview}
                      {hasMore && (
                        <button
                          onClick={() => toggleContentExpand(a.id)}
                          className="ml-1 font-semibold"
                          style={{ color: 'var(--accent-text)' }}
                        >
                          {isExpanded ? ' Show less' : '... Read more'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Needs revision existing feedback */}
                  {a.status === 'needs_revision' && a.feedback && (
                    <div
                      className="rounded-xl p-3 mb-4 flex gap-2"
                      style={{ background: 'rgba(245,165,36,0.08)', border: '1px solid rgba(245,165,36,0.2)' }}
                    >
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--warning)' }} />
                      <div>
                        <div className="text-[10px] font-black uppercase tracking-[0.15em] mb-1" style={{ color: 'var(--warning)' }}>
                          Feedback Sent
                        </div>
                        <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {a.feedback}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Pending resubmission */}
                  {a.status === 'needs_revision' && (
                    <div
                      className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide px-3 py-1.5 rounded-full mb-4"
                      style={{ background: 'rgba(245,165,36,0.1)', color: 'var(--warning)' }}
                    >
                      <Circle size={8} />
                      Pending Resubmission
                    </div>
                  )}

                  {/* Approved state */}
                  {a.status === 'approved' && (
                    <div
                      className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide px-3 py-1.5 rounded-full mb-4"
                      style={{ background: 'rgba(62,207,142,0.1)', color: 'var(--success)' }}
                    >
                      <CheckCircle size={12} />
                      Approved
                    </div>
                  )}

                  {/* Action buttons */}
                  {a.status === 'submitted' && (
                    <div className="flex flex-col gap-2">
                      <div className="flex gap-2">
                        <button
                          onClick={() => approveAssignment(a.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all"
                          style={{ background: 'rgba(62,207,142,0.15)', color: 'var(--success)' }}
                          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(62,207,142,0.25)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'rgba(62,207,142,0.15)')}
                        >
                          <CheckCircle size={13} />
                          Approve
                        </button>
                        <button
                          onClick={() => showFeedbackFor(a.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all"
                          style={{ background: 'rgba(245,165,36,0.12)', color: 'var(--warning)' }}
                          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(245,165,36,0.22)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'rgba(245,165,36,0.12)')}
                        >
                          <AlertTriangle size={13} />
                          Request Revision
                        </button>
                      </div>

                      <AnimatePresence>
                        {isFeedbackOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="pt-2 space-y-2">
                              <textarea
                                rows={3}
                                placeholder="Write specific feedback for the creator..."
                                value={feedbackTexts[a.id] ?? ''}
                                onChange={e => setFeedbackTexts(prev => ({ ...prev, [a.id]: e.target.value }))}
                                className="w-full text-sm rounded-xl px-3 py-2.5 resize-none outline-none"
                                style={{
                                  background: 'var(--bg-elevated)',
                                  border: '1px solid var(--border)',
                                  color: 'var(--text-primary)',
                                }}
                                onFocus={e => (e.currentTarget.style.borderColor = 'rgba(245,165,36,0.4)')}
                                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                              />
                              <div className="flex gap-2">
                                <button
                                  onClick={() => setFeedbackTargets(prev => ({ ...prev, [a.id]: false }))}
                                  className="px-3 py-1.5 rounded-lg text-xs font-medium"
                                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={() => sendFeedback(a.id)}
                                  disabled={!feedbackTexts[a.id]?.trim()}
                                  className="px-4 py-1.5 rounded-lg text-xs font-bold transition-all"
                                  style={{
                                    background: 'rgba(245,165,36,0.15)',
                                    color: 'var(--warning)',
                                    opacity: feedbackTexts[a.id]?.trim() ? 1 : 0.5,
                                  }}
                                >
                                  Send Feedback
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </motion.div>
              );
            })}

            {assignments.length === 0 && (
              <div
                className="text-center py-16 text-sm"
                style={{ color: 'var(--text-faint)' }}
              >
                No assignments pending review.
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Create Program modal ─────────────────────────────── */}
      <AnimatePresence>
        {showCreateProgram && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              style={{ background: 'rgba(0,0,0,0.6)' }}
              onClick={() => setShowCreateProgram(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
            >
              <div
                className="w-full max-w-md rounded-2xl p-6"
                style={{
                  background: 'rgba(14,14,22,0.99)',
                  border: '1px solid var(--border-hi)',
                }}
              >
                <div className="flex items-center justify-between mb-5">
                  <h3 className="syne text-lg font-black" style={{ color: 'var(--text-primary)' }}>
                    Create Program
                  </h3>
                  <button
                    onClick={() => setShowCreateProgram(false)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <X size={15} style={{ color: 'var(--text-secondary)' }} />
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-[0.2em] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      Program Title
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Creator Onboarding"
                      value={newProgram.title}
                      onChange={e => setNewProgram(p => ({ ...p, title: e.target.value }))}
                      className="w-full text-sm rounded-xl px-3 py-2.5 outline-none"
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-primary)',
                      }}
                      onFocus={e => (e.currentTarget.style.borderColor = 'rgba(207,247,35,0.5)')}
                      onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-[0.2em] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      Description
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Describe what creators will learn..."
                      value={newProgram.description}
                      onChange={e => setNewProgram(p => ({ ...p, description: e.target.value }))}
                      className="w-full text-sm rounded-xl px-3 py-2.5 resize-none outline-none"
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-primary)',
                      }}
                      onFocus={e => (e.currentTarget.style.borderColor = 'rgba(207,247,35,0.5)')}
                      onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                    />
                  </div>
                  <div
                    className="flex items-center justify-between px-3 py-3 rounded-xl"
                    style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
                  >
                    <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                      Mandatory for all creators
                    </span>
                    <button
                      onClick={() => setNewProgram(p => ({ ...p, is_mandatory: !p.is_mandatory }))}
                      className="relative w-10 h-5 rounded-full transition-colors"
                      style={{ background: newProgram.is_mandatory ? 'var(--accent)' : 'var(--bg-elevated)' }}
                    >
                      <div
                        className="absolute top-0.5 w-4 h-4 rounded-full transition-transform"
                        style={{
                          background: '#fff',
                          left: newProgram.is_mandatory ? '22px' : '2px',
                          transition: 'left 0.15s',
                        }}
                      />
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 mt-5">
                  <button
                    onClick={() => setShowCreateProgram(false)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                    onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setShowCreateProgram(false)}
                    disabled={!newProgram.title.trim()}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold transition-all"
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--on-accent)',
                      opacity: newProgram.title.trim() ? 1 : 0.5,
                    }}
                    onMouseEnter={e => { if (newProgram.title.trim()) e.currentTarget.style.opacity = '0.85'; }}
                    onMouseLeave={e => { if (newProgram.title.trim()) e.currentTarget.style.opacity = '1'; }}
                  >
                    Create
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
