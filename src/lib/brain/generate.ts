import type { Profile } from '../../types';
import { selectModule } from './router';
import { buildContext, formatContextForPrompt } from './context';
import { supabase } from '../supabaseClient';

export interface BrainResponse {
  text: string;
  moduleUsed: string;
  /**
   * True when /api/ai could not be reached and this is the built-in guidance
   * rather than live analysis.
   *
   * It used to be indistinguishable. A creator asking for an earnings
   * forecast got a pre-written answer with no sign it was not a reading of
   * their numbers — and the rule for this product is that a thing which is
   * not working says so rather than pretending.
   */
  offline?: boolean;
}

/** Shown wherever an offline answer is rendered, so nobody mistakes it. */
export const OFFLINE_NOTE =
  'Signal\u2019s assistant is unreachable right now, so this is general guidance rather than a reading of your own numbers.';

function makeAbortSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) return { Authorization: `Bearer ${session.access_token}` };
  } catch {}
  return {};
}

// ── Non-streaming ─────────────────────────────────────────────────
export async function generateWithBrain(
  query: string,
  user: Profile,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<BrainResponse> {
  const module = selectModule(query);
  const ctx = buildContext(user);

  if (module.id === 'SMALL_TALK_AND_GENERAL') {
    return { text: getSmallTalkResponse(query), moduleUsed: module.name };
  }

  const history = conversationHistory.slice(-10);
  const userContext = formatContextForPrompt(ctx);

  try {
    const headers = await getAuthHeader();
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ prompt: query, moduleSystemPrompt: module.systemPrompt, userContext, history }),
      signal: makeAbortSignal(20000),
    });
    if (res.ok) {
      const { text } = await res.json();
      if (text) return { text, moduleUsed: module.name };
    }
  } catch {}

  return { text: getDemoResponse(module.id, query, ctx), moduleUsed: module.name, offline: true };
}

// ── Streaming ─────────────────────────────────────────────────────
export async function generateWithBrainStream(
  query: string,
  user: Profile,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  onChunk: (text: string) => void,
  onDone: (moduleUsed: string) => void
): Promise<void> {
  const module = selectModule(query);
  const ctx = buildContext(user);

  if (module.id === 'SMALL_TALK_AND_GENERAL') {
    onChunk(getSmallTalkResponse(query));
    onDone(module.name);
    return;
  }

  const history = conversationHistory.slice(-10);
  const userContext = formatContextForPrompt(ctx);

  try {
    const headers = await getAuthHeader();
    const res = await fetch('/api/ai/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ prompt: query, moduleSystemPrompt: module.systemPrompt, userContext, history }),
      signal: makeAbortSignal(30000),
    });

    if (!res.ok || !res.body) throw new Error('stream unavailable');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const payload = line.slice(6).trim();
        if (payload === '[DONE]' || !payload) continue;
        try {
          const { text, error } = JSON.parse(payload);
          if (error) throw new Error(error);
          if (text) { accumulated += text; onChunk(accumulated); }
        } catch {}
      }
    }

    if (accumulated) { onDone(module.name); return; }
  } catch {}

  // The assistant is unreachable. The built-in guidance is still worth
  // showing — it is computed from this creator's own following and
  // engagement — but it is labelled, not passed off as live analysis.
  onChunk(`${OFFLINE_NOTE}\n\n${getDemoResponse(module.id, query, ctx)}`);
  onDone(module.name);
}

