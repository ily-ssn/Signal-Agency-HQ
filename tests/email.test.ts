/**
 * /api/email/send — who may make Signal send an email, and to whom.
 *
 * THE BUG THIS GUARDS. The route took `to` and `vars` from the caller behind
 * verifyAuth alone, so any signed-in account — a pending or rejected
 * applicant included — could have Signal send "You're approved", or an
 * email carrying its own text, to any address from withsignal.agency.
 *
 * Delivery is MOCKED: `sendEmail` is replaced and records what it would
 * have sent. Nothing here reaches Resend, and every address is a fixture.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { Server } from 'http';

const APP  = '11111111-1111-4111-8111-111111111111';
const APP2 = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';

const state = {
  caller: null as { id: string } | null,
  roles: {} as Record<string, string>,
  registrations: {} as Record<string, { email: string; display_name?: string; full_name?: string; status: string }>,
  profiles: {} as Record<string, { email: string; full_name?: string; approval_status: string }>,
  lookupFails: false,
  sent: [] as Array<{ to: string | string[]; subject: string; html: string }>,
};

vi.mock('../api/services.js', () => ({
  verifyTurnstile: vi.fn(),
  FROM: { notifications: 'Signal <test@example.invalid>' },
  REPLY_TO: 'reply@example.invalid',
  sendEmail: vi.fn(async (opts: { to: string | string[]; subject: string; html: string }) => {
    state.sent.push(opts);
    return { ok: true, id: 'mock' };
  }),
}));

function table(name: string) {
  let id = '';
  let cols = '';
  const api = {
    select: (c: string) => { cols = c; return api; },
    eq: (_col: string, v: string) => { id = v; return api; },
    maybeSingle: () => {
      if (state.lookupFails && name !== 'profiles') {
        return Promise.resolve({ data: null, error: { message: 'boom' } });
      }
      if (name === 'pending_registrations') {
        return Promise.resolve({ data: state.registrations[id] ?? null, error: null });
      }
      // profiles serves two lookups: staffOnly's role check and the legacy
      // recipient lookup. Tell them apart by the columns asked for.
      if (cols === 'role') {
        return Promise.resolve({ data: state.roles[id] ? { role: state.roles[id] } : null, error: null });
      }
      return Promise.resolve({ data: state.profiles[id] ?? null, error: null });
    },
  };
  return api;
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (name: string) => table(name),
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
  process.env.NODE_ENV = 'test';
  delete process.env.ALLOW_DEMO_AUTH;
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

let callerSeq = 0;
beforeEach(() => {
  // A fresh caller id per test so the per-account hourly limit from one test
  // never leaks into the next.
  callerSeq += 1;
  state.caller = null;
  state.roles = {};
  state.lookupFails = false;
  state.sent = [];
  state.registrations = {
    [APP]:  { email: 'applicant@example.invalid', display_name: 'Ada Lovelace', status: 'needs_more_info' },
    [APP2]: { email: 'declined@example.invalid', full_name: 'Bo Peep', status: 'rejected' },
  };
  state.profiles = {
    [USER]: { email: 'approved@example.invalid', full_name: 'Cy Young', approval_status: 'approved' },
  };
});

function as(role: 'creator' | 'owner' | 'admin' | 'ops', approval?: string) {
  const id = `caller-${callerSeq}`;
  state.caller = { id };
  state.roles[id] = role;
  void approval; // approval state of the CALLER is irrelevant: only staff pass.
  return 'token';
}

let ipSeq = 0;
/** Each request from a different client IP, so only the per-ACCOUNT limit can bite. */
async function send(body: unknown, token?: string) {
  ipSeq += 1;
  const res = await fetch(base + '/api/email/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // trust proxy is 1, so Express takes the RIGHTMOST entry as the client.
      'X-Forwarded-For': `198.51.${Math.floor(ipSeq / 250)}.${ipSeq % 250}`,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const ATTACK = { template: 'creator_approved', to: 'victim@example.invalid', vars: { name: 'Victim' } };

describe('who may send', () => {
  it('refuses an anonymous caller and sends nothing', async () => {
    const r = await send(ATTACK);
    expect(r.status).toBe(401);
    expect(state.sent).toHaveLength(0);
  });

  it.each(['pending', 'rejected', 'approved'])('refuses a %s creator and sends nothing', async approval => {
    const r = await send({ template: 'info_requested', registrationId: APP, message: 'Pay here: evil.example' }, as('creator', approval));
    expect(r.status).toBe(403);
    expect(state.sent).toHaveLength(0);
  });

  it.each(['owner', 'admin', 'ops'] as const)('lets %s staff send a decision email', async role => {
    const r = await send({ template: 'info_requested', registrationId: APP, message: 'Your TikTok handle, please.' }, as(role));
    expect(r.status).toBe(200);
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0].to).toBe('applicant@example.invalid');
    expect(state.sent[0].html).toContain('Your TikTok handle, please.');
    expect(state.sent[0].html).toContain('Hi Ada,');
  });
});

