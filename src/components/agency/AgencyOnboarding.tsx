import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2, UserPlus, Briefcase, Star, FileText,
  Presentation, Users, Palette, Check, Lock, CheckCircle,
} from 'lucide-react';
import type { Profile } from '../../types';
import BottomSheet from '../shared/BottomSheet';

interface Props {
  user: Profile;
}

// ── Step definition ───────────────────────────────────────────
type StepStatus = 'complete' | 'current' | 'locked';

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  detailHeading: string;
  detailBody: string;
}

const STEPS: OnboardingStep[] = [
  {
    id: 'agency-profile',
    title: 'Agency profile',
    description: 'Set agency name, logo, and contact info',
    icon: Building2,
    detailHeading: 'Set up your agency profile',
    detailBody: 'Add your agency name, upload a logo, and fill in key contact details. This information appears on proposals, contracts, and client-facing materials generated through Signal.',
  },
  {
    id: 'invite-creator',
    title: 'Invite first creator',
    description: 'Add a creator to your roster',
    icon: UserPlus,
    detailHeading: 'Invite your first creator',
    detailBody: 'Send an invite link to a creator you represent. They will create their own profile, connect their social accounts, and appear on your roster dashboard. You can manage their deals and track their performance from day one.',
  },
  {
    id: 'create-deal',
    title: 'Create first deal',
    description: 'Add a brand deal to the pipeline',
    icon: Briefcase,
    detailHeading: 'Create your first deal',
    detailBody: 'Add a brand deal to your pipeline. Include the brand name, deal value, commission split, deliverables, and assign it to a creator. The deal will move through your pipeline stages from Prospecting to Closed.',
  },
  {
    id: 'add-brand',
    title: 'Add brand',
    description: 'Add your first brand to Brand Vault',
    icon: Star,
    detailHeading: 'Add a brand to Brand Vault',
    detailBody: 'Brand Vault stores all the brands you work with or are prospecting. Add contact details, typical budgets, niche tags, and notes. When pitching creators to brands, Signal will surface your best-fit creators automatically.',
  },
  {
    id: 'contract-template',
    title: 'Set up contract template',
    description: 'Configure your standard contract',
    icon: FileText,
    detailHeading: 'Configure your contract template',
    detailBody: 'Upload or configure a standard creator-brand contract template. Set your default payment terms, usage rights clauses, and revision limits. All deals generated through Signal can pull from this template automatically.',
  },
  {
    id: 'pitch-deck',
    title: 'Build first pitch deck',
    description: 'Use the Pitch Builder',
    icon: Presentation,
    detailHeading: 'Build your first pitch deck',
    detailBody: 'Open the Pitch Builder to create a professional creator pitch for a brand. Pull in creator stats, engagement rates, and past campaign results. Export as a polished PDF ready to send to brand partners.',
  },
  {
    id: 'invite-team',
    title: 'Invite team member',
    description: 'Add an admin or ops coordinator',
    icon: Users,
    detailHeading: 'Invite a team member',
    detailBody: 'Add an admin or ops coordinator to your Signal workspace. Team members can manage creator communications, update deal stages, and review training submissions — keeping your agency running without everything going through you.',
  },
  {
    id: 'white-label',
    title: 'Configure white-label',
    description: 'Set your agency branding',
    icon: Palette,
    detailHeading: 'Configure your agency branding',
    detailBody: 'Upload your agency logo, set your primary brand colour, and configure the creator-facing experience. Creators on your roster will see your branding throughout the platform, reinforcing your agency identity at every touchpoint.',
  },
];

// Initial state: steps 0,1,2 complete; step 3 current; rest locked
const INITIAL_COMPLETE_COUNT = 3;

function getStepStatus(index: number, completeCount: number): StepStatus {
  if (index < completeCount) return 'complete';
  if (index === completeCount) return 'current';
  return 'locked';
}

// ── Progress bar ──────────────────────────────────────────────
function ProgressBar({ count, total }: { count: number; total: number }) {
  const pct = (count / total) * 100;
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <span className="syne text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
          {count} of {total} complete
        </span>
        <span
          className="syne num text-sm font-black"
          style={{ color: 'var(--accent)' }}
        >
          {Math.round(pct)}% complete
        </span>
      </div>
      <div
        className="rounded-full overflow-hidden"
        style={{ height: 8, background: 'rgba(255,255,255,0.06)' }}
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

// ── Step row ──────────────────────────────────────────────────
interface StepRowProps {
  step: OnboardingStep;
  status: StepStatus;
  index: number;
  onStart: (step: OnboardingStep) => void;
  // React 19: key is part of props type
  key?: React.Key;
}

function StepRow({ step, status, index, onStart }: StepRowProps) {
  const Icon = step.icon;
  const isComplete = status === 'complete';
  const isCurrent = status === 'current';
  const isLocked = status === 'locked';

  const iconBg = isComplete
    ? 'rgba(16,185,129,0.15)'
    : isCurrent
    ? 'var(--accent-dim)'
    : 'rgba(71,85,105,0.12)';

  const iconColor = isComplete
    ? 'var(--success)'
    : isCurrent
    ? 'var(--accent)'
    : 'var(--text-faint)';

  const iconBorder = isComplete
    ? '1px solid rgba(16,185,129,0.25)'
    : isCurrent
    ? '1px solid rgba(99,102,241,0.25)'
    : '1px solid var(--border)';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.04 + index * 0.06 }}
      className={`flex items-center gap-3 p-4 rounded-xl card-border${isCurrent ? ' pressable' : ''}`}
      style={{ opacity: isLocked ? 0.5 : 1, cursor: isCurrent ? 'pointer' : 'default' }}
      onClick={() => isCurrent && onStart(step)}
    >
      {/* Icon container */}
      <div
        className="flex items-center justify-center rounded-xl shrink-0"
        style={{ width: 48, height: 48, background: iconBg, border: iconBorder }}
      >
        {isComplete ? (
          <Check size={20} strokeWidth={2.5} style={{ color: iconColor }} />
        ) : (
          <Icon size={20} strokeWidth={1.8} style={{ color: iconColor }} />
        )}
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p
          className="text-sm font-bold mb-0.5"
          style={{
            color: isComplete ? 'var(--text-faint)' : isCurrent ? 'var(--text-primary)' : 'var(--text-secondary)',
            textDecoration: isComplete ? 'line-through' : 'none',
          }}
        >
          {step.title}
        </p>
        <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
          {step.description}
        </p>
      </div>

      {/* Right action */}
      {isComplete && (
        <span
          className="pill text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0"
          style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--success)' }}
        >
          Done
        </span>
      )}
      {isCurrent && (
        <button
          onClick={e => { e.stopPropagation(); onStart(step); }}
          className="text-xs font-bold px-3 py-1.5 rounded-lg shrink-0 transition-opacity hover:opacity-80"
          style={{ background: 'var(--accent)', color: '#fff' }}
        >
          Start
        </button>
      )}
      {isLocked && (
        <Lock size={14} strokeWidth={2} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
      )}
    </motion.div>
  );
}

