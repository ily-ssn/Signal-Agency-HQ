/**
 * /api/brand-brief — the public /brands form.
 *
 * Public by necessity (brands have no accounts), so the guards are what make
 * it safe: a fixed recipient, validation, escaping, a honeypot and a per-IP
 * limit. Delivery is MOCKED; nothing reaches Resend.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { Server } from 'http';

const sent: Array<{ to: string | string[]; subject: string; html: string; replyTo?: string }> = [];
let deliveryFails = false;

vi.mock('../api/_lib/services.js', () => ({
  verifyTurnstile: vi.fn(),
  FROM: { notifications: 'Signal <test@example.invalid>' },
  REPLY_TO: 'reply@example.invalid',
  sendEmail: vi.fn(async (opts: { to: string | string[]; subject: string; html: string; replyTo?: string }) => {
    if (deliveryFails) return { ok: false, error: 'x' };
    sent.push(opts);
    return { ok: true };
  }),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({}), auth: { getUser: async () => ({ data: { user: null }, error: {} }) } }),
}));

let server: Server;
let base = '';
beforeAll(async () => {
  process.env.SUPABASE_URL = 'https://stub.supabase.co';
  process.env.NODE_ENV = 'test';
  delete process.env.BRAND_BRIEF_TO;
  const app = (await import('../api/server.js')).default;
  await new Promise<void>(r => { server = app.listen(0, () => { const a = server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; r(); }); });
});
afterAll(() => new Promise<void>(r => { server?.close(() => r()); }));
beforeEach(() => { sent.length = 0; deliveryFails = false; });

let ip = 0;
async function post(body: unknown, fixedIp?: string) {
  ip += 1;
  const res = await fetch(base + '/api/brand-brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': fixedIp ?? `192.0.${Math.floor(ip / 250)}.${ip % 250}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const GOOD = {
  name: 'Sam Fixture', email: 'sam@brand.example', company: 'Fixture Co',
  website: 'https://brand.example', project: 'Spring launch',
  needs: ['Finding creators', 'Not a real option'], budget: '£5k–£15k', timeline: 'Within a month',
  message: 'We are launching a skincare line and want UK creators aged 20-30.',
};

describe('/api/brand-brief', () => {
  it('emails Signal — a fixed address — with the brand as Reply-To', async () => {
    const r = await post({ ...GOOD, to: 'victim@example.invalid' });
    expect(r.status).toBe(200);
    await new Promise(r => setTimeout(r, 20)); // the brand's copy is sent after the reply
    expect(sent).toHaveLength(2);
    expect(sent[0].to).toEqual(['jamie@withsignal.agency']);
    expect(sent[0].replyTo).toBe('sam@brand.example');
    expect(sent[0].subject).toBe('Brand brief — Fixture Co');
    expect(sent[0].html).toContain('Finding creators');
    expect(sent[0].html).not.toContain('Not a real option');
  });

  it('sends the brand a confirmation that contains nothing they typed', async () => {
    await post({ ...GOOD, name: 'Spam <a href=x>click</a>', company: 'Buy pills', message: 'Visit evil.example for a prize now please' });
    await new Promise(r => setTimeout(r, 20));
    const ack = sent[1];
    expect(ack.to).toBe('sam@brand.example');
    expect(ack.subject).toMatch(/got your brief/);
    expect(ack.html).not.toMatch(/Spam|Buy pills|evil\.example/);
  });

  it('refuses a brief missing what Signal needs to reply', async () => {
    const r = await post({ name: '', email: 'nope', company: '', message: 'short' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.errors).sort()).toEqual(['company', 'email', 'message', 'name']);
    expect(sent).toHaveLength(0);
  });

  it('escapes what the brand typed', async () => {
    await post({ ...GOOD, company: 'Evil<script>', message: '<img src=x onerror=alert(1)> please help us' });
    expect(sent[0].html).not.toContain('<script>');
    expect(sent[0].html).not.toContain('<img');
    expect(sent[0].html).toContain('&lt;img');
  });

  it('keeps the subject to one line', async () => {
    await post({ ...GOOD, company: 'A\r\nBcc: x@example.invalid' });
    expect(sent[0].subject).not.toMatch(/[\r\n]/);
  });

  it('refuses an oversized brief', async () => {
    expect((await post({ ...GOOD, message: 'x'.repeat(4001) })).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('quietly drops a bot that fills the honeypot', async () => {
    const r = await post({ ...GOOD, company_url_confirm: 'http://spam.example' });
    expect(r.status).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it('says so when delivery fails, instead of pretending', async () => {
    deliveryFails = true;
    expect((await post(GOOD)).status).toBe(502);
  });

  it('limits one connection to 5 briefs an hour', async () => {
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await post(GOOD, '198.18.0.9')).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
