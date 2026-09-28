import { describe, it, expect, beforeEach } from 'vitest';
import { peekCache, putCache, clearPageCache, revalidate } from './pageCache';

// A minimal sessionStorage: this suite runs in node with no DOM.
const store = new Map<string, string>();
const sessionStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
  clear: () => store.clear(),
} as unknown as Storage;
(globalThis as unknown as { window: { sessionStorage: Storage } }).window = { sessionStorage };

describe('pageCache', () => {
  beforeEach(() => { clearPageCache(); store.clear(); });

  it('keeps each signed-in user\'s copy to themselves', () => {
    putCache('user-a', 'home', { earned: 120 });
    expect(peekCache('user-a', 'home')).toEqual({ earned: 120 });
    expect(peekCache('user-b', 'home')).toBeUndefined();
    expect(peekCache(null, 'home')).toBeUndefined();
    putCache(undefined, 'home', { earned: 999 });
    expect(peekCache('user-b', 'home')).toBeUndefined();
  });

  it('shows the stale copy first, then the fresh one, and remembers the fresh one', async () => {
    putCache('u1', 'deals', [1, 2]);
    const seen: Array<[number[], boolean]> = [];
    const fresh = await revalidate('u1', 'deals', async () => [1, 2, 3], (v, stale) => seen.push([v, stale]));
    expect(seen).toEqual([[[1, 2], true], [[1, 2, 3], false]]);
    expect(fresh).toEqual([1, 2, 3]);
    expect(peekCache('u1', 'deals')).toEqual([1, 2, 3]);
  });

  it('with nothing cached, only the fresh value is handed over', async () => {
    const seen: boolean[] = [];
    await revalidate('u1', 'new', async () => 'x', (_v, stale) => seen.push(stale));
    expect(seen).toEqual([false]);
  });

  it('a failed refresh leaves the last good copy in place', async () => {
    putCache('u1', 'k', 'good');
    await expect(revalidate('u1', 'k', async () => { throw new Error('offline'); }, () => {})).rejects.toThrow('offline');
    expect(peekCache('u1', 'k')).toBe('good');
  });

  it('survives a reload through sessionStorage', () => {
    putCache('u1', 'k', { a: 1 });
    clearMemoryOnly();
    expect(peekCache('u1', 'k')).toEqual({ a: 1 });
  });

  it('keeps anything over ~200KB out of sessionStorage (memory only)', () => {
    putCache('u1', 'big', 'x'.repeat(250_000));
    expect([...store.keys()].some(k => k.endsWith(':big'))).toBe(false);
    expect(peekCache<string>('u1', 'big')?.length).toBe(250_000);
  });

  it('sign-out clears every copy, memory and storage, and leaves other keys alone', () => {
    store.set('unrelated', 'keep');
    putCache('u1', 'a', 1);
    putCache('u2', 'b', 2);
    clearPageCache();
    expect(peekCache('u1', 'a')).toBeUndefined();
    expect(peekCache('u2', 'b')).toBeUndefined();
    expect(store.get('unrelated')).toBe('keep');
    expect(store.size).toBe(1);
  });
});

/** Simulate a reload: memory gone, sessionStorage kept. */
function clearMemoryOnly() {
  const saved = new Map(store);
  clearPageCache();
  for (const [k, v] of saved) store.set(k, v);
}
