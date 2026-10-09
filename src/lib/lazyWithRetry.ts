/**
 * Signal — a lazy import that survives a deployment.
 *
 * THE CRASH THIS FIXES, which happened twelve times before anybody looked:
 *
 *   Failed to fetch dynamically imported module:
 *   https://withsignal.agency/assets/InvoiceStudio-C199OLAZ.js
 *
 * Vite gives every chunk a content hash. When Signal is redeployed the
 * hashes change and the old files stop being served — but a browser tab that
 * was already open is still running the OLD index.html, which names the old
 * chunks. The moment somebody in that tab opens a page they had not visited
 * yet, the import 404s and React.lazy throws. The error boundary catches it,
 * the creator or manager sees a crash screen, and a bug is filed.
 *
 * It is not a code fault. It is the normal consequence of shipping, and it
 * will happen to somebody every single deploy for as long as it is
 * unhandled. Nothing in the app was handling it.
 *
 * WHAT THIS DOES. One retry, because a chunk request can also fail for a
 * dropped connection or a flaky tunnel, and a retry costs nothing. If it
 * fails again with the signature of a missing chunk, the page reloads once
 * — which fetches the new index.html and the chunks that actually exist.
 *
 * THE RELOAD IS GUARDED so it cannot loop. If the reload does not fix it,
 * the second failure is allowed to reach the error boundary and be filed,
 * because at that point it is a genuine fault and hiding it would be worse.
 */

const RELOAD_KEY = 'signal_chunk_reload_at';

/**
 * Is this the error a redeployed chunk produces?
 *
 * Matched on the message rather than the type: browsers disagree about the
 * class (TypeError in Chrome, a plain Error elsewhere) but all of them say
 * something close to this.
 */
export function isStaleChunkError(e: unknown): boolean {
  const msg = String((e as Error)?.message ?? e ?? '');
  return /Failed to fetch dynamically imported module/i.test(msg)
    || /error loading dynamically imported module/i.test(msg)
    || /Importing a module script failed/i.test(msg)
    || /'text\/html' is not a valid JavaScript MIME type/i.test(msg);
}

/**
 * Reload once, at most, and only if we have not just done so.
 *
 * The timestamp rather than a boolean: a tab left open for a week should be
 * allowed to recover from a LATER deploy too, and a plain flag would refuse
 * for ever after the first one.
 */
export function reloadOnceForNewBuild(): boolean {
  // Guarded rather than assumed: this runs during a module load, which is
  // also where a server-side render or a worker would run it, and neither
  // has a window.
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    // Ten seconds is long enough that a reload loop cannot form, and short
    // enough that a second deploy an hour later still heals itself.
    if (Date.now() - last < 10_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    void reloadFresh();
    return true;
  } catch {
    // Private mode can refuse sessionStorage. Without somewhere to record
    // the attempt there is no way to stop a loop, so do not start one.
    return false;
  }
}

/**
 * `React.lazy(() => import('./Thing'))` with the deployment case handled.
 *
 * Deliberately NOT a React component or a hook — it wraps the loader, so
 * every existing `React.lazy` call site becomes `lazyRetry` and nothing
 * else changes.
 */
export function lazyRetry<T>(load: () => Promise<T>): () => Promise<T> {
  return async () => {
    try {
      return await load();
    } catch (first) {
      // A dropped request looks the same as a missing file at this point,
      // and retrying is cheap. If the chunk is genuinely gone this fails
      // again immediately.
      try {
        return await load();
      } catch (second) {
        if (isStaleChunkError(second) && reloadOnceForNewBuild()) {
          // The page is going away. Hand back a promise that never settles
          // so React does not render an error state during the unload.
          return await new Promise<T>(() => undefined);
        }
        throw second;
      }
    }
  };
}

/**
 * Reload with the service worker's caches emptied first.
 *
 * A plain reload can be answered from those caches, so a stale or broken
 * copy of a file survives it. Clearing them makes the reload fetch what the
 * server has now. The worker itself stays registered (push needs it).
 */
export async function reloadFresh(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch { /* nothing to clear, or not allowed — reload anyway */ }
  window.location.reload();
}
