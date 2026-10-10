import { describe, it, expect, beforeEach } from 'vitest';
import { parseRss, parseBingRss, newsImageUrl, newsDiag, mergeNews, queryFor, getNews, plain, __clearNewsCache } from '../../api/_lib/news.js';

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>TikTok tests longer videos - Social Media Today</title><link>https://news.example/a</link><pubDate>Sat, 26 Sep 2026 10:00:00 GMT</pubDate><source url="https://sm.example">Social Media Today</source></item>
<item><title><![CDATA[Instagram <b>adds</b> Reels &amp; more]]></title><link>https://news.example/b</link><pubDate>Sun, 27 Sep 2026 09:00:00 GMT</pubDate><source url="https://x.example">The Verge</source></item>
<item><title>Evil</title><link>javascript:alert(1)</link></item>
<item><title></title><link>https://news.example/empty</link></item>
</channel></rss>`;

describe('parsing a feed', () => {
  it('keeps headline, source and date; strips the " - Source" suffix', () => {
    const [a, b] = parseRss(RSS, 'tiktok');
    expect(a).toMatchObject({ title: 'TikTok tests longer videos', source: 'Social Media Today', link: 'https://news.example/a', topic: 'tiktok' });
    expect(a.published).toBe('2026-09-26T10:00:00.000Z');
    expect(b.title).toBe('Instagram adds Reels & more');
  });
  it('drops non-http links and empty titles, so nothing becomes markup or a script', () => {
    const items = parseRss(RSS, 'tiktok');
    expect(items).toHaveLength(2);
    expect(items.every((i: { link: string }) => i.link.startsWith('https://'))).toBe(true);
    expect(plain('<img src=x onerror=alert(1)>Hi &lt;there&gt;')).toBe('Hi <there>');
  });
});

describe('topics', () => {
  it('only fixed topics and known niches are searchable', () => {
    expect(queryFor('tiktok')).toContain('TikTok');
    expect(queryFor('niche:beauty')).toContain('beauty');
    expect(queryFor('niche:anything I like')).toBeNull();
    expect(queryFor('https://evil.example')).toBeNull();
  });
});

describe('merging', () => {
  it('newest first, one copy of each headline', () => {
    const a = parseRss(RSS, 'tiktok'); const b = parseRss(RSS, 'instagram');
    const m = mergeNews([a, b]);
    expect(m.map((i: { title: string }) => i.title)).toEqual(['Instagram adds Reels & more', 'TikTok tests longer videos']);
  });
});

describe('fetching', () => {
  beforeEach(() => __clearNewsCache());
  it('caches per topic, and ignores unknown topics without fetching', async () => {
    let calls = 0;
    const f = (async () => { calls++; return new Response(RSS, { status: 200 }); }) as unknown as typeof fetch;
    await getNews(['tiktok', 'bogus'], f);
    const first = calls;
    await getNews(['tiktok'], f);
    expect(first).toBeGreaterThan(0);
    expect(calls).toBe(first); // the second read is served from the cache
  });
  it('records why Bing failed, and fills in from Google', async () => {
    const f = (async (u: string) => {
      if (new URL(u).hostname === 'www.bing.com') return new Response('blocked', { status: 403 });
      return new Response(RSS, { status: 200 });
    }) as unknown as typeof fetch;
    const items = await getNews(['youtube'], f);
    expect(items.length).toBeGreaterThan(0);
    expect(newsDiag(['youtube']).youtube).toMatchObject({ bing: 'failed: status 403', google: '2 stories', images: 0 });
  });
  it('uses Bing first, and only asks Google when Bing is thin', async () => {
    const hosts: string[] = [];
    const rich = BING.replace(/<\/channel>/, Array.from({ length: 10 }, (_, i) => `<item><title>Extra ${i}</title><link>https://pub.example/${i}</link><pubDate>${new Date().toUTCString()}</pubDate></item>`).join('') + '</channel>');
    const f = (async (u: string) => { hosts.push(new URL(u).hostname); return new Response(rich, { status: 200 }); }) as unknown as typeof fetch;
    await getNews(['instagram'], f);
    // Several plain Bing searches, newest first; enough stories, so Google isn't asked.
    expect(hosts.length).toBeGreaterThan(1);
    expect(new Set(hosts)).toEqual(new Set(['www.bing.com']));
  });
  it('a failing feed gives an empty list, not an error', async () => {
    const f = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await getNews(['youtube'], f)).toEqual([]);
  });
});

const BING = `<?xml version="1.0"?><rss xmlns:News="https://www.bing.com:443/news/search?q=x&amp;format=rss"><channel>
<item><title>TikTok launches a new creator fund</title>
<link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=x&amp;url=https%3a%2f%2fwww.publisher.example%2fstory%2f1&amp;c=1</link>
<description>TikTok said on Monday it would &lt;b&gt;expand&lt;/b&gt; payments.</description>
<pubDate>${new Date().toUTCString()}</pubDate>
<News:Source>Publisher Daily</News:Source>
<News:Image>http://www.bing.com/th?id=OVFT.abcDEF123_-x&amp;pid=News</News:Image></item>
<item><title>Bad image host</title><link>https://other.example/2</link><News:Image>https://evil.example/th?id=OVFT.abc123</News:Image></item>
<item><title>Script link</title><link>http://www.bing.com/news/apiclick.aspx?url=javascript%3aalert(1)</link></item>
</channel></rss>`;

describe('Bing feeds', () => {
  it('unwraps the publisher link, keeps summary, source and only a bing.com thumbnail id', () => {
    const [a, b] = parseBingRss(BING, 'tiktok');
    expect(a).toMatchObject({ title: 'TikTok launches a new creator fund', link: 'https://www.publisher.example/story/1', source: 'Publisher Daily', imageId: 'OVFT.abcDEF123_-x' });
    expect(a.summary).toBe('TikTok said on Monday it would expand payments.');
    expect(b.imageId).toBeNull(); // not hosted on bing.com: ignored
  });
  it('drops items whose real link is not http(s)', () => {
    expect(parseBingRss(BING, 'tiktok').map((i: { title: string }) => i.title)).not.toContain('Script link');
  });
});

describe('image relay', () => {
  it('only ever builds a bing.com thumbnail URL, from a clean id', () => {
    expect(newsImageUrl('OVFT.abc123', 960)).toBe('https://www.bing.com/th?id=OVFT.abc123&w=960&h=540&c=7&rs=1&qlt=90&pid=News');
    expect(newsImageUrl('https://evil.example/x.png', 960)).toBeNull();
    expect(newsImageUrl('abc&url=evil', 960)).toBeNull();
    expect(newsImageUrl('OVFT.abc123', 99999)).toContain('w=960'); // unknown widths fall back
  });
});
