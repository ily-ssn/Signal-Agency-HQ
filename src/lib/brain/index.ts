import type { Profile } from '../../types';

// ── Brain Modules ────────────────────────────────────────────────
export interface BrainModule {
  id: string;
  name: string;
  keywords: string[];
  systemPrompt: string;
}

export interface BrainResponse {
  text: string;
  moduleUsed: string;
}

const MODULES: BrainModule[] = [
  {
    id: 'rate_intelligence',
    name: 'Rate Intelligence',
    keywords: ['rate', 'charge', 'pay', 'price', 'fee', 'budget', 'cost', 'money', 'deal value', 'negotiate', 'worth', 'paid'],
    systemPrompt: `You are Signal Agency's Rate Intelligence AI. You specialise in influencer pricing, brand deal valuations, and rate negotiations. Provide specific, data-driven rate recommendations based on follower count, niche, engagement rate, and platform. Always give concrete GBP/USD figures and explain the reasoning.`,
  },
  {
    id: 'algorithm',
    name: 'Algorithm Intel',
    keywords: ['algorithm', 'reach', 'views', 'engagement', 'dropped', 'viral', 'explore', 'fyp', 'for you', 'impressions', 'distribution', 'trending', 'shadow'],
    systemPrompt: `You are Signal Agency's Algorithm Intelligence AI. You specialise in social media platform algorithms, content distribution, reach optimisation, and growth tactics across TikTok, Instagram, and YouTube. Give precise, actionable insights based on the latest platform behaviour.`,
  },
  {
    id: 'content_strategy',
    name: 'Content Strategy',
    keywords: ['content', 'plan', 'strategy', 'ideas', 'post', 'schedule', 'calendar', 'format', 'niche', 'hook', 'script', 'caption', 'series', 'pillars'],
    systemPrompt: `You are Signal Agency's Content Strategy AI. You specialise in content planning, editorial calendars, hook writing, format strategy, and niche positioning for creators. Provide concrete, executable content plans tailored to the creator's niche and platform.`,
  },
  {
    id: 'brand_deals',
    name: 'Brand Deals',
    keywords: ['brand', 'sponsor', 'partnership', 'pitch', 'outreach', 'email', 'proposal', 'contract', 'deliverable', 'brief', 'campaign', 'collaboration'],
    systemPrompt: `You are Signal Agency's Brand Deals AI. You specialise in brand partnerships, outreach strategy, pitch writing, contract terms, and campaign management for talent agencies. Help write compelling pitch emails, negotiate terms, and structure deals.`,
  },
  {
    id: 'talent_growth',
    name: 'Talent Growth',
    keywords: ['growth', 'followers', 'stuck', 'plateau', 'grow', 'milestone', 'target', 'audit', 'profile', 'bio', 'optimise', 'increase', 'improve'],
    systemPrompt: `You are Signal Agency's Talent Growth AI. You specialise in creator growth strategy, audience building, profile optimisation, and breaking through plateaus. Provide specific, measurable growth tactics based on the creator's current metrics and niche.`,
  },
  {
    id: 'general',
    name: 'Signal AI',
    keywords: [],
    systemPrompt: `You are Signal AI, the intelligent assistant for Signal Agency — a talent management agency for social media creators. You help agency staff and creators with rate negotiations, content strategy, brand deals, algorithm insights, and talent growth. Be concise, direct, and actionable.`,
  },
];

export function selectModule(input: string): BrainModule {
  const lower = input.toLowerCase();
  let bestModule = MODULES[MODULES.length - 1]; // fallback: general
  let bestScore = 0;

  for (const mod of MODULES.slice(0, -1)) {
    const score = mod.keywords.filter(kw => lower.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestModule = mod;
    }
  }

  return bestModule;
}

// ── Re-export streaming function from generate.ts ───────────────
export { generateWithBrainStream } from './generate';

