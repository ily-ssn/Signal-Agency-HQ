/**
 * Analytics stays off until the owner decides otherwise.
 *
 * The Privacy and Cookie Policies say Signal runs no analytics and sets no
 * analytics cookies. With VITE_POSTHOG_KEY set in production, PostHog ran
 * anyway — a cookie and localStorage identifier, and events tied to the
 * account id, role and stage. These tests run WITH a key set, which is the
 * production condition that caused it.
 */

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

const ph = vi.hoisted(() => ({ init: vi.fn(), identify: vi.fn(), capture: vi.fn(), reset: vi.fn() }));
vi.mock('posthog-js', () => ({ default: ph }));
vi.mock('@sentry/react', () => ({ init: vi.fn(), captureException: vi.fn(), browserTracingIntegration: vi.fn() }));

// Node has no DOM: a minimal localStorage and cookie jar.
const store = new Map<string, string>();
const cookies = new Map<string, string>();
beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  };
  // Object.keys(localStorage) must list the stored keys, as in a browser.
  g.localStorage = new Proxy(g.localStorage as object, {
    ownKeys: () => [...store.keys()],
    getOwnPropertyDescriptor: (_t, k) =>
      store.has(String(k)) ? { enumerable: true, configurable: true, value: store.get(String(k)) } : undefined,
  });
  g.location = { hostname: 'app.withsignal.agency' };
  g.document = {
    get cookie() { return [...cookies].map(([k, v]) => `${k}=${v}`).join('; '); },
    set cookie(line: string) {
      const [pair, ...attrs] = line.split(';');
      const [k, v] = pair.split('=');
      if (attrs.some(a => a.trim().toLowerCase().startsWith('expires=thu, 01 jan 1970'))) cookies.delete(k.trim());
      else cookies.set(k.trim(), v);
    },
  };
});

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test_fixture');
  Object.values(ph).forEach(f => f.mockClear());
  store.clear();
  cookies.clear();
});

describe('analytics with a key configured', () => {
  it('does not start PostHog', async () => {
    const o = await import('./observability');
    o.initAnalytics();
    expect(o.analyticsEnabled).toBe(false);
    expect(ph.init).not.toHaveBeenCalled();
  });

  it('sends no identity, events or page views', async () => {
    const o = await import('./observability');
    o.identifyUser('00000000-0000-4000-a000-00000000000a', { role: 'creator', signal_stage: 'active' });
    o.track('content_submitted', { campaign_id: 'c1' });
    o.trackPageView('/dashboard');
    o.resetAnalytics();
    expect(ph.identify).not.toHaveBeenCalled();
    expect(ph.capture).not.toHaveBeenCalled();
    expect(ph.reset).not.toHaveBeenCalled();
  });

  it('clears what an earlier release stored, and nothing else', async () => {
    store.set('ph_phc_test_fixture_posthog', '{"distinct_id":"x"}');
    store.set('__ph_opt_in_out_phc', '1');
    store.set('signal-auth-token', 'keep');
    cookies.set('ph_phc_test_fixture_posthog', 'x');
    cookies.set('other', 'keep');
    const o = await import('./observability');
    o.initAnalytics();
    expect([...store.keys()]).toEqual(['signal-auth-token']);
    expect([...cookies.keys()]).toEqual(['other']);
  });
});
