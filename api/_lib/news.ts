/**
 * Spotlight & News: the latest on TikTok, Instagram, YouTube and the creator
 * economy, and on each creator's own niche.
 *
 * WHERE IT COMES FROM. Bing News RSS searches first — public and keyless,
 * and unlike Google's they carry a thumbnail and a summary, and link to the
 * publisher directly. Google News RSS fills in when Bing is thin or down.
 * Both are fetched by the server, never the browser, so no reader's IP or
 * cookies go to either; thumbnails are relayed by /api/news/img for the same
 * reason (see newsImageUrl). Results are cached in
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

export interface NewsItem {
  title: string; link: string; source: string; published: string | null; topic: string;
  /** Bing thumbnail id (OVFT.…), relayed by /api/news/img. Never a URL. */
  imageId?: string | null;
  /** One or two sentences from the feed, plain text. */
  summary?: string | null;
}

/** A Bing thumbnail id: letters, digits, dot, dash, underscore. Nothing else is fetched. */
export const IMAGE_ID_RE = /^[A-Za-z0-9._-]{6,200}$/;
export const IMAGE_WIDTHS = [480, 960, 1440] as const;

/** The only URL the image relay will ever fetch: Bing's thumbnail service. */
export function newsImageUrl(id: string, width: number): string | null {
  if (!IMAGE_ID_RE.test(id)) return null;
  const w = (IMAGE_WIDTHS as readonly number[]).includes(width) ? width : 960;
  const h = Math.round(w * 9 / 16);
  return `https://www.bing.com/th?id=${encodeURIComponent(id)}&w=${w}&h=${h}&c=7&rs=1&qlt=90&pid=News`;
}

/**
 * Bing News RSS items → NewsItems. Bing wraps the publisher link in an
 * apiclick.aspx redirect carrying the real URL as `url=`; that real URL is
 * what we keep (http(s) only). Thumbnails come as <News:Image> URLs on
 * bing.com/th — only their `id` is kept.
 */
export function parseBingRss(xml: string, topic: string, max = 20): NewsItem[] {
  const out: NewsItem[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const it = m[0];
    const title = plain(tag(it, 'title'));
    let link = plain(tag(it, 'link'));
    try {
      const u = new URL(link);
      if (/(^|\.)bing\.com$/i.test(u.hostname) && u.searchParams.get('url')) link = u.searchParams.get('url')!;
    } catch { continue; }
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const source = plain(tag(it, 'News:Source'));
    const date = plain(tag(it, 'pubDate'));
    const img = plain(tag(it, 'News:Image'));
    let imageId: string | null = null;
    try {
      const iu = new URL(img.replace(/^http:/i, 'https:'));
      const id = iu.searchParams.get('id');
      if (/(^|\.)bing\.com$/i.test(iu.hostname) && id && IMAGE_ID_RE.test(id)) imageId = id;
    } catch { /* no image */ }
    const t = Date.parse(date);
    let host = '';
    try { host = new URL(link).hostname.replace(/^www\./, ''); } catch { continue; }
    out.push({
      title: title.slice(0, 240), link, source: source.slice(0, 80) || host,
      published: Number.isFinite(t) ? new Date(t).toISOString() : null, topic,
      // Bing escapes markup inside the summary, so strip again after decoding.
      imageId, summary: plain(plain(tag(it, 'description'))).slice(0, 280) || null,
    });
    if (out.length >= max) break;
  }
  return out;
}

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

/**
 * Bing's searches, per topic: a few short plain phrases rather than one
 * Google-style query. Bing handles OR-groups and quoted alternatives poorly
 * ("creator economy" OR … returned nothing at all), and each search returns
 * only about ten stories, so several narrow ones, combined, fill a week.
 */
