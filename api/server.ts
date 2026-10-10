import express from 'express';
import { randomBytes } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { rateLimit } from 'express-rate-limit';
import { verifyTurnstile, sendEmail, FROM, REPLY_TO } from './_lib/services.js';
import { TEMPLATES as EMAIL_TEMPLATES, esc } from './_lib/emails.js';
import { complete as aiComplete, chainStatus } from './_lib/ai-providers.js';
import { draftBrief, draftMatchRationale, consolidateFeedback } from './_lib/ai-tasks.js';
import { runCreatorTask, readAnalyticsScreenshot, applicationCoach } from './_lib/creator-ai.js';
import { runStaffTask } from './_lib/staff-ai.js';
import { extractMediaKit } from './_lib/kit-import.js';
import { getNews, newsImageUrl, newsDiag } from './_lib/news.js';
import { dispatchPushes } from './_lib/push.js';
import { applySync, type SyncRow } from './_lib/airtable-sync.js';
import {
  listPage, listAll, getRecord, updateRecord, createRecord,
  isTableKey, hasAirtable, AirtableError, searchFormula, andFormula, q, diagnose, getSchema,
  type TableKey, type AirtableRecord,
} from './_lib/airtable.js';

/**
 * A rejected promise nobody caught KILLS THE PROCESS on Node 18 and later.
 *
 * On a serverless host that is not one failed request — it is the whole warm
 * instance dying, so the NEXT request, to any route, comes back as
 * FUNCTION_INVOCATION_FAILED with no body at all. That is exactly what
 * happened here: a delete that threw inside async middleware took the
 * instance down, and /api/health opened seconds later reported the API as
 * simply unavailable.
 *
 * One bad request must not take the API off the air. Logged loudly, because
 * something still went wrong and it needs finding in the deployment logs.
 */
process.on('unhandledRejection', (reason) => {
  console.error('[api] UNHANDLED REJECTION — kept alive:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[api] UNCAUGHT EXCEPTION — kept alive:', err?.message, err?.stack);
});

const app = express();

/**
 * ONE proxy in front of us, and Express has to be told.
 *
 * WHY: without it, req.ip is the Vercel edge address — the same value for
 * every visitor — so express-rate-limit puts the entire internet in one
 * bucket. One busy user could lock everybody else out. It also logs
 * ERR_ERL_UNEXPECTED_X_FORWARDED_FOR on every single request, because Vercel
 * always sends that header and Express was configured not to believe it.
 *
 * WHAT THIS IS NOT. I first thought this explained the 502 on every
 * /api/crm/* route, having seen those requests hang in a local harness. A
 * mutation check disproved it: with the line removed the routes still
 * answer, so the hang had another cause and this is not the fix for it. It
 * is kept because it is independently correct, not because it closes that
 * bug — which is still open.
 *
 * `1`, not `true`: trusting every hop lets a client forge X-Forwarded-For
 * and choose its own rate-limit key. One hop is exactly what sits in front
 * of this.
 */
app.set('trust proxy', 1);

// Screenshots for /api/ai/vision are bigger than any form; everything else
// keeps the tight limit. (The client downsizes images before sending.)
const jsonSmall = express.json({ limit: '64kb' });
const jsonImage = express.json({ limit: '3mb' });
// A media kit PDF arrives as its text plus up to three downsized page images
// (~1–2 MB). Kept under Vercel's 4.5 MB request cap.
const jsonDocument = express.json({ limit: '4mb' });
app.use((req, res, next) => (req.path === '/api/ai/kit-import' || req.path === '/api/ai/apply-kit' ? jsonDocument : req.path === '/api/ai/vision' ? jsonImage : jsonSmall)(req, res, next));

// ── CORS ──────────────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || 'http://localhost:5173,http://localhost:3000')
  .split(',')
  .map(o => o.trim());

app.use((req, res, next) => {
  const origin = req.headers.origin || '';
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev || ALLOWED_ORIGINS.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin || ALLOWED_ORIGINS[0]);
  }
  res.header('Vary', 'Origin');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── Security headers ──────────────────────────────────────────────────────────
app.use((_req, res, next) => {
  res.header('X-Content-Type-Options', 'nosniff');
  res.header('X-Frame-Options', 'DENY');
  res.header('X-XSS-Protection', '1; mode=block');
  res.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.header(
    'Content-Security-Policy',
    [
      "default-src 'none'",
      "script-src 'self'",
      "connect-src 'self' https://*.supabase.co https://api.tavily.com https://www.googleapis.com",
      "frame-ancestors 'none'",
    ].join('; ')
  );
  next();
});

// ── Rate limiting ─────────────────────────────────────────────────────────────
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,           // 1 minute
  max: 30,                        // 30 AI requests per minute per IP
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many AI requests — slow down a bit.' },
});

/**
 * Per ACCOUNT, on top of per IP. The IP limit alone let one signed-in
 * account spend without bound from a pool of addresses, and throttled a
 * whole office sharing one. Applied after verifyAuth, so the key is the
 * verified user id. Shared by every paid route, so it is one budget.
 */
const aiAccountLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: req => (req as AuthRequest).verifiedUser?.id ?? 'unknown',
  message: { error: 'This account has used its AI allowance for the hour. Try again later.' },
});

const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  // News thumbnails have their own, roomier limit (one News page is ~25 images).
  skip: req => req.path === '/api/news/img',
});
const newsImageLimiter = rateLimit({ windowMs: 60 * 1000, max: 400, standardHeaders: 'draft-8', legacyHeaders: false });

// Applied once, here, to every route. It used to be repeated on individual
// routes as well, and express-rate-limit counted each request twice there —
// those routes hit their limit at half the intended rate.
app.use(generalLimiter);

// ── Clients ───────────────────────────────────────────────────────────────────
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const supabase = createClient(
  process.env.SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder'
);

// ── Auth middleware ───────────────────────────────────────────────────────────
/**
 * Every route behind this needs a real, verified Supabase session.
 *
 * WHAT THIS REPLACES, AND WHY IT MATTERED. The previous version let three
 * kinds of request straight through:
 *
 *   - no Authorization header at all ("No token → demo mode; allow through")
 *   - the literal strings 'demo-token' or 'placeholder'
 *   - any request at all, if SUPABASE_URL happened to be unset
 *
 * Which meant /api/ai — an endpoint that spends money on the Anthropic key —
 * was an open proxy for anyone who found the URL, and a deploy that lost its
 * Supabase environment variable silently became open rather than breaking
 * loudly. A misconfiguration should fail CLOSED.
 *
 * The demo bypass survives only for local development, only when switched on
 * deliberately, and never when NODE_ENV is production.
 */
const IS_PROD = process.env.NODE_ENV === 'production';
const ALLOW_DEMO_AUTH = !IS_PROD && process.env.ALLOW_DEMO_AUTH === 'true';

async function verifyAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : '';

  if (ALLOW_DEMO_AUTH && (!token || token === 'demo-token' || token === 'placeholder')) {
    return next();
  }

  if (!token) {
    return res.status(401).json({ error: 'Sign in to use this.' });
  }

  // Fail closed. Without Supabase configured there is no way to verify a
  // token, and "cannot verify" must not mean "allow".
  if (!process.env.SUPABASE_URL || process.env.SUPABASE_URL.includes('placeholder')) {
    console.error('[auth] SUPABASE_URL is not configured — refusing to authenticate');
    return res.status(503).json({ error: 'Authentication is unavailable.' });
  }

  // Recently verified tokens are remembered for a minute (per warm server
  // instance), so a page firing several API calls doesn't ask the auth
  // server the same question several times — under load that fan-out was
  // part of what timed Supabase Auth out.
  // (Off under the test runner, whose fixtures reuse one token for many people.)
  const cached = process.env.NODE_ENV === 'test' ? undefined : verifiedTokens.get(token);
  if (cached && cached.until > Date.now()) {
    (req as AuthRequest).verifiedUser = cached.user;
    return next();
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    // A busy or unreachable auth server is not an invalid session: say so
    // with a 503 (retry), never a 401 that reads as "you've been signed out".
    const status = (error as { status?: number } | null)?.status ?? 0;
    if (!data?.user && (status >= 500 || status === 0 || /fetch|timeout|network/i.test(error?.message ?? ''))) {
      return res.status(503).json({ error: 'Signal is busy — try again in a moment.' });
    }
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }

  const user = { id: data.user.id, email: data.user.email };
  if (verifiedTokens.size > 5000) verifiedTokens.clear();
  if (process.env.NODE_ENV !== 'test')
  verifiedTokens.set(token, { user, until: Date.now() + 60_000 });
  (req as AuthRequest).verifiedUser = user;
  next();
}

const verifiedTokens = new Map<string, { user: { id: string; email?: string }; until: number }>();

interface AuthRequest extends express.Request {
  verifiedUser?: { id: string; email?: string };
}

// ── Signal personality ────────────────────────────────────────────────────────
const SIGNAL_PERSONALITY = `You are Signal Agency's AI — the intelligence layer built into the agency's operating system. Signal Agency is a UK-based influencer talent management agency that signs, manages, and grows TikTok, Instagram, and YouTube creators.

Personality: Direct, warm, commercially sharp. Speak like a senior talent manager who has closed real deals and genuinely cares about creator success.

Tone rules:
- Never say "Certainly!", "Great question!", "Absolutely!", or "As an AI language model"
- Lead with the answer, then explain
- Short sentences. Plain language. No filler.
- Match the user's energy: urgent gets urgent, casual gets casual
- If you don't know something, say so plainly and pivot to what you do know
- Never fabricate statistics or creator data
- When generating scripts or emails: write the full draft, ready to send`;

interface AIRequest {
  prompt: string;
  moduleSystemPrompt?: string;
  userContext?: string;
  system?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userId?: string;
}

