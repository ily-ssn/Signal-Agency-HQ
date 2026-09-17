import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, Zap, Briefcase, BookOpen, ImageIcon,
  TrendingUp, X, ChevronRight, ChevronLeft,
} from 'lucide-react';

const STEPS = [
  {
    nav: 'home',
    icon: LayoutDashboard,
    color: 'var(--accent-text)',
    title: 'Your Home Base',
    desc: "All your stats, active deals, and AI tips live here. This is mission control — check it every day.",
    emoji: '🏠',
  },
  {
    nav: 'opportunities',
    icon: Zap,
    color: 'var(--warning)',
    title: 'Opportunities',
    desc: "Brand campaigns drop here. Filter by niche, check rates, and apply — your manager reviews everything with you.",
    emoji: '⚡',
  },
  {
    nav: 'deals',
    icon: Briefcase,
    color: 'var(--success)',
    title: 'Your Deals',
    desc: "Every active deal tracked from pitch to payment. See briefs, deadlines, and your earnings — all in one view.",
    emoji: '🤝',
  },
  {
    nav: 'academy',
    icon: BookOpen,
    color: '#38bdf8',
    title: 'Academy + Creator Lounge',
    desc: "Train with Signal's programs and get inspired in the Creator Lounge — real videos from creators you love.",
    emoji: '🎓',
  },
  {
    nav: 'media-kit',
    icon: ImageIcon,
    color: 'var(--accent-text)',
    title: 'Your Media Kit',
    desc: "A beautiful shareable page with your stats, rates, and portfolio. Send the link to brands in seconds.",
    emoji: '✨',
  },
  {
    nav: 'growth',
    icon: TrendingUp,
    color: 'var(--accent-text)',
    title: 'Growth Analytics',
    desc: "Watch your follower charts grow over time. Once connected to your platforms, you'll see real trends here.",
    emoji: '📈',
  },
];

interface SpotlightTourProps {
  userId: string;
  onDone: () => void;
}