export function bingQueriesFor(topic: string): string[] {
  const fixed: Record<string, string[]> = {
    tiktok: ['TikTok creators', 'TikTok update', 'TikTok Shop'],
    instagram: ['Instagram creators', 'Instagram Reels', 'Instagram update'],
    youtube: ['YouTube creators', 'YouTube Shorts', 'YouTube update'],
    'creator-economy': ['creator economy', 'influencer marketing', 'brand partnerships creators'],
  };
  if (fixed[topic]) return fixed[topic];
  if (topic.startsWith('niche:')) {
    const n = topic.slice(6);
    if (NICHE_TOPICS.includes(n)) return [`${n} influencers`, `${n} creators`];
  }
  return [];
}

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

/**
 * What each source did on the last real fetch of a topic, in this server
 * instance: a count, or the reason it failed. Staff can ask for it (the News
 * page shows it to them) so "why are there no pictures" has an answer
 * without reading server logs.
 */
export interface SourceDiag { bing: string; google: string; images: number; at: string }
const diag = new Map<string, SourceDiag>();
export function newsDiag(topics: string[]): Record<string, SourceDiag | null> {
  return Object.fromEntries([...new Set(topics)].map(t => [t, diag.get(t) ?? null]));
}
const TTL = 30 * 60_000;

async function fetchFeed(url: string, parse: (xml: string) => NewsItem[], fetcher: typeof fetch): Promise<NewsItem[]> {
  const r = await fetcher(url, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'SignalNews/1.0 (+https://withsignal.agency)' } });
  if (!r.ok) throw new Error(`status ${r.status}`);
  return parse(await r.text());
}

const WEEK = 7 * 86_400_000;

export async function fetchTopic(topic: string, fetcher: typeof fetch = fetch): Promise<NewsItem[]> {
  const q = queryFor(topic);
  if (!q) return [];
  const hit = cache.get(topic);
  if (hit && Date.now() - hit.at < TTL) return hit.items;
  let items: NewsItem[] = [];
  const d: SourceDiag = { bing: 'not tried', google: 'not needed', images: 0, at: new Date().toISOString() };
  // Bing: several plain searches, newest first (sortbydate), combined. One
  // failing search doesn't sink the others.
  const searches = bingQueriesFor(topic);
  const results = await Promise.allSettled(searches.map(bq => fetchFeed(
    `https://www.bing.com/news/search?q=${encodeURIComponent(bq)}&format=rss&mkt=en-GB&setlang=en-GB&qft=${encodeURIComponent('sortbydate="1"')}`,
    x => parseBingRss(x, topic), fetcher)));
  const bing = results.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
  const failed = results.filter(r => r.status === 'rejected') as PromiseRejectedResult[];
  items = mergeNews([bing.filter(i => !i.published || Date.now() - Date.parse(i.published) < WEEK)], 30);
  d.bing = failed.length === results.length && results.length
    ? `failed: ${String(failed[0].reason instanceof Error ? failed[0].reason.message : failed[0].reason)}`.slice(0, 160)
    : `${bing.length} stories from ${results.length - failed.length} searches (${items.length} this week)`;
  if (failed.length) console.warn('[news] bing', topic, failed.map(f => String(f.reason)).join('; '));
  if (items.length < 8) {
    try {
      const google = await fetchFeed(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-GB&gl=GB&ceid=GB:en`, x => parseRss(x, topic), fetcher);
      items = mergeNews([items, google], 30);
      d.google = `${google.length} stories`;
    } catch (e) {
      d.google = `failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160);
      console.warn('[news] google', topic, e instanceof Error ? e.message : e);
    }
  }
  d.images = items.filter(i => i.imageId).length;
  diag.set(topic, d);
  if (items.length === 0) return hit?.items ?? []; // stale beats empty
  cache.set(topic, { at: Date.now(), items });
  return items;
}

/** The spotlight / news list for a set of topics. */
export async function getNews(topics: string[], fetcher: typeof fetch = fetch): Promise<NewsItem[]> {
  const valid = [...new Set(topics)].filter(t => queryFor(t)).slice(0, 6);
  const lists = await Promise.all(valid.map(t => fetchTopic(t, fetcher)));
  return mergeNews(lists);
}

export function __clearNewsCache(): void { cache.clear(); }
