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
  const followers = typeof ctx.followers === 'number' ? ctx.followers : 84200;
  const er = typeof ctx.engagementRate === 'number' ? ctx.engagementRate : 3.2;

  if (moduleId === 'SMALL_TALK_AND_GENERAL') return getSmallTalkResponse(query);

  if (moduleId === 'INFLUENCER_RATE_INTELLIGENCE') {
    if (tier === 'nano') return `At nano tier (under 10K followers), your IG Reel rate should be £40–240 depending on engagement. With ${er.toFixed(1)}% ER you're likely in the £120–200 range. TikTok videos: £160–800. Never accept below £80 for a Reel at your size — that's the absolute floor. For bundles, charge 2.5× the single-post rate for 3 posts. Usage rights add 50–100% on top.`;
    if (tier === 'micro') return `Micro-tier (10K–100K) UK benchmarks for 2026: IG Reel £400–4,000, TikTok video £160–1,600, YouTube mid-roll £960–2,000. At ${followers.toLocaleString()} followers with ${er.toFixed(1)}% ER, your IG Reel rate should be around £${Math.round((followers / 100000) * 2800 * (er / 3.5)).toLocaleString()}. Bundle 3 posts at 2.5× single rate. Always separate usage rights — add 50–100% for 6-month repurposing and 20–50% for paid whitelisting.`;
    if (tier === 'macro') return `Mid-tier to macro (100K–500K) UK rates: IG Reel £4,000–16,000, TikTok £1,600–8,000. Your ER of ${er.toFixed(1)}% is a strong negotiating lever — brands care more about this than raw reach. Exclusivity adds 40–50% for 90 days. Paid media whitelisting adds 20–50% on top of usage rights. Reject any deal that bundles perpetual rights into the flat fee — that's worth 100–150% extra.`;
    return `Influencer rate benchmarks (UK, 2026): Nano IG Reel £40–240, Micro IG Reel £400–4,000, Mid-tier £4,000–16,000, Macro £8,000–40,000. Usage rights: +25–50% for 3 months, +75–125% for 12 months, +100–150% perpetual. Exclusivity: +20–30% for 30 days, +40–50% for 90 days. Niche premiums: finance +30–50%, luxury +25–45%.`;
  }

  if (moduleId === 'PLATFORM_ALGORITHM_BRAIN') {
    return `TikTok FYP priority (in order): completion rate → shares → comments → likes. A 70%+ completion rate is what triggers broad distribution — this is the metric to obsess over. Best post times: 6–10am or 7–11pm in your audience's timezone.\n\nInstagram: Reels drive discovery (3–5/week, 15–45 seconds). Stories maintain audience relationship (1–3/day). Carousels get the highest saves — use them for educational/evergreen content.\n\nHook rule: 3 seconds to capture or lose the viewer. Start with the payoff, a problem, or your most arresting frame — never the setup.`;
  }

  if (moduleId === 'CONTENT_STRATEGY_BY_NICHE') {
    return `Content mix that works: 40% educational, 40% entertaining, 20% promotional. Inverting this ratio is the single most common reason creator growth stalls.\n\nTop-performing hook patterns right now:\n1. "Nobody in [niche] talks about this…" + a genuine insight\n2. "Stop doing X if you want Y"\n3. "I tested [claim] so you don't have to"\n\nFor your niche (${ctx.niche ?? 'lifestyle'}): post consistently first — 5–7× per week on your primary platform until you hit 25K, then you can start diversifying. Use trends as containers for your niche content, not as the content itself.`;
  }

  if (moduleId === 'BRAND_DEAL_PSYCHOLOGY') {
    return `Brands ghost when the fit isn't obvious from line 1 of your pitch. Lead with why YOUR specific audience buys THEIR specific product — not your follower count.\n\nCold pitch formula: specific compliment → audience fit stats → one concrete content idea → "15-min call Thursday or Friday?". Under 150 words.\n\nFollow-up: day 5 (add one new value point), day 12 (close the loop professionally). After day 12, move on — repeat follow-ups damage your brand.\n\nRemember: 70% of brands in 2026 prefer micro over mega creators. Your engagement rate at ${er.toFixed(1)}% is your strongest asset — lead with it.`;
  }

  if (moduleId === 'CAMPAIGN_MANAGEMENT_INTELLIGENCE') {
    return `FTC disclosure rules: must appear in the first line of caption — not after "read more". Platform-native paid-partnership tags are required PLUS explicit text ("#ad" or "Paid partnership"). Tags alone got brands fined £90M+ in 2025.\n\nContract essentials: net 30 payment (not net 90), 1–2 revision rounds max (unlimited = red flag), kill fee clause (50% after production starts, 100% after submission), usage rights specified in writing.\n\nTimeline reality: brief to live content = 3–4 weeks. Payment net 30 after posting = 60–90 days total from first contact to cash. Plan accordingly.`;
  }

  if (moduleId === 'TALENT_GROWTH_PLAYBOOK') {
    return `Growth fundamentals: one platform, one niche, 5–7× per week until 25K followers. Don't spread across platforms before that — diluted effort stalls growth everywhere.\n\nCollaboration: work with creators 20–30% bigger than you. The audience transfer is measurable and consistent.\n\nFor agency management: standard commission is 15–20% of gross deal value. A good agency gets you deals you couldn't land alone, provides transparent deal flow, and does regular strategy check-ins. Red flag: an agency that takes commission without showing active deal pipeline.\n\nYou're at ${followers.toLocaleString()} followers with ${er.toFixed(1)}% ER — you're in range for paid brand deals. Focus on building your deal portfolio now.`;
  }

  if (moduleId === 'CONTRACT_INTELLIGENCE') {
    return `Contract red flags to walk away from:\n• Unlimited or perpetual usage rights in the base fee (should cost 100–150% extra)\n• Vague exclusivity covering "any brand in the category" (define it narrowly: direct competitors only)\n• Net 90 payment with no deposit (push for 50% upfront)\n• No kill fee (you deserve 50% if they cancel after production starts)\n• No revision limit ("unlimited revisions" = no protection)\n\nYou retain copyright. The brand gets a license — not ownership. Never sign away IP without additional compensation. Always get a review period of at least 24 hours before signing anything.`;
  }

  if (moduleId === 'BRAND_OUTREACH_SCRIPTS') {
    return `Here's a cold pitch template:\n\n**Subject:** [Your name] × [Brand name] — [Platform] collab idea\n\n"Hi [Name],\n\n[Specific compliment about a product, campaign, or post — not generic].\n\nMy audience of [X] [niche] followers on [Platform] is [X]% [relevant demographic] with [X]% engagement. [One stat about audience fit, e.g. 'beauty purchasers, avg 2× per month'].\n\nI have a concept for [specific content idea tied to their current campaign/product] that I think would land really well.\n\nWould a 15-min call Thursday or Friday work?\n\n[Your name]"\n\nFollow up on day 5 with one new value point. Close the loop professionally on day 12.`;
  }

  return `I'm Signal Agency's AI. Ask me about creator rates, brand deals, contract terms, content strategy, algorithm tips, or talent growth — I'll give you specific, actionable advice based on current 2026 industry data.`;
}
