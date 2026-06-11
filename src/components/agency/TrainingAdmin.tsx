import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen, ClipboardCheck, Plus, ChevronDown, ChevronUp,
  Lock, Unlock, CheckCircle, Circle, X, AlertTriangle,
  Star, Layers, Edit3, Eye,
} from 'lucide-react';
import type { Profile, Program, Module, Assignment } from '../../types';
import { DEMO_PENDING_ASSIGNMENTS } from '../../data/demoSeed';
import { CURRICULUM_PROGRAMS, CURRICULUM_MODULES } from '../../data/curriculum';

interface Props {
  user: Profile;
  runAI?: (prompt: string, system?: string) => Promise<string>;
}

type Tab = 'programs' | 'reviews';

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
      return { label: 'Approved', color: '#10b981', bg: 'rgba(16,185,129,0.12)' };
    case 'needs_revision':
      return { label: 'Needs Revision', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' };
    default:
      return { label: 'Submitted', color: '#6366f1', bg: 'rgba(99,102,241,0.12)' };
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

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
            Training Admin
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Manage programs and review creator assignments
          </p>
        </div>

        {tab === 'programs' && (
          <button
            onClick={() => setShowCreateProgram(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
            style={{ background: 'var(--accent)', color: '#fff' }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
          >
            <Plus size={15} />
            Create Program
          </button>
        )}
      </div>

      {/* Tab pills */}
      <div
        className="inline-flex p-1 rounded-xl mb-6"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
      >
        {([
          { id: 'programs' as Tab, label: 'Programs', Icon: BookOpen },
          { id: 'reviews' as Tab, label: 'Reviews', Icon: ClipboardCheck, badge: assignments.filter(a => a.status === 'submitted').length },
        ]).map(({ id, label, Icon, badge }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="relative flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={{
              background: tab === id ? 'var(--accent)' : 'transparent',
              color: tab === id ? '#fff' : 'var(--text-secondary)',
            }}
          >
            <Icon size={14} />
            {label}
            {badge ? (
              <span
                className="ml-1 w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center"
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
            className="space-y-4"
          >
            {programs.map((prog, i) => (
              <motion.div
                key={prog.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
              >
                <div
                  className="card-border overflow-hidden"
                  style={{ borderLeft: `3px solid ${prog.thumbnail_color.includes('#') ? prog.thumbnail_color.split('#')[1]?.slice(0, 6) ? '#' + prog.thumbnail_color.split('#')[1]?.slice(0, 6) : '#6366f1' : '#6366f1'}` }}
                >
                  {/* Gradient accent bar */}
                  <div
                    className="h-1 w-full"
                    style={{ background: prog.thumbnail_color }}
                  />

                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <h3 className="syne text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                            {prog.title}
                          </h3>
                          {prog.is_mandatory && (
                            <span
                              className="text-[9px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full"
                              style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444' }}
                            >
                              Mandatory
                            </span>
                          )}
                        </div>
                        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                          {prog.description}
                        </p>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="flex items-center gap-4 mt-3 mb-4">
                      <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-faint)' }}>
                        <Layers size={12} />
                        {prog.module_count} modules
                      </div>
                      <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-faint)' }}>
                        <CheckCircle size={12} />
                        67% completion
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="xp-bar mb-4">
                      <div className="xp-bar-fill" style={{ width: '67%' }} />
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      <button
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                      >
                        <Edit3 size={12} />
                        Edit
                      </button>
                      <button
                        onClick={() => toggleExpand(prog.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                      >
                        <Eye size={12} />
                        View Modules
                        {expandedProgram === prog.id ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      </button>
                    </div>

                    {/* Expanded modules */}
                    <AnimatePresence>
                      {expandedProgram === prog.id && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div
                            className="mt-4 rounded-xl overflow-hidden"
                            style={{ border: '1px solid var(--border)' }}
                          >
                            {programModules(prog.id).length > 0 ? (
                              programModules(prog.id).map((mod, idx) => (
                                <div
                                  key={mod.id}
                                  className="flex items-center gap-3 px-4 py-3"
                                  style={{
                                    borderBottom: idx < programModules(prog.id).length - 1
                                      ? '1px solid var(--border)'
                                      : 'none',
                                    background: 'var(--bg-surface)',
                                  }}
                                >
                                  <div
                                    className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0"
                                    style={{
                                      background: mod.is_completed ? 'rgba(16,185,129,0.15)' : 'var(--bg-elevated)',
                                      color: mod.is_completed ? '#10b981' : 'var(--text-faint)',
                                    }}
                                  >
                                    {mod.order_index}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                      {mod.title}
                                    </div>
                                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                                      {mod.lesson_count} lessons
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: '#f59e0b' }}>
                                      <Star size={10} />
                                      {mod.xp_reward} XP
                                    </span>
                                    {mod.is_locked ? (
                                      <Lock size={12} style={{ color: 'var(--text-faint)' }} />
                                    ) : (
                                      <Unlock size={12} style={{ color: '#10b981' }} />
                                    )}
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-faint)' }}>
                                No modules yet for this program.
                              </div>
                            )}

                            {/* Add module */}
                            <button
                              className="w-full flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors"
                              style={{
                                background: 'var(--bg-elevated)',
                                color: 'var(--accent)',
                                borderTop: '1px solid var(--border)',
                              }}
                              onMouseEnter={e => (e.currentTarget.style.background = 'var(--accent-dim)')}
                              onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                            >
                              <Plus size={12} />
                              Add Module
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            ))}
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
                      ? '3px solid #ef4444'
                      : a.status === 'approved'
                        ? '3px solid #10b981'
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
                          style={{ color: 'var(--accent)' }}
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
                      style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }}
                    >
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" style={{ color: '#f59e0b' }} />
                      <div>
                        <div className="text-[10px] font-black uppercase tracking-[0.15em] mb-1" style={{ color: '#f59e0b' }}>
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
                      style={{ background: 'rgba(245,158,11,0.1)', color: '#f59e0b' }}
                    >
                      <Circle size={8} />
                      Pending Resubmission
                    </div>
                  )}

                  {/* Approved state */}
                  {a.status === 'approved' && (
                    <div
                      className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide px-3 py-1.5 rounded-full mb-4"
                      style={{ background: 'rgba(16,185,129,0.1)', color: '#10b981' }}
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
                          style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981' }}
                          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(16,185,129,0.25)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'rgba(16,185,129,0.15)')}
                        >
                          <CheckCircle size={13} />
                          Approve
                        </button>
                        <button
                          onClick={() => showFeedbackFor(a.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all"
                          style={{ background: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}
                          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(245,158,11,0.22)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'rgba(245,158,11,0.12)')}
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
                                onFocus={e => (e.currentTarget.style.borderColor = 'rgba(245,158,11,0.4)')}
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
                                    background: 'rgba(245,158,11,0.15)',
                                    color: '#f59e0b',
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
                      onFocus={e => (e.currentTarget.style.borderColor = 'rgba(99,102,241,0.5)')}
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
                      onFocus={e => (e.currentTarget.style.borderColor = 'rgba(99,102,241,0.5)')}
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
                      color: '#fff',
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
