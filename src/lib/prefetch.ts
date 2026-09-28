/**
 * Warm up the pages someone is likely to open next, while they're reading
 * the first one — so a tap opens a page at once instead of showing a spinner
 * while its code downloads. Runs when the browser is idle, a few seconds
 * after start-up, and not at all on Data Saver or a 2G connection.
 */
export function prefetchWhenIdle(loaders: Array<() => Promise<unknown>>, delayMs = 2500): () => void {
  if (typeof window === 'undefined') return () => {};
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? '')) return () => {};
  let cancelled = false;
  const idle = (cb: () => void) =>
    'requestIdleCallback' in window
      ? (window as Window & { requestIdleCallback: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback(cb, { timeout: 4000 })
      : setTimeout(cb, 200);
  const timer = window.setTimeout(() => {
    const next = (i: number) => {
      if (cancelled || i >= loaders.length) return;
      idle(() => { void loaders[i]().catch(() => {}).finally(() => next(i + 1)); });
    };
    next(0);
  }, delayMs);
  return () => { cancelled = true; clearTimeout(timer); };
}
