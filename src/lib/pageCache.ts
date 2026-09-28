/**
 * Signal — instant pages (stale-while-revalidate)
 *
 * A page someone revisits paints its last result immediately and refreshes
 * underneath, so moving between tabs feels instant instead of flashing a
 * skeleton each time. The skeleton is only for a genuinely first visit.
 *
 * Scoping: every entry is keyed by the signed-in user's id, so one account
 * can never be shown another's copy on a shared device, and clearPageCache()
 * (called on sign-out) drops the lot. Memory first; sessionStorage as a
 * second tier so a reload in the same tab is instant too. sessionStorage
 * dies with the tab, and anything over ~200KB is kept in memory only.
 *
 * Non-authoritative: this only holds what the page itself already fetched
 * with the user's session, and the fresh result always replaces it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = 'signal_swr:';
const MAX_BYTES = 200_000;
const mem = new Map<string, unknown>();

function fullKey(userId: string, key: string): string {
  return `${PREFIX}${userId}:${key}`;
}

/** The last stored result for this user and key, or undefined. */
export function peekCache<T>(userId: string | null | undefined, key: string): T | undefined {
  if (!userId) return undefined;
  const k = fullKey(userId, key);
  if (mem.has(k)) return mem.get(k) as T;
  try {
    const raw = window.sessionStorage.getItem(k);
    if (raw == null) return undefined;
    const v = JSON.parse(raw) as T;
    mem.set(k, v);
    return v;
  } catch {
    return undefined;
  }
}

/** Remember a fresh result for this user and key. */
export function putCache<T>(userId: string | null | undefined, key: string, value: T): void {
  if (!userId) return;
  const k = fullKey(userId, key);
  mem.set(k, value);
  try {
    const raw = JSON.stringify(value);
    if (raw.length > MAX_BYTES) { window.sessionStorage.removeItem(k); return; }
    window.sessionStorage.setItem(k, raw);
  } catch { /* quota, private mode, or not serialisable: memory only */ }
}

/** Forget every cached page, for every user. Called on sign-out. */
export function clearPageCache(): void {
  mem.clear();
  try {
    const ss = window.sessionStorage;
    for (let i = ss.length - 1; i >= 0; i--) {
      const k = ss.key(i);
      if (k && k.startsWith(PREFIX)) ss.removeItem(k);
    }
  } catch { /* noop */ }
}

/**
 * The stale-while-revalidate step, without React: hands over the cached copy
 * straight away (stale: true) if there is one, then the loader's fresh
 * result (stale: false), which also replaces the cache. Resolves to the
 * fresh value; a failed loader rejects and leaves the cache untouched.
 */
export async function revalidate<T>(
  userId: string | null | undefined,
  key: string,
  loader: () => Promise<T>,
  onValue: (value: T, stale: boolean) => void,
): Promise<T> {
  const cached = peekCache<T>(userId, key);
  if (cached !== undefined) onValue(cached, true);
  const fresh = await loader();
  putCache(userId, key, fresh);
  onValue(fresh, false);
  return fresh;
}

/**
 * Stale-while-revalidate for one page's data.
 *
 * Returns the cached copy at once (loading false) when there is one, and
 * always runs `loader` in the background; its result replaces the data and
 * the cache. `loading` is true only when there is nothing to show yet.
 * `reload()` re-runs the loader without bringing the skeleton back.
 */
export function useCachedData<T>(
  userId: string | null | undefined,
  key: string,
  loader: () => Promise<T>,
  deps: readonly unknown[] = [],
): { data: T | undefined; loading: boolean; error: unknown; reload: () => Promise<void>; setData: (v: T) => void } {
  const [data, setDataState] = useState<T | undefined>(() => peekCache<T>(userId, key));
  const [loading, setLoading] = useState<boolean>(() => peekCache<T>(userId, key) === undefined);
  const [error, setError] = useState<unknown>(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const seq = useRef(0);

  const run = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const v = await loaderRef.current();
      if (mine !== seq.current) return;
      putCache(userId, key, v);
      setDataState(v);
      setError(null);
    } catch (e) {
      if (mine === seq.current) setError(e);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, key, ...deps]);

  useEffect(() => {
    // A different user or key: show that one's copy (or the skeleton) first.
    const cached = peekCache<T>(userId, key);
    setDataState(cached);
    setLoading(cached === undefined);
    void run();
    return () => { seq.current++; };
  }, [run, userId, key]);

  const setData = useCallback((v: T) => { putCache(userId, key, v); setDataState(v); }, [userId, key]);

  return { data, loading, error, reload: run, setData };
}
