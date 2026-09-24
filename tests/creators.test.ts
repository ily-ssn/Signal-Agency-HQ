/**
 * Adding and removing creators — the guards, exercised rather than read.
 *
 * WHY A TEST AND NOT AN INSPECTION. These two endpoints are the only place in
 * Signal that can mint or destroy an auth account, and they run with the
 * service-role key, which means RLS is not behind them. `staffOnly` is the
 * whole of the protection. A test that proves it refuses a signed-in creator
 * is worth more than any amount of reading the middleware.
 *
 * Supabase is stubbed — the point here is the DECISIONS the handlers make
 * (who is allowed, what is refused, what is deleted and in what order), not
 * PostgREST, which has its own tests and its own database.
 */

import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import type { Server } from 'http';

// ── The stub, and the switches each test flips ────────────────────────────────
const state = {
  /** What `profiles` returns for a given id: role lookups go through here. */
  roles: {} as Record<string, string>,
  /** The user verifyAuth resolves the bearer token to. */
  caller: null as { id: string } | null,
  campaignCount: 0,
  inviteFails: false,
  existingUsers: [] as Array<{ id: string; email?: string }>,
  deletedUsers: [] as string[],
  profileUpserts: [] as Record<string, unknown>[],
  registrationUpserts: [] as Record<string, unknown>[],
  registrationDeletes: [] as string[],
};

function table(name: string) {
  const q: Record<string, unknown> = {};
  let eqId = '';
  const api = {
    select: (_c?: string, opts?: { count?: string; head?: boolean }) => {
      if (opts?.head) return { eq: () => Promise.resolve({ count: state.campaignCount }) };
      return api;
    },
    eq: (_col: string, val: string) => { eqId = val; return api; },
    maybeSingle: () => Promise.resolve({
      data: state.roles[eqId] ? { role: state.roles[eqId] } : null,
      error: null,
    }),
    upsert: (row: Record<string, unknown>) => {
      if (name === 'profiles') state.profileUpserts.push(row);
      else state.registrationUpserts.push(row);
      return Promise.resolve({ error: null });
    },
    delete: () => ({
      eq: (_c: string, val: string) => {
        state.registrationDeletes.push(val);
        return Promise.resolve({ error: null });
      },
    }),
    then: undefined as unknown,
  };
  void q;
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
      admin: {
        inviteUserByEmail: () => Promise.resolve(
          state.inviteFails
            ? { data: null, error: { message: 'A user with this email address has already been registered' } }
            : { data: { user: { id: 'new-user-id' } }, error: null },
        ),
        listUsers: () => Promise.resolve({ data: { users: state.existingUsers }, error: null }),
        deleteUser: (id: string) => { state.deletedUsers.push(id); return Promise.resolve({ error: null }); },
      },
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

beforeEach(() => {
  state.roles = {};
  state.caller = null;
  state.campaignCount = 0;
  state.inviteFails = false;
  state.existingUsers = [];
  state.deletedUsers = [];
  state.profileUpserts = [];
  state.registrationUpserts = [];
  state.registrationDeletes = [];
});

async function post(path: string, body: unknown, token?: string) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

const STAFF = 'staff-1';
const CREATOR = 'creator-1';

function asStaff() { state.caller = { id: STAFF }; state.roles[STAFF] = 'owner'; }
function asCreator() { state.caller = { id: CREATOR }; state.roles[CREATOR] = 'creator'; }

describe('POST /api/creators/add', () => {
  it('refuses a request with no session', async () => {
    const r = await post('/api/creators/add', { email: 'a@b.com', full_name: 'A B' });
    expect(r.status).toBe(401);
    expect(state.profileUpserts).toHaveLength(0);
  });

  it('refuses a signed-in CREATOR — this is the one that matters', async () => {
    asCreator();
    const r = await post('/api/creators/add', { email: 'a@b.com', full_name: 'A B' }, 'tok');
    expect(r.status).toBe(403);
    expect(state.profileUpserts).toHaveLength(0);
  });

  it('refuses a malformed email before touching anything', async () => {
    asStaff();
    const r = await post('/api/creators/add', { email: 'not-an-email', full_name: 'A B' }, 'tok');
    expect(r.status).toBe(400);
    expect(state.profileUpserts).toHaveLength(0);
  });

  it('refuses a missing name', async () => {
    asStaff();
    const r = await post('/api/creators/add', { email: 'a@b.com', full_name: '' }, 'tok');
    expect(r.status).toBe(400);
  });

  it('invites, then writes a profile and an application', async () => {
    asStaff();
    const r = await post('/api/creators/add',
      { email: 'Nia@Example.com', full_name: 'Nia Johnson', niche: 'Fashion' }, 'tok');
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ ok: true, userId: 'new-user-id', invited: true });

    const prof = state.profileUpserts[0];
    expect(prof.id).toBe('new-user-id');
    // Lower-cased, because an address that differs only in case is the same
    // address and two rows for one person is the bug this prevents.
    expect(prof.email).toBe('nia@example.com');
    expect(prof.role).toBe('creator');
    expect(prof.approval_status).toBe('approved');
    // 018's contract: `niches` contains the primary one.
    expect(prof.niches).toEqual(['Fashion']);

    expect(state.registrationUpserts).toHaveLength(1);
    expect(state.registrationUpserts[0]).toMatchObject({ user_id: 'new-user-id', status: 'approved' });
  });

  it('leaves them pending when staff untick approve', async () => {
    asStaff();
    await post('/api/creators/add',
      { email: 'a@b.com', full_name: 'A B', approved: false }, 'tok');
    expect(state.profileUpserts[0].approval_status).toBe('pending');
    expect(state.registrationUpserts[0].status).toBe('pending');
  });

  it('adopts an account that already exists rather than failing', async () => {
    asStaff();
    state.inviteFails = true;
    state.existingUsers = [{ id: 'already-here', email: 'A@B.com' }];
    const r = await post('/api/creators/add', { email: 'a@b.com', full_name: 'A B' }, 'tok');
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ ok: true, userId: 'already-here', invited: false });
    expect(state.profileUpserts[0].id).toBe('already-here');
  });

  it('reports the failure when the invite fails and nobody matches', async () => {
    asStaff();
    state.inviteFails = true;
    state.existingUsers = [{ id: 'someone-else', email: 'other@b.com' }];
    const r = await post('/api/creators/add', { email: 'a@b.com', full_name: 'A B' }, 'tok');
    expect(r.status).toBe(400);
    expect(state.profileUpserts).toHaveLength(0);
  });
});