// ── Small talk ────────────────────────────────────────────────────
function getSmallTalkResponse(query: string): string {
  const lq = query.toLowerCase().trim();
  if (lq.match(/^(hi|hey|hello|hiya|yo|sup)\b/)) return "Hey! What can I help you with?";
  if (lq.match(/how are you|how're you|how r u/)) return "Doing well, thanks! What's on your mind?";
  if (lq.match(/good morning|morning/)) return "Morning! What are we working on today?";
  if (lq.match(/good evening|good night|evening/)) return "Evening! What can I help with?";
  if (lq.match(/good afternoon|afternoon/)) return "Hey! What can I help with?";
  if (lq.match(/thank(s| you)|cheers|ta\b/)) return "Happy to help. Anything else you need?";
  if (lq.match(/you'?re? (amazing|great|awesome|the best|brilliant)/)) return "Glad it was useful! What else can I help with?";
  if (lq.match(/who are you|what are you|are you (real|a bot|an ai|human)/)) return "I'm Signal's AI — built specifically for influencer management. I won't pretend to be human, but I can answer most things a senior talent manager would. What do you need?";
  if (lq.match(/what can you (do|help|assist)/)) return "Rates and deal benchmarks, brand pitch strategy, outreach scripts, contract red flags, content strategy, algorithm tips, and creator growth plans. What are you working on?";
  if (lq.match(/tell me a joke|joke/)) return "Why did the influencer bring a ladder to the photoshoot? To reach a higher audience. Now — what can I actually help with?";
  if (lq.match(/bye|goodbye|see you|later|gotta go/)) return "Take care. Come back whenever you need anything.";
  if (lq.match(/ok(ay)?|got it|makes sense|understood|cool|sounds good/)) return "Got it — let me know if you need anything else.";
  if (lq.match(/wow|amazing|incredible|that'?s? (great|good|helpful|perfect)/)) return "Glad that helps! Anything else?";
  if (lq.match(/never mind|nvm|forget it|ignore that/)) return "No problem. Come back whenever you're ready.";
  if (lq.match(/test(ing)?|hello\?|is (this|anyone) there/)) return "I'm here. What can I help you with?";
  if (lq.match(/bored|nothing to do/)) return "Let's find something useful! Want rate advice, a pitch draft, contract tips, or content ideas?";
  if (lq.match(/surprise me|random/)) return "Did you know that 70% of brands in 2026 prefer micro-influencers over mega for most campaigns — and micro creators at 7% ER routinely outperform macros at 1.5%? Want to dig into strategy around that?";
  return "I'm built for influencer and agency questions — rates, deals, strategy, contracts, growth. What do you need help with?";
}

// ── Demo fallback ─────────────────────────────────────────────────
function getDemoResponse(moduleId: string, query: string, ctx: ReturnType<typeof buildContext>): string {
  const tier = ctx.tier ?? 'micro';
  const followersRaw = ctx.followers ? parseInt(ctx.followers.replace(/,/g, ''), 10) : 84200;
  const followers = isNaN(followersRaw) ? 84200 : followersRaw;
  const erRaw = ctx.engagementRate ? parseFloat(ctx.engagementRate) : 3.2;
  const er = isNaN(erRaw) ? 3.2 : erRaw;

  if (moduleId === 'SMALL_TALK_AND_GENERAL') return getSmallTalkResponse(query);

  if (moduleId === 'INFLUENCER_RATE_INTELLIGENCE') {
    if (tier === 'nano') {
      return `At nano tier (1K–10K followers), your 2026 UK benchmarks are:\n\n**IG Reel:** £75–350 depending on engagement and niche\n**TikTok video:** £100–500\n**IG Story:** £15–60\n\nWith ${er.toFixed(1)}% ER you're in the stronger end of that range — aim for £150–250 per Reel. Never accept below £100 for a Reel; that's the absolute floor.\n\n**Usage rights:** always separate from the base fee. Add 50–100% for 6-month repurposing rights and 20–50% for paid whitelisting.\n\n**Bundle pricing:** 3 posts = 2.5× the single rate.`;
    }
    if (tier === 'micro') {
      const baseReel = Math.round((followers / 75000) * 1800 * Math.min(er / 3.5, 1.5));
      const reelLow = Math.max(350, Math.round(baseReel * 0.75 / 50) * 50);
      const reelHigh = Math.round(baseReel * 1.25 / 50) * 50;
      return `Micro-tier UK benchmarks for 2026:\n\n**IG Reel:** £350–2,500 (10K–50K) / £1,500–4,000 (50K–100K)\n**TikTok video:** £200–1,000 (10K–50K) / £1,000–2,500 (50K–100K)\n**YouTube integration:** £800–3,000 (10K–50K) / £3,000–8,000 (50K–100K)\n\nBased on ${followers.toLocaleString('en-GB')} followers and ${er.toFixed(1)}% ER, your IG Reel rate should be approximately **£${reelLow.toLocaleString('en-GB')}–${reelHigh.toLocaleString('en-GB')}** per post.\n\n**Usage rights on top:** 3-month +25–50%, 6-month +50–100%, whitelisting +20–50%.\n\nBrand budgets typically have 20–40% room above their opening offer. Always counter.`;
    }
    return `**UK influencer rate benchmarks (2026):**\n\n| Tier | IG Reel | TikTok Video |\n|------|---------|-------------- |\n| Nano (1K–10K) | £75–350 | £100–500 |\n| Micro (10K–50K) | £350–1,500 | £200–1,000 |\n| Mid-micro (50K–100K) | £1,500–4,000 | £1,000–2,500 |\n| Mid-tier (100K–500K) | £4,000–16,000 | £2,500–10,000 |\n| Macro (500K–1M) | £16,000–40,000 | £10,000–40,000 |\n\n**Usage rights (add to base):** 3-month +25–50%, 12-month +75–125%, perpetual +100–150%.`;
  }

  if (moduleId === 'PLATFORM_ALGORITHM_BRAIN') {
    return `**TikTok FYP (2026 confirmed signals):**\n\nCompletion rate accounts for 40–50% of ranking weight. The threshold for broad distribution is 70%+ completion. Below 50%, videos stall under 500 views.\n\nSignal priority: completion → shares → saves → comments → likes.\n\n**Instagram (2026):** DM shares are the most weighted single signal. Reels drive 2.25× more reach than static. Optimal Reel: 7–45 seconds.\n\n**YouTube (2026):** Viewer satisfaction replaced watch time. First 30 seconds are now a core ranking input.\n\n**Universal rule:** viewers decide in 3 seconds. Start with the payoff, never the setup.`;
  }

  if (moduleId === 'BRAND_DEAL_PSYCHOLOGY') {
    return `**Why brands ghost:** the fit isn't obvious from line 1. They need to see why YOUR audience buys THEIR product.\n\n**Cold pitch formula:**\n1. One specific, genuine compliment about their product\n2. Your most relevant metrics: ER, niche demographics, past campaign result\n3. One concrete content idea tied to their current marketing\n4. "15-min call Thursday or Friday?" — specific and low-commitment\n\n**Counter-script for lowball offers:** "Based on my ${er.toFixed(1)}% ER and [niche] audience, my rate benchmarks at £Y. I can meet at £Z if we adjust exclusivity to 30 days. Does that work?"`;
  }

  if (moduleId === 'CONTENT_STRATEGY_BY_NICHE') {
    return `**Content mix:** 40% educational, 40% entertaining, 20% promotional. Inverting this kills growth.\n\n**Top-performing hooks (2026):**\n1. "Nobody in [niche] talks about this…" + a genuine insight\n2. "Stop doing X if you want Y" — triggers save behaviour\n3. "I saved £847 doing this" — specific number beats vague claim\n4. "I tested [claim] so you don't have to" — authority positioning\n\n**Platform sweet spots:** TikTok 24–38s for reach, IG Reels 7–45s, YouTube 8–15 min for mid-tier.`;
  }

  if (moduleId === 'CAMPAIGN_MANAGEMENT_INTELLIGENCE') {
    return `**UK ASA disclosure rules (2026):**\n\n- **#ad must appear at the START** of the caption — not buried in hashtags\n- Gifted products, affiliate links, discount codes: all require disclosure\n- Video: verbal AND on-screen disclosure in the first 30 seconds\n\n**Contract non-negotiables:** 50% deposit on signing + 50% on posting. 1–2 revision rounds max. Kill fee: 25% before production, 50% during, 100% after submission. Brand approval window: 48–72 hours maximum.`;
  }

  if (moduleId === 'TALENT_GROWTH_PLAYBOOK') {
    return `**Growth fundamentals:**\n\nDon't split across platforms until you have 25K+ on your first. Post 5–7× per week during active growth.\n\n**Plateaus are caused by:**\n1. Inconsistent posting schedule\n2. Niche drift\n3. Aesthetics over hooks — fix completion rate first\n\n**At ${followers.toLocaleString('en-GB')} followers, ${er.toFixed(1)}% ER:**\n${followers < 10000 ? '→ Build foundation: one platform, one niche, 5+ posts/week.' : followers < 50000 ? '→ Start outreach for gifting deals. This is your proof-of-concept for paid deals.' : followers < 100000 ? '→ Paid deals are accessible. Rate yourself at mid-micro tier.' : '→ Mid-tier rates apply. Begin diversifying to a second platform.'}`;
  }

  if (moduleId === 'CONTRACT_INTELLIGENCE') {
    return `**Contract red flags — walk away or renegotiate:**\n\n🚩 **"Perpetual, irrevocable, worldwide usage rights"** bundled into the base fee — worth 100–150% extra\n🚩 **Exclusivity covering "any brand in [broad category]"** — counter with a specific named-competitor list\n🚩 **Net 90 payment with no deposit** — push for 50% deposit + 50% on posting, net 30\n🚩 **No kill fee** — industry standard: 25% before production, 50% during, 100% after submission\n🚩 **"Revisions as required"** — cap at 2 rounds explicitly\n🚩 **AI clause granting use of your likeness** — refuse unless separately compensated`;
  }

  if (moduleId === 'BRAND_OUTREACH_SCRIPTS') {
    return `**Cold pitch template (sub-150 word format):**\n\n**Subject:** [Your first name] × [Brand name] — [Platform] collab idea\n\nHi [Name],\n\n[One specific compliment about their product or campaign.]\n\nMy [Platform] audience of [X] [niche] followers engages at [X]% — [one relevant demographic stat]. [Optional: one past brand result.]\n\nI have a concept for [specific content idea tied to their product] that I think would drive real product discovery.\n\nWould a 15-min call Thursday or Friday work?\n\n[Your name]\n\n**Follow-up:** Day 5: one new value point (2 sentences). Day 12: professional close. After day 12: move on — continued follow-ups blacklist you internally.`;
  }

  return `I'm Signal Agency's AI. Ask me about creator rates, brand deals, contract terms, content strategy, algorithm tips, or talent growth.`;
}
