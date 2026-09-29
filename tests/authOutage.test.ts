/**
 * When Supabase Auth is slow or down, the API must say "busy, try again"
 * (503) — never "invalid session" (401), which the app reads as being signed
 * out. That difference is what turned a busy minute into mass sign-outs.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { Server } from 'http';

const state = { authError: null as null | { message: string; status?: number }, user: null as null | { id: string } };

vi.mock('../api/_lib/ai-providers.js', () => ({ complete: vi.fn(), chainStatus: () => [] }));
vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = { create: vi.fn(), stream: vi.fn() }; } }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => { const api: Record<string, unknown> = {}; api.select = () => api; api.eq = () => api; api.maybeSingle = () => Promise.resolve({ data: { role: 'owner', approval_status: 'approved' }, error: null }); return api; },
    auth: { getUser: () => Promise.resolve({ data: { user: state.user }, error: state.authError }) },
  }),
}));

let server: Server; let base = '';
beforeAll(async () => {
  process.env.SUPABASE_URL = 'https://stub.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
  process.env.NODE_ENV = 'test';
  delete process.env.ALLOW_DEMO_AUTH;
  const app = (await import('../api/server.js')).default;
  await new Promise<void>(r => { server = app.listen(0, () => { const a = server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; r(); }); });
});
afterAll(() => new Promise<void>(r => { server?.close(() => r()); }));

const call = () => fetch(`${base}/api/ai/staff`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' }, body: JSON.stringify({ task: 'x', input: {} }) });

describe('an auth outage is not a sign-out', () => {
  it('a timed-out auth server answers 503', async () => {
    state.user = null; state.authError = { message: 'upstream request timeout', status: 504 };
    expect((await call()).status).toBe(503);
  });
  it('an unreachable auth server answers 503', async () => {
    state.user = null; state.authError = { message: 'fetch failed' };
    expect((await call()).status).toBe(503);
  });
  it('a genuinely bad token is still 401', async () => {
    state.user = null; state.authError = { message: 'invalid JWT', status: 401 };
    expect((await call()).status).toBe(401);
  });
});