describe('failures answer in JSON, always', () => {
  // The bug this covers: staffOnly was async with no try/catch and there was
  // no error handler, so a throw left Express with no reply and the platform
  // answered 500 with an HTML body. The manager saw "That did not go through
  // (500)" and no reason — and neither did we.
  it('a thrown error in the staff check still returns a JSON reason', async () => {
    asStaff();
    const boom = new Error('connection reset');
    const spy = vi.spyOn(state, 'roles', 'get').mockImplementation(() => { throw boom; });
    const r = await post('/api/creators/remove', { userId: 'x' }, 'tok');
    spy.mockRestore();
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(typeof r.json.error).toBe('string');
    expect(r.json.error.length).toBeGreaterThan(10);
    expect(state.deletedUsers).toHaveLength(0);
  });
});

describe('POST /api/creators/remove', () => {
  it('refuses a signed-in creator', async () => {
    asCreator();
    const r = await post('/api/creators/remove', { userId: 'anyone' }, 'tok');
    expect(r.status).toBe(403);
    expect(state.deletedUsers).toHaveLength(0);
  });

  it('refuses to delete a STAFF account', async () => {
    asStaff();
    state.roles['victim'] = 'admin';
    const r = await post('/api/creators/remove', { userId: 'victim' }, 'tok');
    expect(r.status).toBe(400);
    expect(state.deletedUsers).toHaveLength(0);
  });

  it('refuses anyone who is on a campaign, rather than orphaning their money', async () => {
    asStaff();
    state.roles['victim'] = 'creator';
    state.campaignCount = 2;
    const r = await post('/api/creators/remove', { userId: 'victim' }, 'tok');
    expect(r.status).toBe(400);
    expect(String(r.json.error)).toContain('2 campaigns');
    expect(state.deletedUsers).toHaveLength(0);
  });

  it('deletes the application and then the account', async () => {
    asStaff();
    state.roles['victim'] = 'creator';
    const r = await post('/api/creators/remove', { userId: 'victim' }, 'tok');
    expect(r.status).toBe(200);
    expect(state.registrationDeletes).toEqual(['victim']);
    expect(state.deletedUsers).toEqual(['victim']);
  });

  it('asks which creator when none is named', async () => {
    asStaff();
    const r = await post('/api/creators/remove', {}, 'tok');
    expect(r.status).toBe(400);
    expect(state.deletedUsers).toHaveLength(0);
  });
});
