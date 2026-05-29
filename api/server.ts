import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';

const app = express();
app.use(express.json());

// Dev CORS — allow frontend on any port to call the API
app.use((_req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (_req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const supabase = createClient(
  process.env.SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder'
);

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
  moduleSystemPrompt?: string; // static expert knowledge — gets prompt-cached
  userContext?: string;        // dynamic user data — not cached
  system?: string;             // legacy: full system string from runAI()
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userId?: string;
}

function buildSystemBlocks(req: AIRequest): Anthropic.TextBlockParam[] {
  // Structured path: separate static (cacheable) from dynamic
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
  // Legacy path: single system string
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

// ── POST /api/ai  (non-streaming) ────────────────────────────────
app.post('/api/ai', async (req, res) => {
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

  // Gemini fallback
  try {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      const systemText = body.moduleSystemPrompt
        ? `${SIGNAL_PERSONALITY}\n\n${body.moduleSystemPrompt}${body.userContext ? '\n\n' + body.userContext : ''}`
        : body.system || SIGNAL_PERSONALITY;
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemText }] },
            contents: [{ parts: [{ text: body.prompt }] }],
          }),
        }
      );
      const data = await response.json() as any;
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return res.json({ text });
    }
  } catch (err) {
    console.error('[Signal AI] Gemini fallback error:', err);
  }

  res.status(503).json({ error: 'No AI provider configured' });
});

// ── POST /api/ai/stream  (SSE streaming) ─────────────────────────
app.post('/api/ai/stream', async (req, res) => {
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

// ── GET /api/research  (AI-generated intelligence brief) ─────────
app.get('/api/research', async (_req, res) => {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return res.json({ status: 'demo_mode', items: [] });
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
      messages: [{ role: 'user', content: `Generate today's intelligence brief for Signal Agency. Today is ${new Date().toISOString().split('T')[0]}.` }],
    });
    const raw = response.content[0].type === 'text' ? response.content[0].text.trim() : '[]';
    const items = JSON.parse(raw.replace(/^```json\n?|```$/g, '').trim());
    return res.json({ status: 'live', items });
  } catch (err) {
    console.error('[Signal AI] Research error:', err);
    return res.json({ status: 'error', items: [] });
  }
});

// ── GET /api/deal-tracker ─────────────────────────────────────────
app.get('/api/deal-tracker', async (_req, res) => {
  try {
    const { data, error } = await supabase.from('active_campaigns').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ deals: data || [] });
  } catch {
    res.json({ deals: [], note: 'Supabase not configured — running in demo mode' });
  }
});

// ── GET /api/health ───────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({
  status: 'ok',
  service: 'Signal Agency API',
  claude: Boolean(process.env.ANTHROPIC_API_KEY),
  supabase: Boolean(process.env.SUPABASE_URL),
}));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Signal API running on port ${PORT}`));

export default app;