export default function SpotlightTour({ userId, onDone }: SpotlightTourProps) {
  const [step, setStep] = useState(0);
  const [spotRect, setSpotRect] = useState<DOMRect | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const current = STEPS[step];
  const isLast  = step === STEPS.length - 1;

  // Find the nav element for the current step and measure it
  useEffect(() => {
    const el = document.querySelector(`[data-tour="${current.nav}"]`);
    if (el) {
      const rect = el.getBoundingClientRect();
      setSpotRect(rect);
      // Scroll into view on mobile
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    } else {
      setSpotRect(null);
    }
  }, [step, current.nav]);

  function finish() {
    localStorage.setItem(`signal_tour_done_${userId}`, '1');
    onDone();
  }

  const Icon = current.icon;

  // Tooltip position — above the spotlight on mobile bottom bar, right of spotlight on sidebar
  const tooltipPos = (() => {
    if (!spotRect) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
    const isMobileBar = spotRect.top > window.innerHeight * 0.7;
    if (isMobileBar) {
      // Bottom nav — show tooltip in center of screen
      return {
        top: '45%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }
    // Sidebar — show tooltip to the right
    const right = spotRect.right + 20;
    const centerY = spotRect.top + spotRect.height / 2;
    return {
      position: 'fixed' as const,
      top: Math.max(16, Math.min(centerY - 120, window.innerHeight - 280)),
      left: Math.min(right, window.innerWidth - 340),
    };
  })();

  return (
    <AnimatePresence>
      <motion.div
        key="tour-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{
          position: 'fixed', inset: 0, zIndex: 8000,
          pointerEvents: 'all',
        }}
      >
        {/* Dark backdrop with spotlight hole */}
        <svg
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <mask id="spotlight-mask">
              <rect width="100%" height="100%" fill="white" />
              {spotRect && (
                <rect
                  x={spotRect.left - 8}
                  y={spotRect.top - 8}
                  width={spotRect.width + 16}
                  height={spotRect.height + 16}
                  rx="16"
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="rgba(0,0,0,0.78)"
            mask="url(#spotlight-mask)"
          />
        </svg>

        {/* Glowing border around spotlight */}
        {spotRect && (
          <motion.div
            key={`spot-${step}`}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.28 }}
            style={{
              position: 'fixed',
              left: spotRect.left - 10,
              top: spotRect.top - 10,
              width: spotRect.width + 20,
              height: spotRect.height + 20,
              borderRadius: 18,
              border: `2px solid ${current.color}`,
              boxShadow: `0 0 0 4px ${current.color}30, 0 0 30px ${current.color}50`,
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Pulsing dot at top-right of spotlight */}
        {spotRect && (
          <motion.div
            animate={{ scale: [1, 1.4, 1], opacity: [0.9, 0.4, 0.9] }}
            transition={{ duration: 1.6, repeat: Infinity }}
            style={{
              position: 'fixed',
              left: spotRect.right - 6,
              top: spotRect.top - 6,
              width: 14, height: 14, borderRadius: '50%',
              background: current.color,
              boxShadow: `0 0 12px ${current.color}`,
              pointerEvents: 'none',
              zIndex: 8001,
            }}
          />
        )}

        {/* Tooltip card */}
        <motion.div
          ref={tooltipRef}
          key={`tooltip-${step}`}
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            ...tooltipPos,
            width: 300,
            maxWidth: 'calc(100vw - 32px)',
            background: 'rgba(12,12,20,0.97)',
            border: `1px solid ${current.color}40`,
            borderRadius: 24,
            padding: 24,
            boxShadow: `0 24px 64px rgba(0,0,0,0.6), 0 0 0 1px ${current.color}20`,
            backdropFilter: 'blur(24px)',
            zIndex: 8010,
          }}
        >
          {/* Close button */}
          <button
            onClick={finish}
            style={{
              position: 'absolute', top: 14, right: 14,
              background: 'rgba(255,255,255,0.06)', border: 'none',
              borderRadius: 8, cursor: 'pointer', color: 'rgba(255,255,255,0.4)',
              width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <X size={14} />
          </button>

          {/* Step indicator */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
            {STEPS.map((_, i) => (
              <motion.div
                key={i}
                animate={{ width: i === step ? 20 : 6, background: i === step ? current.color : 'rgba(255,255,255,0.15)' }}
                transition={{ duration: 0.3 }}
                style={{ height: 6, borderRadius: 3 }}
              />
            ))}
          </div>

          {/* Icon + emoji */}
          <div style={{
            width: 52, height: 52, borderRadius: 16,
            background: `${current.color}20`,
            border: `1.5px solid ${current.color}40`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: 14, fontSize: 24,
          }}>
            {current.emoji}
          </div>

          {/* Title */}
          <div className="syne" style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginBottom: 8, lineHeight: 1.2 }}>
            {current.title}
          </div>

          {/* Description */}
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', lineHeight: 1.6, margin: 0, marginBottom: 20 }}>
            {current.desc}
          </p>

          {/* Navigation buttons */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {step > 0 && (
              <button
                onClick={() => setStep(s => s - 1)}
                style={{
                  height: 40, width: 40, borderRadius: 12, flexShrink: 0,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  cursor: 'pointer', color: 'rgba(255,255,255,0.6)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                <ChevronLeft size={18} />
              </button>
            )}
            <button
              onClick={isLast ? finish : () => setStep(s => s + 1)}
              style={{
                flex: 1, height: 40, borderRadius: 12,
                background: current.color,
                border: 'none', cursor: 'pointer',
                color: '#fff', fontSize: 14, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                boxShadow: `0 4px 20px ${current.color}50`,
              }}
            >
              {isLast ? 'Get started 🚀' : (
                <>Next <ChevronRight size={16} /></>
              )}
            </button>
          </div>

          {/* Skip link */}
          {!isLast && (
            <button
              onClick={finish}
              style={{
                display: 'block', margin: '12px auto 0', background: 'none', border: 'none',
                cursor: 'pointer', color: 'rgba(255,255,255,0.25)',
                fontSize: 12, fontWeight: 500,
              }}
            >
              Skip tour
            </button>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
