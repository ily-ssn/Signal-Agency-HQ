import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft, ChevronRight, Lock, CheckCircle, Award,
  Play, FileText, ClipboardList, Star, Paperclip, Upload,
  BookOpen, Sparkles, Youtube, ExternalLink,
} from 'lucide-react';
import type { Profile, Program, Module, Lesson } from '../../types';
import { getPrograms, getProgramModules, getLessons } from '../../lib/db';
import BottomSheet from '../shared/BottomSheet';
import { generateWithBrain } from '../../lib/brain';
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
    video:      { bg: 'rgba(99,102,241,0.15)',  color: '#818cf8', label: 'Video'      },
    written:    { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8', label: 'Reading'    },
    assignment: { bg: 'rgba(245,158,11,0.15)',  color: '#fbbf24', label: 'Assignment' },
    quiz:       { bg: 'rgba(16,185,129,0.15)',  color: '#34d399', label: 'Quiz'       },
    download:   { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Download'   },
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
        style={{ background: 'var(--accent)', color: '#fff' }}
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

// ── Filter chip categories ────────────────────────────────────
const CATEGORY_FILTERS = [
  { key: 'all',        label: 'All' },
  { key: 'inProgress', label: 'In Progress' },
  { key: 'completed',  label: 'Completed' },
  { key: 'mandatory',  label: 'Mandatory' },
] as const;
type CategoryFilter = typeof CATEGORY_FILTERS[number]['key'];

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
  // Filter chip
  const [categoryFilter, setCategoryFilter]       = useState<CategoryFilter>('all');
  // Top-level tab (academy / lounge)
  const [mainTab, setMainTab]                     = useState<'academy' | 'lounge'>('academy');
  // Lounge state
  const [loungeQuery, setLoungeQuery]             = useState('');
  const [loungeVideos, setLoungeVideos]           = useState<YouTubeVideo[]>([]);
  const [loungeLoading, setLoungeLoading]         = useState(false);
  const [loungeNiche, setLoungeNiche]             = useState('');
  // Training gap advisor
  const [gapText, setGapText]                     = useState('');
  const [gapLoading, setGapLoading]               = useState(false);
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

  // Gap advisor — runs after programs load
  useEffect(() => {
    if (loading || programs.length === 0) return;
    const incompleteModules = programs.filter(p => !p.is_completed).map(p => p.title).join(', ');
    const completedPrograms = programs.filter(p => p.is_completed).length;
    const totalPrograms = programs.length;
    const query = `Creator training profile: ${completedPrograms}/${totalPrograms} programs completed. Incomplete: ${incompleteModules}. Creator niche: ${user.niche ?? 'lifestyle'}, tier: ${user.tier ?? 'micro'}. What is their biggest knowledge gap and which 1 program should they prioritise next and why?`;
    setGapLoading(true);
    generateWithBrain(query, user)
      .then(res => setGapText(res.text))
      .catch(() => setGapText(''))
      .finally(() => setGapLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, programs.length]);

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

  if (!loading && programs.length === 0) {
    return (
      <div className="page-pad max-w-2xl mx-auto space-y-4">
        <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>Academy</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>Your training programs</p>
        <div className="flex flex-col items-center gap-3 py-20 text-center">
          <BookOpen size={40} strokeWidth={1.4} style={{ color: 'var(--text-faint)' }} />
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>
            No training programs yet — check back soon.
          </p>
        </div>
      </div>
    );
  }

  // ── Program list ──────────────────────────────────────────
  if (view === 'programs') {
    // Compute quick stats
    const totalPrograms    = sortedPrograms.length;
    const completedCount   = sortedPrograms.filter(p => p.is_completed).length;
    const inProgressCount  = sortedPrograms.filter(p => !p.is_completed && (p.progress_pct ?? 0) > 0).length;

    // Apply filter
    const filteredPrograms = sortedPrograms.filter(prog => {
      if (categoryFilter === 'all')        return true;
      if (categoryFilter === 'completed')  return prog.is_completed;
      if (categoryFilter === 'inProgress') return !prog.is_completed && (prog.progress_pct ?? 0) > 0;
      if (categoryFilter === 'mandatory')  return prog.is_mandatory;
      return true;
    });

    return (
      <div className="page-pad max-w-2xl mx-auto space-y-5">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>Academy</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
              {mainTab === 'academy' ? 'Your training programs' : 'Watch. Get inspired. Level up.'}
            </p>
          </div>
        </div>

        {/* Main tab switcher */}
        <div
          className="flex rounded-2xl p-1 gap-1"
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
        >
          {([
            { key: 'academy', label: '🎓 Training' },
            { key: 'lounge',  label: '🎬 Creator Lounge' },
          ] as const).map(tab => (
            <button
              key={tab.key}
              onClick={() => setMainTab(tab.key)}
              className="flex-1 rounded-xl text-sm font-bold transition-all"
              style={{
                height: 38,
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
                  background: 'var(--accent)', color: '#fff',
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
                Showing <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{loungeNiche}</span> content — search above to explore any niche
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

        {/* AI Training Gap Advisor */}
        {(gapLoading || gapText) && (
          <div className="rounded-2xl p-4" style={{ background: 'var(--bg-surface)', border: '1px solid rgba(99,102,241,0.3)' }}>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold text-white" style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>S</div>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Training Advisor</span>
              <Sparkles size={12} style={{ color: 'var(--accent)', marginLeft: 'auto' }} />
            </div>
            {gapLoading && !gapText && (
              <div className="space-y-2">
                {[1,2].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${85-i*15}%` }} />)}
              </div>
            )}
            {gapText && (
              <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>{gapText}</p>
            )}
          </div>
        )}

        {/* Compact stats — 3-col grid */}
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Enrolled',    value: totalPrograms },
            { label: 'In Progress', value: inProgressCount },
            { label: 'Completed',   value: completedCount },
          ].map(stat => (
            <div key={stat.label} className="glass-card rounded-2xl p-3 text-center">
              <div className="syne num text-xl font-black" style={{ color: 'var(--accent)' }}>{stat.value}</div>
              <div className="text-[10px] mt-0.5 uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Filter chips — horizontal scroll, pill style */}
        <div
          className="flex gap-2"
          style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' } as React.CSSProperties}
        >
          {CATEGORY_FILTERS.map(f => {
            const isActive = categoryFilter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setCategoryFilter(f.key)}
                className="pill whitespace-nowrap shrink-0 transition-all"
                style={{
                  background: isActive ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: isActive ? '#fff' : 'var(--text-faint)',
                  border: isActive ? '1px solid transparent' : '1px solid var(--border)',
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* 1 col mobile, 2 col sm */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredPrograms.map((prog, i) => (
            <motion.div
              key={prog.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="glass-card pressable rounded-2xl overflow-hidden flex flex-col"
              onClick={() => setSheetProgram(prog)}
            >
              {/* Colored header strip — 56px */}
              <div
                className="relative flex items-end justify-between px-3 pb-2.5"
                style={{ height: 56, background: prog.thumbnail_color }}
              >
                {prog.is_mandatory && (
                  <span
                    className="text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide"
                    style={{ background: 'rgba(0,0,0,0.45)', color: '#fff' }}
                  >
                    Mandatory
                  </span>
                )}
                {prog.is_completed && (
                  <span
                    className="ml-auto text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide"
                    style={{ background: 'rgba(16,185,129,0.85)', color: '#fff' }}
                  >
                    Done
                  </span>
                )}
              </div>

              {/* Body */}
              <div className="p-4 flex-1 flex flex-col gap-2">
                {/* Title — 2-line clamp, Syne bold */}
                <p
                  className="syne text-sm font-bold leading-snug"
                  style={{
                    color: 'var(--text-primary)',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  } as React.CSSProperties}
                >
                  {prog.title}
                </p>

                {/* Progress bar — 3px height */}
                <div className="xp-bar" style={{ height: 3, borderRadius: 2 }}>
                  <div
                    className="xp-bar-fill"
                    style={{ width: `${prog.progress_pct ?? 0}%`, height: '100%', borderRadius: 2 }}
                  />
                </div>

                {/* Duration + lesson count row */}
                <div className="flex items-center gap-2 mt-auto pt-1" style={{ color: 'var(--text-faint)' }}>
                  <span className="text-[10px]">
                    {prog.module_count} module{prog.module_count !== 1 ? 's' : ''}
                  </span>
                  <span className="text-[10px]">·</span>
                  <span className="text-[10px]">{prog.progress_pct ?? 0}% complete</span>
                </div>
              </div>
            </motion.div>
          ))}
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
                    <span className="text-xs font-bold num" style={{ color: 'var(--accent)' }}>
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
                      background: 'rgba(16,185,129,0.12)',
                      color: 'var(--success)',
                      border: '1px solid rgba(16,185,129,0.25)',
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
                    style={{ background: 'var(--accent)', color: '#fff', height: 52 }}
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
                    style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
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
              style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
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
                style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}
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
                  style={{ background: 'rgba(245,158,11,0.15)', color: '#fbbf24' }}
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
                  style={{ background: 'var(--accent)', color: '#fff' }}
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
              style={{ color: 'var(--accent)' }}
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
            style={{ background: '#10b981', color: '#fff' }}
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
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            Next: {nextLesson.title}
            <ChevronRight size={16} strokeWidth={2.5} />
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
