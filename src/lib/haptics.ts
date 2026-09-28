/**
 * A tap you can feel, where the device can give one.
 *
 * navigator.vibrate exists on Android Chrome; iOS Safari and desktops have no
 * such API, so this is a silent no-op there. Anyone who asked the system for
 * reduced motion gets no vibration either — the same preference that turns
 * animation down is the one people use to turn buzzing down.
 *
 * Use sparingly: a commit (send, accept, save), a celebration, the moment a
 * pull-to-refresh engages. Never on scroll or hover.
 */
export type HapticKind = 'light' | 'success' | 'warning';

export const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  light: 8,
  success: [10, 40, 18],
  warning: [24, 60, 24],
};

function reducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function haptic(kind: HapticKind = 'light'): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (reducedMotion()) return;
    // Chrome refuses (and logs an error) before the first tap on the page —
    // e.g. a celebration fired on arrival. Skip quietly instead.
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return;
    navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    /* Some browsers throw when vibrate is called without a user gesture. */
  }
}