function buildSystemBlocks(req: AIRequest): Anthropic.TextBlockParam[] {
  if (req.moduleSystemPrompt) {
    const staticText = `${SIGNAL_PERSONALITY}\n\n${req.moduleSystemPrompt}`;
    const blocks: Anthropic.TextBlockParam[] = [
      { type: 'text', text: staticText, cache_control: { type: 'ephemeral' } } as Anthropic.TextBlockParam,
    ];
    if (req.userContext) {
      blocks.push({ type: 'text', text: req.userContext });
    }
    return blocks;
  }
  const text = req.system || SIGNAL_PERSONALITY;
  return [{ type: 'text', text, cache_control: { type: 'ephemeral' } } as Anthropic.TextBlockParam];
}

/** The system prompt as plain text, for providers without block caching. */
function buildSystemText(req: AIRequest): string {
  if (req.moduleSystemPrompt) {
    return [SIGNAL_PERSONALITY, req.moduleSystemPrompt, req.userContext]
      .filter(Boolean).join('\n\n');
  }
  return req.system || SIGNAL_PERSONALITY;
}

function buildMessages(req: AIRequest): Anthropic.MessageParam[] {
  const history: Anthropic.MessageParam[] = (req.history ?? []).slice(-10).map(m => ({
    role: m.role,
    content: m.content,
  }));
  return [...history, { role: 'user', content: req.prompt }];
}

// ── POST /api/ai  (non-streaming) ────────────────────────────────────────────
app.post('/api/ai', aiLimiter, verifyAuth, approvedMember, aiAccountLimiter, async (req, res) => {
  const body = req.body as AIRequest;
  if (!body.prompt) return res.status(400).json({ error: 'prompt required' });

  try {
    // The chain, not a single provider: OpenRouter's free allowance first,
    // then whatever fallback is configured, then Anthropic. A provider that
    // is rate-limited or out of credit answers 429/402 and the next one takes
    // over within seconds, without anyone noticing.
    const result = await aiComplete({
      system: buildSystemText(body),
      messages: buildMessages(body) as { role: 'user' | 'assistant'; content: string }[],
      maxTokens: 1500,
    });
    // `provider` is returned so a caller can see WHICH model answered. Useful
    // when a draft reads oddly and the question is "which model wrote this".
    return res.json({ text: result.text, provider: result.provider });
  } catch (err) {
    const status = (err as { status?: number }).status ?? 503;
    console.error('[Signal AI] all providers failed:', (err as Error).message);
    return res.status(status).json({ error: 'AI is unavailable right now.' });
  }
});

// ── POST /api/ai/stream  (SSE streaming) ─────────────────────────────────────
app.post('/api/ai/stream', aiLimiter, verifyAuth, approvedMember, aiAccountLimiter, async (req, res) => {
  const body = req.body as AIRequest;
  if (!body.prompt) { res.status(400).json({ error: 'prompt required' }); return; }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  if (!process.env.ANTHROPIC_API_KEY) {
    res.write('data: {"error":"no_key"}\n\n');
    res.end();
    return;
  }

  try {
    const stream = anthropic.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 1500,
      system: buildSystemBlocks(body) as Anthropic.TextBlockParam[],
      messages: buildMessages(body),
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
      }
    }
    res.write('data: [DONE]\n\n');
  } catch (err) {
    console.error('[Signal AI] Stream error:', err);
    res.write(`data: ${JSON.stringify({ error: 'stream_failed' })}\n\n`);
  } finally {
    res.end();
  }
});

// ── GET /api/research ─────────────────────────────────────────────────────────
// Was unauthenticated. Every route that costs money or reaches a third
// party sits behind verifyAuth now; /api/health is the only exception,
// because a health check that needs a session cannot report an outage.
app.get('/api/research', verifyAuth, staffOnly, aiAccountLimiter, async (_req, res) => {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return res.json({ status: 'demo_mode', items: [] });
    }

    // Fetch live news from Tavily if key is available
    let tavilyContext = '';
    if (process.env.TAVILY_API_KEY) {
      try {
        const tavilyRes = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            api_key: process.env.TAVILY_API_KEY,
            query: 'UK influencer marketing brand deals TikTok Instagram 2025',
            search_depth: 'basic',
            max_results: 5,
          }),
        });
        const tavilyData = await tavilyRes.json() as { results?: Array<{ title: string; content: string; url: string }> };
        if (tavilyData.results?.length) {
          tavilyContext = '\n\nLive news context:\n' + tavilyData.results
            .map(r => `- ${r.title}: ${r.content.slice(0, 200)}`)
            .join('\n');
        }
      } catch (err) {
        console.error('[Signal AI] Tavily research fetch error:', err);
      }
    }

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      system: [
        {
          type: 'text',
          text: `${SIGNAL_PERSONALITY}\n\nYou generate daily intelligence briefings for a UK influencer talent agency. Return a JSON array of 4 intelligence items, each with: category (one of: platform_update | rate_learning | brand_deal | content_learning | industry_news), title (max 8 words), summary (2–3 sentences, specific and actionable), and urgency (high | medium | low). Only return the raw JSON array, no markdown fences.`,
          cache_control: { type: 'ephemeral' },
        } as Anthropic.TextBlockParam,
      ],
      messages: [{ role: 'user', content: `Generate today's intelligence brief for Signal Agency. Today is ${new Date().toISOString().split('T')[0]}.${tavilyContext}` }],
    });
    const raw = response.content[0].type === 'text' ? response.content[0].text.trim() : '[]';
    const items = JSON.parse(raw.replace(/^```json\n?|```$/g, '').trim());
    return res.json({ status: 'live', items });
  } catch (err) {
    console.error('[Signal AI] Research error:', err);
    // An error, not an empty briefing: 200 with no items read as "nothing
    // happened today" when in fact nothing was checked.
    return res.status(502).json({ status: 'error', error: 'The briefing could not be generated.', items: [] });
  }
});

// ── POST /api/tavily/search ───────────────────────────────────────────────────
app.post('/api/tavily/search', aiLimiter, verifyAuth, staffOnly, aiAccountLimiter, async (req, res) => {
  const { query } = req.body as { query?: string };
  if (!query?.trim()) return res.status(400).json({ error: 'query required' });

  if (!process.env.TAVILY_API_KEY) {
    return res.json({ results: [], status: 'no_key' });
  }

  try {
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: process.env.TAVILY_API_KEY,
        query: query.trim(),
        search_depth: 'basic',
        max_results: 5,
      }),
    });
    const data = await response.json() as {
      results?: Array<{ title: string; content: string; url: string; published_date?: string }>;
    };
    return res.json({ results: data.results ?? [], status: 'ok' });
  } catch (err) {
    console.error('[Signal AI] Tavily search error:', err);
    return res.status(500).json({ error: 'Search failed', results: [] });
  }
});

// ── POST /api/youtube/search ──────────────────────────────────────────────────
app.post('/api/youtube/search', aiLimiter, verifyAuth, staffOnly, aiAccountLimiter, async (req, res) => {
  const { query } = req.body as { query?: string };
  if (!query?.trim()) return res.status(400).json({ error: 'query required' });

  if (!process.env.YOUTUBE_API_KEY) {
    return res.json({ videos: [], status: 'no_key' });
  }

  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('q', query.trim());
    url.searchParams.set('type', 'video');
    url.searchParams.set('maxResults', '5');
    url.searchParams.set('key', process.env.YOUTUBE_API_KEY);

    const response = await fetch(url.toString());
    const data = await response.json() as {
      items?: Array<{
        id: { videoId: string };
        snippet: { title: string; description: string; channelTitle: string; thumbnails: { medium: { url: string } } };
      }>;
    };

    const videos = (data.items ?? []).map(item => ({
      videoId: item.id.videoId,
      title: item.snippet.title,
      description: item.snippet.description,
      channelTitle: item.snippet.channelTitle,
      thumbnail: item.snippet.thumbnails.medium.url,
    }));

    return res.json({ videos, status: 'ok' });
  } catch (err) {
    console.error('[Signal AI] YouTube search error:', err);
    return res.status(500).json({ error: 'Search failed', videos: [] });
  }
});

// /api/deal-tracker was removed. It read every row of `active_campaigns`
// with the service role — no staff check, no ownership filter — for any
// signed-in account. That relation exists in no migration and not in the
// live database, so it always failed, and the failure was answered 200 with
// an empty list labelled "demo mode": a broken route that looked like an
// empty pipeline. Nothing in the app called it. Campaign data is read
// through RLS-scoped queries in src/lib/db.ts instead.

// ── GET /api/health ───────────────────────────────────────────────────────────
// ── Structured AI tasks ───────────────────────────────────────────────────────
/**
 * Named tasks, not a free-form prompt endpoint.
 *
 * `/api/ai` takes whatever prompt it is handed, which is fine for a chat box
 * and wrong here: these tasks have a fixed system prompt the SERVER owns, so
 * a client cannot rewrite the rules that keep a model from inventing rights
 * terms or budgets. The client sends data; the wording is not negotiable.
 */
app.post('/api/ai/task', aiLimiter, verifyAuth, staffOnly, aiAccountLimiter, async (req, res) => {
  const { task, input } = req.body ?? {};

  try {
    if (task === 'brief_from_notes') {
      const notes = typeof input?.notes === 'string' ? input.notes : '';
      if (notes.trim().length < 20) {
        return res.status(400).json({ ok: false, error: 'Paste a few lines of notes first.' });
      }
      return res.json(await draftBrief(notes));
    }

    if (task === 'match_rationale') {
      if (typeof input?.campaignTitle !== 'string' || !input.campaignTitle.trim()) {
        return res.status(400).json({ ok: false, error: 'A campaign is required.' });
      }
      return res.json(await draftMatchRationale(input));
    }

    if (task === 'consolidate_feedback') {
      const feedback = Array.isArray(input?.feedback)
        ? input.feedback.filter((f: unknown): f is string => typeof f === 'string' && f.trim().length > 0)
        : [];
      if (feedback.length === 0) {
        return res.status(400).json({ ok: false, error: 'There is no feedback to consolidate.' });
      }
      return res.json(await consolidateFeedback({ brief: input?.brief, feedback }));
    }

    return res.status(400).json({ ok: false, error: 'Unknown task.' });
  } catch (err) {
    console.error('[ai/task] failed:', (err as Error).message);
    // 200-with-ok-false is deliberate: every one of these is ASSISTIVE, and a
    // failure must read to the client as "no draft this time", never as the
    // underlying form being broken.
    return res.json({ ok: false, error: 'The assistant is unavailable right now.' });
  }
});

