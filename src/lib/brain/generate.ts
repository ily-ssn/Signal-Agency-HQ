import type { Profile } from '../../types';
import { selectModule } from './router';
import { buildContext, formatContextForPrompt } from './context';

const SIGNAL_PERSONALITY = `You are Signal Agency's AI — built into the agency's operating system. Signal Agency manages influencer creators across TikTok, Instagram, YouTube. Personality: direct, commercial, strategic. Speak like a senior talent manager who has closed real deals. Be concise — 3-5 sentences unless generating a document.`;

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
    return { text: getDemoResponse(module.id, ctx), moduleUsed: module.name };
  }
}

function getDemoResponse(moduleId: string, ctx: ReturnType<typeof buildContext>): string {
  if (moduleId === 'INFLUENCER_RATE_INTELLIGENCE') return ctx.tier === 'micro' ? `As a micro creator (${ctx.followers} total followers), your baseline IG reel rate should be £300–1,500 depending on engagement. With ${ctx.engagementRate} engagement, you're in the upper range — don't accept below £600 for a reel. Bundle deals: 3 posts = 2.5× single rate.` : `Rate benchmarks: Micro (10K–100K): IG reels £300–1,500. Mid-tier (100K–500K): £1,500–5,000. Always add 50% for exclusivity and 25-75% for extended usage rights.`;
  if (moduleId === 'PLATFORM_ALGORITHM_BRAIN') return `Algorithm tip: watch completion rate is the #1 signal on TikTok. If your first 3 seconds don't hook, completion drops and reach dies. On Instagram, saves outrank likes — create content people want to revisit.`;
  if (moduleId === 'CONTENT_STRATEGY_BY_NICHE') return `Best-performing hook right now: "Nobody in [niche] talks about this…" + a genuine insight. For a 30-day plan: 40% educational, 40% entertaining, 20% promotional. Post when your audience is most active.`;
  if (moduleId === 'BRAND_DEAL_PSYCHOLOGY') return `Brands ghost when the fit isn't clear from the first line of your pitch. Lead with why YOUR audience buys THEIR product — not your follower count. Follow up once on day 5, then close the loop on day 12.`;
  if (moduleId === 'CAMPAIGN_MANAGEMENT_INTELLIGENCE') return `Before posting any sponsored content: FTC disclosure must be in the first line, UTM links must be live and tested, and brand approval must be confirmed in writing. Report ER, reach, and link clicks within 48h of posting.`;
  if (moduleId === 'TALENT_GROWTH_PLAYBOOK') return `At the micro stage, growth comes from consistency and collaboration. Post 5–7× per week on your primary platform. Collab with creators 20–30% bigger than you. Don't spread across platforms until you hit 25K on your first one.`;
  if (moduleId === 'CONTRACT_INTELLIGENCE') return `Key contract red flags: unlimited usage rights (cap at 12 months), net 90 payment terms (standard is net 14–30), no kill fee clause. Always get a signed contract before creating any content.`;
  if (moduleId === 'BRAND_OUTREACH_SCRIPTS') return `Cold pitch subject: "[Your name] × [Brand name] — TikTok collab idea". Under 150 words. Lead with one specific compliment, then stats + a concrete content idea. End with a specific ask: "15-min call Thursday or Friday?"`;
  return `I'm Signal Agency's AI. Ask me about rates, brand deals, algorithm strategy, content planning, contracts, or talent growth — I'll give you specific, actionable advice.`;
}
