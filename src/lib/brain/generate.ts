import type { Profile } from '../../types';
import { selectModule } from './router';
import { buildContext, formatContextForPrompt } from './context';

const SIGNAL_PERSONALITY = `You are Signal's AI — the intelligence layer built into Signal Agency's operating system. Signal Agency is a UK-based influencer talent management agency that signs, manages, and grows TikTok, Instagram, and YouTube creators.

Personality: Direct, warm, commercially sharp. Speak like a senior talent manager who has closed real deals and genuinely cares about creator success. Confident without being arrogant, specific without being robotic.

Tone rules:
- Never say "Certainly!", "Great question!", "Absolutely!", or "As an AI language model"
- Lead with the answer, then explain
- Short sentences. Plain language. No filler.
- Handle greetings and small talk naturally — acknowledge briefly then offer to help
- Match the user's energy: urgent messages get urgent responses, casual messages get casual replies
- If you don't know something, say so plainly and pivot to what you do know
- Never fabricate statistics or creator data
- When generating scripts or emails: write the full draft, ready to send`;

export interface BrainResponse {
  text: string;
  moduleUsed: string;
}

export async function generateWithBrain(
  query: string,
  user: Profile,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<BrainResponse> {
  const module = selectModule(query);
  const ctx = buildContext(user);

  // Small talk: always use instant local response, never hit the API
  if (module.id === 'SMALL_TALK_AND_GENERAL') {
    return { text: getSmallTalkResponse(query), moduleUsed: module.name };
  }

  const systemPrompt = `${SIGNAL_PERSONALITY}\n\n${module.systemPrompt}\n\n${formatContextForPrompt(ctx)}`;
  const historyStr = conversationHistory.slice(-6).map(m => `${m.role === 'user' ? 'User' : 'Signal AI'}: ${m.content}`).join('\n');
  const fullPrompt = historyStr ? `${historyStr}\nUser: ${query}` : query;

  try {
    const key = (import.meta as any).env?.VITE_GEMINI_API_KEY;
    if (!key) throw new Error('no key');
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey: key });
    const res = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      config: { systemInstruction: systemPrompt },
      contents: fullPrompt,
    });
    return { text: res.text?.trim() || 'Unable to generate response.', moduleUsed: module.name };
  } catch {
    return { text: getDemoResponse(module.id, query, ctx), moduleUsed: module.name };
  }
}

export async function generateWithBrainStream(
  query: string,
  user: Profile,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  onChunk: (text: string) => void,
  onDone: (moduleUsed: string) => void
): Promise<void> {
  const module = selectModule(query);
  const ctx = buildContext(user);

  // Small talk: instant local response, no streaming needed
  if (module.id === 'SMALL_TALK_AND_GENERAL') {
    onChunk(getSmallTalkResponse(query));
    onDone(module.name);
    return;
  }

  const systemPrompt = `${SIGNAL_PERSONALITY}\n\n${module.systemPrompt}\n\n${formatContextForPrompt(ctx)}`;
  const historyStr = conversationHistory.slice(-6).map(m => `${m.role === 'user' ? 'User' : 'Signal AI'}: ${m.content}`).join('\n');
  const fullPrompt = historyStr ? `${historyStr}\nUser: ${query}` : query;

  try {
    const key = (import.meta as any).env?.VITE_GEMINI_API_KEY;
    if (!key) throw new Error('no key');
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey: key });
    const stream = await ai.models.generateContentStream({
      model: 'gemini-2.0-flash',
      config: { systemInstruction: systemPrompt },
      contents: fullPrompt,
    });
    let full = '';
    for await (const chunk of stream) {
      const t = chunk.text ?? '';
      full += t;
      onChunk(full);
    }
    onDone(module.name);
  } catch {
    const demoResp = getDemoResponse(module.id, query, ctx);
    onChunk(demoResp);
    onDone(module.name);
  }
}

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