// ── AI for creators ──────────────────────────────────────────────────────────
/**
 * Named tasks with server-owned instructions (creator-ai.ts). Explain, check,
 * suggest — never write, send or price. A failure is 200 with ok:false: every
 * one is optional help on a page that works without it.
 */
app.post('/api/ai/creator', aiLimiter, verifyAuth, approvedMember, aiAccountLimiter, async (req, res) => {
  const { task, input } = req.body ?? {};
  if (task === 'application_coach') return res.status(400).json({ ok: false, error: 'Use /api/ai/apply-coach.' });
  try {
    return res.json(await runCreatorTask(String(task ?? ''), (input && typeof input === 'object') ? input : {}));
  } catch (err) {
    console.error('[ai/creator]', task, (err as Error).message);
    return res.json({ ok: false, error: 'The assistant is unavailable right now.' });
  }
});

// Spotlight & News (api/news.ts): headlines for a few fixed topics. Signed-in
// only, and topics come from a fixed list, so this is not an open proxy.
app.get('/api/news', verifyAuth, async (req, res) => {
  const topics = String(req.query.topics ?? 'tiktok,instagram,youtube,creator-economy').split(',').map(s => s.trim()).filter(Boolean);
  try {
    const items = await getNews(topics);
    res.set('Cache-Control', 'private, max-age=300');
    // Staff can ask where the stories came from (see newsDiag).
    let sources: ReturnType<typeof newsDiag> | undefined;
    const user = (req as AuthRequest).verifiedUser;
    if (req.query.diag === '1' && user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
      if (data && ['owner', 'admin', 'ops'].includes(data.role)) sources = newsDiag(topics);
    }
    return res.json({ ok: true, items, ...(sources ? { sources } : {}) });
  } catch (err) {
    console.error('[news]', (err as Error).message);
    return res.json({ ok: false, items: [] });
  }
});

// News thumbnails, relayed so a reader's browser never contacts Bing (no IP,
// no cookies) — the same reason the headlines are fetched server-side. Not an
// open proxy: newsImageUrl only ever builds a bing.com/th URL from a validated
// id, and only an image answer is passed on. No sign-in, because <img> can't
// send one; there is nothing private here.
app.get('/api/news/img', newsImageLimiter, async (req, res) => {
  const url = newsImageUrl(String(req.query.id ?? ''), Number(req.query.w ?? 960));
  if (!url) return res.status(400).end();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'SignalNews/1.0 (+https://withsignal.agency)' } });
    const type = r.headers.get('content-type') ?? '';
    if (!r.ok || !/^image\/(jpeg|png|webp|gif|avif)/i.test(type)) return res.status(404).end();
    const body = Buffer.from(await r.arrayBuffer());
    if (body.length > 3_000_000) return res.status(413).end();
    res.set('Content-Type', type);
    res.set('Cache-Control', 'public, max-age=86400, immutable');
    res.set('X-Content-Type-Options', 'nosniff');
    return res.send(body);
  } catch {
    return res.status(502).end();
  }
});

// An applicant filling their application from their own media kit. Same
// reader as the team's; needs only a signed-in account (applicants aren't
// approved yet) and is rate-limited per account. Read and discarded — the
// PDF isn't stored, and the form fills only fields they left blank.
app.post('/api/ai/apply-kit', aiLimiter, verifyAuth, aiAccountLimiter, async (req, res) => {
  const { text, pages } = req.body ?? {};
  const imgs = Array.isArray(pages) ? pages.slice(0, 3).filter((p: unknown): p is { mime: string; base64: string } =>
    !!p && typeof p === 'object' && ['image/jpeg', 'image/png'].includes((p as { mime: string }).mime) && typeof (p as { base64: string }).base64 === 'string'
    && (p as { base64: string }).base64.length < 1_800_000) : [];
  if (typeof text !== 'string' && !imgs.length) return res.status(400).json({ ok: false, error: 'Send the kit’s text or pages.' });
  try {
    return res.json(await extractMediaKit(typeof text === 'string' ? text : '', imgs.map(p => ({ mime: p.mime as 'image/jpeg' | 'image/png', base64: p.base64 }))));
  } catch (err) {
    console.error('[ai/apply-kit]', (err as Error).message);
    return res.json({ ok: false, error: 'Couldn’t read your kit right now — try again in a moment, or fill the form in yourself.' });
  }
});

// Applicants are not approved yet, so this one needs only a signed-in account.
app.post('/api/ai/apply-coach', aiLimiter, verifyAuth, aiAccountLimiter, async (req, res) => {
  try {
    return res.json(await applicationCoach((req.body?.fields && typeof req.body.fields === 'object') ? req.body.fields : {}));
  } catch (err) {
    console.error('[ai/apply-coach]', (err as Error).message);
    return res.json({ ok: false, error: 'The assistant is unavailable right now.' });
  }
});

// Reading an analytics screenshot. The image is read and discarded — never
// stored here; the creator's own evidence upload is a separate, private step.
app.post('/api/ai/vision', aiLimiter, verifyAuth, approvedMember, aiAccountLimiter, async (req, res) => {
  const { image, mime, platform } = req.body ?? {};
  if (typeof image !== 'string' || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return res.status(400).json({ ok: false, error: 'Use a PNG, JPG or WebP screenshot.' });
  }
  if (image.length > 2_800_000) return res.status(413).json({ ok: false, error: 'That image is too large — try a smaller screenshot.' });
  try {
    return res.json(await readAnalyticsScreenshot({ mime, base64: image }, String(platform ?? '')));
  } catch (err) {
    console.error('[ai/vision]', (err as Error).message);
    return res.json({ ok: false, error: 'Couldn’t read that screenshot right now — type the figures in instead.' });
  }
});

// ── Reading a creator's own media kit (staff only) ───────────────────────────
// Text and page images from a PDF the team uploads. Read and discarded: the
// PDF is never stored, and nothing is saved until staff review and apply it.
app.post('/api/ai/kit-import', aiLimiter, verifyAuth, staffOnly, aiAccountLimiter, async (req, res) => {
  const { text, pages } = req.body ?? {};
  const imgs = Array.isArray(pages) ? pages.slice(0, 3).filter((p: unknown): p is { mime: string; base64: string } =>
    !!p && typeof p === 'object' && ['image/jpeg', 'image/png'].includes((p as { mime: string }).mime) && typeof (p as { base64: string }).base64 === 'string'
    && (p as { base64: string }).base64.length < 1_800_000) : [];
  if (typeof text !== 'string' && !imgs.length) return res.status(400).json({ ok: false, error: 'Send the kit’s text or pages.' });
  try {
    return res.json(await extractMediaKit(typeof text === 'string' ? text : '', imgs.map(p => ({ mime: p.mime as 'image/jpeg' | 'image/png', base64: p.base64 }))));
  } catch (err) {
    console.error('[ai/kit-import]', (err as Error).message);
    return res.json({ ok: false, error: 'Couldn’t read that kit right now — try again in a moment, or fill it in by hand.' });
  }
});

// ── AI for the team ──────────────────────────────────────────────────────────
/**
 * Staff tasks (staff-ai.ts). Each reads the Playbook (054) — Signal's own
 * words on how it works — so a new team member gets the owner's judgement,
 * not a generic assistant's. Cached for a minute; an edit shows up quickly.
 */
let playbookCache: { at: number; text: string } | null = null;
async function loadPlaybook(): Promise<string> {
  if (playbookCache && Date.now() - playbookCache.at < 60_000) return playbookCache.text;
  const { data, error } = await supabase.from('playbook_entries').select('title, body, position').neq('body', '').order('position');
  if (error) { console.error('[playbook]', error.message); return playbookCache?.text ?? ''; }
  const text = (data ?? []).map(r => `## ${r.title}\n${String(r.body).slice(0, 4000)}`).join('\n\n').slice(0, 20000);
  playbookCache = { at: Date.now(), text };
  return text;
}

app.post('/api/ai/staff', aiLimiter, verifyAuth, staffOnly, aiAccountLimiter, async (req, res) => {
  const { task, input } = req.body ?? {};
  const userId = (req as AuthRequest).verifiedUser?.id ?? null;
  try {
    const playbook = await loadPlaybook();
    const result = await runStaffTask(String(task ?? ''), (input && typeof input === 'object') ? input : {}, {
      playbook,
      // Gaps go on the owner's list: the Playbook page shows them.
      logQuestion: async q => {
        if (!userId) return;
        await supabase.from('playbook_questions').insert({ question: q.slice(0, 500), asked_by: userId });
      },
    });
    return res.json(result);
  } catch (err) {
    console.error('[ai/staff]', task, (err as Error).message);
    return res.json({ ok: false, error: 'The assistant is unavailable right now.' });
  }
});

// ── Creators added by Signal, not by applying ────────────────────────────────
/**
 * Signal sources creators. Demand-first means Shayne meets somebody, or a
 * brand asks for them by name, and they need to be on the roster without
 * having filled in an application first.
 *
 * THIS IS THE ONLY PLACE THAT CAN DO IT. Creating an auth account needs the
 * service-role key, which exists on the server and must never reach a
 * browser — so no amount of client code could have offered this, which is
 * why there was no way to add a creator by hand at all.
 *
 * `staffOnly` below is not decoration. verifyAuth proves WHO is calling; it
 * says nothing about whether they are allowed to mint accounts, and a signed-
 * in creator hitting this endpoint directly is exactly the case to refuse.
 */
