/**
 * Analytics runs only with consent.
 *
 * PostHog once ran whenever VITE_POSTHOG_KEY was set — a cookie and
 * localStorage identifier, and events tied to the account — while the
 * policies said Signal ran no analytics. Now it starts only after Accept on
 * the consent banner, and a withdrawal stops it and removes what it stored.
 * Every test runs WITH a key set, which is the production condition.
 */

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

const ph = vi.hoisted(() => ({
  init: vi.fn(), identify: vi.fn(), capture: vi.fn(), reset: vi.fn(),
  opt_in_capturing: vi.fn(), opt_out_capturing: vi.fn(), set_config: vi.fn(),
}));
vi.mock('posthog-js', () => ({ default: ph }));
vi.mock('@sentry/react', () => ({ init: vi.fn(), captureException: vi.fn(), browserTracingIntegration: vi.fn() }));

// Node has no DOM: a minimal localStorage, cookie jar and window.
const store = new Map<string, string>();
const cookies = new Map<string, string>();
beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  const ls = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  };
  // Object.keys(localStorage) must list the stored keys, as in a browser.
  g.localStorage = new Proxy(ls, {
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

// PostHog is fetched on demand (after consent), so let that import settle.
const settle = () => new Promise(r => setTimeout(r, 0));

async function load() {
  const o = await import('./observability');
  const c = await import('./consent');
  return { o, c };
}

describe('before any choice', () => {
  it('does not start PostHog, and sends nothing', async () => {
    const { o } = await load();
    o.initAnalytics();
    o.identifyUser('00000000-0000-4000-a000-00000000000a', { role: 'creator' });
    o.track('content_submitted', { campaign_id: 'c1' });
    o.trackPageView('/dashboard');
    expect(ph.init).not.toHaveBeenCalled();
    expect(ph.identify).not.toHaveBeenCalled();
    expect(ph.capture).not.toHaveBeenCalled();
    expect(o.analyticsActive()).toBe(false);
  });

  it('clears what a release without consent stored, and nothing else', async () => {
    store.set('ph_phc_test_fixture_posthog', '{"distinct_id":"x"}');
    store.set('signal-auth-token', 'keep');
    cookies.set('ph_phc_test_fixture_posthog', 'x');
    cookies.set('other', 'keep');
    const { o } = await load();
    o.initAnalytics();
    expect([...store.keys()]).toEqual(['signal-auth-token']);
    expect([...cookies.keys()]).toEqual(['other']);
  });

  it('treats a choice made under an older banner version as no choice', async () => {
    store.set('signal_consent', JSON.stringify({ analytics: true, v: 0, at: '2026-01-01' }));
    const { o } = await load();
    o.initAnalytics();
    expect(ph.init).not.toHaveBeenCalled();
  });
});

describe('declined', () => {
  it('never starts PostHog', async () => {
    const { o, c } = await load();
    o.initAnalytics();
    c.saveConsent(false);
    await settle();
    o.track('content_submitted');
    expect(ph.init).not.toHaveBeenCalled();
    expect(ph.capture).not.toHaveBeenCalled();
  });
});

describe('accepted', () => {
  it('starts on a returning visit with stored consent, and sends events', async () => {
    store.set('signal_consent', JSON.stringify({ analytics: true, v: 1, at: '2026-09-25' }));
    const { o } = await load();
    o.initAnalytics();
    await settle();
    o.track('content_submitted', { campaign_id: 'c1' });
    expect(ph.init).toHaveBeenCalledTimes(1);
    expect(ph.capture).toHaveBeenCalledWith('content_submitted', { campaign_id: 'c1' });
  });

  it('identifies a visitor who signed in BEFORE accepting, at the moment they accept', async () => {
    const { o, c } = await load();
    o.initAnalytics();
    o.identifyUser('00000000-0000-4000-a000-00000000000a', { role: 'creator' });
    expect(ph.identify).not.toHaveBeenCalled();
    c.saveConsent(true);
    await settle();
    expect(ph.init).toHaveBeenCalledTimes(1);
    expect(ph.identify).toHaveBeenCalledWith('00000000-0000-4000-a000-00000000000a', { role: 'creator' });
  });

  it('keeps autocapture and session recording off', async () => {
    const { o, c } = await load();
    o.initAnalytics();
    c.saveConsent(true);
    await settle();
    const opts = ph.init.mock.calls[0][1];
    expect(opts.autocapture).toBe(false);
    expect(opts.disable_session_recording).toBe(true);
  });
});

describe('withdrawn', () => {
  it('a yes withdrawn while PostHog is still loading never starts it', async () => {
    const { o, c } = await load();
    o.initAnalytics();
    c.saveConsent(true);
    c.saveConsent(false);
    await settle();
    expect(ph.init).not.toHaveBeenCalled();
  });

  it('stops sending, forgets the identity and removes what was stored', async () => {
    store.set('signal_consent', JSON.stringify({ analytics: true, v: 1, at: '2026-09-25' }));
    const { o, c } = await load();
    o.initAnalytics();
    await settle();
    store.set('ph_phc_test_fixture_posthog', '{"distinct_id":"x"}');
    cookies.set('ph_phc_test_fixture_posthog', 'x');
    c.saveConsent(false);
    expect(ph.opt_out_capturing).toHaveBeenCalled();
    expect(ph.reset).toHaveBeenCalled();
    expect(ph.set_config).toHaveBeenCalledWith({ disable_persistence: true });
    expect(store.has('ph_phc_test_fixture_posthog')).toBe(false);
    expect(cookies.has('ph_phc_test_fixture_posthog')).toBe(false);
    ph.capture.mockClear();
    o.track('content_submitted');
    expect(ph.capture).not.toHaveBeenCalled();
  });
});
