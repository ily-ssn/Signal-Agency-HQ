import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft, ChevronRight, Lock, CheckCircle, Award,
  Play, Star, Paperclip, Upload,
  BookOpen, Youtube, ExternalLink,
  Heart, MoreVertical, Plus, UserPlus,
} from 'lucide-react';
import type { Profile, Program, Module, Lesson } from '../../types';
import { getPrograms, getProgramModules, getLessons } from '../../lib/db';
import BottomSheet from '../shared/BottomSheet';
import { youtubeSearch, type YouTubeVideo } from '../../lib/apiClient';

interface MyTrainingProps {
  user: Profile;
}

type View = 'programs' | 'modules' | 'lesson';

// ── Progress ring ─────────────────────────────────────────────
function ProgressRing({ pct, size = 56 }: { pct: number; size?: number }) {
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
        <circle
          cx="28" cy="28" r={r} fill="none"
          stroke="var(--accent)" strokeWidth="3"
          strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 28 28)"
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4,0,0.2,1)' }}
        />
      </svg>
      <div
        className="absolute inset-0 flex items-center justify-center text-[11px] font-black num"
        style={{ color: 'var(--text-primary)' }}
      >
        {Math.round(pct)}%
      </div>
    </div>
  );
}

// ── Lesson type badge ─────────────────────────────────────────
function LessonTypeBadge({ type }: { type: string }) {
  const map: Record<string, { bg: string; color: string; label: string }> = {
    video:      { bg: 'rgba(207,247,35,0.15)',  color: 'var(--accent-text)', label: 'Video'      },
    written:    { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8', label: 'Reading'    },
    assignment: { bg: 'rgba(245,165,36,0.15)',  color: 'var(--warning)', label: 'Assignment' },
    quiz:       { bg: 'rgba(62,207,142,0.15)',  color: 'var(--success)', label: 'Quiz'       },
    download:   { bg: 'rgba(100,116,139,0.12)', color: 'var(--text-secondary)', label: 'Download'   },
  };
  const cfg = map[type] ?? map.written;
  return (
    <span
      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
      style={{ background: cfg.bg, color: cfg.color }}
    >
      {cfg.label}
    </span>
  );
}

// ── Render written content ────────────────────────────────────
function RenderContent({ content }: { content: string }) {
  const paragraphs = content.split('\n\n');
  return (
    <div className="space-y-4">
      {paragraphs.map((para, i) => {
        if (para.startsWith('## ')) {
          return (
            <h3 key={i} className="syne text-base font-bold mt-2" style={{ color: 'var(--text-primary)' }}>
              {para.slice(3)}
            </h3>
          );
        }
        if (para.startsWith('### ')) {
          return (
            <h4 key={i} className="text-sm font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
              {para.slice(4)}
            </h4>
          );
        }
        const parts = para.split(/(\*\*[^*]+\*\*)/g);
        return (
          // 15px comfortable reading size on mobile
          <p key={i} className="leading-relaxed" style={{ color: 'var(--text-secondary)', fontSize: 15 }}>
            {parts.map((part, j) =>
              part.startsWith('**') && part.endsWith('**')
                ? <strong key={j} style={{ color: 'var(--text-primary)' }}>{part.slice(2, -2)}</strong>
                : part
            )}
          </p>
        );
      })}
    </div>
  );
}

// ── XP Toast ──────────────────────────────────────────────────
function XPToast({ xp, onDone }: { xp: number; onDone: () => void }) {
  React.useEffect(() => {
    const t = setTimeout(onDone, 2000);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="fixed bottom-20 left-1/2 z-50 shadow-lg"
      style={{ transform: 'translateX(-50%)' }}
    >
      <div
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl"
        style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
      >
        <Star size={14} strokeWidth={2} />
        <span className="text-sm font-bold">+{xp} XP earned</span>
      </div>
    </motion.div>
  );
}

// ── Compact back button with 44px tap target ──────────────────
function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 font-semibold transition-opacity hover:opacity-70"
      style={{
        color: 'var(--text-secondary)',
        fontSize: 14,
        minHeight: 44,
        paddingLeft: 0,
        paddingRight: 8,
      }}
    >
      <ChevronLeft size={20} strokeWidth={2.5} />
      {label}
    </button>
  );
}

// ── Four-point sparkle (hero decoration) ──────────────────────
function SparkleStar({ size, style }: { size: number; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={style} fill="white" aria-hidden>
      <path d="M50 0 C55 35 65 45 100 50 C65 55 55 65 50 100 C45 65 35 55 0 50 C35 45 45 35 50 0Z" />
    </svg>
  );
}

