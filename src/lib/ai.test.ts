import { describe, it, expect, beforeEach, vi } from 'vitest';

/**
 * The AI client's whole contract is "NEVER THROWS".
 *
 * Every caller is an assist on a form that already works without it — the
 * brief form, the match rationale, the feedback consolidator. If this module
 * throws, it does not degrade a nice-to-have; it takes down the page the
 * person was actually trying to use. That is the failure worth a test.
 *
 * So each case below is a way the network or the server can misbehave, and
 * the assertion is always the same shape: a resolved object with ok:false and
 * something a human can read.
 */

const getSession = vi.fn();
vi.mock('./supabaseClient', () => ({
  supabase: { auth: { getSession: () => getSession() } },
}));

const { aiTask } = await import('./ai');

const SIGNED_IN = { data: { session: { access_token: 'tok' } } };

function mockFetch(impl: () => unknown) {
  (globalThis as unknown as { fetch: unknown }).fetch = vi.fn(impl);
}

beforeEach(() => {
  getSession.mockReset();
  getSession.mockResolvedValue(SIGNED_IN);
});

describe('aiTask', () => {
  it('returns the payload on success', async () => {
    mockFetch(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ ok: true, data: { summary: 'ok' }, provider: 'openrouter' }),
    }));
    const res = await aiTask<{ summary: string }>('consolidate_feedback', { feedback: ['a', 'b'] });
    expect(res.ok).toBe(true);
    expect(res.data?.summary).toBe('ok');
    expect(res.provider).toBe('openrouter');
  });

  it('refuses without a session rather than calling the endpoint', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    const spy = vi.fn();
    mockFetch(spy);
    const res = await aiTask('consolidate_feedback', {});
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/sign in/i);
    expect(spy).not.toHaveBeenCalled();
  });

  it('names rate limiting specifically, so the advice is "wait" not "retry"', async () => {
    mockFetch(() => Promise.resolve({ ok: false, status: 429 }));
    const res = await aiTask('consolidate_feedback', {});
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/minute/i);
  });

  it('does not throw when the server errors', async () => {
    mockFetch(() => Promise.resolve({ ok: false, status: 500 }));
    const res = await aiTask('brief_from_notes', { notes: 'x' });
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
  });

  it('does not throw when the network is down', async () => {
    mockFetch(() => Promise.reject(new Error('ECONNREFUSED')));
    const res = await aiTask('match_rationale', { campaignTitle: 'x' });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/could not reach/i);
  });

  it('does not throw when the body is not JSON', async () => {
    mockFetch(() => Promise.resolve({
      ok: true,
      json: () => Promise.reject(new SyntaxError('Unexpected token <')),
    }));
    const res = await aiTask('consolidate_feedback', {});
    expect(res.ok).toBe(false);
  });

  it('does not throw when getting the session itself fails', async () => {
    getSession.mockRejectedValue(new Error('auth offline'));
    mockFetch(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) }));
    const res = await aiTask('consolidate_feedback', {});
    expect(res.ok).toBe(false);
  });
});
