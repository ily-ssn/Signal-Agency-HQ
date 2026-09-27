/**
 * Spotlight & News, browser side: ask our server (api/news.ts) for headlines.
 * The server fetches and cleans the feeds; this only picks topics and caches
 * the answer for the session so moving between pages doesn't refetch.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { tk } from './i18n';

export interface NewsItem { title: string; link: string; source: string; published: string | null; topic: string }

export const NEWS_TABS: { id: string; label: string; topics: (niche: string | null) => string[] }[] = [
  { id: 'for-you', label: tk('For you'), topics: n => [...(n ? [`niche:${n}`] : []), 'tiktok', 'instagram', 'creator-economy'] },
  { id: 'tiktok', label: 'TikTok', topics: () => ['tiktok'] },
  { id: 'instagram', label: 'Instagram', topics: () => ['instagram'] },
  { id: 'youtube', label: 'YouTube', topics: () => ['youtube'] },
  { id: 'creator-economy', label: tk('Creator economy'), topics: () => ['creator-economy'] },
];

export const TOPIC_LABEL: Record<string, string> = {
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', 'creator-economy': tk('Creator economy'),
};

const NICHES = ['lifestyle', 'fashion', 'beauty', 'fitness', 'food', 'finance', 'tech', 'gaming', 'travel', 'comedy',
  'music', 'education', 'parenting', 'sport', 'health', 'wellness', 'home', 'pets', 'automotive', 'art'];

/** A profile's niche as a news topic id, if it's one we cover. */
export function nicheTopic(niche: string | null | undefined): string | null {
  const n = (niche ?? '').trim().toLowerCase().split(/[\s/&,]+/)[0];
  return NICHES.includes(n) ? n : null;
}

const memo = new Map<string, { at: number; items: NewsItem[] }>();

export async function getNews(topics: string[]): Promise<NewsItem[] | null> {
  const key = [...topics].sort().join(',');
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.items;
  if (!isSupabaseConfigured) return [];
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    const r = await fetch(`/api/news?topics=${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${session.access_token}` } });
    if (!r.ok) return null;
    const j = await r.json() as { ok: boolean; items: NewsItem[] };
    const items = Array.isArray(j.items) ? j.items.filter(i => /^https?:\/\//.test(i.link)) : [];
    memo.set(key, { at: Date.now(), items });
    return items;
  } catch {
    return null;
  }
}
