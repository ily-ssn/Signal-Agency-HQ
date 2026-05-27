import express from 'express';
import { createClient } from '@supabase/supabase-js';

const app = express();
app.use(express.json());

const supabase = createClient(
  process.env.SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder'
);

const SIGNAL_PERSONALITY = `You are Signal Agency's AI — built into the agency's operating system. Signal Agency manages influencer creators across TikTok, Instagram, YouTube. Be direct, commercial, strategic. Speak like a senior talent manager.`;

// ── POST /api/ai ──────────────────────────────────────────────
app.post('/api/ai', async (req, res) => {
  try {
    const { prompt, system, userId } = req.body as { prompt: string; system?: string; userId?: string };
    if (!prompt) return res.status(400).json({ error: 'prompt required' });

    // Try Anthropic Claude first
    const anthropicKey = process.env.ANTHROPIC_API_KEY;
    if (anthropicKey) {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 1024,
          system: system || SIGNAL_PERSONALITY,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      const data = await response.json() as any;
      if (data.content?.[0]?.text) {
        return res.json({ text: data.content[0].text });
      }
    }

    // Fallback: Gemini
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system || SIGNAL_PERSONALITY }] },
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );
      const data = await response.json() as any;
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return res.json({ text });
    }

    res.status(503).json({ error: 'No AI provider configured' });
  } catch (err) {
    res.status(500).json({ error: 'AI request failed' });
  }
});

// ── GET /api/research ─────────────────────────────────────────
// Daily research agent — would use Tavily in production
app.get('/api/research', async (_req, res) => {
  const topics = [
    { query: 'TikTok Instagram YouTube algorithm changes 2025', category: 'platform_update' },
    { query: 'influencer marketing brand budgets spend trends 2025', category: 'rate_learning' },
    { query: 'influencer agency talent management news this week', category: 'industry_news' },
    { query: 'viral content trends TikTok Instagram creators 2025', category: 'content_learning' },
    { query: 'brand sponsorship influencer deal partnership news this week', category: 'brand_deal' },
  ];

  // In production: call Tavily API for each topic, summarize with Claude/Gemini, store in Supabase brain_research table
  // For now return the topics structure
  res.json({
    message: 'Research agent — configure TAVILY_API_KEY to enable live research',
    topics,
    status: 'demo_mode',
  });
});

// ── GET /api/deal-tracker ─────────────────────────────────────
app.get('/api/deal-tracker', async (_req, res) => {
  try {
    const { data, error } = await supabase.from('active_campaigns').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ deals: data || [] });
  } catch {
    res.json({ deals: [], note: 'Supabase not configured — running in demo mode' });
  }
});

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'Signal Agency API' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Signal API running on port ${PORT}`));

export default app;
