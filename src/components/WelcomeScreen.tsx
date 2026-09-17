import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Zap, MessageCircle, Briefcase, Wallet, ImageIcon,
  UserCheck, FileCheck, Mail, ArrowRight, Sparkles,
} from 'lucide-react';
import type { Profile } from '../types';
import { nameToGradient } from '../lib/avatarGradient';

interface Props {
  user: Profile;
  onDismiss: () => void;
}

/**
 * What the product actually does.
 *
 * These lists had drifted into a promise: the creator screen advertised a
 * Training Academy and Growth Analytics, and the staff screen an AI Command
 * Centre, a Creator Roster, a Deal Pipeline and Smart Match — six surfaces,
 * none of which still exist. This is the first screen a new account sees, so
 * it is the worst possible place to describe software that is not there.
 *
 * Every entry below maps to a page in the navigation.
 */
const AGENCY_FEATURES = [
  { icon: UserCheck,     color: 'var(--accent-text)', bg: 'rgba(207,247,35,0.15)', title: 'Applications',     desc: 'Review creators who have applied, and approve or decline them.' },
  { icon: FileCheck,     color: 'var(--success)',     bg: 'rgba(62,207,142,0.15)', title: 'Content Approval', desc: 'Review deliverables against the brief and send revisions back.' },
  { icon: MessageCircle, color: 'var(--warning)',     bg: 'rgba(245,165,36,0.15)', title: 'Messages',         desc: 'Talk to creators directly, without leaving the platform.' },
  { icon: Mail,          color: 'var(--text-secondary)', bg: 'var(--bg-elevated)', title: 'Creator Invite',   desc: 'Compose a Signal invitation and copy it straight into Gmail.' },
];

const CREATOR_FEATURES = [
  { icon: Zap,           color: 'var(--accent-text)', bg: 'rgba(207,247,35,0.15)', title: 'Opportunities', desc: 'Partnerships matched to your profile, with the terms stated up front.' },
  { icon: Briefcase,     color: 'var(--success)',     bg: 'rgba(62,207,142,0.15)', title: 'Campaigns',     desc: 'Every live campaign, its brief, its deadline and what it needs from you.' },
  { icon: Wallet,        color: 'var(--warning)',     bg: 'rgba(245,165,36,0.15)', title: 'Money',         desc: 'What is agreed, what is due, and what has cleared.' },
  { icon: ImageIcon,     color: 'var(--text-secondary)', bg: 'var(--bg-elevated)', title: 'Media Kit',     desc: 'A current, shareable kit generated from your profile.' },
];

function getRoleLabel(role: Profile['role']): string {
  switch (role) {
    case 'owner': return 'Agency Owner';
    case 'admin': return 'Agency Admin';
    case 'ops':   return 'Operations';
    default:      return 'Creator';
  }
}