// ── Simple in-memory "AI" (stub — replace with real LLM call) ───
export async function generateWithBrain(
  prompt: string,
  user: Profile,
  history: { role: 'user' | 'assistant'; content: string }[] = []
): Promise<BrainResponse> {
  const module = selectModule(prompt);

  // Simulate network delay
  await new Promise(r => setTimeout(r, 800 + Math.random() * 600));

  const isCreator = user.role === 'creator';
  const name = user.full_name?.split(' ')[0] || 'there';

  // Provide contextual stub responses based on module
  const stubs: Record<string, string[]> = {
    rate_intelligence: [
      `Based on your profile, here's a realistic rate breakdown:\n\n**Nano (1K–10K):** £150–£400 per post\n**Micro (10K–100K):** £400–£2,000 per post\n**Macro (100K–1M):** £2,000–£10,000 per post\n\nFor a TikTok Reel specifically, expect 1.5–2x your base IG rate due to higher organic reach potential. Always anchor high — brands expect to negotiate down 15–20%.`,
      `For brand deals, the industry benchmark is roughly £10 per 1,000 followers for a single post, adjusted upward for high engagement (above 4%), niche specificity (finance, beauty, fitness command premiums), and exclusivity periods. Push for usage rights fees separately — that's often an extra 20–50% of the base rate.`,
    ],
    algorithm: [
      `Reach drops like this are usually triggered by one of three things:\n\n1. **Posting frequency too high** — TikTok penalises accounts posting more than 3x/day\n2. **Engagement velocity** — if your last 3–5 posts underperformed, the algorithm throttles distribution\n3. **Content shift** — changing formats or topics confuses the recommendation engine\n\nFix: take a 48-hour break, then post your highest-confidence content format at peak time (6–9pm). Monitor the first 1-hour engagement rate closely.`,
      `Instagram Reels with trending audio in the first 24 hours get approximately 40% more Explore page distribution. The algorithm prioritises watch-through rate above all else — if viewers aren't finishing your video, reach tanks. Hook in the first 2 seconds, deliver value by second 8.`,
    ],
    content_strategy: [
      `Here's a 30-day content framework:\n\n**Week 1:** Foundation — 3 educational posts, 1 personal story, 1 trend-jack\n**Week 2:** Authority — 2 opinion pieces, 2 tutorials, 1 behind-the-scenes\n**Week 3:** Engagement — 2 polls/questions, 2 value-packed carousels, 1 collab\n**Week 4:** Conversion — 2 case studies, 1 testimonial, 1 soft CTA\n\nPost daily on TikTok, 5x/week on Instagram. Repurpose everything.`,
      `Storytime and narrative formats are outperforming tutorials 3:1 this quarter. Lead with a problem or tension, not a solution. "I tried X for 30 days" performs significantly better than "How to do X". Hook with conflict, resolve with insight.`,
    ],
    brand_deals: [
      `Here's a cold email framework that converts:\n\n**Subject:** [Creator Name] x [Brand] — Partnership Idea\n\n**Body:** Open with a genuine product observation (show you've used it). State your audience overlap in one sentence with a number. Propose a specific content idea. Include one metric that proves traction. End with a clear CTA and 2-week deadline.\n\nKeep it under 150 words. Attach a one-page media kit PDF.`,
      `For micro-influencers pitching luxury brands: lead with audience quality, not quantity. Luxury brands care about engagement rate, audience income level, and aesthetic alignment. Share your engagement rate upfront (if above 4%, lead with it). Reference the brand's campaign aesthetic specifically — show you understand their positioning.`,
    ],
    talent_growth: [
      `For an account stuck at 15K followers, the usual culprits are:\n\n1. Content pillars too broad — try narrowing to 1–2 core topics\n2. Posting time misaligned with audience activity\n3. Not enough conversion from short-form to follows (add a CTA on best-performing videos)\n\nAction plan: audit your top 10 posts for patterns, double down on that format for 3 weeks, and test 2 new hooks per week.`,
      `Rate renegotiation talking points: any milestone 20%+ above projection is legitimate grounds for a rate review. Bring data — follower growth rate, engagement uplift, and deal performance metrics. Propose a 15–25% increase with a tiered structure tied to next milestones.`,
    ],
    general: [
      `I'm Signal AI — here to help with rates, content strategy, brand deals, algorithm insights, and talent growth. ${isCreator ? `You're in the ${user.niche || 'creator'} space — ask me anything specific to your situation.` : 'Ask me about any aspect of talent management or agency operations.'}`,
      `Great question. To give you the most accurate answer, it helps to know the specific context — platform, niche, follower count, and goal. But here's a general framework to start with: always anchor your strategy on data (engagement rate, reach, conversion), then layer in current platform behaviour, then optimise for your specific audience psychology.`,
    ],
  };

  const moduleStubs = stubs[module.id] || stubs.general;
  const text = moduleStubs[Math.floor(Math.random() * moduleStubs.length)];

  return {
    text,
    moduleUsed: module.name,
  };
}
