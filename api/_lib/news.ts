/**
 * Spotlight & News: the latest on TikTok, Instagram, YouTube and the creator
 * economy, and on each creator's own niche.
 *
 * WHERE IT COMES FROM. Google News RSS searches — public, keyless, and they
 * cover every niche with one query shape — fetched by the server, never the
 * browser, so no reader's IP or cookies go to Google. Results are cached in
 * memory for 30 minutes per topic, so a busy morning makes a handful of
 * fetches, not one per page view.
 *
 * WHAT IT RETURNS. Headlines, sources, dates and links — never article
 * bodies. Every string is plain text (tags stripped, entities decoded) and
 * every link must be http(s), so nothing from a feed can become markup.
 *
 * Topics are a fixed list: the route is not an open proxy for arbitrary
 * searches.
 */

export interface NewsItem { title: string; link: string; source: string; published: string | null; topic: string }

export const PLATFORM_TOPICS: Record<string, string> = {
  tiktok: 'TikTok (trend OR update OR creators OR feature) when:7d',
  instagram: 'Instagram (update OR creators OR Reels OR feature) when:7d',
  youtube: 'YouTube (creators OR Shorts OR update OR feature) when:7d',
  'creator-economy': '"creator economy" OR "influencer marketing" when:7d',
};

/** Niches creators pick (application form). Lower-case ids. */
export const NICHE_TOPICS = [
  'lifestyle', 'fashion', 'beauty', 'fitness', 'food', 'finance', 'tech', 'gaming', 'travel', 'comedy',
  'music', 'education', 'parenting', 'sport', 'health', 'wellness', 'home', 'pets', 'automotive', 'art',
];

export function queryFor(topic: string): string | null {
  if (PLATFORM_TOPICS[topic]) return PLATFORM_TOPICS[topic];
  if (topic.startsWith('niche:')) {
    const n = topic.slice(6);
    if (NICHE_TOPICS.includes(n)) return `${n} (influencers OR creators OR trend OR TikTok) when:7d`;
  }
  return null;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
export function plain(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 31 ? String.fromCodePoint(n) : ''; }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const tag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  return m ? m[1] : '';
};

/** RSS 2.0 items → NewsItems. Unsafe or incomplete items are dropped. */
export function parseRss(xml: string, topic: string, max = 20): NewsItem[] {
  const out: NewsItem[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const it = m[0];
    let title = plain(tag(it, 'title'));
    const link = plain(tag(it, 'link'));
    const source = plain(tag(it, 'source'));
    const date = plain(tag(it, 'pubDate'));
    if (!title || !/^https?:\/\//i.test(link)) continue;
    // Google News titles end " - Source"; the source is shown separately.
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const t = Date.parse(date);
    out.push({ title: title.slice(0, 240), link, source: source.slice(0, 80) || new URL(link).hostname.replace(/^www\./, ''), published: Number.isFinite(t) ? new Date(t).toISOString() : null, topic });
    if (out.length >= max) break;
  }
  return out;
}

/** Newest first, one of each headline. */
export function mergeNews(lists: NewsItem[][], max = 30): NewsItem[] {
  const seen = new Set<string>();
  const all = lists.flat().filter(i => {
    const k = i.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
  all.sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''));
  return all.slice(0, max);
}

const cache = new Map<string, { at: number; items: NewsItem[] }>();
const TTL = 30 * 60_000;

export async function fetchTopic(topic: string, fetcher: typeof fetch = fetch): Promise<NewsItem[]> {
  const q = queryFor(topic);
  if (!q) return [];
  const hit = cache.get(topic);
  if (hit && Date.now() - hit.at < TTL) return hit.items;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-GB&gl=GB&ceid=GB:en`;
  try {
    const r = await fetcher(url, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'SignalNews/1.0 (+https://withsignal.agency)' } });
    if (!r.ok) throw new Error(`status ${r.status}`);
    const items = parseRss(await r.text(), topic);
    cache.set(topic, { at: Date.now(), items });
    return items;
  } catch (e) {
    console.warn('[news]', topic, e instanceof Error ? e.message : e);
    return hit?.items ?? []; // stale beats empty
  }
}

/** The spotlight / news list for a set of topics. */
export async function getNews(topics: string[], fetcher: typeof fetch = fetch): Promise<NewsItem[]> {
  const valid = [...new Set(topics)].filter(t => queryFor(t)).slice(0, 6);
  const lists = await Promise.all(valid.map(t => fetchTopic(t, fetcher)));
  return mergeNews(lists);
}

export function __clearNewsCache(): void { cache.clear(); }
