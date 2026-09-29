/**
 * "Invite to Signal" from a CRM record: deliberate, staff-only, once.
 *
 * Airtable and Supabase are stubbed; invitation "emails" are counted, not
 * sent. The point is the decisions: who may, what is refused, and that no
 * sequence of clicks produces a second invitation.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { Server } from 'http';

const REC = 'recABCDEFGHIJKLMN1';
const state = {
  caller: null as { id: string } | null,
  roles: {} as Record<string, string>,
  record: { fields: { fldoZmtG6dSMRS7F4: 'Ada Creator', fldN4ERvnQAQ8fCbX: 'ada@example.invalid' } } as { fields: Record<string, unknown> },
  invites: {} as Record<string, Record<string, unknown>>,
  invitesSent: 0,
  inviteError: null as string | null,
  existingUsers: [] as Array<{ id: string; email: string }>,
  profiles: [] as Array<Record<string, unknown>>,
  airtableWrites: [] as Array<Record<string, unknown>>,
  claimFails: false,
};

vi.mock('../api/_lib/airtable.js', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    getRecord: vi.fn(async () => state.record),
    updateRecord: vi.fn(async (_t: string, _id: string, f: Record<string, unknown>) => { state.airtableWrites.push(f); return {}; }),
  };
});

function table(name: string) {
  const filters: Record<string, unknown> = {};
  let op: 'select' | 'insert' | 'update' | 'upsert' = 'select';
  let payload: Record<string, unknown> = {};
  const exec = async () => {
    if (name === 'profiles' && op === 'select') {
      return { data: state.roles[String(filters.id)] ? { role: state.roles[String(filters.id)] } : null, error: null };
    }
    if (name === 'profiles' && op === 'upsert') { state.profiles.push(payload); return { error: null }; }
    if (name === 'pending_registrations') return { error: null };
    if (name === 'airtable_invites') {
      const id = String(filters.airtable_record_id ?? payload.airtable_record_id);
      if (op === 'select') return { data: state.invites[id] ?? null, error: null };
      if (op === 'insert') {
        if (state.claimFails || state.invites[id]) return { data: null, error: { message: 'duplicate key' } };
        state.invites[id] = { ...payload }; return { data: [{ airtable_record_id: id }], error: null };
      }
      if (op === 'update') {
        const cur = state.invites[id];
        if (!cur || (filters.status && cur.status !== filters.status)) return { data: [], error: null };
        Object.assign(cur, payload); return { data: [{ airtable_record_id: id }], error: null };
      }
    }
    return { data: null, error: null };
  };
  const api: Record<string, unknown> = {
    select: () => api,
    insert: (p: Record<string, unknown>) => { op = 'insert'; payload = p; return api; },
    update: (p: Record<string, unknown>) => { op = 'update'; payload = p; return api; },
    upsert: (p: Record<string, unknown>) => { op = 'upsert'; payload = p; return exec(); },
    eq: (c: string, v: unknown) => { filters[c] = v; return api; },
    maybeSingle: () => exec(),
    then: (r: (v: unknown) => unknown, j?: (e: unknown) => unknown) => exec().then(r, j),
  };
  return api;
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (n: string) => table(n),
    rpc: async () => ({ data: [], error: null }),
    auth: {
      getUser: async () => ({ data: { user: state.caller }, error: state.caller ? null : { message: 'no' } }),
      admin: {
        inviteUserByEmail: async (email: string) => {
          if (state.inviteError) return { data: null, error: { message: state.inviteError } };
          if (state.existingUsers.some(u => u.email === email)) return { data: null, error: { message: 'already registered' } };
          state.invitesSent++; return { data: { user: { id: 'new-user' } }, error: null };
        },
        listUsers: async () => ({ data: { users: state.existingUsers }, error: null }),
      },
    },
  }),
}));

let server: Server; let base = '';
beforeAll(async () => {
  process.env.SUPABASE_URL = 'https://stub.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
  process.env.NODE_ENV = 'test';
  const app = (await import('../api/server.js')).default;
  await new Promise<void>(r => { server = app.listen(0, () => { const a = server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; r(); }); });
});
afterAll(() => new Promise<void>(r => { server?.close(() => r()); }));
beforeEach(() => {
  state.caller = { id: 'staff-1' }; state.roles = { 'staff-1': 'admin', 'creator-1': 'creator' };
  state.invites = {}; state.invitesSent = 0; state.inviteError = null; state.existingUsers = [];
  state.profiles = []; state.airtableWrites = []; state.claimFails = false;
  state.record = { fields: { fldoZmtG6dSMRS7F4: 'Ada Creator', fldN4ERvnQAQ8fCbX: 'ada@example.invalid' } };
  delete process.env.AIRTABLE_SIGNAL_STATUS_FIELD;
});

let ip = 0;
const invite = async (rec = REC) => {
  const res = await fetch(`${base}/api/crm/creators/${rec}/invite`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t', 'X-Forwarded-For': `198.51.100.${++ip % 250}` }, body: '{}',
  });
  return { status: res.status, body: await res.json() };
};

describe('who may invite', () => {
  it('refuses a creator', async () => {
    state.caller = { id: 'creator-1' };
    expect((await invite()).status).toBe(403);
    expect(state.invitesSent).toBe(0);
  });
  it('refuses something that is not a CRM record', async () => {
    expect((await invite('not-a-record')).status).toBe(400);
  });
  it('refuses a record with no email, with a way forward', async () => {
    state.record = { fields: { fldoZmtG6dSMRS7F4: 'No Email' } };
    const r = await invite();
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/no valid email/);
    expect(state.invitesSent).toBe(0);
  });
});

describe('once, and only once', () => {
  it('invites, links the account to the record, and records it', async () => {
    const r = await invite();
    expect(r.status).toBe(200);
    expect(r.body.invited).toBe(true);
    expect(state.invitesSent).toBe(1);
    expect(state.profiles[0]).toMatchObject({ email: 'ada@example.invalid', airtable_creator_record_id: REC, approval_status: 'approved' });
    expect(state.invites[REC]).toMatchObject({ status: 'invited', user_id: 'new-user', invited_by: 'staff-1' });
  });
  it('a second press sends nothing and says it was already done', async () => {
    await invite();
    const r = await invite();
    expect(r.body.already).toBe(true);
    expect(state.invitesSent).toBe(1);
  });
  it('a simultaneous second request loses the claim and sends nothing', async () => {
    state.claimFails = true;
    const r = await invite();
    expect(r.status).toBe(409);
    expect(state.invitesSent).toBe(0);
  });
  it('an existing account is linked, not invited again', async () => {
    state.existingUsers = [{ id: 'old-user', email: 'ada@example.invalid' }];
    const r = await invite();
    expect(r.body.invited).toBe(false);
    expect(state.invitesSent).toBe(0);
    expect(state.invites[REC]).toMatchObject({ status: 'linked', user_id: 'old-user' });
  });
});

describe('failure and retry', () => {
  it('records a failure, and a later press retries', async () => {
    state.inviteError = 'Email rate limit exceeded';
    const r1 = await invite();
    expect(r1.status).toBe(400);
    expect(state.invites[REC]).toMatchObject({ status: 'failed' });
    state.inviteError = null;
    const r2 = await invite();
    expect(r2.status).toBe(200);
    expect(state.invites[REC]).toMatchObject({ status: 'invited' });
    expect(state.invitesSent).toBe(1);
  });
});

describe('Airtable write-back', () => {
  it('does nothing to Airtable unless a field has been named', async () => {
    await invite();
    expect(state.airtableWrites).toEqual([]);
  });
  it('stamps the named field when configured', async () => {
    process.env.AIRTABLE_SIGNAL_STATUS_FIELD = 'Signal status';
    await invite();
    expect(state.airtableWrites).toEqual([{ 'Signal status': 'Invited to Signal' }]);
    expect(state.invites[REC].airtable_synced_at).toBeTruthy();
  });
});
