/**
 * Signal — the maths behind <CountUp>, kept pure so it can be tested.
 */

export const COUNT_UP_MS = 600;

/** Ease-out cubic: quick, then settles. Clamped to 0..1. */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 3);
}

/**
 * The value to show `elapsed` ms into a count from `from` to `to`.
 * Rounded to `decimals` so money and counts never flicker through
 * fractions; lands exactly on `to` once the time is up.
 */
export function countUpFrame(from: number, to: number, elapsed: number, ms = COUNT_UP_MS, decimals = 0): number {
  if (!Number.isFinite(to)) return to;
  if (ms <= 0 || elapsed >= ms) return to;
  const v = from + (to - from) * easeOutCubic(elapsed / ms);
  const p = Math.pow(10, decimals);
  return Math.round(v * p) / p;
}

/** Format one frame with the call site's own formatter (plain string if none). */
export function formatFrame(value: number, format?: (n: number) => string): string {
  return format ? format(value) : String(value);
}
