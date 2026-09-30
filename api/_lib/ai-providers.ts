/**
 * Signal — AI provider chain with automatic failover.
 *
 * WHAT THIS IS FOR. Drafting, summarising and rewriting: turning a call into a
 * structured brief, drafting outreach, summarising a long brand brief,
 * consolidating three rounds of brand feedback into one instruction. Work
 * where a good-enough first draft saves a person ten minutes and a wrong
 * answer costs nothing because a human reads it before it goes anywhere.
 *
 * WHAT THIS IS NOT FOR, and the distinction matters more than the code:
 *
 *   Saving a profile. Approving content. Recording a payment state. Selecting
 *   a creator. Anything where the right answer is knowable and the same every
 *   time. Those are SQL. Routing them through a language model makes them
 *   slower, non-deterministic, more expensive, and adds a failure mode that
 *   did not previously exist — and it cannot fix the reason they fail today,
 *   which is that the column the write targets does not exist yet.
 *
 * THE CHAIN. Providers are tried in order. A provider that fails — rate
 * limited, out of credit, down, or timing out — is marked cold for a cooldown
 * and the next one is used. There is no credit-counting, deliberately: an API
 * that returns 429 or 402 is telling you it is out, and that is more reliable
 * than any number this process could track, which would be wrong the moment
 * something else on the account spent anything.
 *
 * Failover is measured in the low seconds because each attempt is bounded by
 * its own timeout, not left to hang.
 */

export interface AIMessage { role: 'user' | 'assistant'; content: string }

/** A picture sent with the LAST user message: a screenshot to read, say. */
export interface AIImage { mime: 'image/jpeg' | 'image/png' | 'image/webp'; base64: string }

export interface AIProvider {
  name: string;
  /** Present and non-empty means usable. */
  configured: boolean;
  /** Can read images. Text-only models are skipped for image tasks. */
  vision: boolean;
  complete(opts: {
    system: string;
    messages: AIMessage[];
    maxTokens: number;
    signal: AbortSignal;
    images?: AIImage[];
  }): Promise<string>;
}

/** Each attempt is bounded, so a hung provider costs seconds and not a request. */
const ATTEMPT_TIMEOUT_MS = 20_000;

/**
 * How long a failed provider stays out of rotation.
 *
 * Long enough that a rate-limited key is not hammered into a longer ban,
 * short enough that a blip does not sideline a provider for the day. A 429
 * with a Retry-After beats this, when one is supplied.
 */
const DEFAULT_COOLDOWN_MS = 10 * 60_000;

const coldUntil = new Map<string, number>();

function isCold(name: string): boolean {
  const until = coldUntil.get(name);
  if (!until) return false;
  if (Date.now() > until) { coldUntil.delete(name); return false; }
  return true;
}

function markCold(name: string, ms = DEFAULT_COOLDOWN_MS): void {
  coldUntil.set(name, Date.now() + ms);
  console.warn(`[ai] ${name} cooling off for ${Math.round(ms / 1000)}s`);
}

/** 429/402/403 mean "out of quota or credit" — cool off rather than retry. */
function cooldownFor(status: number, retryAfter?: string | null): number | null {
  if (status === 429) {
    const secs = retryAfter ? Number(retryAfter) : NaN;
    return Number.isFinite(secs) && secs > 0
      ? Math.min(secs * 1000, 60 * 60_000)
      : DEFAULT_COOLDOWN_MS;
  }
  // Payment required / forbidden: credit exhausted or key revoked. Longer,
  // because this will not fix itself in ten minutes.
  if (status === 402 || status === 403) return 60 * 60_000;
  // 5xx is the provider having a bad minute, not a quota problem.
  if (status >= 500) return 2 * 60_000;
  return null;
}

// ── OpenAI-compatible providers ───────────────────────────────────────────────
//
// OpenRouter, NVIDIA NIM, Groq, Together and most others all speak the same
// /chat/completions shape, so one implementation covers them and adding
// another is three lines of configuration rather than a new client.

