import { describe, it, expect, beforeEach } from 'vitest';
import { parseRss, mergeNews, queryFor, getNews, plain, __clearNewsCache } from '../../api/_lib/news.js';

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
    await getNews(['tiktok'], f);
    expect(calls).toBe(1);
  });
  it('a failing feed gives an empty list, not an error', async () => {
    const f = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await getNews(['youtube'], f)).toEqual([]);
  });
});