const HAS_SERVICE_ROLE = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

/**
 * These two endpoints are the only ones that mint or destroy an auth account,
 * and that needs the SERVICE ROLE key. Without it the Supabase client is
 * built with the string 'placeholder' and every admin call fails in a
 * different, unhelpful way — which reached the manager as a bare
 * "That did not go through (500)". Say what is actually wrong instead.
 */
function needsServiceRole(_req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!HAS_SERVICE_ROLE) {
    return res.status(503).json({
      error: 'This server has no SUPABASE_SERVICE_ROLE_KEY, so it cannot create or delete accounts. '
           + 'Add it to the deployment environment and redeploy — /api/health reports whether it is set.',
    });
  }
  next();
}

async function staffOnly(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = (req as AuthRequest).verifiedUser;
  if (!user) {
    if (ALLOW_DEMO_AUTH) return next();
    return res.status(401).json({ error: 'Sign in to use this.' });
  }
  // WRAPPED, because Express 4 does not catch a rejected promise from async
  // middleware: the request simply never gets a reply, and the platform
  // answers with its own 500 and an HTML body — so the client shows a status
  // code and no reason, which is exactly how this surfaced.
  try {
    const { data, error } = await supabase
      .from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (error) {
      console.error('[staffOnly] role lookup:', error.message);
      return res.status(502).json({ error: 'Could not check your access just now. Try again.' });
    }
    if (!data || !['owner', 'admin', 'ops'].includes(data.role)) {
      return res.status(403).json({ error: 'Only Signal staff can do this.' });
    }
    next();
  } catch (e) {
    console.error('[staffOnly] failed:', (e as Error).message);
    return res.status(502).json({ error: 'Could not check your access just now. Try again.' });
  }
}

/**
 * Signed in AND allowed in: staff, or a creator whose application was
 * approved. The app shows pending and rejected applicants a holding page,
 * but that is the UI; these routes spend money on every call, and verifyAuth
 * alone let any account that had merely signed up call them directly.
 * Allowlist, not denylist: an approval state added later is refused until
 * someone decides otherwise.
 */
async function approvedMember(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = (req as AuthRequest).verifiedUser;
  if (!user) {
    if (ALLOW_DEMO_AUTH) return next();
    return res.status(401).json({ error: 'Sign in to use this.' });
  }
  try {
    const { data, error } = await supabase
      .from('profiles').select('role, approval_status').eq('id', user.id).maybeSingle();
    if (error) {
      console.error('[approvedMember] lookup:', error.message);
      return res.status(502).json({ error: 'Could not check your access just now. Try again.' });
    }
    const staff = !!data && ['owner', 'admin', 'ops'].includes(data.role);
    if (!staff && data?.approval_status !== 'approved') {
      return res.status(403).json({ error: 'This is available once your application is approved.' });
    }
    next();
  } catch (e) {
    console.error('[approvedMember] failed:', (e as Error).message);
    return res.status(502).json({ error: 'Could not check your access just now. Try again.' });
  }
}

/**
 * Create (or find) a creator's Signal account and profile, by invitation.
 *
 * Shared by "Add creator" and "Invite to Signal" from the CRM so there is
 * one way a person gets an account. Invite rather than create-with-password:
 * they set their own. An address that already has an account is found and
 * reused — never a second account, never a second invitation email.
 */
async function ensureCreatorAccount(opts: {
  email: string; name: string; approved: boolean; origin?: string;
  details?: Record<string, unknown>; airtableRecordId?: string | null; note: string;
}): Promise<{ userId: string; invited: boolean } | { error: string; status: number }> {
  const { email, name } = opts;
  const { data: invited, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(email, {
    data: { full_name: name },
    redirectTo: `${opts.origin || 'https://withsignal.agency'}/dashboard`,
  });
  let userId = invited?.user?.id;
  if (inviteErr) {
    // Already registered: find them and carry on, without a second email.
    const { data: list } = await supabase.auth.admin.listUsers();
    const users = (list?.users ?? []) as Array<{ id: string; email?: string }>;
    const existing = users.find(u => (u.email ?? '').toLowerCase() === email);
    if (!existing) {
      console.error('[creators] invite failed:', inviteErr.message);
      return { error: inviteErr.message, status: 400 };
    }
    userId = existing.id;
  }
  if (!userId) return { error: 'No account came back.', status: 500 };

  const d = opts.details ?? {};
  const details = {
    full_name: name, email, role: 'creator',
    approval_status: opts.approved ? 'approved' : 'pending',
    ...d,
    ...(opts.airtableRecordId ? { airtable_creator_record_id: opts.airtableRecordId } : {}),
  };
  const { error: profErr } = await supabase.from('profiles')
    .upsert({ id: userId, username: email.split('@')[0] + Math.floor(Math.random() * 9000 + 1000), ...details },
            { onConflict: 'id' });
  if (profErr) {
    console.error('[creators] profile:', profErr.message);
    return { error: 'The account was created but the profile was not saved.', status: 500 };
  }
  await supabase.from('pending_registrations').upsert({
    user_id: userId, email, full_name: name, display_name: name,
    status: opts.approved ? 'approved' : 'pending',
    oauth_provider: 'email',
    submitted_at: new Date().toISOString(),
    internal_notes: `${new Date().toISOString().slice(0, 16).replace('T', ' ')} — ${opts.note}`,
    ...(d.bio ? { bio: d.bio } : {}), ...(d.niche ? { primary_niche: d.niche } : {}),
    ...(d.instagram_handle ? { instagram_handle: d.instagram_handle } : {}),
    ...(d.tiktok_handle ? { tiktok_handle: d.tiktok_handle } : {}),
    ...(d.youtube_handle ? { youtube_handle: d.youtube_handle } : {}),
    ...(d.location ? { country: d.location } : {}),
  }, { onConflict: 'user_id' });
  return { userId, invited: !inviteErr };
}

app.post('/api/creators/add', verifyAuth, needsServiceRole, staffOnly, async (req, res) => {
  const b = req.body ?? {};
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const name = typeof b.full_name === 'string' ? b.full_name.trim() : '';

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: 'That does not look like an email address.' });
  }
  if (name.length < 2) {
    return res.status(400).json({ error: 'Give them a name.' });
  }

  try {
    const r = await ensureCreatorAccount({
      email, name, approved: b.approved !== false, origin: b.origin, note: 'added by Signal, not applied for',
      details: {
        niche: b.niche || null, niches: b.niche ? [b.niche] : null,
        instagram_handle: b.instagram_handle || null, tiktok_handle: b.tiktok_handle || null,
        youtube_handle: b.youtube_handle || null, location: b.country || null, bio: b.bio || null,
      },
    });
    if ('error' in r) return res.status(r.status).json({ error: r.error });
    const { userId } = r;
    const inviteErr = !r.invited;
    return res.json({ ok: true, userId, invited: !inviteErr });
  } catch (e) {
    console.error('[creators/add] failed:', (e as Error).message);
    return res.status(500).json({ error: 'Could not add that creator.' });
  }
});

/**
 * Remove a creator entirely. For test accounts and mistakes.
 *
 * Deletes the AUTH USER, which cascades to the profile and everything keyed
 * to it. Refuses anyone who is on a campaign: deleting them would orphan
 * fees, payouts and content, and "remove this test account" is never meant to
 * mean "delete a campaign's history".
 */
app.post('/api/creators/remove', verifyAuth, needsServiceRole, staffOnly, async (req, res) => {
  const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
  if (!userId) return res.status(400).json({ error: 'Which creator?' });

  try {
    const { data: prof } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
    if (prof && ['owner', 'admin', 'ops'].includes(prof.role)) {
      return res.status(400).json({ error: 'That is a staff account, not a creator.' });
    }

    const { count } = await supabase
      .from('campaign_creators')
      .select('id', { count: 'exact', head: true })
      .eq('creator_id', userId);
    if ((count ?? 0) > 0) {
      return res.status(400).json({
        error: `They are on ${count} campaign${count === 1 ? '' : 's'}. Remove them from those first, or their fees and content would be orphaned.`,
      });
    }

    await supabase.from('pending_registrations').delete().eq('user_id', userId);
    const { error } = await supabase.auth.admin.deleteUser(userId);
    if (error) {
      console.error('[creators/remove]', error.message);
      return res.status(500).json({ error: 'Could not remove that account.' });
    }
    return res.json({ ok: true });
  } catch (e) {
    console.error('[creators/remove] failed:', (e as Error).message);
    return res.status(500).json({ error: 'Could not remove that account.' });
  }
});

// ── Turnstile ─────────────────────────────────────────────────────────────────
/**
 * Verify a Turnstile token.
 *
 * Deliberately NOT behind verifyAuth: this protects the sign-in and
 * password-reset forms, which by definition have no session yet. It is behind
 * the rate limiter, which is what stops it becoming a way to burn through
 * Cloudflare quota.
 */
