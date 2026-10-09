import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { lazyRetry, isStaleChunkError } from './lazyWithRetry';

/** The exact error a redeployed chunk produces. */
const staleChunk = () => new TypeError(
  'Failed to fetch dynamically imported module: https://withsignal.agency/assets/InvoiceStudio-C199OLAZ.js',
);

describe('recognising a chunk that no longer exists', () => {
  it('knows the deployment error when it sees it', () => {
    expect(isStaleChunkError(staleChunk())).toBe(true);
    // Firefox and Safari word it differently; all of them have to count.
    expect(isStaleChunkError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isStaleChunkError(new Error('Importing a module script failed.'))).toBe(true);
    // An index.html served where a .js was expected — what a host returns
    // for a missing asset when it falls back to the SPA shell.
    expect(isStaleChunkError(new Error(
      "Expected a JavaScript module script but the server responded with a MIME type of 'text/html' is not a valid JavaScript MIME type",
    ))).toBe(true);
  });

  it('does not mistake an ordinary fault for one', () => {
    // A real bug inside a page must still reach the error boundary and be
    // filed. Reloading the tab on it would hide it for ever.
    expect(isStaleChunkError(new TypeError('x is not a function'))).toBe(false);
    expect(isStaleChunkError(new Error('Network request failed'))).toBe(false);
    expect(isStaleChunkError(undefined)).toBe(false);
  });
});

describe('loading a chunk through a deployment', () => {
  let reload: ReturnType<typeof vi.fn>;

  // The smallest browser this module needs, rather than pulling in a whole
  // DOM implementation to test eight lines of it.
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    reload = vi.fn();
    (globalThis as Record<string, unknown>).sessionStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
      removeItem: (k: string) => { delete store[k]; },
      clear: () => { store = {}; },
    };
    (globalThis as Record<string, unknown>).window = { location: { reload } };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as Record<string, unknown>).sessionStorage;
    delete (globalThis as Record<string, unknown>).window;
  });

  it('does not touch the ordinary case', async () => {
    const load = vi.fn().mockResolvedValue({ default: 'Page' });
    expect(await lazyRetry(load)()).toEqual({ default: 'Page' });
    expect(load).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it('retries once, because a dropped request looks identical at first', async () => {
    const load = vi.fn()
      .mockRejectedValueOnce(new Error('network hiccup'))
      .mockResolvedValueOnce({ default: 'Page' });
    expect(await lazyRetry(load)()).toEqual({ default: 'Page' });
    expect(load).toHaveBeenCalledTimes(2);
    // A chunk that comes back on the retry needs no reload at all.
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads when the chunk is genuinely gone', async () => {
    const load = vi.fn().mockRejectedValue(staleChunk());
    // The promise never settles on purpose: the page is unloading, and
    // resolving would render an error state during the navigation.
    const pending = lazyRetry(load)();
    await new Promise(r => setTimeout(r, 10));

    expect(load).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
    await expect(Promise.race([pending, Promise.resolve('still pending')]))
      .resolves.toBe('still pending');
  });

  it('never loops, however many times it is asked', async () => {
    const load = vi.fn().mockRejectedValue(staleChunk());
    // Fire-and-forget on purpose — this test is about how many times reload
    // fires, not about the settled value of either call. The second call
    // rejects for real once the 10s reload guard has already tripped (see
    // reloadOnceForNewBuild), so it needs a catch or Vitest reports it as an
    // unhandled rejection even though the test's own assertion passes.
    void lazyRetry(load)().catch(() => {});
    await new Promise(r => setTimeout(r, 10));
    void lazyRetry(load)().catch(() => {});
    await new Promise(r => setTimeout(r, 10));

    // A reload that reloads into the same failure is a browser nobody can
    // escape from. Once, then the error is allowed through.
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('lets a second failure after the reload reach the error boundary', async () => {
    const load = vi.fn().mockRejectedValue(staleChunk());
    void lazyRetry(load)();
    await new Promise(r => setTimeout(r, 10));

    // Already reloaded; this one must throw so it is caught and filed.
    await expect(lazyRetry(load)()).rejects.toThrow(/Failed to fetch dynamically/);
  });

  it('lets a real fault through untouched', async () => {
    const load = vi.fn().mockRejectedValue(new TypeError('Cannot read properties of undefined'));
    await expect(lazyRetry(load)()).rejects.toThrow(/Cannot read properties/);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not start a loop it cannot stop', async () => {
    // Private browsing refuses sessionStorage. With nowhere to record the
    // attempt there is no way to know a reload already happened.
    (globalThis as Record<string, unknown>).sessionStorage = {
      getItem: () => null,
      setItem: () => { throw new Error('denied'); },
    };
    const load = vi.fn().mockRejectedValue(staleChunk());
    await expect(lazyRetry(load)()).rejects.toThrow();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('reloadFresh', () => {
  it('empties every service-worker cache before reloading', async () => {
    const { reloadFresh } = await import('./lazyWithRetry');
    const order: string[] = [];
    const g = globalThis as Record<string, unknown>;
    const prevCaches = g.caches, prevWindow = g.window;
    g.caches = { keys: async () => ['signal-v7', 'old'], delete: async (k: string) => { order.push(`delete ${k}`); return true; } };
    g.window = { location: { reload: () => order.push('reload') } };
    try {
      await reloadFresh();
      expect(order).toEqual(['delete signal-v7', 'delete old', 'reload']);
    } finally {
      g.caches = prevCaches; g.window = prevWindow;
    }
  });
});
