/**
 * Creator AI, server side: personal details never leave, rule-based checks
 * run without a model, a bad model answer is "no suggestion" not broken UI,
 * and images only go to providers that can read them. Network is mocked.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const sent: { url: string; body: any }[] = [];
let reply: string = '{}';

beforeEach(() => {
  vi.resetModules();
  sent.length = 0;
  process.env.OPENROUTER_API_KEY = 'test-or';
  process.env.GEMINI_API_KEY = 'test-gem';
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENROUTER_VISION_MODEL;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.OPENROUTER_API_KEY; delete process.env.GEMINI_API_KEY; });

describe('scrub', () => {
  it('removes emails, phones, card and bank numbers', async () => {
    const { scrub } = await import('../api/_lib/creator-ai');
    const out = scrub('Mail ada@example.com or call +44 7700 900123 / 07700 900123. Sort 12-34-56, IBAN GB29NWBK60161331926819, card 4242 4242 4242 4242.');
    expect(out).not.toMatch(/ada@|7700|12-34-56|GB29|4242/);
  });
});

describe('deterministic submission checks', () => {
  it('flags a missing ad label and a wrong-platform link', async () => {
    const { deterministicChecks } = await import('../api/_lib/creator-ai');
    const c = deterministicChecks('Loving this serum!', 'https://www.tiktok.com/@ada/video/1', 'instagram');
    expect(c.find(x => x.label === 'Marked as an ad')?.ok).toBe(false);
    expect(c.find(x => x.label === 'Link matches the platform')?.ok).toBe(false);
  });
  it('accepts #ad and a matching link', async () => {
    const { deterministicChecks } = await import('../api/_lib/creator-ai');
    const c = deterministicChecks('#ad Loving this serum', 'https://instagram.com/p/x', 'instagram');
    expect(c.every(x => x.ok)).toBe(true);
  });
});

describe('tasks', () => {
  it('never sends personal details to the model', async () => {
    reply = '{"answer":"Due Friday.","found":true}';
    const { runCreatorTask } = await import('../api/_lib/creator-ai');
    await runCreatorTask('ask_campaign', { question: 'Can I email jo@glow.co?', brief: { contact: 'jo@glow.co, 07700 900123', deadline: '2026-10-02' } });
    const text = JSON.stringify(sent[0].body);
    expect(text).not.toMatch(/jo@glow\.co|07700/);
  });
  it('a malformed answer is "no suggestion", not a crash', async () => {
    reply = 'Sure! Here are some thoughts…';
    const { runCreatorTask } = await import('../api/_lib/creator-ai');
    const r = await runCreatorTask('explain_brief', { brief: { title: 'Spring' } });
    expect(r.ok).toBe(false);
  });
  it('caps and cleans what comes back', async () => {
    reply = JSON.stringify({ tips: ['a'.repeat(900), 42, 'Say where you are based', 'x', 'y'] });
    const { runCreatorTask } = await import('../api/_lib/creator-ai');
    const r = await runCreatorTask('kit_feedback', { bio: 'hi' }) as { ok: boolean; data: { tips: string[] } };
    expect(r.ok).toBe(true);
    expect(r.data.tips).toHaveLength(3);
    expect(r.data.tips[0].length).toBeLessThanOrEqual(200);
  });
  it('the submission check keeps the rule-based checks when the model fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 500 })));
    const { runCreatorTask } = await import('../api/_lib/creator-ai');
    const r = await runCreatorTask('check_submission', { caption: 'Great serum', url: 'https://instagram.com/p/1', platform: 'instagram', must_include: ['Mention SPF'] }) as any;
    expect(r.ok).toBe(true);
    expect(r.data.checks[0].label).toBe('Marked as an ad');
  });
  it('unknown tasks are refused', async () => {
    const { runCreatorTask } = await import('../api/_lib/creator-ai');
    expect((await runCreatorTask('write_my_bio', {})).ok).toBe(false);
  });
});

describe('screenshots', () => {
  it('skip text-only OpenRouter and go to Gemini with the image', async () => {
    reply = JSON.stringify({ platform: 'instagram', followers: '48.2K', engagement_rate: 4.1, audience_gender: { female: 72, male: 27, other: 1 },
      audience_countries: [{ country: 'United Kingdom', pct: 61 }], unsure: [] });
    const { readAnalyticsScreenshot } = await import('../api/_lib/creator-ai');
    const r = await readAnalyticsScreenshot({ mime: 'image/jpeg', base64: 'AAAA' }, 'instagram') as any;
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toMatch(/generativelanguage/);
    expect(JSON.stringify(sent[0].body.messages)).toMatch(/data:image\/jpeg;base64,AAAA/);
    expect(r.data.followers).toBe(48200);
    expect(r.data.audience_gender).toEqual({ female: 72, male: 27, other: 1 });
  });
  it('reject figures that cannot be true', async () => {
    reply = JSON.stringify({ followers: -5, engagement_rate: 340, audience_gender: { female: 90, male: 90, other: 0 } });
    const { readAnalyticsScreenshot } = await import('../api/_lib/creator-ai');
    const r = await readAnalyticsScreenshot({ mime: 'image/png', base64: 'AAAA' }, '') as any;
    expect(r.data.followers).toBeNull();
    expect(r.data.engagement_rate).toBeNull();
    expect(r.data.audience_gender).toBeNull();
  });
});