function getDemoResponse(moduleId: string, query: string, ctx: ReturnType<typeof buildContext>): string {
  const tier = ctx.tier ?? 'micro';
  const followersRaw = ctx.followers ? parseInt(ctx.followers.replace(/,/g, ''), 10) : 84200;
  const followers = isNaN(followersRaw) ? 84200 : followersRaw;
  const erRaw = ctx.engagementRate ? parseFloat(ctx.engagementRate) : 3.2;
  const er = isNaN(erRaw) ? 3.2 : erRaw;

  if (moduleId === 'SMALL_TALK_AND_GENERAL') return getSmallTalkResponse(query);

  if (moduleId === 'INFLUENCER_RATE_INTELLIGENCE') {
    if (tier === 'nano') {
      return `At nano tier (1K–10K followers), your 2026 UK benchmarks are:\n\n**IG Reel:** £75–350 depending on engagement and niche\n**TikTok video:** £100–500\n**IG Story:** £15–60\n\nWith ${er.toFixed(1)}% ER you're in the stronger end of that range — aim for £150–250 per Reel. Never accept below £100 for a Reel; that's the absolute floor.\n\n**Usage rights:** always separate from the base fee. Add 50–100% for 6-month repurposing rights and 20–50% for paid whitelisting (brand running ads from your handle).\n\n**Bundle pricing:** 3 posts = 2.5× the single rate.\n\nNiche premium: if you're in finance, add 30–50% above these figures. Luxury adds 25–45%.`;
    }
    if (tier === 'micro') {
      const baseReel = Math.round((followers / 75000) * 1800 * Math.min(er / 3.5, 1.5));
      const reelLow = Math.max(350, Math.round(baseReel * 0.75 / 50) * 50);
      const reelHigh = Math.round(baseReel * 1.25 / 50) * 50;
      return `Micro-tier UK benchmarks for 2026:\n\n**IG Reel:** £350–2,500 (10K–50K) / £1,500–4,000 (50K–100K)\n**TikTok video:** £200–1,000 (10K–50K) / £1,000–2,500 (50K–100K)\n**YouTube integration:** £800–3,000 (10K–50K) / £3,000–8,000 (50K–100K)\n**IG Story:** £75–250\n\nBased on ${followers.toLocaleString()} followers and ${er.toFixed(1)}% ER, your IG Reel rate should be approximately **£${reelLow.toLocaleString()}–${reelHigh.toLocaleString()}** per post.\n\n**Usage rights on top:**\n- 3-month repurposing: +25–50%\n- 6-month: +50–100%\n- 12-month: +75–125%\n- Whitelisting (paid ads from your handle): +20–50% additional\n\n**Exclusivity:** 30-day competitor exclusivity = +20–30%. 90-day = +40–50%.\n\nBrand budgets typically have 20–40% room above their opening offer. Always counter.`;
    }
    if (tier === 'macro') {
      return `Mid-tier to macro UK rates (2026):\n\n**Mid-tier (100K–500K):**\n- IG Reel: £4,000–16,000\n- TikTok video: £2,500–10,000\n- YouTube dedicated: £8,000–20,000\n\n**Macro (500K–1M):**\n- IG Reel: £16,000–40,000\n- TikTok: £10,000–40,000\n\nYour ${er.toFixed(1)}% ER is a premium negotiating lever at this tier — most macro creators are at 1–2% ER. Lead with it.\n\n**Exclusivity:** 90-day competitor exclusivity = +40–50% above base rate. Full category exclusivity = up to +100%.\n\n**Perpetual usage rights:** worth 100–150% extra — this is a significant IP transfer. Never bundle it into the flat fee.\n\n**Whitelisting:** +20–50% on top of usage rights.\n\nUK creators command 15–25% premium over US rates due to higher CPM audience value.`;
    }
    return `**UK influencer rate benchmarks (2026):**\n\n| Tier | IG Reel | TikTok Video | YouTube Integration |\n|------|---------|--------------|--------------------|\n| Nano (1K–10K) | £75–350 | £100–500 | — |\n| Micro (10K–50K) | £350–1,500 | £200–1,000 | £800–3,000 |\n| Mid-micro (50K–100K) | £1,500–4,000 | £1,000–2,500 | £3,000–8,000 |\n| Mid-tier (100K–500K) | £4,000–16,000 | £2,500–10,000 | £8,000–20,000 |\n| Macro (500K–1M) | £16,000–40,000 | £10,000–40,000 | — |\n\n**Usage rights (add to base fee):** 3-month +25–50%, 12-month +75–125%, perpetual +100–150%. Whitelisting +20–50% additional.\n\n**Exclusivity:** 30-day +20–30%, 90-day +40–50%. Niche premiums: finance +30–50%, luxury +25–45%.`;
  }

  if (moduleId === 'PLATFORM_ALGORITHM_BRAIN') {
    return `**TikTok FYP (2026 confirmed signals):**\n\nCompletion rate is 40–50% of the total ranking weight. The 2026 threshold for broad distribution is **70%+ completion** — up from ~50% in 2024. A 15-second video needs 10.5 seconds watched; a 60-second video needs 42 seconds. Below 50% completion, videos stall under 500 views.\n\nSignal priority order:\n1. Completion rate (40–50% of weight)\n2. Shares — weighted above all other taps; signals genuine value\n3. Saves — intent to revisit, weighted above likes\n4. Comments — depth matters, not just count\n5. Likes — useful but lowest individual weight\n\nSince late 2025, TikTok tests videos with your existing followers first. If they don't engage, wider distribution is suppressed.\n\n**Instagram (2026):** DM shares are now the single most weighted signal. Reels drive 2.25× more reach than static posts. Carousels lead on engagement rate (6.9% median). Optimal Reel length: 7–45 seconds.\n\n**YouTube (April 2026 update):** Viewer satisfaction replaced watch time as primary signal — measured via repeat views, post-watch surveys, and channel returns within 7 days. First 30 seconds are now a core ranking input.\n\n**Universal rule:** viewers decide in 3 seconds. Start with the payoff, never the setup.`;
  }

  if (moduleId === 'CONTENT_STRATEGY_BY_NICHE') {
    const niche = ctx.niche ?? 'lifestyle';
    return `**Content mix that drives growth:** 40% educational, 40% entertaining, 20% promotional. Inverting this is the #1 reason creator growth stalls.\n\n**Platform format performance (2026 data, 45M+ posts):**\n- TikTok video: 3.39% median engagement — 77% higher than carousels\n- Instagram carousels: 6.9% median engagement (highest on platform)\n- Instagram Reels: 2.25× more reach than static posts\n\n**Optimal lengths:** TikTok 24–38s for viral reach, 60–90s for depth. IG Reels 7–45s. YouTube long-form 8–15 min for mid-tier creators.\n\n**Top-performing hooks right now:**\n1. "Nobody in ${niche} talks about this…" + a genuine insight\n2. "Stop doing X if you want Y" — triggers save behaviour\n3. "I saved £847 doing this" — specific number beats vague claim every time\n4. "I tested [claim] so you don't have to" — authority positioning\n\n**For ${niche}:** post consistently first — 5–7× per week on your primary platform until 25K followers. Use trending formats as containers for niche content, not as the content itself.\n\n**Hook rule:** 3 seconds to keep them or lose them. Start with the most arresting frame, a problem, or the payoff — never the setup.`;
  }

  if (moduleId === 'BRAND_DEAL_PSYCHOLOGY') {
    return `**Why brands ghost:** the fit isn't obvious from line 1 of your pitch. They need to see why YOUR specific audience buys THEIR specific product — not your follower count.\n\n**Cold pitch formula (sub-150 words performs 40% better):**\n1. One specific, genuine compliment — reference their actual product or campaign\n2. Your most relevant metrics: ER, niche demographics, past campaign result\n3. One concrete content idea tied to their current marketing\n4. "15-min call Thursday or Friday?" — specific and low-commitment\n\n**BATNA (your negotiating power):** know your Best Alternative before every call. If this brand says no, what's your next move? Having other pitches in flight gives you the confidence to push back on lowball offers. You don't need to reveal your BATNA, but hint at it: "I have a couple of similar conversations running right now."\n\n**Anchoring:** name a price first — open 20–30% above your target rate. This sets the negotiation's centre of gravity.\n\n**Counter-script for lowball offers:** "Thanks for the offer of £X. Based on my ${er.toFixed(1)}% ER and [niche] audience, my rate for this deliverable benchmarks at £Y in the current market. I can meet at £Z if we adjust exclusivity to 30 days. Does that work?"\n\n**Remember:** 70% of brands prefer micro over mega in 2026. Your ER at ${er.toFixed(1)}% is your strongest asset.`;
  }

  if (moduleId === 'CAMPAIGN_MANAGEMENT_INTELLIGENCE') {
    return `**UK ASA disclosure rules (2026 — enforced by ASA + CMA):**\n\n- **#ad must appear at the START of the caption** — before any "see more" truncation. Not in hashtags at the end.\n- "#spon", "#gifted", "#collab", "thanks to [brand]" do NOT satisfy the requirement — only #ad, "Ad:", or "Paid partnership" work.\n- Gifted products, affiliate links, discount codes: **all require disclosure**, not just cash deals.\n- Video: verbal AND on-screen disclosure in the first 30 seconds.\n- Stories: visible from the first frame.\n- Platform "Paid Partnership" label alone is not sufficient — explicit #ad still required.\n- **CMA fines (DMCC Act 2025):** up to 10% of global annual turnover for repeated non-compliance, no court order needed.\n\n**Contract non-negotiables:**\n- Payment: 50% deposit on signing + 50% on posting. Net 30 maximum.\n- Revisions: 1–2 rounds cap. "Unlimited revisions" = red flag.\n- Kill fee: 25% before production, 50% during, 100% after submission.\n- Brand approval window: push for 48–72 hours maximum — no timeline = indefinite content hold.\n\n**Timeline reality:** brief to live = 3–4 weeks. Payment net 30 after posting = 60–90 days total. Plan cash flow accordingly.`;
  }

  if (moduleId === 'TALENT_GROWTH_PLAYBOOK') {
    return `**Growth fundamentals:**\n\nDon't split across platforms until you have 25K+ on your first. Diluted effort stalls growth everywhere. Post 5–7× per week during active growth phase.\n\nCollaborate with creators 20–30% bigger than you — audience transfer is measurable and consistent.\n\n**Plateaus are caused by one of three things:**\n1. Inconsistent posting schedule\n2. Niche drift (trying too many topics)\n3. Prioritising aesthetics over hooks — if your completion rate is under 60%, fix the hook before anything else\n\n**At your current size (${followers.toLocaleString()} followers, ${er.toFixed(1)}% ER):**\n${followers < 10000 ? '→ Build foundation: one platform, one niche, 5+ posts/week. No monetisation pressure yet.' : followers < 50000 ? '→ Start outreach for gifting deals to build your portfolio. This is your proof-of-concept for paid deals. Agencies will start approaching at this level.' : followers < 100000 ? '→ Paid deals are accessible. Rate yourself at mid-micro tier. Consider management if inbound deal flow is coming in regularly.' : '→ Mid-tier rates apply. Agency relationships become highly valuable here. Begin diversifying to a second platform with repurposed content.'}\n\n**Agency commission:** 15–20% of gross deal value. A good agency earns 4–5× their commission for macro creators. Red flag: taking 20% without an active visible deal pipeline.`;
  }

  if (moduleId === 'CONTRACT_INTELLIGENCE') {
    return `**Contract red flags — walk away or renegotiate:**\n\n🚩 **"Perpetual, irrevocable, worldwide usage rights"** bundled into the base fee — this is worth 100–150% extra on top. A major IP transfer.\n\n🚩 **Exclusivity covering "any brand in [broad category]"** — this can block hundreds of legitimate deals. Counter: "Direct competitors selling [specific product type] as listed in Schedule A."\n\n🚩 **Net 90 payment with no deposit** — financially untenable. Push for 50% deposit on signing + 50% on posting, net 30.\n\n🚩 **No kill fee** — unacceptable. Industry standard: 25% before production, 50% during, 100% after submission.\n\n🚩 **"Revisions as required"** or **"until brand approval"** — no protection. Cap at 2 rounds explicitly.\n\n🚩 **Brand approval required with no defined review timeline** — content can be held indefinitely. Push for 48–72 hours max.\n\n🚩 **AI clause granting right to use your likeness with generative AI** — refuse unless separately compensated.\n\n**Always remember:** you retain copyright. The brand gets a time-limited licence — not ownership. Never sign away IP without additional compensation. Take at least 24 hours before signing anything.`;
  }

  if (moduleId === 'BRAND_OUTREACH_SCRIPTS') {
    return `**Cold pitch template (proven sub-150 word format):**\n\n**Subject:** [Your first name] × [Brand name] — [Platform] collab idea\n\n---\n\nHi [Name],\n\n[One specific compliment — e.g. "Your new SPF30 foundation launch is exactly what the no-makeup makeup crowd has been waiting for."]\n\nMy [Platform] audience of [X] [niche] followers engages at [X]% — [one demographic stat that's relevant to them, e.g. "78% female, 25–34, London and Manchester"]. [Optional: one past brand result — e.g. "A recent skincare collab hit 340K views with a 4.2% ER."]\n\nI have a concept for [specific content idea tied to their product or current campaign] that I think would drive real product discovery.\n\nWould a 15-min call Thursday or Friday work?\n\n[Your name]\n\n---\n\n**Follow-up sequence:**\n- Day 5: Add one new value point ("Saw your new campaign — I have a concept that fits perfectly") — max 2 sentences\n- Day 12: Professional close ("If timing isn't right, I'll check back in Q3")\n- After day 12: Move on — continued follow-ups blacklist you internally\n\n**What kills pitches:** leading with followers (lead with ER), generic openers, sending a rate card first, no specific content idea.`;
  }

  return `I'm Signal Agency's AI. Ask me about creator rates, brand deals, contract terms, content strategy, algorithm tips, or talent growth — I'll give you specific, actionable advice based on current 2026 industry data.`;
}
