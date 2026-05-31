import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Zap, BarChart2, BookOpen, MessageCircle,
  Users, Layers, Target, TrendingUp, ArrowRight, Sparkles,
} from 'lucide-react';
import type { Profile } from '../types';

interface Props {
  user: Profile;
  onDismiss: () => void;
}

const AGENCY_FEATURES = [
  {
    icon: Zap,
    color: '#6366f1',
    bg: 'rgba(99,102,241,0.12)',
    title: 'AI Command Centre',
    desc: 'Live pipeline intelligence, bottleneck alerts, and AI-generated daily priorities.',
  },
  {
    icon: Users,
    color: '#10b981',
    bg: 'rgba(16,185,129,0.12)',
    title: 'Creator Roster',
    desc: 'Full health scores, deal history, and one-tap AI pitch generation for every creator.',
  },
  {
    icon: Layers,
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.12)',
    title: 'Deal Pipeline',
    desc: 'Kanban board with stage tracking, deadline alerts, and contract generation.',
  },
  {
    icon: Target,
    color: '#38bdf8',
    bg: 'rgba(56,189,248,0.12)',
    title: 'Smart Match',
    desc: 'AI matches creators to brand opportunities with fit scoring and instant pitches.',
  },
];

const CREATOR_FEATURES = [
  {
    icon: TrendingUp,
    color: '#6366f1',
    bg: 'rgba(99,102,241,0.12)',
    title: 'Deals & Earnings',
    desc: 'Track every deal in real-time — from pitch to payment — with AI earnings forecasts.',
  },
  {
    icon: BarChart2,
    color: '#10b981',
    bg: 'rgba(16,185,129,0.12)',
    title: 'Growth Analytics',
    desc: 'Platform breakdowns, engagement trends, and AI diagnosis for growth stagnation.',
  },
  {
    icon: BookOpen,
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.12)',
    title: 'Training Academy',
    desc: 'Curated modules to level up your content, negotiation, and brand partnership skills.',
  },
  {
    icon: MessageCircle,
    color: '#38bdf8',
    bg: 'rgba(56,189,248,0.12)',
    title: 'Direct Comms',
    desc: 'Message your manager directly. AI-suggested replies keep conversations professional.',
  },
];

function getRoleLabel(role: Profile['role']): string {
  switch (role) {
    case 'owner': return 'Agency Owner';
    case 'admin': return 'Agency Admin';
    case 'ops':   return 'Operations';
    default:      return 'Creator';
  }
}

export default function WelcomeScreen({ user, onDismiss }: Props) {
  const [step, setStep] = useState(0);
  const isCreator = user.role === 'creator';
  const features = isCreator ? CREATOR_FEATURES : AGENCY_FEATURES;
  const firstName = user.full_name.split(' ')[0];

  const STEPS = [
    {
      key: 'hero',
      content: (
        <div className="flex flex-col items-center text-center px-6">
          {/* Logo */}
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, type: 'spring', stiffness: 200 }}
            className="w-20 h-20 rounded-3xl flex items-center justify-center mb-6"
            style={{ background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)' }}
          >
            <Sparkles size={36} color="#fff" strokeWidth={1.8} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.45 }}
          >
            <div className="text-[11px] font-black uppercase tracking-[0.25em] mb-3" style={{ color: 'var(--accent)' }}>
              Signal Agency HQ
            </div>
            <h1 className="syne text-3xl font-black leading-tight mb-3" style={{ color: 'var(--text-primary)' }}>
              Welcome, {firstName}.
            </h1>
            <p className="text-sm leading-relaxed max-w-xs mx-auto" style={{ color: 'var(--text-secondary)' }}>
              {isCreator
                ? 'Your manager has everything set up. Your deals, earnings, and growth — all in one place.'
                : 'Your full-stack talent agency platform is ready. AI-powered, built for speed.'}
            </p>
            <div className="mt-3 text-[10px] font-bold px-3 py-1.5 rounded-full inline-block" style={{ background: 'var(--accent-dim)', color: 'var(--accent)', border: '1px solid rgba(99,102,241,0.25)' }}>
              {getRoleLabel(user.role)}
            </div>
          </motion.div>
        </div>
      ),
    },
    {
      key: 'features',
      content: (
        <div className="px-5 w-full">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="text-center mb-5"
          >
            <h2 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
              What's inside
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
              Everything you need, in your pocket
            </p>
          </motion.div>
          <div className="grid grid-cols-2 gap-3">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07, duration: 0.35 }}
                className="rounded-2xl p-4"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-3"
                  style={{ background: f.bg }}
                >
                  <f.icon size={16} color={f.color} strokeWidth={2} />
                </div>
                <div className="text-xs font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  {f.title}
                </div>
                <div className="text-[10px] leading-snug" style={{ color: 'var(--text-faint)' }}>
                  {f.desc}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ),
    },
  ];

  return (
    <div
      className="fixed inset-0 flex flex-col"
      style={{ background: 'var(--bg-base)', zIndex: 100 }}
    >
      {/* Background glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(99,102,241,0.18) 0%, transparent 60%)',
        }}
      />

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center relative">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.28 }}
            className="w-full max-w-sm flex flex-col items-center"
          >
            {STEPS[step].content}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom controls */}
      <div className="px-6 pb-10 pt-4 flex flex-col items-center gap-4" style={{ background: 'transparent' }}>
        {/* Step dots */}
        <div className="flex items-center gap-2">
          {STEPS.map((_, i) => (
            <button
              key={i}
              onClick={() => setStep(i)}
              className="rounded-full transition-all"
              style={{
                width: i === step ? 20 : 6,
                height: 6,
                background: i === step ? 'var(--accent)' : 'rgba(255,255,255,0.15)',
              }}
            />
          ))}
        </div>

        {/* CTA button */}
        {step < STEPS.length - 1 ? (
          <button
            onClick={() => setStep(s => s + 1)}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-sm font-bold"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            Next
            <ArrowRight size={15} strokeWidth={2.5} />
          </button>
        ) : (
          <button
            onClick={onDismiss}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-sm font-bold"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            Let's Go
            <ArrowRight size={15} strokeWidth={2.5} />
          </button>
        )}

        {step === 0 && (
          <button
            onClick={onDismiss}
            className="text-xs"
            style={{ color: 'var(--text-faint)' }}
          >
            Skip
          </button>
        )}
      </div>
    </div>
  );
}
