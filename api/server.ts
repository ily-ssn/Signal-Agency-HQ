import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { rateLimit } from 'express-rate-limit';
import { verifyTurnstile, sendEmail, FROM, REPLY_TO } from './services.js';
import { complete as aiComplete, chainStatus } from './ai-providers.js';
import { draftBrief, draftMatchRationale, consolidateFeedback } from './ai-tasks.js';
import {
  listPage, listAll, getRecord, updateRecord, createRecord,
  isTableKey, hasAirtable, AirtableError, searchFormula, andFormula, q, diagnose, getSchema,
  type TableKey, type AirtableRecord,
} from './airtable.js';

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

app.use(express.json({ limit: '64kb' }));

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
});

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

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }

  (req as AuthRequest).verifiedUser = data.user;
  next();
}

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
app.get('/api/research', generalLimiter, verifyAuth, staffOnly, aiAccountLimiter, async (_req, res) => {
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

app.post('/api/creators/add', generalLimiter, verifyAuth, needsServiceRole, staffOnly, async (req, res) => {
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
    // Invite rather than create-with-password: they set their own, and the
    // link is what tells them they have been added at all. Signal never
    // holds a password it chose for somebody.
    const { data: invited, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(email, {
      data: { full_name: name },
      redirectTo: `${b.origin || 'https://withsignal.agency'}/dashboard`,
    });

    let userId = invited?.user?.id;

    if (inviteErr) {
      // Already registered is not a failure — it is the common case of
      // adding somebody who already signed up. Find them and carry on.
      const { data: list } = await supabase.auth.admin.listUsers();
      // Typed explicitly: the SDK's listUsers return does not narrow here and
      // tsc widens `users` to never[], which would make `.email` an error.
      const users = (list?.users ?? []) as Array<{ id: string; email?: string }>;
      const existing = users.find(u => (u.email ?? '').toLowerCase() === email);
      if (!existing) {
        console.error('[creators/add] invite failed:', inviteErr.message);
        return res.status(400).json({ error: inviteErr.message });
      }
      userId = existing.id;
    }
    if (!userId) return res.status(500).json({ error: 'No account came back.' });

    // Service role, so RLS and the self-escalation trigger do not apply —
    // which is correct here: this is staff acting on somebody else, and the
    // check that matters already happened in staffOnly.
    const details = {
      full_name: name,
      email,
      role: 'creator',
      approval_status: b.approved === false ? 'pending' : 'approved',
      niche: b.niche || null,
      niches: b.niche ? [b.niche] : null,
      instagram_handle: b.instagram_handle || null,
      tiktok_handle: b.tiktok_handle || null,
      youtube_handle: b.youtube_handle || null,
      location: b.country || null,
      bio: b.bio || null,
    };
    const { error: profErr } = await supabase.from('profiles')
      .upsert({ id: userId, username: email.split('@')[0] + Math.floor(Math.random() * 9000 + 1000), ...details },
              { onConflict: 'id' });
    if (profErr) {
      console.error('[creators/add] profile:', profErr.message);
      return res.status(500).json({ error: 'The account was created but the profile was not saved.' });
    }

    // An application row too, so they are not the "profile with no
    // application" case that 028 exists to repair.
    await supabase.from('pending_registrations').upsert({
      user_id: userId, email, full_name: name, display_name: name,
      status: details.approval_status === 'approved' ? 'approved' : 'pending',
      oauth_provider: 'email',
      bio: b.bio || null, primary_niche: b.niche || null,
      instagram_handle: b.instagram_handle || null,
      tiktok_handle: b.tiktok_handle || null,
      youtube_handle: b.youtube_handle || null,
      country: b.country || null,
      submitted_at: new Date().toISOString(),
      internal_notes: `${new Date().toISOString().slice(0, 16).replace('T', ' ')} — added by Signal, not applied for`,
    }, { onConflict: 'user_id' });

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
app.post('/api/creators/remove', generalLimiter, verifyAuth, needsServiceRole, staffOnly, async (req, res) => {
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
app.post('/api/turnstile/verify', generalLimiter, async (req, res) => {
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

// ── Brand briefs (public /brands form) ───────────────────────────────────────
/**
 * A brand telling Signal what it needs. Public — brands have no accounts —
 * so it is built to be safe to leave open:
 *
 *   · the RECIPIENT is fixed server-side (BRAND_BRIEF_TO, default Eirine,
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
<blockquote style="margin:0;padding:12px 16px;border-left:3px solid #cff723;background:#f7f7f5;white-space:pre-wrap">${esc(message)}</blockquote>`;

  const to = (process.env.BRAND_BRIEF_TO || 'eirine@withsignal.agency')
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
  return res.json({ ok: true });
});

// ── Transactional email ───────────────────────────────────────────────────────
/**
 * Send one of Signal's OWN emails.
 *
 * Staff only, a template allowlist, and a recipient the SERVER looks up —
 * see EMAIL_RULES below for why each of those is there. The server owns the
 * wording and the address; the caller only names the decision.
 *
 * Password resets are NOT here. Supabase Auth sends those from its own SMTP.
 */
const EMAIL_TEMPLATES = {
  creator_approved: (v: Record<string, string>) => ({
    subject: 'You\'re in — welcome to Signal',
    html: `<p>Hi ${esc(v.name ?? 'there')},</p>
<p>Your application has been reviewed and <strong>you're approved</strong>. Your Signal account is live.</p>
<p><a href="https://withsignal.agency/dashboard" style="display:inline-block;padding:12px 20px;background:#cff723;color:#0a0a0a;font-weight:700;text-decoration:none;border-radius:10px;">Open your dashboard &rarr;</a></p>
<p>Worth doing first: finish your profile. The niches, formats and audience you add are exactly what we read when matching creators to a brief, so a fuller profile means more relevant work.</p>
<p>We do not post opportunities you have to compete for. When a brief fits you, we come to you.</p>
<p>Reply to this email if you have any questions — it reaches a person.</p>
<p>— Signal</p>`,
  }),
  /**
   * Added after tracing what actually emails a creator in the beta flow: the
   * new manager review panel (the only way to approve now) called
   * approve_application, which sent nothing. Only the LEGACY approveRegistration
   * path emailed, and it is no longer reachable from the UI.
   *
   * "More information needed" was worse than silent approval: a manager asks a
   * question the creator only discovers by logging back in unprompted.
   */
  info_requested: (v: Record<string, string>) => ({
    subject: 'One more thing on your Signal application',
    html: `<p>Hi ${esc(v.name ?? 'there')},</p>
<p>We've looked at your application and there's a bit more we need before we can decide:</p>
<blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #cff723;background:#f7f7f5;">${esc(v.request ?? '')}</blockquote>
<p>Your application is open again, and everything you already filled in is still there — you only need to add the missing part and submit it again.</p>
<p><a href="https://withsignal.agency/apply" style="display:inline-block;padding:12px 20px;background:#cff723;color:#0a0a0a;font-weight:700;text-decoration:none;border-radius:10px;">Finish your application &rarr;</a></p>
<p>Reply to this email if anything is unclear — it reaches a person.</p>
<p>— Signal</p>`,
  }),
  application_declined: (v: Record<string, string>) => ({
    subject: 'About your Signal application',
    html: `<p>Hi ${esc(v.name ?? 'there')},</p>
<p>Thanks for applying to Signal. We're not able to take this one forward.</p>
${v.reason ? `<blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #d0d0cc;background:#f7f7f5;">${esc(v.reason)}</blockquote>` : ''}
<p>This is about fit right now, not about the quality of your work, and it is not permanent — you're welcome to apply again as your channels grow or your focus shifts.</p>
<p>— Signal</p>`,
  }),
} as const;

type TemplateKey = keyof typeof EMAIL_TEMPLATES;

/** Values land inside HTML, so they are escaped. */
function esc(v: string): string {
  return String(v).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

/**
 * WHICH APPLICATION STATE EACH EMAIL DESCRIBES.
 *
 * THE VULNERABILITY THIS REPLACES. The route used to take `to` and `vars`
 * from the caller behind verifyAuth alone. Every signed-in account — a
 * pending applicant, a rejected one — could have Signal send "You're
 * approved" to any address, or an "info requested" email carrying text they
 * wrote, from withsignal.agency. Escaping stopped HTML injection; it did not
 * stop a genuine Signal email saying whatever the caller liked to whoever
 * they chose.
 *
 * Every legitimate caller is a staff decision on an application (approve,
 * ask for more, decline). So now:
 *   · staff only;
 *   · the caller names the APPLICATION (or, for the legacy approval path,
 *     the account), never an address — the recipient and their name are read
 *     here with the service role;
 *   · the email must match the record's actual state, so an "approved" email
 *     cannot go to someone who is not approved;
 *   · the one free-text field is a staff message, length-capped and escaped;
 *   · a per-account limit caps what even a compromised staff session can do.
 *
 * The campaign templates (shortlisted, selected, content_approved,
 * revision_requested) had no caller anywhere and were removed rather than
 * left reachable with a caller-supplied recipient.
 */
const EMAIL_RULES: Record<TemplateKey, { status: string; message?: 'request' | 'reason' }> = {
  creator_approved:     { status: 'approved' },
  info_requested:       { status: 'needs_more_info', message: 'request' },
  application_declined: { status: 'rejected',        message: 'reason' },
};
const EMAIL_MESSAGE_MAX = 2000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Keyed by the signed-in account, not the IP: staff share office networks. */
const emailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: req => (req as AuthRequest).verifiedUser?.id ?? 'unknown',
  message: { ok: false, error: 'Too many emails from this account this hour.' },
});

app.post('/api/email/send', generalLimiter, verifyAuth, needsServiceRole, staffOnly, emailLimiter, async (req, res) => {
  const { template, registrationId, userId, message } = req.body ?? {};

  if (typeof template !== 'string' || !Object.prototype.hasOwnProperty.call(EMAIL_RULES, template)) {
    return res.status(400).json({ ok: false, error: 'Unknown email template.' });
  }
  const rule = EMAIL_RULES[template as TemplateKey];

  if (message !== undefined && message !== null && typeof message !== 'string') {
    return res.status(400).json({ ok: false, error: 'The message must be text.' });
  }
  const text = typeof message === 'string' ? message.trim() : '';
  if (text.length > EMAIL_MESSAGE_MAX) {
    return res.status(400).json({ ok: false, error: `Keep the message under ${EMAIL_MESSAGE_MAX} characters.` });
  }

  // Resolve the recipient from the record — the caller never supplies it.
  let email: string | null = null;
  let name = '';
  let status: string | null = null;
  try {
    if (typeof registrationId === 'string' && UUID_RE.test(registrationId)) {
      const { data, error } = await supabase
        .from('pending_registrations')
        .select('email, display_name, full_name, status')
        .eq('id', registrationId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      email = data?.email ?? null;
      name = data?.display_name || data?.full_name || '';
      status = data?.status ?? null;
    } else if (typeof userId === 'string' && UUID_RE.test(userId) && template === 'creator_approved') {
      // The legacy approval screen works on accounts with no application row.
      const { data, error } = await supabase
        .from('profiles')
        .select('email, full_name, approval_status')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      email = data?.email ?? null;
      name = data?.full_name || '';
      status = data?.approval_status ?? null;
    } else {
      return res.status(400).json({ ok: false, error: 'Which application is this about?' });
    }
  } catch (e) {
    console.error('[email/send] lookup failed:', (e as Error).message);
    return res.status(502).json({ ok: false, error: 'Could not look up that application just now.' });
  }

  if (!email) return res.status(404).json({ ok: false, error: 'No application with an email address was found.' });
  if (status !== rule.status) {
    return res.status(409).json({ ok: false, error: 'That email does not match the application\'s current decision.' });
  }

  const vars: Record<string, string> = { name: name.split(' ')[0] || 'there' };
  if (rule.message) vars[rule.message] = text;
  const built = EMAIL_TEMPLATES[template as TemplateKey](vars);

  const result = await sendEmail({
    to: email,
    subject: built.subject,
    html: built.html,
    from: FROM.notifications,
    replyTo: REPLY_TO,
  });

  // A failed send is reported, not thrown: the decision it describes has
  // already happened and must not be rolled back by a mail problem. The
  // address is not echoed back.
  return res.status(result.ok ? 200 : 502).json({ ok: result.ok, ...(result.ok ? {} : { error: result.error }) });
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
