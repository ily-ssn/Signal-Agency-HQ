/**
 * The AI chain's order, and that the Gemini backup is actually in it.
 *
 * GEMINI_API_KEY was set in production as the backup, but no code read it,
 * so a failed OpenRouter call went straight to the paid provider. Network is
 * mocked; nothing here reaches Google, OpenRouter or Anthropic.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const KEYS = ['OPENROUTER_API_KEY', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'AI_FALLBACK_API_KEY',
  'AI_FALLBACK_BASE_URL', 'AI_FALLBACK_MODEL', 'ANTHROPIC_API_KEY'];
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  vi.resetModules();
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
});
afterEach(() => {
  for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  vi.unstubAllGlobals();
});

describe('the chain', () => {
  it('puts Gemini after OpenRouter and before the paid provider', async () => {
    process.env.OPENROUTER_API_KEY = 'or';
    process.env.GEMINI_API_KEY = 'gm';
    process.env.ANTHROPIC_API_KEY = 'an';
    const { buildChain } = await import('../api/_lib/ai-providers');
    expect(buildChain().map(p => p.name)).toEqual(['openrouter', 'gemini', 'anthropic']);
  });

  it('leaves Gemini out when no key is set', async () => {
    process.env.ANTHROPIC_API_KEY = 'an';
    const { buildChain } = await import('../api/_lib/ai-providers');
    expect(buildChain().map(p => p.name)).toEqual(['anthropic']);
  });

  it('fails over from a rate-limited OpenRouter to Gemini, not to the paid provider', async () => {
    process.env.OPENROUTER_API_KEY = 'or';
    process.env.GEMINI_API_KEY = 'gm';
    process.env.ANTHROPIC_API_KEY = 'an';
    const calls: { url: string; auth: string; model: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      calls.push({ url, auth: h.Authorization ?? h['x-api-key'], model: JSON.parse(String(init.body)).model });
      if (url.includes('openrouter')) return new Response('{}', { status: 429 });
      return new Response(JSON.stringify({ choices: [{ message: { content: 'from gemini' } }] }), { status: 200 });
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { complete } = await import('../api/_lib/ai-providers');
    const r = await complete({ system: 's', messages: [{ role: 'user', content: 'hi' }] });
    expect(r.provider).toBe('gemini');
    expect(r.text).toBe('from gemini');
    expect(calls[1].url).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
    expect(calls[1].auth).toBe('Bearer gm');
    expect(calls[1].model).toBe('gemini-2.5-flash');
    expect(calls.some(c => c.url.includes('anthropic'))).toBe(false);
  });
});