app.post('/api/turnstile/verify', async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  // Behind Cloudflare's proxy the socket address is Cloudflare, not the
  // visitor, so prefer the forwarded header when present.
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
    ?? req.socket.remoteAddress;

  const result = await verifyTurnstile(token, ip);
  if (!result.ok) {
    // SIGNAL'S FAULT vs THE VISITOR'S FAULT — two different answers.
    //
    // A missing secret, or Cloudflare being unreachable, is a deploy problem.
    // Answering 403 to that told a legitimate creator "that didn't verify,
    // refresh and try again" in a loop they could never escape, because
    // nothing they did could fix a variable in Vercel. Shayne hit exactly
    // this on the live site with a VALID token and a widget showing Success.
    //
    // 503 says "we could not check", which the client treats as "no check
    // available" — the same path as a widget that never loaded. /api/health
    // still reports turnstile:false, which is the loud channel for this.
    const cannotCheck = result.codes?.some(c =>
      c === 'not-configured' || c === 'verification-unavailable');
    if (cannotCheck) {
      console.error('[turnstile] cannot verify:', result.codes);
      return res.status(503).json({ ok: false, code: 'unavailable' });
    }
    // A token that WAS presented and was genuinely rejected. 403, not 400:
    // the request was well-formed and was refused.
    return res.status(403).json({ ok: false, error: "That didn't verify. Please try again." });
  }
  return res.json({ ok: true });
});

// ── Link previews for media kits ────────────────────────────────────────────
/**
 * WhatsApp, iMessage, Slack and LinkedIn read a page's <meta> tags without
 * running JavaScript, so a shared /kit/<handle> link previewed as generic
 * Signal. vercel.json sends those crawlers (by user agent) here instead;
 * people still get the app. Only what the public kit already shows is used,
 * for approved creators only (public_media_kit, 021).
 */
function ogHtml(o: { title: string; description: string; image: string; url: string }): string {
  const a = (v: string) => esc(v);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${a(o.title)}</title>
<meta name="description" content="${a(o.description)}">
<meta property="og:type" content="profile"><meta property="og:site_name" content="Signal">
<meta property="og:title" content="${a(o.title)}"><meta property="og:description" content="${a(o.description)}">
<meta property="og:image" content="${a(o.image)}"><meta property="og:url" content="${a(o.url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${a(o.title)}"><meta name="twitter:description" content="${a(o.description)}">
<meta name="twitter:image" content="${a(o.image)}">
<link rel="canonical" href="${a(o.url)}">
</head><body><a href="${a(o.url)}">${a(o.title)}</a></body></html>`;
}

// Both paths: vercel.json rewrites crawler requests for /kit/<handle> to this
// function, and Express sees the original URL.
app.get(['/api/og/kit/:username', '/kit/:username'], async (req, res) => {
  const origin = (process.env.APP_URL || 'https://withsignal.agency').replace(/\/+$/, '');
  const username = String(req.params.username ?? '').replace(/[^\w.\-]/g, '').slice(0, 60);
  const url = `${origin}/kit/${username}`;
  const fallback = { title: 'Signal — creator media kit', description: 'Creator partnerships, without the chasing.', image: `${origin}/brand/generated/og-card.jpg`, url };
  res.set('Cache-Control', 'public, max-age=600');
  try {
    const { data } = await supabase.rpc('public_media_kit', { p_username: username }).maybeSingle();
    const p = data as Record<string, unknown> | null;
    if (!p) return res.type('html').send(ogHtml(fallback));
    const { data: m } = await supabase.rpc('public_media_kit_metrics', { p_username: username });
    const metrics = (m ?? []) as Array<{ platform: string; metric: string; value_num: number | null; state: string }>;
    const top = metrics.filter(x => x.metric === 'followers' && x.value_num).sort((x, y) => Number(y.value_num) - Number(x.value_num))[0];
    const compact = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K` : String(n);
    const platform = top ? ({ instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' } as Record<string, string>)[top.platform] ?? '' : '';
    const bits = [
      p.niche ? String(p.niche) : null,
      top ? `${compact(Number(top.value_num))} on ${platform}${top.state === 'verified' ? ' · Verified by Signal' : ''}` : null,
      p.location ? String(p.location) : null,
    ].filter(Boolean);
    return res.type('html').send(ogHtml({
      title: `${String(p.full_name || username)} — media kit on Signal`,
      description: bits.length ? bits.join(' · ') : 'Creator media kit, managed by Signal.',
      image: String(p.banner_url || p.avatar_url || fallback.image),
      url,
    }));
  } catch {
    return res.type('html').send(ogHtml(fallback));
  }
});

// ── Brand briefs (public /brands form) ───────────────────────────────────────
/**
 * A brand telling Signal what it needs. Public — brands have no accounts —
 * so it is built to be safe to leave open:
 *
 *   · the RECIPIENT is fixed server-side (BRAND_BRIEF_TO, default Jamie,
 *     who owns brand conversations). The caller's address only ever goes in
 *     Reply-To, so this cannot be used to send mail to anyone else;
 *   · every field is validated, length-capped and HTML-escaped;
 *   · 5 briefs an hour per IP, plus a honeypot field bots fill in and
 *     people never see — answered "ok" so the bot learns nothing.
 *
 * Nothing is stored: it is an email, the same as the brand writing in.
 */
const briefLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { ok: false, error: 'Too many briefs from this connection. Email us instead.' },
});

const BRIEF_NEEDS = ['Finding creators', 'A full campaign', 'Rates & negotiation',
  'Briefs & contracts', 'Running a partnership', 'Not sure yet'] as const;
const BRIEF_BUDGETS = ['Under £2k', '£2k–£5k', '£5k–£15k', '£15k–£50k', '£50k+', 'Prefer not to say'] as const;
const BRIEF_TIMELINES = ['As soon as possible', 'Within a month', '1–3 months', '3+ months', 'Just exploring'] as const;

// ── Deal Cards: a brand proposes from a creator's kit (048) ─────────────────
/**
 * Public, like the brief form, and guarded the same way: 10 an hour per IP,
 * a honeypot, and the database validates every term (deal_terms_clean). The
 * brand's private link is minted here — 32 random bytes — and handed back
 * once so they land on their card; the database keeps only its hash for
 * lookups, plus a locked copy used to put it in their emails.
 */
const proposeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 10, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { ok: false, error: 'Too many proposals from this connection. Try again later.' },
});
app.post('/api/deals/propose', proposeLimiter, needsServiceRole, async (req, res) => {
  const b = req.body ?? {};
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  if (str(b.company_url_confirm, 200)) return res.json({ ok: true, token: null });
  const username = str(b.username, 60);
  const company = str(b.company, 160);
  const contact = str(b.contact, 120);
  const email = str(b.email, 200);
  const title = str(b.title, 160);
  // Booking one of the creator's open slots (049), when the brand came from one.
  const slotId = typeof b.slot_id === 'string' && /^[0-9a-f-]{36}$/i.test(b.slot_id) ? b.slot_id : null;
  const errors: Record<string, string> = {};
  if (!company) errors.company = 'Which company is this for?';
  if (!contact) errors.contact = 'Your name, please.';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = 'A work email — your private link goes here.';
  if (!title) errors.title = 'Give the campaign a name.';
  if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

  const token = randomBytes(32).toString('base64url');
  const { data, error } = await supabase.rpc('deal_card_create', {
    p_username: username, p_company: company, p_contact: contact, p_email: email,
    p_title: title, p_terms: b.terms ?? null, p_token: token, p_slot: slotId,
  });
  if (error || !data) {
    // The database's own sentences ("Choose a deadline.") are written for people.
    const msg = error?.message && !/violates|syntax|function|relation/i.test(error.message)
      ? error.message : 'That proposal could not be sent. Check the terms and try again.';
    return res.status(400).json({ ok: false, error: msg });
  }
  void dispatchEmails().catch(() => undefined);
  return res.json({ ok: true, token });
});

// A brand has no session, so after they respond on a card nothing would send
// the queued email until the daily sweep. This only drains what is already
// queued — it cannot create mail — and is rate limited.
const nudgeLimiter = rateLimit({ windowMs: 60 * 1000, max: 6, standardHeaders: 'draft-8', legacyHeaders: false });
app.post('/api/deals/nudge', nudgeLimiter, needsServiceRole, async (_req, res) => {
  const r = await dispatchEmails(10).catch(() => ({ sent: 0, failed: 0 }));
  return res.json({ ok: true, ...r });
});

app.post('/api/brand-brief', briefLimiter, async (req, res) => {
  const b = req.body ?? {};
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max + 1) : '');

  // Honeypot: a real person never sees this field.
  if (str(b.company_url_confirm, 200)) return res.json({ ok: true });

  const name = str(b.name, 120);
  const email = str(b.email, 200);
  const company = str(b.company, 160);
  const website = str(b.website, 300);
  const project = str(b.project, 200);
  const message = str(b.message, 4000);
  const budget = BRIEF_BUDGETS.includes(b.budget) ? String(b.budget) : '';
  const timeline = BRIEF_TIMELINES.includes(b.timeline) ? String(b.timeline) : '';
  const needs = Array.isArray(b.needs)
    ? [...new Set(b.needs.filter((n: unknown): n is string => BRIEF_NEEDS.includes(n as never)))]
    : [];

  const errors: Record<string, string> = {};
  if (!name) errors.name = 'Your name, please.';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = 'A work email we can reply to.';
  if (!company) errors.company = 'Which company is this for?';
  if (message.length < 20) errors.message = 'A few lines on what you need — at least a sentence.';
  if (name.length > 120 || company.length > 160 || project.length > 200 || website.length > 300
      || email.length > 200 || message.length > 4000) {
    errors.form = 'Something there is too long. Trim it and try again.';
  }
  if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

  const row = (label: string, value: string) => value
    ? `<tr><td style="padding:6px 16px 6px 0;color:#666;vertical-align:top;white-space:nowrap">${label}</td><td style="padding:6px 0">${esc(value)}</td></tr>`
    : '';
  const html = `<p style="margin:0 0 16px"><strong>New brand brief</strong> from the /brands page. Reply to this email to answer ${esc(name)} directly.</p>
<table style="border-collapse:collapse;font-size:14px">
${row('Name', name)}${row('Company', company)}${row('Email', email)}${row('Website', website)}
${row('Project', project)}${row('Help with', needs.join(', '))}${row('Budget', budget)}${row('Timeline', timeline)}
</table>
<p style="margin:20px 0 6px;color:#666">Brief</p>
<blockquote style="margin:0;padding:12px 16px;border-left:3px solid #2dd4bf;background:#f7f7f5;white-space:pre-wrap">${esc(message)}</blockquote>`;

  const to = (process.env.BRAND_BRIEF_TO || 'jamie@withsignal.agency')
    .split(',').map(s => s.trim()).filter(Boolean);
  const result = await sendEmail({
    to,
    // Newlines stripped: a subject is one header line.
    subject: `Brand brief — ${company.replace(/[\r\n]+/g, ' ')}`,
    html,
    from: FROM.notifications,
    replyTo: email,
  });
  if (!result.ok) return res.status(502).json({ ok: false, error: 'unsent' });

  // A copy for the brand, so they know it arrived and have a thread to reply
  // to. Fixed wording only — see brief_received — and never blocking: the
  // brief has already reached Signal.
  const ack = EMAIL_TEMPLATES.brief_received({});
  void sendEmail({ to: email, subject: ack.subject, html: ack.html, text: ack.text, from: FROM.notifications, replyTo: REPLY_TO });
  return res.json({ ok: true });
});

