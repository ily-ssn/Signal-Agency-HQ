/**
 * Signal — the faults a React boundary never sees.
 *
 * An error boundary catches exceptions thrown while RENDERING. It does not
 * catch an error inside a click handler, a failed fetch three seconds later,
 * or a promise nobody awaited — and those are most of them. Without this,
 * "Signal is told automatically" was only true for the minority of faults
 * that happen to land during a render.
 *
 * WHAT IT DOES NOT DO: it does not put anything on screen. A background
 * failure that the app recovered from should not throw up a dialogue; the
 * report goes to Signal quietly and the person carries on. The crash screen
 * is for the case where the screen is already gone.
 *
 * Deliberately noisy in one direction only: everything is deduplicated and
 * capped, because a render loop can fire the same rejection sixty times a
 * second and a reporter that forwards all of them is an outage of its own.
 */

import { reportBug } from './db';
import { captureError } from './observability';

const seen = new Set<string>();
let filed = 0;
const MAX_PER_SESSION = 8;

/** Things that are noise rather than faults, and drown out the real ones. */
function isIgnorable(message: string): boolean {
  return (
    // Fired by Safari/Chrome when a fetch is cancelled by navigating away.
    /AbortError|The operation was aborted|cancell?ed/i.test(message) ||
    // A browser extension throwing inside its own injected script.
    /extension:\/\/|chrome-extension|moz-extension/i.test(message) ||
    // Supabase Auth's own recovery: when a sign-in lock is held too long
    // (another tab, a slow token refresh), auth-js takes it back with
    // { steal: true } and the old holder's pending call rejects with this.
    // The session carries on; nothing was lost (auth-js lib/locks.js).
    /Lock broken by another request with the 'steal' option/i.test(message) ||
    // ResizeObserver's benign "loop limit exceeded", which every app gets and
    // which means nothing to anybody.
    /ResizeObserver loop/i.test(message) ||
    // The network being the network. Worth a metric, not a bug report.
    /Failed to fetch|NetworkError|Load failed/i.test(message)
  );
}

/**
 * The decision: is this worth reporting, and have we already reported it?
 *
 * Exported because it is the part with the risk — deduplication, the session
 * cap and the ignore list — and because testing it through real `window`
 * events would mean adding a DOM to the test runner to check logic that has
 * nothing to do with the DOM.
 */
export function fileFault(message: string, stack?: string | null, extra?: Record<string, unknown>) {
  file('error', message, stack, extra);
}

function file(kind: 'error', message: string, stack?: string | null, extra?: Record<string, unknown>) {
  if (!message || isIgnorable(message)) return;
  const key = `${message}::${(stack ?? '').slice(0, 120)}`;
  if (seen.has(key)) return;
  if (filed >= MAX_PER_SESSION) return;
  seen.add(key);
  filed++;

  captureError(new Error(message), { where: 'crashWatch' });
  void reportBug({ kind, message, stack: stack ?? null, context: { ...extra, source: 'window' } });
}

/** Call once, as early as possible. Returns a function that undoes it. */
export function watchForCrashes(): () => void {
  if (typeof window === 'undefined') return () => {};

  const onError = (e: ErrorEvent) => {
    file('error', e.message || String(e.error ?? 'Unknown error'), e.error?.stack, {
      file: e.filename, line: e.lineno, column: e.colno,
    });
  };

  const onRejection = (e: PromiseRejectionEvent) => {
    const r = e.reason;
    const message = r instanceof Error ? r.message : typeof r === 'string' ? r : 'Unhandled promise rejection';
    file('error', message, r instanceof Error ? r.stack : null, { unhandledRejection: true });
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}

/** Exposed for the test, which needs to run more than one scenario. */
export function __resetCrashWatch(): void {
  seen.clear();
  filed = 0;
}
