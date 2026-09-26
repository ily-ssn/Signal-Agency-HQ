/**
 * An AbortSignal that fires after `ms`.
 *
 * `AbortSignal.timeout` is missing on older Safari (before 16) and some
 * in-app browsers, where calling it threw "AbortSignal.timeout is not a
 * function" — which reached the bug reports from a creator's phone.
 */
export function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && typeof (AbortSignal as { timeout?: unknown }).timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}