function openAICompatible(cfg: {
  name: string;
  baseUrl: string;
  apiKey: string | undefined;
  model: string;
  /** OpenRouter asks for these for attribution; harmless elsewhere. */
  extraHeaders?: Record<string, string>;
  /** A model that reads images; used instead of `model` when images are sent. */
  visionModel?: string;
}): AIProvider {
  return {
    name: cfg.name,
    configured: Boolean(cfg.apiKey && cfg.model),
    vision: Boolean(cfg.visionModel),
    async complete({ system, messages, maxTokens, signal, images }) {
      const withImages = images?.length
        ? messages.map((m, i) => i === messages.length - 1 && m.role === 'user'
          ? { role: m.role, content: [{ type: 'text', text: m.content },
              ...images.map(im => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.base64}` } }))] }
          : m)
        : messages;
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
          ...cfg.extraHeaders,
        },
        body: JSON.stringify({
          model: images?.length ? cfg.visionModel : cfg.model,
          max_tokens: maxTokens,
          messages: [{ role: 'system', content: system }, ...withImages],
        }),
      });

      if (!res.ok) {
        const cool = cooldownFor(res.status, res.headers.get('retry-after'));
        if (cool) markCold(cfg.name, cool);
        // The body can carry the key or account details; log the status only.
        const err = new Error(`${cfg.name} responded ${res.status}`);
        (err as Error & { status?: number }).status = res.status;
        throw err;
      }

      const data = await res.json() as {
        choices?: { message?: { content?: string } }[];
        error?: { message?: string };
      };
      const text = data.choices?.[0]?.message?.content ?? '';
      if (!text.trim()) throw new Error(`${cfg.name} returned nothing`);
      return text;
    },
  };
}

// ── Anthropic ─────────────────────────────────────────────────────────────────

function anthropicProvider(): AIProvider {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  return {
    name: 'anthropic',
    configured: Boolean(apiKey),
    vision: true,
    async complete({ system, messages, maxTokens, signal, images }) {
      const withImages = images?.length
        ? messages.map((m, i) => i === messages.length - 1 && m.role === 'user'
          ? { role: m.role, content: [
              ...images.map(im => ({ type: 'image', source: { type: 'base64', media_type: im.mime, data: im.base64 } })),
              { type: 'text', text: m.content }] }
          : m)
        : messages;
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey as string,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6',
          max_tokens: maxTokens,
          system,
          messages: withImages,
        }),
      });

      if (!res.ok) {
        const cool = cooldownFor(res.status, res.headers.get('retry-after'));
        if (cool) markCold('anthropic', cool);
        throw new Error(`anthropic responded ${res.status}`);
      }

      const data = await res.json() as { content?: { type: string; text?: string }[] };
      const text = data.content?.find(c => c.type === 'text')?.text ?? '';
      if (!text.trim()) throw new Error('anthropic returned nothing');
      return text;
    },
  };
}

// ── The chain, in order ───────────────────────────────────────────────────────

/**
 * Order is deliberate: cheapest-and-free first, paid last.
 *
 * OpenRouter's free tier is the daily allowance, so it leads. When it is
 * exhausted it answers 429 and the chain moves on WITHOUT a human noticing.
 * Anthropic sits last because it is the one that costs money per call.
 *
 * Adding NVIDIA, Gemini or Groq later is one entry — they all speak the same
 * /chat/completions shape.
 */
export function buildChain(): AIProvider[] {
  const chain: AIProvider[] = [
    openAICompatible({
      name: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: process.env.OPENROUTER_API_KEY,
      // Configurable so the model can be changed without a deploy. The
      // default is a free model; `:free` is what makes it free, and dropping
      // that suffix silently starts charging.
      model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
      // The default model is text-only. Screenshots go to Gemini unless a
      // vision model is named here.
      visionModel: process.env.OPENROUTER_VISION_MODEL || undefined,
      extraHeaders: {
        'HTTP-Referer': 'https://withsignal.agency',
        'X-Title': 'Signal Agency',
      },
    }),
    // Google Gemini, the backup. GEMINI_API_KEY was set in production but
    // nothing read it, so the "backup" was never in the chain. Gemini speaks
    // the same /chat/completions shape through Google's OpenAI-compatible
    // endpoint. Model configurable without a deploy.
    openAICompatible({
      name: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      // Flash reads images, so it doubles as the vision model.
      visionModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    }),
    // Any other OpenAI-compatible endpoint, if configured:
    // NVIDIA NIM (https://integrate.api.nvidia.com/v1), Groq, Together.
    openAICompatible({
      name: 'fallback',
      baseUrl: process.env.AI_FALLBACK_BASE_URL || '',
      apiKey: process.env.AI_FALLBACK_API_KEY,
      model: process.env.AI_FALLBACK_MODEL || '',
    }),
    anthropicProvider(),
  ];
  return chain.filter(p => p.configured);
}

export interface CompletionResult {
  text: string;
  /** Which provider actually answered — surfaced so failover is visible. */
  provider: string;
  /** Providers that failed first, for the log. */
  attempted: string[];
}

/**
 * Ask the chain, in order, until one answers.
 *
 * Cold providers are skipped entirely rather than tried and failed, which is
 * what keeps failover in the low seconds instead of re-timing-out against a
 * provider already known to be down.
 */
export async function complete(opts: {
  system: string;
  messages: AIMessage[];
  maxTokens?: number;
  /** Images for the last user message. Only vision-capable providers are tried. */
  images?: AIImage[];
  /** Per-attempt limit; defaults to 20s. Reading a whole document needs longer. */
  timeoutMs?: number;
}): Promise<CompletionResult> {
  const chain = buildChain().filter(p => !opts.images?.length || p.vision);
  if (chain.length === 0) {
    throw Object.assign(new Error(opts.images?.length ? 'No AI provider that reads images is configured.' : 'No AI provider is configured.'), { status: 503 });
  }

  const attempted: string[] = [];
  const warm = chain.filter(p => !isCold(p.name));
  // If everything is cold, try anyway rather than refuse — a cooldown is a
  // heuristic, and being wrong about it should not take the feature offline.
  const order = warm.length > 0 ? warm : chain;

  for (const provider of order) {
    attempted.push(provider.name);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? ATTEMPT_TIMEOUT_MS);
    try {
      const text = await provider.complete({
        system: opts.system,
        messages: opts.messages,
        maxTokens: opts.maxTokens ?? 1500,
        signal: controller.signal,
        images: opts.images,
      });
      clearTimeout(timer);
      if (attempted.length > 1) {
        console.warn(`[ai] failed over to ${provider.name} after ${attempted.slice(0, -1).join(', ')}`);
      }
      return { text, provider: provider.name, attempted };
    } catch (e) {
      clearTimeout(timer);
      if (controller.signal.aborted) markCold(provider.name, 2 * 60_000);
      console.error(`[ai] ${provider.name} failed:`, (e as Error).message);
    }
  }

  throw Object.assign(
    new Error('Every AI provider failed.'),
    { status: 503, attempted },
  );
}

/** For /api/health — which providers exist and which are currently cold. */
export function chainStatus(): { name: string; cold: boolean }[] {
  return buildChain().map(p => ({ name: p.name, cold: isCold(p.name) }));
}