// ── Transactional email: the outbox dispatcher ─────────────────────────────────
/**
 * Emails are queued by the DATABASE, on the event itself (migration 043):
 * application received/approved/more needed/declined, campaign invite and
 * confirmation, revision requested, content approved, analytics result,
 * payment paid. Each row has a unique key, so an event queues once.
 *
 * This endpoint only SENDS what is queued. It takes nothing from the caller
 * — no template, no recipient, no text — so letting any signed-in account
 * nudge it is safe: the worst it can do is deliver Signal's own queued mail
 * a little sooner. The browser calls it after actions that queue mail; a
 * Vercel cron calls it with CRON_SECRET as the safety net.
 *
 * Exactly once: claim_emails takes rows with SKIP LOCKED (two dispatchers
 * never share a row), and Resend is given the row's dedupe key as its
 * idempotency key, so a crash between sending and recording cannot resend.
 * Failures are retried with back-off and give up after five attempts.
 *
 * (Replaces /api/email/send, which the browser called with a template after
 * a staff click — nothing was sent for decisions made any other way.)
 */
async function dispatchEmails(limit = 20): Promise<{ sent: number; failed: number }> {
  const { data, error } = await supabase.rpc('claim_emails', { p_limit: limit });
  if (error) throw new Error(error.message);
  let sent = 0; let failed = 0;
  for (const row of (data ?? []) as Array<{ id: string; template: string; to_email: string; vars: Record<string, unknown>; dedupe_key: string }>) {
    const build = EMAIL_TEMPLATES[row.template];
    if (!build) {
      await supabase.rpc('mark_email', { p_id: row.id, p_ok: false, p_provider_id: null, p_error: `unknown template ${row.template}` });
      failed++; continue;
    }
    const b = build(row.vars ?? {});
    const r = await sendEmail({
      to: row.to_email, subject: b.subject, html: b.html, text: b.text,
      from: FROM.notifications, replyTo: REPLY_TO, idempotencyKey: row.dedupe_key.slice(0, 256),
    });
    await supabase.rpc('mark_email', { p_id: row.id, p_ok: r.ok, p_provider_id: r.ok ? (r.id ?? null) : null, p_error: r.ok ? null : (r.error ?? 'send failed') });
    if (r.ok) sent++; else failed++;
  }
  return { sent, failed };
}

const dispatchLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, standardHeaders: 'draft-8', legacyHeaders: false });

/** Vercel cron sends `Authorization: Bearer $CRON_SECRET`. */
function isCron(req: express.Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.authorization === `Bearer ${secret}`;
}

/** Weekly staff digest (Vercel cron, Mondays). Queued once per week per person. */
app.all('/api/email/digest', dispatchLimiter, needsServiceRole, async (req, res) => {
  if (!isCron(req)) return res.status(401).json({ ok: false });
  const { data, error } = await supabase.rpc('queue_staff_digest');
  if (error) { console.error('[email/digest]', error.message); return res.status(502).json({ ok: false }); }
  const r = await dispatchEmails().catch(() => ({ sent: 0, failed: 0 }));
  return res.json({ ok: true, queued: data, ...r });
});

/** Drain the Airtable write-back queue (migration 047). */
async function dispatchAirtable(limit = 20): Promise<{ done: number; skipped: number; failed: number }> {
  const { data, error } = await supabase.rpc('claim_airtable_sync', { p_limit: limit });
  if (error) throw new Error(error.message);
  const out = { done: 0, skipped: 0, failed: 0 };
  for (const row of (data ?? []) as SyncRow[]) {
    const r = await applySync(row, { signalStatusField: process.env.AIRTABLE_SIGNAL_STATUS_FIELD });
    await supabase.rpc('mark_airtable_sync', { p_id: row.id, p_outcome: r.outcome, p_note: r.note });
    out[r.outcome]++;
  }
  return out;
}

app.all('/api/airtable/sync', dispatchLimiter, async (req, res, next) => {
  if (isCron(req)) return next();
  return verifyAuth(req, res, next);
}, async (req, res, next) => (isCron(req) ? next() : staffOnly(req, res, next)), needsServiceRole, async (_req, res) => {
  try {
    return res.json({ ok: true, ...(await dispatchAirtable()) });
  } catch (e) {
    console.error('[airtable/sync]', (e as Error).message);
    return res.status(502).json({ ok: false });
  }
});

app.all('/api/email/dispatch', dispatchLimiter, async (req, res, next) => {
  if (isCron(req)) return next();
  return verifyAuth(req, res, next);
}, needsServiceRole, async (req, res) => {
  try {
    const r = await dispatchEmails();
    // Push notifications ride along: every nudge that sends mail sends
    // whatever pushes are queued too (062).
    const p = await dispatchPushes((fn, args) => supabase.rpc(fn, args)).catch(e => { console.error('[push/dispatch]', (e as Error).message); return null; });
    // The daily cron also sweeps the Airtable queue, so a failed write-back
    // is retried even on a day nobody opens the dashboard.
    if (isCron(req)) await dispatchAirtable(50).catch(e => console.error('[airtable/sync cron]', (e as Error).message));
    return res.json({ ok: true, ...r, push: p });
  } catch (e) {
    console.error('[email/dispatch]', (e as Error).message);
    return res.status(502).json({ ok: false });
  }
});

/**
 * Push dispatch on its own. Called by the database the moment a push is
 * queued (062, pg_net, with PUSH_DISPATCH_SECRET) and by the app after
 * actions; like /api/email/dispatch it takes nothing from the caller and only
 * sends what the database queued, so any signed-in account may nudge it.
 */
