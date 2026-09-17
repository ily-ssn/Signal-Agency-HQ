import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { rateLimit } from 'express-rate-limit';

const app = express();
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

function buildMessages(req: AIRequest): Anthropic.MessageParam[] {
  const history: Anthropic.MessageParam[] = (req.history ?? []).slice(-10).map(m => ({
    role: m.role,
    content: m.content,
  }));
  return [...history, { role: 'user', content: req.prompt }];
}

// ── POST /api/ai  (non-streaming) ────────────────────────────────────────────
app.post('/api/ai', aiLimiter, verifyAuth, async (req, res) => {
  const body = req.body as AIRequest;
  if (!body.prompt) return res.status(400).json({ error: 'prompt required' });

  try {
    if (process.env.ANTHROPIC_API_KEY) {
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1500,
        system: buildSystemBlocks(body) as Anthropic.TextBlockParam[],
        messages: buildMessages(body),
      });
      const text = response.content[0].type === 'text' ? response.content[0].text : '';
      return res.json({ text });
    }
  } catch (err) {
    console.error('[Signal AI] Claude error:', err);
  }

  res.status(503).json({ error: 'No AI provider configured' });
});

// ── POST /api/ai/stream  (SSE streaming) ─────────────────────────────────────
app.post('/api/ai/stream', aiLimiter, verifyAuth, async (req, res) => {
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
app.get('/api/research', generalLimiter, verifyAuth, async (_req, res) => {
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
    return res.json({ status: 'error', items: [] });
  }
});

// ── POST /api/tavily/search ───────────────────────────────────────────────────
app.post('/api/tavily/search', aiLimiter, verifyAuth, async (req, res) => {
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
app.post('/api/youtube/search', aiLimiter, verifyAuth, async (req, res) => {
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

// ── GET /api/deal-tracker ─────────────────────────────────────────────────────
app.get('/api/deal-tracker', generalLimiter, verifyAuth, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('active_campaigns').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ deals: data || [] });
  } catch {
    res.json({ deals: [], note: 'Supabase not configured — running in demo mode' });
  }
});

// ── GET /api/health ───────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({
  status: 'ok',
  service: 'Signal Agency API',
  claude: Boolean(process.env.ANTHROPIC_API_KEY),
  supabase: Boolean(process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('placeholder')),
}));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Signal API running on port ${PORT}`));

export default app;
