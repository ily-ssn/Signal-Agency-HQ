export interface BrainModule {
  id: string;
  name: string;
  keywords: string[];
  systemPrompt: string;
}

export const BRAIN_MODULES: BrainModule[] = [
  { id: 'INFLUENCER_RATE_INTELLIGENCE', name: 'Rate Intelligence', keywords: ['rate', 'charge', 'price', 'pay', 'offer', 'worth', 'fee', 'budget', 'cost', 'cheap', 'lowball', 'bundle', 'package', 'underpaid'], systemPrompt: 'You are an expert in influencer rate benchmarks.' },
  { id: 'BRAND_DEAL_PSYCHOLOGY', name: 'Brand Psychology', keywords: ['brand', 'pitch', 'ghosted', 'rejected', 'ignored', 'media kit', 'proposal', 'luxury', 'position', 'approve', 'decision'], systemPrompt: 'You are an expert in brand decision-making.' },
  { id: 'PLATFORM_ALGORITHM_BRAIN', name: 'Algorithm Intelligence', keywords: ['algorithm', 'reach', 'views', 'tiktok', 'instagram', 'youtube', 'shadow', 'viral', 'fyp', 'explore', 'dropped'], systemPrompt: 'You are an expert in social media algorithms.' },
  { id: 'CONTENT_STRATEGY_BY_NICHE', name: 'Content Strategy', keywords: ['content', 'strategy', 'plan', 'hook', 'niche', 'beauty', 'fitness', 'food', 'finance', 'ideas', 'calendar', 'trend', 'viral'], systemPrompt: 'You are an expert content strategist.' },
  { id: 'CAMPAIGN_MANAGEMENT_INTELLIGENCE', name: 'Campaign Intelligence', keywords: ['campaign', 'deadline', 'missed', 'revision', 'brief', 'deliverable', 'ftc', 'disclosure', 'late', 'kpi', 'report'], systemPrompt: 'You are an expert campaign manager.' },
  { id: 'TALENT_GROWTH_PLAYBOOK', name: 'Growth Playbook', keywords: ['grow', 'stuck', 'growth', 'followers', 'collab', 'monetize', 'launch', 'course', 'community', 'plateau', '10k', '100k'], systemPrompt: 'You are an expert talent growth strategist.' },
  { id: 'CONTRACT_INTELLIGENCE', name: 'Contract Intelligence', keywords: ['contract', 'clause', 'exclusivity', 'usage rights', 'kill fee', 'net', 'payment', 'sign', 'terms', 'unlimited', 'rights', 'legal'], systemPrompt: 'You are an expert in influencer contract law.' },
  { id: 'BRAND_OUTREACH_SCRIPTS', name: 'Outreach Scripts', keywords: ['email', 'outreach', 'cold', 'pitch', 'subject', 'follow up', 'template', 'write', 'draft', 'script', 'dm', 'message', 'introduce'], systemPrompt: 'You are an expert in influencer marketing outreach.' },
];
