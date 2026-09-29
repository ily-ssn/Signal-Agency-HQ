/**
 * Routes that spend money on every call — who may reach them, and how much.
 *
 * THE BUG THIS GUARDS. They sat behind verifyAuth alone: an account that had
 * merely signed up (pending, or rejected) could call the AI and search
 * providers directly, and the only limit was per IP. /api/deal-tracker read
 * a whole table with the service role for any caller, and answered its own
 * failure with an empty "demo mode" list.
 *
 * Providers are mocked. Nothing here reaches OpenRouter, Anthropic, Tavily
 * or YouTube.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { Server } from 'http';

const state = {
  caller: null as { id: string } | null,
  profiles: {} as Record<string, { role: string; approval_status: string }>,
  lookupFails: false,
  aiCalls: 0,
  taskCalls: 0,
};

vi.mock('../api/_lib/ai-providers.js', () => ({
  complete: vi.fn(async () => { state.aiCalls += 1; return { text: 'mocked', provider: 'mock' }; }),
  chainStatus: () => [],
}));
vi.mock('../api/_lib/ai-tasks.js', () => ({
  draftBrief: vi.fn(async () => { state.taskCalls += 1; return { ok: true }; }),
  draftMatchRationale: vi.fn(async () => { state.taskCalls += 1; return { ok: true }; }),
  consolidateFeedback: vi.fn(async () => { state.taskCalls += 1; return { ok: true }; }),
}));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      create: async () => { throw new Error('provider down'); },
      stream: () => { throw new Error('provider down'); },
    };
  },
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => {
      let id = '';
      const api = {
        select: () => api,
        eq: (_c: string, v: string) => { id = v; return api; },
        maybeSingle: () => state.lookupFails
          ? Promise.resolve({ data: null, error: { message: 'boom' } })
          : Promise.resolve({ data: state.profiles[id] ?? null, error: null }),
      };
      return api;
    },
    auth: {
      getUser: () => Promise.resolve({
        data: { user: state.caller },
        error: state.caller ? null : { message: 'bad token' },
      }),
    },
  }),
}));

let server: Server;
let base = '';

beforeAll(async () => {
  process.env.SUPABASE_URL = 'https://stub.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
  process.env.ANTHROPIC_API_KEY = 'stub';
  process.env.NODE_ENV = 'test';
  delete process.env.ALLOW_DEMO_AUTH;
  delete process.env.TAVILY_API_KEY;
  const app = (await import('../api/server.js')).default;
  await new Promise<void>(resolve => {
    server = app.listen(0, () => {
      const addr = server.address();
      base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
      resolve();
    });
  });
});

afterAll(() => new Promise<void>(resolve => { server?.close(() => resolve()); }));

let seq = 0;
beforeEach(() => {
  seq += 1;
  state.caller = null;
  state.profiles = {};
  state.lookupFails = false;
  state.aiCalls = 0;
  state.taskCalls = 0;
});

/** A fresh account per test, so per-account limits never carry over. */
function as(role: string, approval_status: string) {
  const id = `acct-${seq}`;
  state.caller = { id };
  state.profiles[id] = { role, approval_status };
  return 'token';
}

let ip = 0;
async function call(method: 'GET' | 'POST', path: string, body?: unknown, token?: string) {
  ip += 1;
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      // A different client per request: only the per-ACCOUNT limit can bite.
      'X-Forwarded-For': `203.0.${Math.floor(ip / 250)}.${ip % 250}`,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const AI = { prompt: 'Draft a pitch' };
const TASK = { task: 'brief_from_notes', input: { notes: 'A brand wants three reels in March for launch.' } };

describe('/api/ai — approved members only', () => {
  it('refuses anonymous', async () => {
    expect((await call('POST', '/api/ai', AI)).status).toBe(401);
    expect(state.aiCalls).toBe(0);
  });

  it.each(['pending', 'rejected'])('refuses a %s creator before spending anything', async status => {
    const r = await call('POST', '/api/ai', AI, as('creator', status));
    expect(r.status).toBe(403);
    expect(state.aiCalls).toBe(0);
  });

  it('refuses an account with no profile row', async () => {
    state.caller = { id: `ghost-${seq}` };
    expect((await call('POST', '/api/ai', AI, 'token')).status).toBe(403);
    expect(state.aiCalls).toBe(0);
  });

  it('serves an approved creator', async () => {
    const r = await call('POST', '/api/ai', AI, as('creator', 'approved'));
    expect(r.status).toBe(200);
    expect(state.aiCalls).toBe(1);
  });

  it('serves staff whatever their approval field says', async () => {
    const r = await call('POST', '/api/ai', AI, as('ops', 'pending'));
    expect(r.status).toBe(200);
  });

  it('fails closed when access cannot be checked', async () => {
    const t = as('creator', 'approved');
    state.lookupFails = true;
    expect((await call('POST', '/api/ai', AI, t)).status).toBe(502);
    expect(state.aiCalls).toBe(0);
  });

  it('refuses a pending creator on the streaming route too', async () => {
    expect((await call('POST', '/api/ai/stream', AI, as('creator', 'pending'))).status).toBe(403);
  });
});

describe('staff-only paid routes', () => {
  it.each([
    ['POST', '/api/ai/task', TASK],
    ['POST', '/api/tavily/search', { query: 'x' }],
    ['POST', '/api/youtube/search', { query: 'x' }],
    ['GET', '/api/research', undefined],
  ] as const)('%s %s refuses an approved creator', async (method, path, body) => {
    const r = await call(method, path, body, as('creator', 'approved'));
    expect(r.status).toBe(403);
    expect(state.taskCalls).toBe(0);
  });

  it('serves staff the structured tasks', async () => {
    const r = await call('POST', '/api/ai/task', TASK, as('admin', 'approved'));
    expect(r.status).toBe(200);
    expect(state.taskCalls).toBe(1);
  });

  it('reports a failed briefing as an error, not an empty day', async () => {
    const r = await call('GET', '/api/research', undefined, as('owner', 'approved'));
    expect(r.status).toBe(502);
    expect(r.body.status).toBe('error');
  });
});

describe('/api/deal-tracker', () => {
  it('no longer exists — it read a whole table for any signed-in caller', async () => {
    const r = await call('GET', '/api/deal-tracker', undefined, as('creator', 'approved'));
    expect(r.status).toBe(404);
  });
});

describe('per-account allowance', () => {
  it('caps one account at 100 AI calls an hour, across IPs', async () => {
    const t = as('creator', 'approved');
    for (let i = 0; i < 100; i++) {
      expect((await call('POST', '/api/ai', AI, t)).status).toBe(200);
    }
    const r = await call('POST', '/api/ai', AI, t);
    expect(r.status).toBe(429);
    expect(state.aiCalls).toBe(100);
  });
});
