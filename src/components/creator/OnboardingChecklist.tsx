import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle, Circle, Award, User, Instagram,
  Music2, BookOpen, DollarSign, Star, ArrowRight,
} from 'lucide-react';
import type { Profile } from '../../types';

interface Props {
  user: Profile;
  onNavigate?: (page: string) => void;
}

// ── Step definition ───────────────────────────────────────────
interface Step {
  id: string;
  title: string;
  description: string;
  page: string;
  icon: React.ElementType;
  isComplete: (u: Profile) => boolean;
}

const STEPS: Step[] = [
  {
    id: 'profile',
    title: 'Complete your profile',
    description: 'Add your bio and location so brands know who you are and where you create from.',
    page: 'settings',
    icon: User,
    isComplete: u => !!(u.bio && u.bio.trim().length > 0 && u.location && u.location.trim().length > 0),
  },
  {
    id: 'instagram',
    title: 'Connect your Instagram',
    description: 'Link your Instagram handle to showcase your reach and engagement stats.',
    page: 'settings',
    icon: Instagram,
    isComplete: u => !!(u.instagram_handle && u.instagram_handle.trim().length > 0),
  },
  {
    id: 'tiktok',
    title: 'Connect your TikTok',
    description: 'Link your TikTok account so your follower count appears on your media kit.',
    page: 'settings',
    icon: Music2,
    isComplete: u => !!(u.tiktok_handle && u.tiktok_handle.trim().length > 0),
  },
  {
    id: 'course',
    title: 'Enrol in your first course',
    description: 'Pick a training program and start building your brand-deal skills.',
    page: 'training',
    icon: BookOpen,
    isComplete: () => false,
  },
  {
    id: 'rates',
    title: 'Review your rate card',
    description: 'Set your posting rates so your media kit is ready to send to brands.',
    page: 'media-kit',
    icon: DollarSign,
    isComplete: () => false,
  },
  {
    id: 'opportunity',
    title: 'Express interest in an opportunity',
    description: 'Browse open brand campaigns and raise your hand for one that fits.',
    page: 'opportunities',
    icon: Star,
    isComplete: () => false,
  },
];

// ── Sub-components ────────────────────────────────────────────

interface ProgressBarProps {
  pct: number;
  count: number;
  total: number;
}
function ProgressBar({ pct, count, total }: ProgressBarProps) {
  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Getting started
        </span>
        <span className="text-xs font-semibold num" style={{ color: 'var(--text-faint)' }}>
          {count} of {total} complete
        </span>
      </div>
      <div
        className="h-1.5 rounded-full overflow-hidden"
        style={{ background: 'rgba(255,255,255,0.06)' }}
      >
        <motion.div
          className="h-full rounded-full"
          style={{ background: 'linear-gradient(90deg, #6366f1, #a78bfa)' }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: [0.4, 0, 0.2, 1] }}
        />
      </div>
    </div>
  );
}

interface StepRowProps {
  step: Step;
  done: boolean;
  index: number;
  onNavigate?: (page: string) => void;
  // React 19: key is part of props type
  key?: React.Key;
}
function StepRow({ step, done, index, onNavigate }: StepRowProps) {
  const Icon = step.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: 0.05 + index * 0.07 }}
      className="flex items-start gap-4 p-4 rounded-xl"
      style={{
        background: done ? 'transparent' : 'var(--bg-elevated)',
        border: `1px solid ${done ? 'var(--border)' : 'transparent'}`,
        borderLeft: done ? undefined : '2px solid var(--accent)',
        opacity: done ? 0.65 : 1,
        position: 'relative',
      }}
    >
      {/* Status icon */}
      <div className="shrink-0 mt-0.5">
        {done ? (
          <CheckCircle
            size={20}
            strokeWidth={2}
            style={{ color: 'var(--success)' }}
          />
        ) : (
          <Circle
            size={20}
            strokeWidth={1.8}
            style={{ color: 'var(--text-faint)' }}
          />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <Icon
            size={13}
            strokeWidth={1.8}
            style={{ color: done ? 'var(--text-faint)' : 'var(--accent)', flexShrink: 0 }}
          />
          <span
            className="text-sm font-semibold"
            style={{
              color: done ? 'var(--text-faint)' : 'var(--text-primary)',
              textDecoration: done ? 'line-through' : 'none',
            }}
          >
            {step.title}
          </span>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-faint)' }}>
          {step.description}
        </p>
      </div>

      {/* Go button */}
      {!done && onNavigate && (
        <button
          onClick={() => onNavigate(step.page)}
          className="shrink-0 flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg transition-opacity hover:opacity-80 mt-0.5"
          style={{
            background: 'var(--accent-dim)',
            color: 'var(--accent)',
            border: '1px solid rgba(99,102,241,0.2)',
          }}
        >
          Go
          <ArrowRight size={11} strokeWidth={2.5} />
        </button>
      )}
    </motion.div>
  );
}

// ── Celebration card ──────────────────────────────────────────
function CelebrationCard() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl p-6 text-center"
      style={{
        background: 'linear-gradient(135deg, rgba(99,102,241,0.15) 0%, rgba(16,185,129,0.12) 100%)',
        border: '1px solid rgba(99,102,241,0.25)',
      }}
    >
      <motion.div
        initial={{ scale: 0.5, rotate: -15 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ duration: 0.5, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-4"
        style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.25)' }}
      >
        <Award size={28} strokeWidth={1.5} style={{ color: 'var(--warning)' }} />
      </motion.div>

      <h3
        className="syne text-xl font-black mb-2"
        style={{ color: 'var(--text-primary)' }}
      >
        You&apos;re all set!
      </h3>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        You&apos;ve completed every onboarding step. Your profile is live, your platforms
        are connected, and you&apos;re ready to land your first brand deal with Signal Agency.
      </p>
      <div
        className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
        style={{
          background: 'rgba(16,185,129,0.15)',
          border: '1px solid rgba(16,185,129,0.25)',
          color: 'var(--success)',
        }}
      >
        <CheckCircle size={14} strokeWidth={2} />
        Onboarding complete
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function OnboardingChecklist({ user, onNavigate }: Props) {
  const stepStatuses = useMemo(
    () => STEPS.map(step => step.isComplete(user)),
    [user]
  );

  const completedCount = stepStatuses.filter(Boolean).length;
  const totalCount = STEPS.length;
  const allComplete = completedCount === totalCount;
  const pct = (completedCount / totalCount) * 100;

  return (
    <div className="px-4 py-5 max-w-2xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="mb-6"
      >
        <h1
          className="syne text-2xl font-black"
          style={{ color: 'var(--text-primary)' }}
        >
          Get Started
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Complete these steps to unlock your first brand opportunity
        </p>
      </motion.div>

      {/* Main card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
        className="card-border p-5"
      >
        {/* Progress bar */}
        <ProgressBar pct={pct} count={completedCount} total={totalCount} />

        {/* Celebration or step list */}
        <AnimatePresence mode="wait">
          {allComplete ? (
            <CelebrationCard key="celebration" />
          ) : (
            <motion.div
              key="steps"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2"
            >
              {STEPS.map((step, i) => (
                <StepRow
                  key={step.id}
                  step={step}
                  done={stepStatuses[i]}
                  index={i}
                  onNavigate={onNavigate}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <div className="h-4" />
    </div>
  );
}