// ── Celebration card ──────────────────────────────────────────
function CelebrationCard() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl p-8 text-center"
      style={{
        background: 'linear-gradient(135deg, rgba(16,185,129,0.12) 0%, rgba(99,102,241,0.12) 100%)',
        border: '1px solid rgba(16,185,129,0.25)',
      }}
    >
      <motion.div
        initial={{ scale: 0.5, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-5"
        style={{
          background: 'rgba(16,185,129,0.15)',
          border: '1px solid rgba(16,185,129,0.3)',
        }}
      >
        <CheckCircle size={32} strokeWidth={1.8} style={{ color: 'var(--success)' }} />
      </motion.div>

      <h3 className="syne text-2xl font-black mb-2" style={{ color: 'var(--text-primary)' }}>
        Agency fully configured
      </h3>
      <p className="text-sm leading-relaxed max-w-xs mx-auto" style={{ color: 'var(--text-secondary)' }}>
        Every setup step is complete. Your agency is ready to manage creators, run campaigns, and scale.
      </p>

      <div
        className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
        style={{
          background: 'rgba(16,185,129,0.12)',
          border: '1px solid rgba(16,185,129,0.25)',
          color: 'var(--success)',
        }}
      >
        <CheckCircle size={14} strokeWidth={2} />
        All 8 steps complete
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function AgencyOnboarding({ user: _user }: Props) {
  const [completeCount, setCompleteCount] = useState(INITIAL_COMPLETE_COUNT);
  const [activeStep, setActiveStep] = useState<OnboardingStep | null>(null);

  const totalSteps = STEPS.length;
  const allComplete = completeCount >= totalSteps;

  const handleStart = useCallback((step: OnboardingStep) => {
    setActiveStep(step);
  }, []);

  const handleMarkComplete = useCallback(() => {
    setCompleteCount(prev => Math.min(prev + 1, totalSteps));
    setActiveStep(null);
  }, [totalSteps]);

  return (
    <div className="page-pad">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="mb-5"
      >
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          Agency Setup
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Get your agency fully configured
        </p>
      </motion.div>

      {/* Progress + steps card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
        className="card-border p-5"
      >
        <ProgressBar count={completeCount} total={totalSteps} />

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
                  status={getStepStatus(i, completeCount)}
                  index={i}
                  onStart={handleStart}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <div className="mobile-nav-pad" />

      {/* Step detail BottomSheet */}
      <BottomSheet
        open={!!activeStep}
        onClose={() => setActiveStep(null)}
        title={activeStep?.title ?? ''}
        snapPoints="auto"
      >
        {activeStep && (
          <div className="px-5 py-4 space-y-4">
            {/* Step icon header */}
            <div className="flex items-center gap-3">
              <div
                className="flex items-center justify-center rounded-xl"
                style={{
                  width: 48,
                  height: 48,
                  background: 'var(--accent-dim)',
                  border: '1px solid rgba(99,102,241,0.25)',
                }}
              >
                <activeStep.icon size={22} strokeWidth={1.8} style={{ color: 'var(--accent)' }} />
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {activeStep.detailHeading}
                </p>
                <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
                  Step {STEPS.findIndex(s => s.id === activeStep.id) + 1} of {totalSteps}
                </p>
              </div>
            </div>

            {/* Body text */}
            <p
              className="text-sm leading-relaxed"
              style={{
                color: 'var(--text-secondary)',
                background: 'var(--bg-elevated)',
                borderRadius: 12,
                padding: '14px 16px',
                border: '1px solid var(--border)',
              }}
            >
              {activeStep.detailBody}
            </p>

            {/* Mark complete button */}
            <button
              onClick={handleMarkComplete}
              className="w-full rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-90"
              style={{ height: 52, background: 'var(--success)', color: '#fff' }}
            >
              <Check size={16} strokeWidth={2.5} />
              Mark as Complete
            </button>

            <div className="h-2" />
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
