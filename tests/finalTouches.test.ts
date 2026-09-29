/**
 * Media kit link previews and the weekly staff digest — the server halves.
 * Supabase is stubbed; nothing is emailed.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { Server } from 'http';

const state = { kit: null as Record<string, unknown> | null, metrics: [] as unknown[], rpcCalls: [] as string[] };
vi.mock('../api/_lib/services.js', () => ({
  verifyTurnstile: vi.fn(), FROM: { notifications: 'x' }, REPLY_TO: 'x',
  sendEmail: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({}),
    rpc: (fn: string) => {
      state.rpcCalls.push(fn);
      const res = fn === 'public_media_kit' ? { data: state.kit, error: null }
        : fn === 'public_media_kit_metrics' ? { data: state.metrics, error: null }
        : fn === 'queue_staff_digest' ? { data: 3, error: null }
        : { data: [], error: null };
      const p = Promise.resolve(res) as Promise<typeof res> & { maybeSingle: () => Promise<typeof res> };
      p.maybeSingle = () => Promise.resolve(res);
      return p;
    },
    auth: { getUser: async () => ({ data: { user: null }, error: {} }) },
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
beforeEach(() => { state.kit = null; state.metrics = []; state.rpcCalls = []; });

describe('media kit link previews', () => {
  it('gives crawlers the creator, their biggest verified platform, and their photo', async () => {
    state.kit = { full_name: 'Ada Creator', niche: 'Beauty', location: 'London', avatar_url: 'https://cdn.example/ada.jpg' };
    state.metrics = [
      { platform: 'instagram', metric: 'followers', value_num: 78700, state: 'verified' },
      { platform: 'tiktok', metric: 'followers', value_num: 12000, state: 'creator' },
    ];
    const html = await (await fetch(`${base}/kit/ada`)).text();
    expect(html).toContain('<meta property="og:title" content="Ada Creator — media kit on Signal">');
    expect(html).toContain('78.7K on Instagram · Verified by Signal');
    expect(html).toContain('og:image" content="https://cdn.example/ada.jpg"');
  });
  it('falls back to a Signal preview for an unknown or unapproved creator', async () => {
    const html = await (await fetch(`${base}/api/og/kit/nobody`)).text();
    expect(html).toContain('Signal — creator media kit');
  });
  it('escapes what a creator typed into their profile', async () => {
    state.kit = { full_name: '"><script>x</script>', niche: null };
    const html = await (await fetch(`${base}/kit/evil`)).text();
    expect(html).not.toContain('<script>x');
  });
});

describe('weekly staff digest', () => {
  it('runs only for the cron', async () => {
    expect((await fetch(`${base}/api/email/digest`)).status).toBe(401);
    expect(state.rpcCalls).not.toContain('queue_staff_digest');
  });
  it('queues the digest and sends it', async () => {
    const r = await fetch(`${base}/api/email/digest`, { headers: { Authorization: 'Bearer cron-fixture' } });
    expect(r.status).toBe(200);
    expect(state.rpcCalls).toEqual(expect.arrayContaining(['queue_staff_digest', 'claim_emails']));
  });
});