const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  delay: (i * 0.7) % 5,
  duration: 5 + (i * 0.4) % 6,
  x: (i * 17 + 3) % 100,
  size: 3 + (i % 4) * 2,
  color: ['rgba(207,247,35,0.5)', 'rgba(207,247,35,0.4)', 'rgba(56,189,248,0.3)', 'rgba(62,207,142,0.3)'][i % 4],
}));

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
          {/* Animated logo */}
          <motion.div
            initial={{ scale: 0.5, opacity: 0, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ duration: 0.6, type: 'spring', stiffness: 180 }}
            className="relative mb-7"
          >
            {/* Outer glow ring */}
            <motion.div
              animate={{ scale: [1, 1.15, 1], opacity: [0.4, 0.7, 0.4] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                position: 'absolute',
                inset: -12,
                borderRadius: 36,
                background: 'radial-gradient(circle, rgba(207,247,35,0.35) 0%, transparent 70%)',
                pointerEvents: 'none',
              }}
            />
            <div
              className="w-24 h-24 rounded-3xl flex items-center justify-center relative"
              style={{ background: 'var(--accent)' }}
            >
              <Sparkles size={42} color="#fff" strokeWidth={1.5} />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <div className="text-[11px] font-black uppercase tracking-[0.3em] mb-2" style={{ color: 'var(--accent-text)' }}>
              Signal Agency HQ
            </div>
            <h1
              className="syne text-4xl font-black leading-tight mb-4"
              style={{
                background: 'var(--text-primary)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
            >
              Hey, {firstName}.
            </h1>
            <p className="text-sm leading-relaxed max-w-xs mx-auto" style={{ color: 'var(--text-secondary)' }}>
              {isCreator
                ? 'Your manager has everything set up. Your deals, earnings, and growth — all in one place.'
                : 'Your full-stack talent agency platform is ready. AI-powered and built for the modern agency.'}
            </p>

            {/* Role pill */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5, type: 'spring' }}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold"
              style={{
                background: 'rgba(207,247,35,0.18)',
                border: '1px solid rgba(207,247,35,0.35)',
                color: 'var(--text-secondary)',
              }}
            >
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black text-white"
                style={{ background: nameToGradient(user.full_name) }}
              >
                {user.full_name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
              </span>
              {getRoleLabel(user.role)}
            </motion.div>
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
            <h2
              className="syne text-2xl font-black"
              style={{
                background: 'var(--text-primary)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
            >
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
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: i * 0.08, duration: 0.4, type: 'spring', stiffness: 200 }}
                className="rounded-2xl p-4 relative overflow-hidden"
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  backdropFilter: 'blur(12px)',
                }}
              >
                {/* subtle corner glow */}
                <div style={{
                  position: 'absolute', top: 0, right: 0, width: 48, height: 48,
                  background: `radial-gradient(circle at top right, ${f.bg}, transparent 70%)`,
                  pointerEvents: 'none',
                }} />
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
    <div className="fixed inset-0 flex flex-col overflow-hidden" style={{ background: 'var(--bg-base)', zIndex: 100 }}>

      {/* Aurora background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <motion.div
          animate={{ scale: [1, 1.1, 1], opacity: [0.5, 0.8, 0.5] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          style={{
            position: 'absolute',
            top: '-20%', left: '-10%',
            width: '70%', height: '60%',
            background: 'radial-gradient(ellipse, rgba(207,247,35,0.22) 0%, transparent 70%)',
            borderRadius: '50%',
          }}
        />
        <motion.div
          animate={{ scale: [1, 1.15, 1], opacity: [0.4, 0.65, 0.4] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
          style={{
            position: 'absolute',
            bottom: '-20%', right: '-10%',
            width: '60%', height: '60%',
            // Acid, not sky blue — the wash was left over from the indigo palette.
            background: 'radial-gradient(ellipse, rgba(207,247,35,0.10) 0%, transparent 70%)',
            borderRadius: '50%',
          }}
        />
        {/* Particles */}
        {PARTICLES.map(p => (
          <motion.div
            key={p.id}
            style={{
              position: 'absolute', bottom: -20, left: `${p.x}%`,
              width: p.size, height: p.size, borderRadius: '50%',
              background: p.color, pointerEvents: 'none',
            }}
            animate={{ y: [0, -900], opacity: [0, 0.6, 0.4, 0], scale: [1, 0.8, 0.5] }}
            transition={{ duration: p.duration, delay: p.delay, repeat: Infinity, ease: 'linear' }}
          />
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center relative z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -32 }}
            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
            className="w-full max-w-sm flex flex-col items-center"
          >
            {STEPS[step].content}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom controls */}
      <div className="relative z-10 px-6 pb-10 pt-4 flex flex-col items-center gap-4">
        {/* Step dots */}
        <div className="flex items-center gap-2">
          {STEPS.map((_, i) => (
            <motion.button
              key={i}
              onClick={() => setStep(i)}
              animate={{ width: i === step ? 20 : 6 }}
              transition={{ duration: 0.25 }}
              className="rounded-full"
              style={{
                height: 6,
                background: i === step ? 'var(--accent)' : 'rgba(255,255,255,0.2)',
              }}
            />
          ))}
        </div>

        {/* CTA */}
        <motion.button
          whileTap={{ scale: 0.96 }}
          whileHover={{ scale: 1.02 }}
          onClick={step < STEPS.length - 1 ? () => setStep(s => s + 1) : onDismiss}
          className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-sm font-bold"
          style={{
            background: 'var(--accent)',
            color: 'var(--on-accent)',
            boxShadow: 'none',
          }}
        >
          {step < STEPS.length - 1 ? 'Next' : "Let's Go"}
          <ArrowRight size={15} strokeWidth={2.5} />
        </motion.button>

        {step === 0 && (
          <button onClick={onDismiss} className="text-xs" style={{ color: 'var(--text-faint)' }}>
            Skip intro
          </button>
        )}
      </div>
    </div>
  );
}