// ── Main component ────────────────────────────────────────────
export default function MyTraining({ user }: MyTrainingProps) {
  const [view, setView]                           = useState<View>('programs');
  const [selectedProgram, setSelectedProgram]     = useState<Program | null>(null);
  const [selectedModule, setSelectedModule]       = useState<Module | null>(null);
  const [selectedLesson, setSelectedLesson]       = useState<Lesson | null>(null);
  const [completedLessons, setCompletedLessons]   = useState<Set<string>>(new Set());
  const [showToast, setShowToast]                 = useState(false);
  const [toastXP, setToastXP]                     = useState(10);
  const [assignmentText, setAssignmentText]       = useState('');
  const [assignmentFile, setAssignmentFile]       = useState('');
  const [submitted, setSubmitted]                 = useState(false);
  // Course detail bottom sheet
  const [sheetProgram, setSheetProgram]           = useState<Program | null>(null);
  // Top-level tab (academy / lounge)
  const [mainTab, setMainTab]                     = useState<'academy' | 'lounge'>('academy');
  // Lounge state
  const [loungeQuery, setLoungeQuery]             = useState('');
  const [loungeVideos, setLoungeVideos]           = useState<YouTubeVideo[]>([]);
  const [loungeLoading, setLoungeLoading]         = useState(false);
  const [loungeNiche, setLoungeNiche]             = useState('');
  // YouTube related videos
  const [ytVideos, setYtVideos]                   = useState<YouTubeVideo[]>([]);
  const [ytLoading, setYtLoading]                 = useState(false);
  // DB-loaded data
  const [programs, setPrograms]                   = useState<Program[]>([]);
  const [loading, setLoading]                     = useState(true);
  const [modulesForProgram, setModulesForProgram] = useState<Module[]>([]);
  const [lessonsForModule, setLessonsForModule]   = useState<Lesson[]>([]);
  const [sheetModules, setSheetModules]           = useState<Module[]>([]);

  // Load programs on mount
  useEffect(() => {
    let cancelled = false;
    getPrograms(user.id).then(p => {
      if (!cancelled) { setPrograms(p); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [user.id]);

  // Load modules when selectedProgram changes
  useEffect(() => {
    if (!selectedProgram) { setModulesForProgram([]); return; }
    let cancelled = false;
    getProgramModules(selectedProgram.id).then(m => {
      if (!cancelled) setModulesForProgram(m.sort((a, b) => a.order_index - b.order_index));
    });
    return () => { cancelled = true; };
  }, [selectedProgram?.id]);

  // Load modules when sheetProgram changes
  useEffect(() => {
    if (!sheetProgram) { setSheetModules([]); return; }
    let cancelled = false;
    getProgramModules(sheetProgram.id).then(m => {
      if (!cancelled) setSheetModules(m.sort((a, b) => a.order_index - b.order_index));
    });
    return () => { cancelled = true; };
  }, [sheetProgram?.id]);

  // Load lessons when selectedModule changes
  useEffect(() => {
    if (!selectedModule) { setLessonsForModule([]); return; }
    let cancelled = false;
    getLessons(selectedModule.id).then(l => {
      if (!cancelled) setLessonsForModule(l.sort((a, b) => a.order_index - b.order_index));
    });
    return () => { cancelled = true; };
  }, [selectedModule?.id]);

  useEffect(() => {
    if (view === 'lesson' && selectedLesson?.type === 'video' && selectedLesson && selectedProgram) {
      const q = `${selectedLesson.title} ${selectedProgram.title} creator tutorial`;
      setYtLoading(true);
      setYtVideos([]);
      youtubeSearch(q)
        .then(vids => setYtVideos(vids))
        .catch(() => setYtVideos([]))
        .finally(() => setYtLoading(false));
    } else {
      setYtVideos([]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selectedLesson?.id]);

  // Load lounge videos when tab activates
  useEffect(() => {
    if (mainTab !== 'lounge') return;
    if (loungeVideos.length > 0) return; // already loaded
    const niche = user.niche ?? 'lifestyle';
    setLoungeNiche(niche);
    setLoungeLoading(true);
    const defaultQuery = `${niche} influencer vlog creator 2024`;
    youtubeSearch(defaultQuery).then(vids => {
      setLoungeVideos(vids);
    }).catch(() => null).finally(() => setLoungeLoading(false));
  }, [mainTab]);

  function searchLounge() {
    if (!loungeQuery.trim()) return;
    setLoungeLoading(true);
    youtubeSearch(loungeQuery + ' influencer creator').then(vids => {
      setLoungeVideos(vids);
    }).catch(() => null).finally(() => setLoungeLoading(false));
  }

  const sortedPrograms = [...programs].sort((a, b) => {
    const scoreA = a.is_completed ? 2 : (a.progress_pct && a.progress_pct > 0) ? 0 : 1;
    const scoreB = b.is_completed ? 2 : (b.progress_pct && b.progress_pct > 0) ? 0 : 1;
    return scoreA - scoreB;
  });

  const completedModules = modulesForProgram.filter(m => m.is_completed).length;

  function isLessonComplete(id: string): boolean {
    return completedLessons.has(id);
  }

  function openProgram(program: Program) {
    if (!program.is_enrolled) return;
    setSelectedProgram(program);
    setView('modules');
  }

  async function openModule(mod: Module) {
    if (mod.is_locked) return;
    setSelectedModule(mod);
    const lessons = await getLessons(mod.id);
    const sorted = lessons.sort((a, b) => a.order_index - b.order_index);
    setLessonsForModule(sorted);
    const firstLesson = sorted[0];
    if (firstLesson) {
      setSelectedLesson(firstLesson);
      setView('lesson');
      setSubmitted(false);
      setAssignmentText('');
      setAssignmentFile('');
    }
  }

  function markComplete() {
    if (!selectedLesson) return;
    setCompletedLessons(prev => new Set([...prev, selectedLesson.id]));
    setToastXP(selectedLesson.xp_reward);
    setShowToast(true);
  }

  // ── Loading / empty states ────────────────────────────────
  if (loading) {
    return (
      <div className="page-pad max-w-2xl mx-auto space-y-4">
        <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>Academy</h1>
        <div className="space-y-3">
          {[1,2,3].map(i => <div key={i} className="h-24 rounded-2xl animate-pulse" style={{ background: 'var(--bg-surface)' }} />)}
        </div>
      </div>
    );
  }

  // ── Program list ──────────────────────────────────────────
  if (view === 'programs') {
    const watching = sortedPrograms.filter(p => !p.is_completed && (p.progress_pct ?? 0) > 0);
    const continueList = watching.length > 0 ? watching : sortedPrograms;
    const overallPct = programs.length
      ? Math.round(programs.reduce((s, p) => s + (p.progress_pct ?? 0), 0) / programs.length)
      : 0;
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening';
    const firstName = (user.full_name ?? 'Creator').split(' ')[0];
    const initials = (user.full_name ?? 'C').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const monthLabel = new Date().toLocaleString('en-GB', { month: 'short' });
    // Stable decorative bar heights, lifted by real progress
    const chartBars = [38, 64, 30, 82].map((h, i) => ({
      h: Math.max(14, Math.min(96, h + (programs[i]?.progress_pct ?? 0) / 5)),
      lite: i === 3,
    }));
    const TAG_STYLES = [
      { bg: 'rgba(62,207,142,0.12)',  color: 'var(--success)' },
      { bg: 'rgba(207,247,35,0.12)',  color: 'var(--accent-text)' },
      { bg: 'rgba(236,72,153,0.12)',  color: 'var(--accent-text)' },
      { bg: 'rgba(245,165,36,0.12)',  color: 'var(--warning)' },
    ];
    const CAT_ICONS = [
      { bg: 'rgba(207,247,35,0.12)', color: 'var(--accent-text)' },
      { bg: 'rgba(236,72,153,0.12)', color: 'var(--accent-text)' },
      { bg: 'rgba(56,189,248,0.12)', color: '#0ea5e9' },
    ];

    return (
      <div className="page-pad mx-auto space-y-5" style={{ maxWidth: 1180 }}>
        {/* Main tab switcher */}
        <div
          className="inline-flex rounded-full p-1 gap-1"
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
        >
          {([
            { key: 'academy', label: 'Training' },
            { key: 'lounge',  label: 'Creator Lounge' },
          ] as const).map(tab => (
            <button
              key={tab.key}
              onClick={() => setMainTab(tab.key)}
              className="rounded-full text-sm font-bold transition-all"
              style={{
                height: 34, padding: '0 18px',
                background: mainTab === tab.key ? 'var(--accent)' : 'transparent',
                color: mainTab === tab.key ? '#fff' : 'var(--text-faint)',
                border: 'none', cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── Creator Lounge ── */}
        {mainTab === 'lounge' && (
          <div className="space-y-4">
            {/* Search bar */}
            <form onSubmit={e => { e.preventDefault(); searchLounge(); }} className="flex gap-2">
              <input
                value={loungeQuery}
                onChange={e => setLoungeQuery(e.target.value)}
                placeholder={`Search creators, niches, vlogs…`}
                style={{
                  flex: 1, height: 44, borderRadius: 14,
                  background: 'var(--bg-surface)', border: '1px solid var(--border)',
                  color: 'var(--text-primary)', fontSize: 14, padding: '0 14px',
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                disabled={loungeLoading}
                style={{
                  height: 44, borderRadius: 14, paddingInline: 18,
                  background: 'var(--accent)', color: 'var(--on-accent)',
                  border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700,
                  opacity: loungeLoading ? 0.6 : 1,
                }}
              >
                {loungeLoading ? '…' : 'Search'}
              </button>
            </form>

            {/* Niche chip hint */}
            {!loungeQuery && loungeNiche && (
              <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
                Showing <span style={{ color: 'var(--accent-text)', fontWeight: 600 }}>{loungeNiche}</span> content — search above to explore any niche
              </p>
            )}

            {/* Loading skeletons */}
            {loungeLoading && (
              <div className="grid grid-cols-1 gap-3">
                {[1,2,3].map(i => (
                  <div key={i} className="rounded-2xl overflow-hidden animate-pulse" style={{ background: 'var(--bg-surface)', height: 110 }} />
                ))}
              </div>
            )}

            {/* Video cards */}
            {!loungeLoading && loungeVideos.length > 0 && (
              <div className="space-y-3">
                {loungeVideos.map((vid, i) => (
                  <motion.a
                    key={vid.videoId}
                    href={`https://www.youtube.com/watch?v=${vid.videoId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06, duration: 0.22 }}
                    whileHover={{ scale: 1.015 }}
                    style={{
                      display: 'flex', gap: 12, alignItems: 'flex-start',
                      background: 'var(--bg-surface)', border: '1px solid var(--border)',
                      borderRadius: 16, padding: 12, textDecoration: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    {/* Thumbnail */}
                    <div style={{
                      width: 120, height: 68, borderRadius: 10, overflow: 'hidden',
                      flexShrink: 0, background: 'var(--bg-elevated)', position: 'relative',
                    }}>
                      <img
                        src={vid.thumbnail}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        loading="lazy"
                      />
                      {/* Play overlay */}
                      <div style={{
                        position: 'absolute', inset: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'rgba(0,0,0,0.3)',
                      }}>
                        <div style={{
                          width: 28, height: 28, borderRadius: '50%',
                          background: 'rgba(255,0,0,0.85)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          <Play size={12} fill="white" color="white" />
                        </div>
                      </div>
                    </div>
                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p
                        className="text-sm font-semibold"
                        style={{
                          color: 'var(--text-primary)',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        } as React.CSSProperties}
                      >
                        {vid.title}
                      </p>
                      <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
                        {vid.channelTitle}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <Youtube size={11} style={{ color: '#ff0000' }} />
                        <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>YouTube</span>
                        <ExternalLink size={10} style={{ color: 'var(--text-faint)', marginLeft: 'auto' }} />
                      </div>
                    </div>
                  </motion.a>
                ))}
              </div>
            )}

            {/* Empty state */}
            {!loungeLoading && loungeVideos.length === 0 && (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <Youtube size={40} strokeWidth={1.4} style={{ color: 'var(--text-faint)' }} />
                <p className="text-sm" style={{ color: 'var(--text-faint)' }}>
                  Search for your favourite creators or niches above
                </p>
              </div>
            )}
            <div className="mobile-nav-pad" />
          </div>
        )}

        {/* ── Academy content (hidden when Lounge active) ── */}
        {mainTab === 'academy' && <>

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
                Online Course
              </div>
              <h2 style={{
                fontSize: 26, fontWeight: 700, lineHeight: 1.25, color: '#fff',
                maxWidth: 420, marginBottom: 22,
              }}>
                Sharpen Your Skills with Professional Online Courses
              </h2>
              <button
                onClick={() => { if (sortedPrograms[0]) setSheetProgram(sortedPrograms[0]); }}
                className="pressable"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 10,
                  height: 42, padding: '0 8px 0 20px', borderRadius: 999,
                  background: '#141414', color: '#fff', border: 'none', cursor: 'pointer',
                  fontSize: 13, fontWeight: 700,
                }}
              >
                Join Now
                <span style={{
                  width: 28, height: 28, borderRadius: '50%', background: '#fff',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Play size={11} fill="#141414" color="#141414" />
                </span>
              </button>
            </div>

            {/* Category cards */}
            {sortedPrograms.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {sortedPrograms.slice(0, 3).map((prog, i) => {
                  const cat = CAT_ICONS[i % CAT_ICONS.length];
                  const done = Math.round(((prog.progress_pct ?? 0) / 100) * (prog.module_count || 1));
                  return (
                    <div key={prog.id} style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      background: 'var(--bg-surface)', border: '1px solid var(--border)',
                      borderRadius: 14, padding: '14px 14px',
                    }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                        background: cat.bg, color: cat.color,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <BookOpen size={18} strokeWidth={2} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-faint)', marginBottom: 2 }}>
                          {done}/{prog.module_count || 0} watched
                        </div>
                        <div className="truncate" style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {prog.title}
                        </div>
                      </div>
                      <MoreVertical size={15} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Continue Watching */}
            <div>
              <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Continue Watching</h3>
                <div className="flex items-center gap-2">
                  {[ChevronLeft, ChevronRight].map((Icon, i) => (
                    <button key={i} style={{
                      width: 28, height: 28, borderRadius: '50%',
                      background: i === 1 ? 'var(--accent)' : 'var(--bg-surface)',
                      border: i === 1 ? 'none' : '1px solid var(--border)',
                      color: i === 1 ? '#fff' : 'var(--text-secondary)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                    }}>
                      <Icon size={14} strokeWidth={2.5} />
                    </button>
                  ))}
                </div>
              </div>

              {continueList.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-14 text-center" style={{
                  background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16,
                }}>
                  <BookOpen size={32} strokeWidth={1.4} style={{ color: 'var(--text-faint)' }} />
                  <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No training programs yet — check back soon.</p>
                </div>
              ) : (
                <div className="flex gap-4" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', paddingBottom: 4 } as React.CSSProperties}>
                  {continueList.map((prog, i) => {
                    const tag = TAG_STYLES[i % TAG_STYLES.length];
                    return (
                      <motion.div
                        key={prog.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        className="pressable shrink-0"
                        onClick={() => setSheetProgram(prog)}
                        style={{
                          width: 240, cursor: 'pointer',
                          background: 'var(--bg-surface)', border: '1px solid var(--border)',
                          borderRadius: 14, padding: 10,
                        }}
                      >
                        {/* Thumbnail */}
                        <div style={{
                          position: 'relative', height: 130, borderRadius: 10,
                          background: prog.thumbnail_color, overflow: 'hidden', marginBottom: 12,
                        }}>
                          <button
                            onClick={e => e.stopPropagation()}
                            style={{
                              position: 'absolute', top: 10, right: 10,
                              width: 28, height: 28, borderRadius: '50%',
                              background: 'rgba(255,255,255,0.92)', border: 'none', cursor: 'pointer',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}
                          >
                            <Heart size={13} style={{ color: '#141414' }} />
                          </button>
                        </div>
                        {/* Tag pill */}
                        <span style={{
                          display: 'inline-block', fontSize: 9.5, fontWeight: 800,
                          letterSpacing: '0.08em', textTransform: 'uppercase',
                          background: tag.bg, color: tag.color,
                          padding: '4px 10px', borderRadius: 999, marginBottom: 8,
                        }}>
                          {prog.is_mandatory ? 'Mandatory' : (prog.niche ?? 'Training')}
                        </span>
                        {/* Title */}
                        <p style={{
                          fontSize: 13.5, fontWeight: 700, lineHeight: 1.4, color: 'var(--text-primary)',
                          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                          overflow: 'hidden', minHeight: 38, marginBottom: 12,
                        } as React.CSSProperties}>
                          {prog.title}
                        </p>
                        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', alignItems: 'center', gap: 9 }}>
                          <div style={{
                            width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
                            background: 'var(--accent)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'var(--on-accent)', fontSize: 11, fontWeight: 800,
                          }}>S</div>
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>Signal Academy</div>
                            <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>Mentor</div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Your Lesson */}
            <div>
              <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Your Lesson</h3>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-text)', cursor: 'pointer' }}>See all</span>
              </div>
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
                {/* Table header */}
                <div style={{
                  display: 'grid', gridTemplateColumns: '1.4fr 1fr 1.6fr 64px',
                  padding: '12px 18px', borderBottom: '1px solid var(--border)',
                }}>
                  {['Mentor', 'Type', 'Desc', 'Action'].map(h => (
                    <span key={h} style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{h}</span>
                  ))}
                </div>
                {sortedPrograms.length === 0 ? (
                  <div style={{ padding: '22px 18px', fontSize: 12.5, color: 'var(--text-faint)' }}>
                    No lessons yet — your assigned lessons will appear here.
                  </div>
                ) : sortedPrograms.slice(0, 3).map((prog, i, arr) => {
                  const tag = TAG_STYLES[i % TAG_STYLES.length];
                  return (
                    <div key={prog.id} style={{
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
                        }}>S</div>
                        <div style={{ minWidth: 0 }}>
                          <div className="truncate" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>Signal Academy</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{prog.module_count} modules</div>
                        </div>
                      </div>
                      <div>
                        <span style={{
                          display: 'inline-block', fontSize: 9.5, fontWeight: 800,
                          letterSpacing: '0.08em', textTransform: 'uppercase',
                          background: tag.bg, color: tag.color,
                          padding: '4px 10px', borderRadius: 999,
                        }}>
                          {prog.niche ?? 'Training'}
                        </span>
                      </div>
                      <div className="truncate" style={{ fontSize: 12.5, color: 'var(--text-secondary)', paddingRight: 12 }}>
                        {prog.title}
                      </div>
                      <button
                        onClick={() => setSheetProgram(prog)}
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

              {/* Progress ring + avatar */}
              <div className="flex justify-center" style={{ marginBottom: 14 }}>
                <div style={{ position: 'relative', width: 116, height: 116 }}>
                  <svg width={116} height={116} viewBox="0 0 116 116">
                    <circle cx="58" cy="58" r="52" fill="none" stroke="var(--border)" strokeWidth="5" />
                    <circle
                      cx="58" cy="58" r="52" fill="none"
                      stroke="var(--accent)" strokeWidth="5" strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 52}
                      strokeDashoffset={2 * Math.PI * 52 * (1 - overallPct / 100)}
                      transform="rotate(-90 58 58)"
                      style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4,0,0.2,1)' }}
                    />
                  </svg>
                  <div style={{
                    position: 'absolute', inset: 14, borderRadius: '50%',
                    background: 'var(--accent)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'var(--on-accent)', fontSize: 26, fontWeight: 800,
                  }}>
                    {initials}
                  </div>
                  <span style={{
                    position: 'absolute', top: 0, right: -4,
                    background: 'var(--accent)', color: 'var(--on-accent)',
                    fontSize: 10, fontWeight: 800, padding: '3px 8px', borderRadius: 999,
                  }}>
                    {overallPct}%
                  </span>
                </div>
              </div>

              <p style={{ textAlign: 'center', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                {greeting} {firstName} 🔥
              </p>
              <p style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--text-faint)', marginBottom: 20 }}>
                Continue your learning to achieve your target!
              </p>

              {/* Bar chart */}
              <div style={{ background: 'var(--bg-elevated)', borderRadius: 12, padding: '16px 14px 10px' }}>
                <div style={{ display: 'flex', gap: 10 }}>
                  {/* Y axis */}
                  <div style={{
                    display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                    height: 96, paddingBottom: 0,
                  }}>
                    {[60, 40, 20].map(v => (
                      <span key={v} style={{ fontSize: 9, color: 'var(--text-faint)' }}>{v}</span>
                    ))}
                  </div>
                  {/* Bars */}
                  <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: 96 }}>
                    {chartBars.map((bar, i) => (
                      <div key={i} style={{
                        width: 22, height: `${bar.h}%`, borderRadius: 7,
                        background: bar.lite ? 'var(--accent-dim)' : 'var(--accent)',
                      }} />
                    ))}
                  </div>
                </div>
                {/* X labels */}
                <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 8, paddingLeft: 22 }}>
                  {[`1-10 ${monthLabel}`, `11-20 ${monthLabel}`, `21-30 ${monthLabel}`].map(l => (
                    <span key={l} style={{ fontSize: 9, color: 'var(--text-faint)' }}>{l}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* Your mentor card */}
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 20 }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Your mentor</h3>
                <button style={{
                  width: 26, height: 26, borderRadius: '50%',
                  background: 'transparent', border: '1px solid var(--border)',
                  color: 'var(--text-secondary)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Plus size={13} strokeWidth={2.2} />
                </button>
              </div>

              {user.manager_name ? (
                <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
                  <div className="flex items-center gap-2.5" style={{ minWidth: 0 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                      background: 'linear-gradient(135deg,var(--warning),var(--accent))',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#fff', fontSize: 13, fontWeight: 800,
                    }}>
                      {user.manager_name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="truncate" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{user.manager_name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>Mentor</div>
                    </div>
                  </div>
                  <button style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    height: 28, padding: '0 12px', borderRadius: 999,
                    background: 'transparent', border: '1px solid var(--border)',
                    color: 'var(--text-secondary)', cursor: 'pointer',
                    fontSize: 11, fontWeight: 700,
                  }}>
                    <UserPlus size={11} strokeWidth={2.2} />
                    Follow
                  </button>
                </div>
              ) : (
                <p style={{ fontSize: 12, color: 'var(--text-faint)', marginBottom: 16 }}>
                  No mentor assigned yet.
                </p>
              )}

              <button style={{
                width: '100%', height: 38, borderRadius: 10,
                background: 'var(--accent-dim)', border: 'none',
                color: 'var(--accent-text)', cursor: 'pointer',
                fontSize: 12.5, fontWeight: 700,
              }}>
                See All
              </button>
            </div>
          </div>
        </div>

        <div className="mobile-nav-pad" />

        {/* Course detail BottomSheet */}
        <BottomSheet
          open={!!sheetProgram}
          onClose={() => setSheetProgram(null)}
          title={sheetProgram?.title ?? ''}
          snapPoints="full"
        >
          {sheetProgram && (
            <div className="flex flex-col" style={{ minHeight: 0 }}>
              {/* Colored header strip inside sheet */}
              <div
                className="mx-5 mt-2 mb-4 rounded-xl flex items-center justify-center"
                style={{ height: 56, background: sheetProgram.thumbnail_color }}
              >
                <BookOpen size={22} style={{ color: 'rgba(255,255,255,0.85)' }} />
              </div>

              {/* Description */}
              <div className="px-5 pb-4 space-y-4 flex-1">
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {sheetProgram.description}
                </p>

                {/* Progress */}
                <div className="glass-card rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Progress</span>
                    <span className="text-xs font-bold num" style={{ color: 'var(--accent-text)' }}>
                      {sheetProgram.progress_pct ?? 0}%
                    </span>
                  </div>
                  <div className="xp-bar" style={{ height: 4, borderRadius: 2 }}>
                    <div
                      className="xp-bar-fill"
                      style={{ width: `${sheetProgram.progress_pct ?? 0}%`, height: '100%', borderRadius: 2 }}
                    />
                  </div>
                </div>

                {/* Lesson list */}
                {sheetModules.length > 0 && (
                  <div>
                    <div className="ios-section-header">Modules</div>
                    <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
                      {sheetModules.map((mod, idx) => (
                        <div
                          key={mod.id}
                          className="ios-row flex items-center gap-3"
                          style={{
                            padding: '12px 16px',
                            borderBottom: idx < sheetModules.length - 1 ? '1px solid var(--border)' : 'none',
                            opacity: mod.is_locked ? 0.5 : 1,
                          }}
                        >
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-black"
                            style={{
                              background: mod.is_locked ? 'var(--bg-elevated)' : 'var(--accent-dim)',
                              color: mod.is_locked ? 'var(--text-faint)' : 'var(--accent)',
                            }}
                          >
                            {mod.is_completed
                              ? <CheckCircle size={14} strokeWidth={2} />
                              : mod.order_index
                            }
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {mod.title}
                            </div>
                            <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                              {mod.lesson_count} lesson{mod.lesson_count !== 1 ? 's' : ''} · +{mod.xp_reward} XP
                            </div>
                          </div>
                          {mod.is_locked
                            ? <Lock size={14} strokeWidth={1.8} style={{ color: 'var(--text-faint)' }} />
                            : mod.is_completed
                              ? <CheckCircle size={14} strokeWidth={1.8} style={{ color: 'var(--success)' }} />
                              : <ChevronRight size={14} strokeWidth={2} style={{ color: 'var(--text-faint)' }} />
                          }
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky start/continue button */}
              <div
                className="px-5 pt-3"
                style={{
                  borderTop: '1px solid var(--border)',
                  paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
                  background: 'var(--bg-base)',
                }}
              >
                {sheetProgram.is_completed ? (
                  <button
                    className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
                    style={{
                      background: 'rgba(62,207,142,0.12)',
                      color: 'var(--success)',
                      border: '1px solid rgba(62,207,142,0.25)',
                      height: 52,
                    }}
                  >
                    <Award size={16} strokeWidth={2} />
                    View Certificate
                  </button>
                ) : (
                  <button
                    onClick={() => { setSheetProgram(null); openProgram(sheetProgram); }}
                    disabled={!sheetProgram.is_enrolled}
                    className="pressable w-full flex items-center justify-center gap-2 rounded-xl text-sm font-semibold disabled:opacity-40"
                    style={{ background: 'var(--accent)', color: 'var(--on-accent)', height: 52 }}
                  >
                    <Play size={16} strokeWidth={2} fill="currentColor" />
                    {sheetProgram.progress_pct && sheetProgram.progress_pct > 0 ? 'Continue Program' : 'Start Program'}
                  </button>
                )}
              </div>
            </div>
          )}
        </BottomSheet>

        </> /* end mainTab === 'academy' */}
      </div>
    );
  }

  // ── Module list ───────────────────────────────────────────
  if (view === 'modules' && selectedProgram) {
    return (
      <div className="page-pad max-w-2xl mx-auto space-y-5">
        {/* Back button — 44px tap target */}
        <BackButton
          label="Academy"
          onClick={() => { setView('programs'); setSelectedProgram(null); }}
        />

        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-faint)' }}>
          <span>Academy</span>
          <ChevronRight size={11} strokeWidth={2} />
          <span style={{ color: 'var(--text-secondary)' }}>{selectedProgram.title}</span>
        </div>

        <div>
          <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
            {selectedProgram.title}
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
            {completedModules} / {modulesForProgram.length} modules complete
          </p>
          <div className="xp-bar mt-3">
            <div
              className="xp-bar-fill"
              style={{
                width: `${modulesForProgram.length ? (completedModules / modulesForProgram.length) * 100 : 0}%`,
              }}
            />
          </div>
        </div>

        {/* Module rows — ios-row style */}
        <div className="space-y-0 rounded-2xl overflow-hidden card-border">
          {modulesForProgram.map((mod, i) => (
            <motion.div
              key={mod.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="ios-row flex items-center gap-4"
              style={{
                cursor: mod.is_locked ? 'not-allowed' : 'pointer',
                opacity: mod.is_locked ? 0.5 : 1,
                minHeight: 56,
                borderBottom: i < modulesForProgram.length - 1 ? '1px solid var(--border)' : 'none',
                padding: '12px 16px',
              }}
              onClick={() => openModule(mod)}
            >
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-sm font-black"
                style={{
                  background: mod.is_locked ? 'var(--bg-elevated)' : 'var(--accent-dim)',
                  color: mod.is_locked ? 'var(--text-faint)' : 'var(--accent)',
                }}
              >
                {mod.is_completed
                  ? <CheckCircle size={16} strokeWidth={2} />
                  : mod.order_index
                }
              </div>

              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{mod.title}</div>
                <div className="flex items-center gap-3 mt-0.5">
                  <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
                    {mod.lesson_count} lesson{mod.lesson_count !== 1 ? 's' : ''}
                  </span>
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                    style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
                  >
                    +{mod.xp_reward} XP
                  </span>
                </div>
              </div>

              {mod.is_locked
                ? <Lock size={15} strokeWidth={1.8} style={{ color: 'var(--text-faint)' }} />
                : mod.is_completed
                  ? <CheckCircle size={15} strokeWidth={1.8} style={{ color: 'var(--success)' }} />
                  : <ChevronRight size={15} strokeWidth={2} style={{ color: 'var(--text-faint)' }} />
              }
            </motion.div>
          ))}
        </div>
        <div className="mobile-nav-pad" />
      </div>
    );
  }

  // ── Lesson viewer ─────────────────────────────────────────
  if (view === 'lesson' && selectedLesson && selectedModule) {
    const isComplete  = isLessonComplete(selectedLesson.id);
    const lessonIdx   = lessonsForModule.findIndex(l => l.id === selectedLesson.id);
    const nextLesson  = lessonsForModule[lessonIdx + 1] ?? null;

    return (
      // pb-28 on mobile to clear the sticky bottom bar
      <div className="page-pad max-w-2xl mx-auto space-y-4 pb-28 lg:pb-6">
        {/* Back button — 44px */}
        <BackButton
          label={selectedModule.title}
          onClick={() => { setView('modules'); setSelectedLesson(null); }}
        />

        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]" style={{ color: 'var(--text-faint)' }}>
          <span>Academy</span>
          <ChevronRight size={11} strokeWidth={2} />
          <span>{selectedProgram?.title}</span>
          <ChevronRight size={11} strokeWidth={2} />
          <span style={{ color: 'var(--text-secondary)' }}>{selectedModule.title}</span>
        </div>

        {/* Lesson header */}
        <div className="card-border p-4">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <LessonTypeBadge type={selectedLesson.type} />
            {selectedLesson.duration_minutes && (
              <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                {selectedLesson.duration_minutes} min
              </span>
            )}
            <span
              className="text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
            >
              +{selectedLesson.xp_reward} XP
            </span>
          </div>
          <h2 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
            {selectedLesson.title}
          </h2>
        </div>

        {/* Video content — 16:9 aspect ratio */}
        {selectedLesson.type === 'video' && (
          <>
            {selectedLesson.video_url && (
              <div className="card-border overflow-hidden">
                <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, width: '100%' }}>
                  <iframe
                    src={selectedLesson.video_url}
                    title={selectedLesson.title}
                    allowFullScreen
                    style={{
                      position: 'absolute', top: 0, left: 0,
                      width: '100%', height: '100%', border: 'none',
                    }}
                  />
                </div>
                {selectedLesson.content && (
                  <div className="p-4">
                    <p style={{ color: 'var(--text-secondary)', fontSize: 15, lineHeight: 1.6 }}>
                      {selectedLesson.content}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* YouTube related videos */}
            {(ytLoading || ytVideos.length > 0) && (
              <div className="card-border p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Youtube size={15} style={{ color: '#ff0000' }} />
                  <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
                    Related Videos
                  </span>
                  {ytLoading && (
                    <motion.div className="ml-1" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
                      <div style={{ width: 12, height: 12, border: '2px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
                    </motion.div>
                  )}
                </div>

                {ytLoading && (
                  <div className="space-y-3">
                    {[1, 2].map(i => (
                      <div key={i} className="flex gap-3 animate-pulse">
                        <div style={{ width: 100, height: 56, background: 'var(--bg-elevated)', borderRadius: 8, flexShrink: 0 }} />
                        <div className="flex-1 space-y-2 pt-1">
                          <div style={{ height: 10, background: 'var(--bg-elevated)', borderRadius: 4, width: '80%' }} />
                          <div style={{ height: 10, background: 'var(--bg-elevated)', borderRadius: 4, width: '60%' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3">
                  {ytVideos.map(vid => (
                    <motion.a
                      key={vid.videoId}
                      href={`https://www.youtube.com/watch?v=${vid.videoId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex gap-3 group"
                      style={{ textDecoration: 'none' }}
                    >
                      <div style={{ position: 'relative', flexShrink: 0, width: 100, height: 56, borderRadius: 8, overflow: 'hidden' }}>
                        <img src={vid.thumbnail} alt={vid.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.3)' }}>
                          <Play size={16} fill="white" style={{ color: 'white' }} />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p style={{
                          fontSize: 12, fontWeight: 600, color: 'var(--text-primary)',
                          margin: '0 0 2px', lineHeight: 1.4,
                          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                        }}>
                          {vid.title}
                        </p>
                        <div className="flex items-center gap-1">
                          <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: 0 }}>{vid.channelTitle}</p>
                          <ExternalLink size={10} style={{ color: 'var(--text-faint)' }} />
                        </div>
                      </div>
                    </motion.a>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Written content — comfortable reading size */}
        {selectedLesson.type === 'written' && selectedLesson.content && (
          <div className="card-border p-4">
            <RenderContent content={selectedLesson.content} />
          </div>
        )}

        {/* Assignment */}
        {selectedLesson.type === 'assignment' && (
          <div className="card-border p-4 space-y-4">
            {selectedLesson.content && (
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.15em] mb-2" style={{ color: 'var(--text-faint)' }}>
                  Assignment
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: 15, lineHeight: 1.6 }}>
                  {selectedLesson.content}
                </p>
              </div>
            )}

            {submitted ? (
              <div
                className="flex items-center gap-3 p-4 rounded-xl"
                style={{ background: 'rgba(62,207,142,0.08)', border: '1px solid rgba(62,207,142,0.2)' }}
              >
                <CheckCircle size={18} style={{ color: 'var(--success)' }} />
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--success)' }}>
                    Assignment submitted.
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-faint)' }}>Awaiting review.</div>
                </div>
                <span
                  className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(245,165,36,0.15)', color: 'var(--warning)' }}
                >
                  Pending
                </span>
              </div>
            ) : (
              <>
                <textarea
                  value={assignmentText}
                  onChange={e => setAssignmentText(e.target.value)}
                  placeholder="Write your response..."
                  rows={5}
                  style={{
                    width: '100%',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    color: 'var(--text-primary)',
                    padding: '12px',
                    fontSize: 16, /* prevent iOS zoom */
                    resize: 'none',
                    outline: 'none',
                    minHeight: 120,
                  }}
                />
                <label
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl cursor-pointer text-sm font-medium"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Paperclip size={14} strokeWidth={1.8} />
                  {assignmentFile || 'Attach a file (optional)'}
                  <input
                    type="file"
                    className="hidden"
                    onChange={e => setAssignmentFile(e.target.files?.[0]?.name ?? '')}
                  />
                </label>
                <button
                  onClick={() => { setSubmitted(true); markComplete(); }}
                  disabled={!assignmentText.trim()}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80 disabled:opacity-40"
                  style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                >
                  <Upload size={14} strokeWidth={2} />
                  Submit Assignment
                </button>
              </>
            )}
          </div>
        )}

        {/* Next lesson button (non-sticky, inline) */}
        {selectedLesson.type !== 'assignment' && nextLesson && isComplete && (
          <div className="hidden lg:flex justify-end">
            <button
              onClick={() => {
                setSelectedLesson(nextLesson);
                setSubmitted(false);
                setAssignmentText('');
                setAssignmentFile('');
              }}
              className="flex items-center gap-1.5 text-sm font-semibold transition-opacity hover:opacity-70"
              style={{ color: 'var(--accent-text)' }}
            >
              Next: {nextLesson.title}
              <ChevronRight size={14} strokeWidth={2} />
            </button>
          </div>
        )}

        {/* Spacer to clear sticky bottom bar on mobile */}
        <div className="lg:hidden h-4" />

        {/* XP Toast */}
        <AnimatePresence>
          {showToast && (
            <XPToast xp={toastXP} onDone={() => setShowToast(false)} />
          )}
        </AnimatePresence>
      </div>
    );
  }

  return null;
}

// ── Sticky bottom "Mark Complete" bar (rendered outside scroll on mobile) ──
// We inject this via a portal-like pattern using a fixed div inside the lesson view.
// It's exported separately and wired inside the lesson branch above.
//
// Implementation: the lesson view renders pb-28 on mobile so the sticky bar clears
// the content. The bar itself is a fixed element tied to the bottom of the viewport.
//
// We add the sticky bar as a child inside the lesson branch JSX below.
function StickyMarkComplete({
  isComplete,
  onMark,
  nextLesson,
  onNext,
}: {
  isComplete: boolean;
  onMark: () => void;
  nextLesson: Lesson | null;
  onNext: () => void;
}) {
  return (
    <AnimatePresence>
      {!isComplete ? (
        <motion.div
          key="mark"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="fixed bottom-0 left-0 right-0 z-40 lg:hidden"
          style={{
            background: 'rgba(10,10,15,0.96)',
            borderTop: '1px solid var(--border)',
            padding: '12px 16px',
            paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
          }}
        >
          <button
            onClick={onMark}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-bold transition-opacity"
            style={{ background: 'var(--success)', color: '#fff' }}
          >
            <CheckCircle size={16} strokeWidth={2.5} />
            Mark Complete
          </button>
        </motion.div>
      ) : nextLesson ? (
        <motion.div
          key="next"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="fixed bottom-0 left-0 right-0 z-40 lg:hidden"
          style={{
            background: 'rgba(10,10,15,0.96)',
            borderTop: '1px solid var(--border)',
            padding: '12px 16px',
            paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
          }}
        >
          <button
            onClick={onNext}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-bold transition-opacity"
            style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
          >
            Next: {nextLesson.title}
            <ChevronRight size={16} strokeWidth={2.5} />
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
