/**
 * The reporter runs when something has already gone wrong.
 *
 * So the things worth testing are the ways it could make that worse: filing
 * the same fault sixty times during a render loop, forwarding noise that
 * drowns out real faults, or throwing on its own account and turning one
 * problem into two.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const filed: { kind?: string; message: string }[] = [];

vi.mock('./db', () => ({
  reportBug: (input: { kind?: string; message: string }) => {
    filed.push(input);
    return Promise.resolve('report-id');
  },
}));
vi.mock('./observability', () => ({ captureError: () => {} }));

const { fileFault, watchForCrashes, __resetCrashWatch } = await import('./crashWatch');

beforeEach(() => {
  filed.length = 0;
  __resetCrashWatch();
});

/**
 * Straight at the decision, rather than through a window event.
 *
 * The wiring is three lines of addEventListener; the logic is the dedupe,
 * the cap and the ignore list, and that is what these check. Adding a whole
 * DOM to the test runner to exercise `addEventListener` would test the
 * browser rather than this file.
 */
function throwAt(message: string, stack = 'at somewhere') {
  fileFault(message, stack);
}

describe('watching for crashes', () => {
  it('files a fault that no render boundary would have seen', () => {
    throwAt('Cannot read properties of undefined');
    expect(filed).toHaveLength(1);
    expect(filed[0].message).toBe('Cannot read properties of undefined');
    expect(filed[0].kind).toBe('error');
  });

  it('files the same fault ONCE, however often it fires', () => {
    // A render loop throws the same thing every frame. Sixty reports a
    // second is an outage of our own making.
    for (let i = 0; i < 40; i++) throwAt('Same thing every frame');
    expect(filed).toHaveLength(1);
  });

  it('caps a session, even with forty different faults', () => {
    for (let i = 0; i < 40; i++) throwAt(`Distinct fault ${i}`);
    expect(filed.length).toBeLessThanOrEqual(8);
    expect(filed.length).toBeGreaterThan(1);
  });

  it('ignores the noise that drowns out real faults', () => {
    for (const noise of [
      'ResizeObserver loop completed with undelivered notifications',
      'Failed to fetch',
      'AbortError: The operation was aborted',
      'NetworkError when attempting to fetch resource',
      "Lock broken by another request with the 'steal' option.",
    ]) throwAt(noise);
    expect(filed).toHaveLength(0);
  });

  it('ignores a browser extension throwing inside its own script', () => {
    throwAt('Error at chrome-extension://abc/inject.js');
    expect(filed).toHaveLength(0);
  });

  it('files a rejection the same way it files a throw', () => {
    fileFault('Nobody awaited this', 'at promise', { unhandledRejection: true });
    expect(filed).toHaveLength(1);
    expect(filed[0].message).toBe('Nobody awaited this');
  });

  it('is safe to wire up where there is no window at all', () => {
    // Server-side render, a worker, a test: it returns a no-op rather than
    // throwing on `window`, because a reporter that crashes is worse than no
    // reporter.
    expect(() => watchForCrashes()()).not.toThrow();
  });
});
