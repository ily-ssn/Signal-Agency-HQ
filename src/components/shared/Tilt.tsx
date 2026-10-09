/**
 * A card that leans toward the pointer — a few degrees, on a spring — with a
 * soft light that follows the pointer across its surface. For the ONE hero
 * card on a page, never for lists: it says "this is the thing", and that
 * stops meaning anything if every card does it.
 *
 * Touch devices and reduced-motion get a plain card: there is no hover to
 * follow, and motion that isn't asked for is noise.
 */
import React from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, useMotionTemplate } from 'motion/react';

const SPRING = { stiffness: 220, damping: 22, mass: 0.6 };

export default function Tilt({ children, max = 2.5, style, disabled }: { children: React.ReactNode; max?: number; style?: React.CSSProperties; disabled?: boolean }) {
  const reduce = useReducedMotion();
  const fine = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const px = useMotionValue(0.5), py = useMotionValue(0.5), lit = useMotionValue(0);
  const rx = useSpring(useTransform(py, [0, 1], [max, -max]), SPRING);
  const ry = useSpring(useTransform(px, [0, 1], [-max, max]), SPRING);
  const glow = useSpring(lit, { stiffness: 160, damping: 26 });
  const gx = useTransform(px, v => `${v * 100}%`), gy = useTransform(py, v => `${v * 100}%`);
  const sheen = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, rgba(255,255,255,0.10), transparent 60%)`;

  if (reduce || !fine || disabled) return <div style={style}>{children}</div>;

  return (
    <div style={{ perspective: 1200, ...style }}>
      <motion.div
        onPointerMove={e => {
          const r = e.currentTarget.getBoundingClientRect();
          px.set((e.clientX - r.left) / r.width); py.set((e.clientY - r.top) / r.height); lit.set(1);
        }}
        onPointerLeave={() => { px.set(0.5); py.set(0.5); lit.set(0); }}
        style={{ rotateX: rx, rotateY: ry, transformStyle: 'preserve-3d', position: 'relative', borderRadius: 'var(--r-card)' }}
      >
        {children}
        <motion.span aria-hidden style={{
          position: 'absolute', inset: 0, borderRadius: 'inherit', pointerEvents: 'none',
          background: sheen, opacity: glow, mixBlendMode: 'soft-light',
        }} />
      </motion.div>
    </div>
  );
}
