import { Easing, interpolate } from "remotion";

// Everything in the film is authored in SECONDS and converted once, so the
// frame rate can change (30 for drafts, 60 for the master) without retiming.

export const EASE = {
  // Entrances: fast start, long settle. The reference's signature curve.
  out: Easing.bezier(0.16, 1, 0.3, 1),
  // Exits: accelerate away.
  in: Easing.bezier(0.5, 0, 0.75, 0),
  // Camera and travel: symmetric, unhurried.
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  // Snaps (a word rolling, a piece locking in): crisp but not springy.
  snap: Easing.bezier(0.33, 1, 0.68, 1),
  // A whisper of overshoot, used only where something locks into place.
  lock: Easing.bezier(0.34, 1.3, 0.64, 1),
  linear: (x: number) => x,
} as const;

/** Progress 0→1 of a window [t0, t1] in seconds, eased and clamped. */
export const k = (t: number, t0: number, t1: number, ease: (x: number) => number = EASE.out) =>
  interpolate(t, [t0, t1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * A value keyed at several times, eased separately between each pair —
 * how a camera move is described: hold, move, hold, move.
 */
export const keys = (t: number, kf: ReadonlyArray<readonly [number, number]>, ease: (x: number) => number = EASE.inOut) => {
  if (t <= kf[0][0]) return kf[0][1];
  for (let i = 1; i < kf.length; i++) {
    const [t1, v1] = kf[i];
    if (t <= t1) {
      const [t0, v0] = kf[i - 1];
      return mix(v0, v1, ease((t - t0) / Math.max(1e-6, t1 - t0)));
    }
  }
  return kf[kf.length - 1][1];
};

/** Blur that follows speed, so fast moves smear the way a camera would. */
export const speedBlur = (pos: (t: number) => number, t: number, fps: number, gain = 0.06, max = 14) =>
  Math.min(max, Math.abs(pos(t) - pos(t - 1 / fps)) * gain * (fps / 30));
