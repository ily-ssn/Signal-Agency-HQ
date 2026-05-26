import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft, ChevronRight, Lock, CheckCircle, Award,
  Play, FileText, ClipboardList, Star, Paperclip, Upload,
} from 'lucide-react';
import type { Profile, Program, Module, Lesson } from '../../types';
import { DEMO_PROGRAMS, DEMO_MODULES, DEMO_LESSONS } from '../../data/demoSeed';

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

  const sortedPrograms = [...DEMO_PROGRAMS].sort((a, b) => {
    const scoreA = a.is_completed ? 2 : (a.progress_pct && a.progress_pct > 0) ? 0 : 1;
    const scoreB = b.is_completed ? 2 : (b.progress_pct && b.progress_pct > 0) ? 0 : 1;
    return scoreA - scoreB;
  });

  const modulesForProgram = selectedProgram
    ? DEMO_MODULES.filter(m => m.program_id === selectedProgram.id).sort((a, b) => a.order_index - b.order_index)
    : [];

  const completedModules = modulesForProgram.filter(m => m.is_completed).length;

  const lessonsForModule = selectedModule
    ? DEMO_LESSONS.filter(l => l.module_id === selectedModule.id).sort((a, b) => a.order_index - b.order_index)
    : [];

  function isLessonComplete(id: string): boolean {
    return completedLessons.has(id) || (DEMO_LESSONS.find(l => l.id === id)?.is_completed ?? false);
  }

  function openProgram(program: Program) {
    if (!program.is_enrolled) return;
    setSelectedProgram(program);
    setView('modules');
  }

  function openModule(mod: Module) {
    if (mod.is_locked) return;
    setSelectedModule(mod);
    const firstLesson = DEMO_LESSONS
      .filter(l => l.module_id === mod.id)
      .sort((a, b) => a.order_index - b.order_index)[0];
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

  // ── Program list ──────────────────────────────────────────
  if (view === 'programs') {
    return (
      <div className="page-pad max-w-2xl mx-auto space-y-5">
        <div>
          <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>Academy</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>Your training programs</p>
        </div>

        {/* 1 col mobile, 2 col tablet, 3 col desktop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedPrograms.map((prog, i) => (
            <motion.div
              key={prog.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="card-border pressable overflow-hidden flex flex-col"
            >
              {/* Gradient header — 100px tall on mobile */}
              <div
                className="relative flex items-center justify-center"
                style={{ height: 100, background: prog.thumbnail_color }}
              >
                {prog.is_mandatory && (
                  <span
                    className="absolute top-2.5 right-2.5 text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide"
                    style={{ background: 'rgba(0,0,0,0.45)', color: '#fff' }}
                  >
                    Mandatory
                  </span>
                )}
                <span className="syne text-sm font-bold text-white text-center px-4 leading-tight drop-shadow">
                  {prog.title}
                </span>
              </div>

              {/* Body */}
              <div className="p-4 flex-1 flex flex-col">
                <p className="text-sm mb-2 flex-1" style={{ color: 'var(--text-secondary)' }}>
                  {prog.description}
                </p>
                <div className="text-xs mb-3" style={{ color: 'var(--text-faint)' }}>
                  {prog.module_count} module{prog.module_count !== 1 ? 's' : ''}
                </div>

                {/* Progress bar at bottom of card body */}
                <div className="xp-bar mb-4" style={{ height: 3, borderRadius: 2 }}>
                  <div
                    className="xp-bar-fill"
                    style={{ width: `${prog.progress_pct ?? 0}%`, height: '100%', borderRadius: 2 }}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <ProgressRing pct={prog.progress_pct ?? 0} />
                  <div className="flex flex-col items-end gap-2">
                    {prog.is_completed ? (
                      <>
                        <span
                          className="text-[10px] font-bold px-2.5 py-1 rounded-full"
                          style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--success)' }}
                        >
                          Completed
                        </span>
                        <button
                          className="flex items-center gap-1 text-xs font-semibold transition-opacity hover:opacity-70"
                          style={{ color: 'var(--text-faint)' }}
                        >
                          <Award size={12} strokeWidth={2} />
                          Certificate
                        </button>
                      </>
                    ) : (
                      /* Full-width CTA */
                      <button
                        onClick={() => openProgram(prog)}
                        disabled={!prog.is_enrolled}
                        className="w-full px-4 py-2.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80 disabled:opacity-40"
                        style={{ background: 'var(--accent)', color: '#fff' }}
                      >
                        {prog.progress_pct && prog.progress_pct > 0 ? 'Continue' : 'Start'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
        <div className="mobile-nav-pad" />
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
        {selectedLesson.type === 'video' && selectedLesson.video_url && (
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
                    fontSize: 15,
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