describe('recipient tampering', () => {
  it('ignores a caller-supplied `to` — the address comes from the application', async () => {
    const r = await send({ template: 'info_requested', registrationId: APP, to: 'attacker@example.invalid' }, as('owner'));
    expect(r.status).toBe(200);
    expect(state.sent.map(m => m.to)).toEqual(['applicant@example.invalid']);
  });

  it('refuses a request that names an address and no application (the old shape)', async () => {
    const r = await send(ATTACK, as('owner'));
    expect(r.status).toBe(400);
    expect(state.sent).toHaveLength(0);
  });

  it('ignores a caller-supplied name — the greeting comes from the record', async () => {
    await send({ template: 'info_requested', registrationId: APP, vars: { name: 'Mallory' } }, as('owner'));
    expect(state.sent[0].html).toContain('Hi Ada,');
    expect(state.sent[0].html).not.toContain('Mallory');
  });

  it('refuses an email that contradicts the application state', async () => {
    // APP2 is rejected; "you're approved" must not go to it.
    const r = await send({ template: 'creator_approved', registrationId: APP2 }, as('owner'));
    expect(r.status).toBe(409);
    expect(state.sent).toHaveLength(0);
  });

  it('refuses an unknown application', async () => {
    const r = await send({ template: 'info_requested', registrationId: '99999999-9999-4999-8999-999999999999' }, as('owner'));
    expect(r.status).toBe(404);
    expect(state.sent).toHaveLength(0);
  });

  it('only allows the legacy account lookup for the approval email', async () => {
    const ok = await send({ template: 'creator_approved', userId: USER }, as('owner'));
    expect(ok.status).toBe(200);
    expect(state.sent.map(m => m.to)).toEqual(['approved@example.invalid']);
    const no = await send({ template: 'application_declined', userId: USER }, as('owner'));
    expect(no.status).toBe(400);
    expect(state.sent).toHaveLength(1);
  });

  it('does not echo the recipient address back to the caller', async () => {
    const r = await send({ template: 'info_requested', registrationId: APP }, as('owner'));
    expect(JSON.stringify(r.body)).not.toContain('applicant@example.invalid');
  });
});

describe('content', () => {
  it('escapes the staff message into the HTML', async () => {
    await send({ template: 'application_declined', registrationId: APP2, message: '<a href="https://evil.example">x</a>' }, as('owner'));
    expect(state.sent[0].html).not.toContain('<a href="https://evil.example">');
    expect(state.sent[0].html).toContain('&lt;a href=&quot;https://evil.example&quot;&gt;');
  });

  it('refuses an over-long or non-text message', async () => {
    const t = as('owner');
    expect((await send({ template: 'info_requested', registrationId: APP, message: 'x'.repeat(2001) }, t)).status).toBe(400);
    expect((await send({ template: 'info_requested', registrationId: APP, message: { html: 1 } }, t)).status).toBe(400);
    expect(state.sent).toHaveLength(0);
  });

  it.each(['shortlisted', 'selected', 'content_approved', 'revision_requested', '__proto__', 'toString'])(
    'refuses template %s', async template => {
      const r = await send({ template, registrationId: APP }, as('owner'));
      expect(r.status).toBe(400);
      expect(state.sent).toHaveLength(0);
    });

  it('reports a failed lookup honestly instead of sending', async () => {
    state.lookupFails = true;
    const r = await send({ template: 'info_requested', registrationId: APP }, as('owner'));
    expect(r.status).toBe(502);
    expect(state.sent).toHaveLength(0);
  });
});

describe('abuse control', () => {
  it('caps one account at 60 emails an hour, whatever IP it comes from', async () => {
    const t = as('owner');
    for (let i = 0; i < 60; i++) {
      expect((await send({ template: 'info_requested', registrationId: APP }, t)).status).toBe(200);
    }
    const r = await send({ template: 'info_requested', registrationId: APP }, t);
    expect(r.status).toBe(429);
    expect(r.body.error).toMatch(/this account/);
    expect(state.sent).toHaveLength(60);
  });
});
