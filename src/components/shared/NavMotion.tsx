/**
 * Two small pieces of navigation life, both driven by state, never looping.
 *
 * PopIcon — when a nav item becomes the current page its icon gives one
 * spring "pop", so the eye lands where the sliding pill is going.
 * RingBell — the bell swings once when the unread count goes UP (a new
 * notification arrived), and not when it goes down or on first paint.
 *
 * Both do nothing under reduced motion.
 */
import React, { useEffect, useRef } from 'react';
import { motion, useAnimationControls, useReducedMotion } from 'motion/react';

export function PopIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const controls = useAnimationControls();
  const was = useRef(active);
  useEffect(() => {
    if (active && !was.current && !reduce) {
      void controls.start({ scale: [0.72, 1.14, 1], rotate: [0, -6, 0], transition: { duration: 0.42, times: [0, 0.55, 1], ease: 'easeOut' } });
    }
    was.current = active;
  }, [active, reduce, controls]);
  return <motion.span animate={controls} style={{ display: 'inline-flex', position: 'relative', zIndex: 1 }}>{children}</motion.span>;
}

export function RingBell({ count, children }: { count: number; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const controls = useAnimationControls();
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (last.current != null && count > last.current && !reduce) {
      void controls.start({ rotate: [0, 16, -13, 9, -5, 2, 0], transition: { duration: 0.7, ease: 'easeOut' } });
    }
    last.current = count;
  }, [count, reduce, controls]);
  // Swings from the top, like a bell on its loop.
  return <motion.span animate={controls} style={{ display: 'inline-flex', transformOrigin: '50% 8%' }}>{children}</motion.span>;
}
