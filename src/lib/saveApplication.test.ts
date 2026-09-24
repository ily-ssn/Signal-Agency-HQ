/**
 * saveApplication against a database that is a migration behind.
 *
 * The migrations here are run by hand in a web SQL editor, so the schema
 * being one behind the code is an ordinary Tuesday — and the cost is out of
 * all proportion: Postgres refuses a statement that NAMES a column outside
 * the grant, whatever the value, so one missing migration stops every
 * applicant at step one with a message about nothing they did.
 *
 * The fake below behaves like a real pre-030 database: it refuses any patch
 * that names `email`, and accepts anything else.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = {
  /** Columns this fake database refuses, as a pre-030 one refuses `email`. */
  ungranted: new Set<string>(),
  updates: [] as string[][],
  rowExists: true,
};

vi.mock('./supabaseClient', () => {
  const build = () => {
    let patch: Record<string, unknown> = {};
    const q = {
      update(p: Record<string, unknown>) { patch = p; return q; },
      insert(p: Record<string, unknown>) { patch = p; return q; },
      eq() { return q; },
      select() {
        // A write if a patch was staged, otherwise a read (getMyApplicationStatus).
        if (Object.keys(patch).length === 0) {
          const read = {
            limit: () => Promise.resolve({ data: [{ status: 'draft' }], error: null }),
            then: (r: (v: unknown) => unknown) => r({ data: [{ status: 'draft' }], error: null }),
          };
          return read;
        }
        const named = Object.keys(patch);
        state.updates.push(named.slice().sort());
        const bad = named.filter(k => state.ungranted.has(k));
        const result = bad.length
          ? { data: null, error: { message: 'permission denied for table pending_registrations' } }
          : { data: state.rowExists ? [{ id: 'reg-1' }] : [], error: null };
        return {
          limit: () => Promise.resolve(result),
          then: (r: (v: unknown) => unknown) => r(result),
        };
      },
    };
    return q;
  };
  return {
    isSupabaseConfigured: true,
    supabase: { from: () => build(), auth: { getSession: async () => ({ data: { session: null } }) } },
  };
});

const { saveApplication } = await import('./db');

beforeEach(() => {
  state.ungranted = new Set();
  state.updates = [];
  state.rowExists = true;
});

describe('saving an application', () => {
  it('saves normally when the database is up to date', async () => {
    const res = await saveApplication('user-1', { display_name: 'Nia', email: 'nia@example.com' }, false);
    expect(res.ok).toBe(true);
    expect(state.updates).toHaveLength(1);
    expect(state.updates[0]).toContain('email');
  });

  it('never names user_id — the column that broke every returning applicant', async () => {
    await saveApplication('user-1', { display_name: 'Nia', user_id: 'user-1' } as never, false);
    expect(state.updates[0]).not.toContain('user_id');
  });

  it('drops the decision fields the form loaded with the row', async () => {
    await saveApplication('user-1', {
      display_name: 'Nia', review_notes: 'hmm', info_requested: 'a rate card',
      internal_notes: 'lowball her', id: 'reg-1', created_at: 'x',
    } as never, false);
    for (const forbidden of ['review_notes', 'info_requested', 'internal_notes', 'id', 'created_at']) {
      expect(state.updates[0]).not.toContain(forbidden);
    }
  });

  it('still saves on a pre-030 database, by retrying without email', async () => {
    state.ungranted = new Set(['email']);
    const res = await saveApplication('user-1', { display_name: 'Nia', email: 'nia@example.com' }, false);
    expect(res.ok).toBe(true);
    // Two attempts: the full one, then the same patch minus `email`.
    expect(state.updates).toHaveLength(2);
    expect(state.updates[0]).toContain('email');
    expect(state.updates[1]).not.toContain('email');
    // Everything else the applicant typed still went.
    expect(state.updates[1]).toContain('display_name');
  });

  it('does not silently swallow a refusal it cannot work around', async () => {
    state.ungranted = new Set(['display_name']);
    const res = await saveApplication('user-1', { display_name: 'Nia', email: 'nia@example.com' }, false);
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
  });

  it('marks a submitted application as pending, with a timestamp', async () => {
    await saveApplication('user-1', { display_name: 'Nia' }, true);
    expect(state.updates[0]).toContain('status');
    expect(state.updates[0]).toContain('submitted_at');
  });
});
