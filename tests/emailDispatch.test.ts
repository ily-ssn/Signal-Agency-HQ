/**
 * The email outbox dispatcher and the branded templates.
 *
 * The database queues emails on events (migration 043; proven by
 * supabase/tests/email_outbox.sh). This tests the other half: the server
 * sends ONLY what is queued, to the queued address, once, and records the
 * outcome. Delivery is MOCKED — nothing reaches Resend.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { Server } from 'http';

type Row = { id: string; template: string; to_email: string; vars: Record<string, unknown>; dedupe_key: string };
const state = {
  caller: null as { id: string } | null,
  queue: [] as Row[],
  marks: [] as Array<{ id: string; ok: boolean; err: string | null }>,
  sent: [] as Array<{ to: string; subject: string; html: string; text?: string; idempotencyKey?: string }>,
  failNext: false,
};

vi.mock('../api/_lib/services.js', () => ({
  verifyTurnstile: vi.fn(),
  FROM: { notifications: 'Signal <test@example.invalid>' },
  REPLY_TO: 'reply@example.invalid',
  sendEmail: vi.fn(async (o: { to: string; subject: string; html: string; text?: string; idempotencyKey?: string }) => {
    if (state.failNext) { state.failNext = false; return { ok: false, error: 'boom' }; }
    state.sent.push(o); return { ok: true, id: 'res_1' };
  }),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({}),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn === 'claim_emails') { const rows = state.queue; state.queue = []; return { data: rows, error: null }; }
      if (fn === 'mark_email') { state.marks.push({ id: String(args.p_id), ok: Boolean(args.p_ok), err: (args.p_error as string) ?? null }); return { data: null, error: null }; }
      return { data: null, error: null };
    },
    auth: { getUser: async () => ({ data: { user: state.caller }, error: state.caller ? null : { message: 'no' } }) },
  }),
}));

let server: Server; let base = '';
beforeAll(async () => {
  process.env.SUPABASE_URL = 'https://stub.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
  process.env.CRON_SECRET = 'cron-fixture';
  process.env.NODE_ENV = 'test';
  const app = (await import('../api/server.js')).default;
  await new Promise<void>(r => { server = app.listen(0, () => { const a = server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; r(); }); });
});
afterAll(() => new Promise<void>(r => { server?.close(() => r()); }));
beforeEach(() => { state.caller = null; state.queue = []; state.marks = []; state.sent = []; state.failNext = false; });

let ip = 0;
const kick = (headers: Record<string, string> = {}, body?: unknown) => fetch(base + '/api/email/dispatch', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `192.0.2.${++ip % 250}`, ...headers },
  body: body ? JSON.stringify(body) : undefined,
});
const row = (over: Partial<Row> = {}): Row => ({
  id: `r${Math.random()}`, template: 'creator_approved', to_email: 'creator@example.invalid',
  vars: { name: 'Ada' }, dedupe_key: 'creator_approved:u1', ...over,
});

describe('who can run the dispatcher', () => {
  it('refuses an anonymous caller', async () => {
    state.queue = [row()];
    expect((await kick()).status).toBe(401);
    expect(state.sent).toHaveLength(0);
  });
  it('accepts the Vercel cron secret', async () => {
    state.queue = [row()];
    expect((await kick({ Authorization: 'Bearer cron-fixture' })).status).toBe(200);
    expect(state.sent).toHaveLength(1);
  });
  it('accepts any signed-in account — it can only send what the database queued', async () => {
    state.caller = { id: 'u-any' };
    state.queue = [row()];
    const r = await kick({ Authorization: 'Bearer t' }, { to: 'victim@example.invalid', template: 'creator_approved' });
    expect(r.status).toBe(200);
    expect(state.sent.map(s => s.to)).toEqual(['creator@example.invalid']);
  });
});

describe('sending', () => {
  beforeEach(() => { state.caller = { id: 'u' }; });

  it('sends each queued email once, with its dedupe key as the idempotency key, and records it', async () => {
    state.queue = [row({ id: 'a', dedupe_key: 'k-a' }), row({ id: 'b', template: 'campaign_invite', dedupe_key: 'k-b', vars: { name: 'Ada', campaign: 'Spring', id: '00000000-0000-4000-a000-0000000000f1' } })];
    const r = await (await kick({ Authorization: 'Bearer t' })).json();
    expect(r).toMatchObject({ ok: true, sent: 2, failed: 0 });
    expect(state.sent.map(s => s.idempotencyKey)).toEqual(['k-a', 'k-b']);
    expect(state.marks).toEqual([{ id: 'a', ok: true, err: null }, { id: 'b', ok: true, err: null }]);
  });

  it('records a failure so it can be retried, rather than pretending', async () => {
    state.failNext = true;
    state.queue = [row({ id: 'x' })];
    await kick({ Authorization: 'Bearer t' });
    expect(state.marks).toEqual([{ id: 'x', ok: false, err: 'boom' }]);
  });

  it('refuses an unknown template instead of sending something blank', async () => {
    state.queue = [row({ id: 'y', template: 'made_up' })];
    await kick({ Authorization: 'Bearer t' });
    expect(state.sent).toHaveLength(0);
    expect(state.marks[0]).toMatchObject({ id: 'y', ok: false });
  });
});

describe('templates', async () => {
  const { TEMPLATES } = await import('../api/_lib/emails');

  it('every template renders a subject, HTML and a plain-text twin', () => {
    for (const [k, t] of Object.entries(TEMPLATES)) {
      const b = t({ name: 'Ada', campaign: 'Spring', id: '00000000-0000-4000-a000-0000000000f1', platform: 'Instagram', request: 'x', reason: 'y', feedback: 'z', note: 'n' });
      expect(b.subject, k).toBeTruthy();
      expect(b.html, k).toContain('withsignal.agency');
      expect(b.text.length, k).toBeGreaterThan(40);
    }
  });
  it('escapes what staff or creators typed', () => {
    const b = TEMPLATES.info_requested({ name: '<b>Ada</b>', request: '<script>alert(1)</script>' });
    expect(b.html).not.toContain('<script>');
    expect(b.html).toContain('&lt;script&gt;');
  });
  it('deep-links to the right place, and never builds a link from anything but an id', () => {
    expect(TEMPLATES.campaign_invite({ name: 'A', campaign: 'S', id: '00000000-0000-4000-a000-0000000000f1' }).html)
      .toContain('/dashboard/opportunities/00000000-0000-4000-a000-0000000000f1');
    const evil = TEMPLATES.campaign_invite({ name: 'A', campaign: 'S', id: '"><script>' }).html;
    expect(evil).not.toContain('<script>');
    expect(evil).toContain('/dashboard/opportunities"');
  });
  it('only says money was paid in the payment-paid email', () => {
    for (const [k, t] of Object.entries(TEMPLATES)) {
      if (k === 'payment_paid') continue;
      expect(t({ name: 'A' }).html.toLowerCase(), k).not.toContain('paid');
    }
  });
});