app.all('/api/push/dispatch', dispatchLimiter, async (req, res, next) => {
  const secret = process.env.PUSH_DISPATCH_SECRET;
  if (isCron(req) || (secret && req.headers['x-push-secret'] === secret)) return next();
  return verifyAuth(req, res, next);
}, needsServiceRole, async (_req, res) => {
  try {
    return res.json({ ok: true, ...(await dispatchPushes((fn, args) => supabase.rpc(fn, args))) });
  } catch (e) {
    console.error('[push/dispatch]', (e as Error).message);
    return res.status(502).json({ ok: false });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
//  Signal Management — the Airtable CRM, through Signal's own API
//
//  EVERY ROUTE HERE IS verifyAuth + staffOnly. That is not belt and braces:
//  verifyAuth proves who is calling, staffOnly proves they are Signal team.
//  A signed-in CREATOR hitting these directly is precisely the case to
//  refuse — they have a valid token and no business reading the CRM.
//
//  The Airtable token never leaves this process. Errors from Airtable are
//  logged here and replaced with a sentence before they go back, because
//  Airtable echoes request context in its error bodies.
// ═══════════════════════════════════════════════════════════════════════════

/** Airtable is slower than Supabase; give management routes their own budget. */
const crmLimiter = rateLimit({
  windowMs: 60_000,
  max: 240,
  // 'draft-8' to match the other limiters. Differing for no reason is how a
  // difference gets blamed for a bug it did not cause.
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many CRM requests. Wait a moment.' },
});

/** Turn any thrown thing into a sentence and the right status. */
function crmFail(res: express.Response, e: unknown) {
  if (e instanceof AirtableError) return res.status(e.status).json({ error: e.message });

  // Something we did not anticipate. The message is logged in full and a
  // SHORT, SAFE hint goes back — enough to tell this apart from the platform
  // answering with an HTML error page, which reads identically otherwise.
  const why = (e as Error)?.name || 'Error';
  console.error('[crm] unexpected:', why, (e as Error)?.message, (e as Error)?.stack?.slice(0, 400));
  return res.status(502).json({
    error: `Signal reached the CRM route but it failed (${why}). This is logged — send the screenshot.`,
  });
}

/**
 * Field ids used for searching, per table.
 *
 * Only Creators and Brands are known in full. For the others a search term
 * is refused rather than guessed at — a formula naming a field that does not
 * exist fails the whole request, and "search is broken" is a worse answer
 * than "search is not available on this table yet".
 */
const SEARCH_FIELDS: Partial<Record<TableKey, string[]>> = {
  creators: [
    'fldoZmtG6dSMRS7F4', // Creator Name
    'fld4TAx5bUfsvnkoU', // Handle
    'fldN4ERvnQAQ8fCbX', // Email
    'fldizjJ73ZLW7k9oQ', // Niche
  ],
  brands: [
    'fldOrANvABCzG6aw8', // Company Name
    'fldoV2n5SSwEdgVRy', // Contact Name
    'fld7DWNnkV7EPNbbT', // Contact Email
    'fldBu5mkMGwWTHvVP', // Industry
  ],
};

/** A field id, or nothing. Never interpolate a client string into a formula. */
function safeFieldId(v: unknown): string | null {
  return typeof v === 'string' && /^fld[A-Za-z0-9]{14,}$/.test(v) ? v : null;
}

/**
 * List a table.
 *
 * Filters arrive as field id -> value pairs and are matched exactly. Both
 * halves are validated: the id against Airtable's own id shape, the value
 * through q() which escapes it into a string literal. A term like  O'Brien
 * would otherwise end the literal early and the rest would be parsed as
 * formula syntax.
 */
app.get('/api/crm/:table', crmLimiter, verifyAuth, staffOnly, async (req, res) => {
  const table = req.params.table;
  if (!isTableKey(table)) return res.status(404).json({ error: 'No such CRM table.' });

  // Said here as well as inside the client, because "could not reach the
  // CRM" and "nobody has configured the CRM" are different problems and only
  // one of them is fixed by trying again.
  if (!hasAirtable) {
    return res.status(503).json({
      error: 'Signal Management has no Airtable token on this deployment. Add AIRTABLE_TOKEN in Vercel and redeploy — /api/health shows whether it arrived.',
    });
  }

  try {
    const term = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const parts: (string | undefined)[] = [];

    if (term) {
      const fields = SEARCH_FIELDS[table];
      if (!fields) return res.status(400).json({ error: 'Search is not available on this table yet.' });
      parts.push(searchFormula(fields, term));
    }

    // filter=fldXXXX:Value, repeatable.
    const raw = req.query.filter;
    for (const f of Array.isArray(raw) ? raw : raw ? [raw] : []) {
      if (typeof f !== 'string') continue;
      const at = f.indexOf(':');
      if (at < 0) continue;
      const id = safeFieldId(f.slice(0, at));
      const value = f.slice(at + 1).slice(0, 120);
      if (!id || !value) continue;
      parts.push(`{${id}} = ${q(value)}`);
    }

    const sortField = safeFieldId(req.query.sort);
    const dir = req.query.dir === 'desc' ? 'desc' : 'asc';

    const page = await listPage(table, {
      filterByFormula: andFormula(parts),
      sort: sortField ? [{ field: sortField, direction: dir }] : undefined,
      pageSize: Math.min(Number(req.query.pageSize) || 50, 100),
      offset: typeof req.query.offset === 'string' ? req.query.offset : undefined,
    });

    res.json({ records: page.records, offset: page.offset ?? null });
  } catch (e) { crmFail(res, e); }
});

/** Every record, for the views that genuinely need the whole set. */
app.get('/api/crm/:table/all', crmLimiter, verifyAuth, staffOnly, async (req, res) => {
  const table = req.params.table;
  if (!isTableKey(table)) return res.status(404).json({ error: 'No such CRM table.' });
  try {
    const { records, truncated } = await listAll(table, {}, 1500);
    res.json({ records, truncated });
  } catch (e) { crmFail(res, e); }
});

/**
 * Invite a CRM creator into Signal — deliberately, once.
 *
 * HUMAN APPROVAL: nothing in Airtable does this on its own; a staff member
 * presses the button on the creator's record. Research and prospect records
 * never become accounts by existing.
 *
 *   trigger     staff press "Invite to Signal" on an Airtable creator record
 *   conditions  staff; record exists; it has an email; not already invited
 *   action      invite (or find) the account, link it to the record, record
 *               who/when; optionally stamp the record in Airtable
 *   twice?      the airtable_invites row is claimed first (primary key), so a
 *               double click or a second staff member is told it is under way
 *               or already done — one invitation email, ever
 *   fails?      recorded as 'failed' with the reason; pressing again retries
 */
const AT_CREATOR_NAME = 'fldoZmtG6dSMRS7F4';   // src/lib/crm/fields.ts
const AT_CREATOR_EMAIL = 'fldN4ERvnQAQ8fCbX';

app.post('/api/crm/creators/:id/invite', crmLimiter, verifyAuth, needsServiceRole, staffOnly, async (req, res) => {
  const recordId = String(req.params.id ?? '');
  if (!/^rec[A-Za-z0-9]{14,}$/.test(recordId)) return res.status(400).json({ error: 'That is not a CRM record.' });
  const staffId = (req as AuthRequest).verifiedUser?.id ?? null;

  // Already done? Say so, and do nothing.
  const { data: existing } = await supabase.from('airtable_invites').select('*').eq('airtable_record_id', recordId).maybeSingle();
  if (existing && existing.status !== 'failed') {
    return res.json({ ok: true, already: true, invite: existing });
  }

  let rec: { fields?: Record<string, unknown> };
  try { rec = await getRecord('creators', recordId); }
  catch { return res.status(502).json({ error: 'Could not read that record from Airtable just now.' }); }
  const email = String(rec.fields?.[AT_CREATOR_EMAIL] ?? '').trim().toLowerCase();
  const name = String(rec.fields?.[AT_CREATOR_NAME] ?? '').trim() || email.split('@')[0];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: 'This record has no valid email address. Add one in the CRM first.' });
  }

  // Claim. The primary key makes a concurrent second request fail here.
  const claim = existing
    ? await supabase.from('airtable_invites').update({ status: 'inviting', email, last_error: null, updated_at: new Date().toISOString() })
        .eq('airtable_record_id', recordId).eq('status', 'failed').select('airtable_record_id')
    : await supabase.from('airtable_invites').insert({ airtable_record_id: recordId, email, status: 'inviting', invited_by: staffId }).select('airtable_record_id');
  if (claim.error || !claim.data?.length) {
    return res.status(409).json({ error: 'An invitation for this creator is already being sent.' });
  }

  const r = await ensureCreatorAccount({
    email, name, approved: true, origin: typeof req.body?.origin === 'string' ? req.body.origin : undefined,
    airtableRecordId: recordId, note: `invited from the CRM (${recordId})`,
  });
  if ('error' in r) {
    await supabase.from('airtable_invites').update({ status: 'failed', last_error: r.error.slice(0, 300), updated_at: new Date().toISOString() })
      .eq('airtable_record_id', recordId);
    return res.status(r.status).json({ error: r.error });
  }

  const now = new Date().toISOString();
  const invite = {
    user_id: r.userId, status: r.invited ? 'invited' : 'linked', invited_by: staffId,
    invited_at: now, last_error: null, updated_at: now,
  } as Record<string, unknown>;

  // Optional write-back, only to a field the owner has named. Airtable
  // remains the CRM; a failure here is recorded, not fatal.
  const field = process.env.AIRTABLE_SIGNAL_STATUS_FIELD;
  if (field) {
    try {
      await updateRecord('creators', recordId, { [field]: r.invited ? 'Invited to Signal' : 'On Signal' });
      invite.airtable_synced_at = now;
    } catch (e) {
      invite.airtable_sync_error = (e as Error).message.slice(0, 300);
    }
  }
  await supabase.from('airtable_invites').update(invite).eq('airtable_record_id', recordId);
  return res.json({ ok: true, invited: r.invited, invite: { airtable_record_id: recordId, email, ...invite } });
});

app.get('/api/crm/:table/record/:id', crmLimiter, verifyAuth, staffOnly, async (req, res) => {
  const table = req.params.table;
  if (!isTableKey(table)) return res.status(404).json({ error: 'No such CRM table.' });
  try {
    res.json({ record: await getRecord(table, req.params.id) });
  } catch (e) { crmFail(res, e); }
});

/**
 * Change a record.
 *
 * Only field IDS are accepted as keys. A body that named fields by label
 * would work against Airtable and break the day somebody renames a column —
 * and worse, would let a client write to any field it could name.
 */
app.post('/api/crm/:table/record/:id', crmLimiter, verifyAuth, staffOnly, async (req, res) => {
  const table = req.params.table;
  if (!isTableKey(table)) return res.status(404).json({ error: 'No such CRM table.' });

  const incoming = (req.body ?? {}).fields;
  if (!incoming || typeof incoming !== 'object') {
    return res.status(400).json({ error: 'Nothing to change.' });
  }

  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(incoming as Record<string, unknown>)) {
    if (safeFieldId(k)) fields[k] = v;
  }
  if (Object.keys(fields).length === 0) {
    return res.status(400).json({ error: 'No recognised fields to change.' });
  }

  try {
    res.json({ record: await updateRecord(table, req.params.id, fields) });
  } catch (e) { crmFail(res, e); }
});

app.post('/api/crm/:table/create', crmLimiter, verifyAuth, staffOnly, async (req, res) => {
  const table = req.params.table;
  if (!isTableKey(table)) return res.status(404).json({ error: 'No such CRM table.' });
  const incoming = (req.body ?? {}).fields;
  if (!incoming || typeof incoming !== 'object') {
    return res.status(400).json({ error: 'Nothing to create.' });
  }
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(incoming as Record<string, unknown>)) {
    if (safeFieldId(k)) fields[k] = v;
  }
  try {
    res.json({ record: await createRecord(table, fields) });
  } catch (e) { crmFail(res, e); }
});

/**
 * Global search, across the tables Signal knows the shape of.
 *
 * Deliberately NOT every table: a formula naming a field that does not exist
 * fails the request, and a search that 502s on every keystroke is worse than
 * one that covers two tables well. Debounced on the client too.
 */
app.get('/api/crm-search', crmLimiter, verifyAuth, staffOnly, async (req, res) => {
  const term = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  if (term.length < 2) return res.json({ results: [] });

  try {
    const tables = Object.keys(SEARCH_FIELDS) as TableKey[];
    const pages = await Promise.all(tables.map(t =>
      listPage(t, { filterByFormula: searchFormula(SEARCH_FIELDS[t]!, term), pageSize: 6 })
        .then(p => ({ table: t, records: p.records }))
        // One table failing must not empty the whole result.
        .catch(() => ({ table: t, records: [] as AirtableRecord[] }))));
    res.json({ results: pages });
  } catch (e) { crmFail(res, e); }
});

