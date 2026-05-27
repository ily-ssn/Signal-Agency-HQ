import type { Profile } from '../../types';
import { DEMO_DEALS, DEMO_CREATORS } from '../../data/demoSeed';

export interface LiveContext {
  userRole: string;
  userName: string;
  niche?: string;
  tier?: string;
  followers?: string;
  engagementRate?: string;
  activeDeals?: string;
  rosterSummary?: string;
  pipelineSummary?: string;
}

export function buildContext(user: Profile): LiveContext {
  const ctx: LiveContext = { userRole: user.role, userName: user.full_name };
  if (user.role === 'creator') {
    ctx.niche = user.niche ?? 'General';
    ctx.tier = user.tier ?? 'micro';
    const total = (user.instagram_followers ?? 0) + (user.tiktok_followers ?? 0) + (user.youtube_subscribers ?? 0);
    ctx.followers = total.toLocaleString('en-GB');
    ctx.engagementRate = user.engagement_rate ? `${user.engagement_rate}%` : 'unknown';
    const myDeals = DEMO_DEALS.filter(d => d.creator_names?.includes(user.full_name));
    ctx.activeDeals = myDeals.filter(d => d.stage !== 'closed').map(d => `${d.brand_name} (${d.stage}, £${d.creator_payout})`).join(', ') || 'None';
  } else {
    ctx.rosterSummary = `${DEMO_CREATORS.length} creators managed`;
    const active = DEMO_DEALS.filter(d => d.stage !== 'closed');
    ctx.pipelineSummary = `${active.length} active deals, £${active.reduce((s, d) => s + d.deal_value, 0).toLocaleString('en-GB')} pipeline`;
  }
  return ctx;
}

export function formatContextForPrompt(ctx: LiveContext): string {
  const lines = ['--- LIVE CONTEXT ---'];
  if (ctx.userRole === 'creator') {
    lines.push(`User: ${ctx.userName} (Creator)`, `Niche: ${ctx.niche}`, `Tier: ${ctx.tier}`, `Total followers: ${ctx.followers}`, `Engagement rate: ${ctx.engagementRate}`, `Active deals: ${ctx.activeDeals}`);
  } else {
    lines.push(`User: ${ctx.userName} (${ctx.userRole})`, `Roster: ${ctx.rosterSummary}`, `Pipeline: ${ctx.pipelineSummary}`);
  }
  lines.push('--- END CONTEXT ---');
  return lines.join('\n');
}
