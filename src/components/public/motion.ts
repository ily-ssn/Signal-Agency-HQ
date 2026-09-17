import type { Variants } from 'motion/react';

/**
 * Shared entrance motion for the public site.
 *
 * One vocabulary across every section so the page reads as a single system:
 * content rises a short distance and fades, never bounces, never overshoots.
 * Distances are small (16–28px) because large travel on a scrolling marketing
 * page reads as jitter rather than intent.
 *
 * Every consumer pairs these with `useReducedMotion()`; see `reduced()` below.
 */

// Editorial, decisive, no overshoot. Matches --ease-out in index.css.
export const EASE = [0.16, 1, 0.3, 1] as const;

export const rise: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.62, ease: EASE },
  },
};

export const riseSmall: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: EASE },
  },
};

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.7, ease: EASE } },
};

/**
 * Parent for staggered groups. `delayChildren` lets a heading land before its
 * list starts, which is what makes the sequence feel authored rather than
 * mechanical.
 */
export function stagger(each = 0.07, delayChildren = 0): Variants {
  return {
    hidden: {},
    show: {
      transition: { staggerChildren: each, delayChildren },
    },
  };
}

/**
 * Collapses any variant to its final state.
 *
 * Returning the resolved `show` values as BOTH states means a reduced-motion
 * visitor gets the finished composition immediately — no travel, no fade-in,
 * and critically no chance of content being stranded at opacity 0 if an
 * in-view trigger never fires.
 */
export const reduced: Variants = {
  hidden: { opacity: 1, y: 0 },
  show: { opacity: 1, y: 0, transition: { duration: 0 } },
};

/** Picks the real variant or the collapsed one. */
export function motionVariants(v: Variants, prefersReduced: boolean | null): Variants {
  return prefersReduced ? reduced : v;
}

/**
 * Standard in-view trigger. `once` so sections settle permanently instead of
 * re-animating on every scroll pass, and a negative bottom margin so the
 * entrance starts slightly before the element reaches the fold.
 */
export const inView = {
  once: true,
  amount: 0.25,
  margin: '0px 0px -80px 0px',
} as const;

/**
 * Headline clip-reveal.
 *
 * The line rises from behind its own baseline rather than fading in — the
 * reveal reads as the type arriving rather than the opacity changing, which
 * is the difference between "expensive" and "animated". Requires the parent
 * to clip (`overflow: hidden`), which `.pub-clip` provides.
 */
export const clipRise: Variants = {
  hidden: { y: '110%' },
  show: {
    y: '0%',
    transition: { duration: 0.78, ease: EASE },
  },
};

/**
 * Reduced-motion counterpart. Returns the settled position for BOTH states,
 * so a line can never be left parked below its clip and invisible.
 */
export const clipReduced: Variants = {
  hidden: { y: '0%' },
  show: { y: '0%', transition: { duration: 0 } },
};

export function clipVariants(prefersReduced: boolean | null): Variants {
  return prefersReduced ? clipReduced : clipRise;
}