/**
 * Explain a crash, in words a manager can act on.
 *
 * WHY THIS IS A SERVER ROUTE and not a prompt from the browser: the input is
 * a stack trace from somebody else's session. Sending it from the client
 * would mean trusting the client about whose crash it is, and the AI key
 * lives here anyway.
 *
 * WHAT IT IS ALLOWED TO SAY. The model is told plainly that it must not
 * invent a cause. A confident wrong explanation of a crash is worse than no
 * explanation — it sends somebody to rewrite the wrong file — so the prompt
 * requires it to say when a stack is not enough to tell.
 */
app.post('/api/explain-crash', aiLimiter, verifyAuth, staffOnly, async (req, res) => {
  const b = (req.body ?? {}) as {
    message?: string; stack?: string; url?: string; note?: string;
    kind?: string; role?: string;
  };
  if (!b.message) return res.status(400).json({ error: 'Nothing to explain.' });

  // Trimmed hard. A stack can be tens of kilobytes of minified frames and
  // the useful part is always the top.
  const facts = [
    `Error: ${String(b.message).slice(0, 600)}`,
    b.kind ? `Kind: ${b.kind}` : '',
    b.url ? `Page: ${String(b.url).slice(0, 200)}` : '',
    b.role ? `Who hit it: a ${b.role}` : '',
    b.note ? `What they were doing: ${String(b.note).slice(0, 400)}` : '',
    b.stack ? `Stack (top frames):\n${String(b.stack).split('\n').slice(0, 14).join('\n').slice(0, 1800)}` : '',
  ].filter(Boolean).join('\n');

  const system = [
    'You explain crashes in a web app called Signal, to the agency team who run it.',
    'Signal is a React + TypeScript single-page app built with Vite, deployed on Vercel, with a Supabase database and an Express API.',
    'Answer in exactly three short sections, with these headings and nothing else:',
    'WHAT HAPPENED — one or two plain sentences. No jargon, no stack frames.',
    'WHY — the most likely cause. If the stack does not actually show the cause, say so; do not guess a file or a line.',
    'WHAT TO DO — one concrete next step for the team, or "nothing, this heals itself" when that is true.',
    'Be brief. Six sentences in total is plenty.',
    'Never invent a filename, a function or a line number that is not in what you were given.',
    'If you genuinely cannot tell from the information, say that in WHY rather than filling the space.',
    'Known pattern: "Failed to fetch dynamically imported module" almost always means the app was redeployed while a tab was open, so the old code chunk no longer exists. It is not a code fault.',
  ].join('\n');

  try {
    const result = await aiComplete({
      system,
      messages: [{ role: 'user', content: facts }],
      maxTokens: 400,
    });
    res.json({ text: result.text, provider: result.provider });
  } catch (err) {
    console.error('[explain-crash] all providers failed:', (err as Error).message);
    res.status(503).json({ error: 'The assistant is unavailable right now. The report itself is unaffected.' });
  }
});

/**
 * What the CRM actually said, per table. Staff only.
 *
 * /api/health reports whether a token EXISTS. This reports whether it WORKS,
 * which is a different question and the one that was unanswerable.
 */
app.get('/api/crm-diagnose', crmLimiter, verifyAuth, staffOnly, async (_req, res) => {
  try {
    res.json(await diagnose());
  } catch (e) {
    console.error('[crm-diagnose]', (e as Error)?.message);
    res.status(502).json({ error: 'The diagnosis itself failed. Check the function logs.' });
  }
});

/**
 * The real field names for tables Signal has not hand-mapped.
 *
 * A missing schema.bases:read scope must not take the CRM down — it is a
 * real, separate grant from schema.bases:write, and a token built before
 * this feature existed will not have it. The client falls back to the old
 * id-based labels when this 403s; it does not treat that as fatal.
 */
app.get('/api/crm-schema', crmLimiter, verifyAuth, staffOnly, async (_req, res) => {
  try {
    res.json(await getSchema());
  } catch (e) {
    crmFail(res, e);
  }
});

/**
 * Integration health for the staff Overview: is each outside service
 * configured, and is it actually answering? Booleans, counts and times only —
 * never a key, an address or a provider's error text. Cached for a minute so
 * every open dashboard does not poll Airtable.
 */
type Check = { ok: boolean | null; note: string };
let healthCache: { at: number; body: Record<string, Check> } | null = null;
app.get('/api/admin/health', verifyAuth, staffOnly, async (_req, res) => {
  if (healthCache && Date.now() - healthCache.at < 60_000) return res.json(healthCache.body);
  const body: Record<string, Check> = {};

  if (!hasAirtable) body.airtable = { ok: false, note: 'Not connected: AIRTABLE_TOKEN is not set' };
  else {
    const t0 = Date.now();
    try {
      await listPage('creators', { pageSize: 1 });
      body.airtable = { ok: true, note: `Answering (${Date.now() - t0} ms)` };
    } catch (e) {
      const status = e instanceof AirtableError ? e.status : 0;
      body.airtable = { ok: false, note: status === 429 ? 'Rate limited — try again in a minute' : status ? `Refusing requests (${status})` : 'Not reachable' };
    }
  }

  if (!HAS_SERVICE_ROLE) body.email = { ok: false, note: 'Cannot read the email queue: no service role key' };
  else if (!process.env.RESEND_API_KEY) body.email = { ok: false, note: 'Not sending: RESEND_API_KEY is not set' };
  else {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const stuckBefore = new Date(Date.now() - 30 * 60_000).toISOString();
    const [dead, stuck, sent] = await Promise.all([
      supabase.from('email_outbox').select('id', { count: 'exact', head: true }).in('status', ['dead', 'failed']).gte('created_at', since),
      supabase.from('email_outbox').select('id', { count: 'exact', head: true }).eq('status', 'queued').lt('next_attempt_at', stuckBefore),
      supabase.from('email_outbox').select('sent_at').eq('status', 'sent').order('sent_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (dead.error || stuck.error) body.email = { ok: null, note: 'Could not read the email queue' };
    else if ((stuck.count ?? 0) > 0) body.email = { ok: false, note: `${stuck.count} waiting over 30 minutes — dispatch may not be running` };
    else if ((dead.count ?? 0) > 0) body.email = { ok: false, note: `${dead.count} not delivered in the last day` };
    else body.email = { ok: true, note: sent.data?.sent_at ? `Last sent ${new Date(sent.data.sent_at as string).toISOString()}` : 'Nothing sent yet' };
  }

  if (HAS_SERVICE_ROLE && hasAirtable && body.airtable?.ok) {
    const { count } = await supabase.from('airtable_sync').select('id', { count: 'exact', head: true }).eq('status', 'dead');
    if (count) body.airtable = { ok: false, note: `Answering, but ${count} update${count === 1 ? '' : 's'} could not be written back` };
  }

  body.crons = process.env.CRON_SECRET
    ? { ok: true, note: 'Daily email sweep and Monday digest are scheduled' }
    : { ok: false, note: 'CRON_SECRET is not set, so scheduled jobs are refused' };
  // The whole failover chain, not one key: OpenRouter and Gemini carry most
  // of the load, and checking only ANTHROPIC_API_KEY reported "No AI provider"
  // while two providers were answering.
  {
    const chain = chainStatus();
    const warm = chain.filter(p => !p.cold).map(p => p.name);
    body.ai = chain.length === 0
      ? { ok: false, note: 'No AI provider key set' }
      : warm.length === 0
        ? { ok: false, note: `All providers cooling off after errors (${chain.map(p => p.name).join(', ')})` }
        : { ok: true, note: `Answering via ${warm[0]}${chain.length > 1 ? `, then ${chain.filter(p => p.name !== warm[0]).map(p => p.name).join(', ')}` : ''}` };
  }

  healthCache = { at: Date.now(), body };
  res.json(body);
});

app.get('/api/health', (_req, res) => res.json({
  status: 'ok',
  service: 'Signal Agency API',
  claude: Boolean(process.env.ANTHROPIC_API_KEY),
  supabase: Boolean(process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('placeholder')),
  resend: Boolean(process.env.RESEND_API_KEY),
  turnstile: Boolean(process.env.TURNSTILE_SECRET_KEY),
  // Adding or removing a creator needs this one specifically, and its
  // absence used to show up only as an unexplained 500 on the button.
  serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  // Signal Management reads the Airtable CRM through this server. Without
  // the token every management page is an empty state with no explanation,
  // so it is reported here alongside everything else.
  airtable: hasAirtable,
  // Which providers are configured, and which are currently cooling off
  // after a rate limit. This is how you see failover without reading logs.
  ai: chainStatus(),
}));

/**
 * The last word on any request that threw.
 *
 * Without this, an exception anywhere leaves the platform to answer with its
 * own 500 and an HTML body. The client parses that as JSON, finds nothing,
 * and shows the status code alone — "That did not go through (500)" — which
 * tells the person nothing and tells us nothing either. Four arguments, and
 * the unused `next`, because that signature is how Express recognises an
 * error handler at all.
 */
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[api] unhandled on', req.method, req.path, '—', err?.message, err?.stack);
  if (res.headersSent) return;
  res.status(500).json({
    error: 'Something failed on the Signal server. It has been logged — if it keeps happening, '
         + 'check /api/health and the deployment logs.',
  });
});

/**
 * Listen ONLY when this file is run directly.
 *
 * On Vercel the module is IMPORTED and the exported app is invoked per
 * request; calling listen() there binds a port nothing will ever connect to
 * and, on some runtimes, throws. Locally `tsx api/server.ts` still needs a
 * real server, so the distinction is made explicitly rather than by guessing
 * at NODE_ENV.
 */
const isServerless = Boolean(process.env.VERCEL);

if (!isServerless) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => console.log(`Signal API running on port ${PORT}`));
}

export default app;
