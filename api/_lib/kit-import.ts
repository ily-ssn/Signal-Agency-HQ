/**
 * Reading a creator's existing media kit (a PDF) into Signal's.
 *
 * The browser extracts the PDF's text and renders its first pages as images
 * (designed kits put the numbers in graphics), and sends both here. We ask for
 * what the document STATES — nothing estimated, nothing filled in — and clean
 * every value before it goes back. Nothing is saved here: staff review each
 * field, edit it, and choose what to apply.
 */
import { complete, type AIImage } from './ai-providers.js';
import { extractJson } from './creator-ai.js';

export interface KitPlatform { handle: string | null; followers: number | null; avg_views: number | null; engagement_rate: number | null }
export interface KitExtract {
  bio: string | null;
  location: string | null;
  niches: string[];
  languages: string[];
  website: string | null;
  instagram: KitPlatform;
  tiktok: KitPlatform;
  youtube: KitPlatform & { avg_shorts_views: number | null };
  audience: {
    women: number | null; men: number | null;
    age_range: string | null;
    countries: { country: string; pct: number | null }[];
  };
  rates: { instagram_reel: number | null; instagram_story: number | null; tiktok_video: number | null; youtube_video: number | null; notes: string | null };
  currency: string | null;
  past_brands: string[];
  unsure: string[];
}

const s = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const n = (v: unknown, max: number): number | null => {
  const x = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[, ]/g, '')) : NaN;
  return Number.isFinite(x) && x >= 0 && x <= max ? Math.round(x * 100) / 100 : null;
};
const list = (v: unknown, k: number, max = 60): string[] =>
  Array.isArray(v) ? v.map(x => s(x, max)).filter((x): x is string => !!x).slice(0, k) : [];
const handle = (v: unknown): string | null => {
  const h = s(v, 120);
  if (!h) return null;
  const m = h.match(/(?:instagram\.com|tiktok\.com|youtube\.com)\/(?:(?:channel|c|user)\/)?@?([^/?#\s]+)/i);
  return (m ? m[1] : h).replace(/^@+/, '').slice(0, 60) || null;
};
const plat = (o: unknown): KitPlatform => {
  const p = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  return { handle: handle(p.handle), followers: n(p.followers, 2e9), avg_views: n(p.avg_views, 2e9), engagement_rate: n(p.engagement_rate, 100) };
};

const SYSTEM = `You read a social media creator's media kit and return what it STATES, as JSON only.
Never estimate, infer, round up or fill a gap: if the document doesn't say it, use null or [].
Numbers are plain numbers: "48.2K" → 48200, "1.2M" → 1200000, "4.5%" → 4.5. Money is the number only (no symbol), in the kit's currency.
Keys:
bio: the creator's own description, as written (max ~600 chars) or null
location: city/country as written, or null
niches: content categories (e.g. "Beauty", "Fitness"), up to 5
languages: languages they create in, up to 5
website: a website URL if given, or null
instagram, tiktok: { handle, followers, avg_views, engagement_rate }
youtube: { handle, followers (subscribers), avg_views (long-form), avg_shorts_views, engagement_rate }
audience: { women: %, men: %, age_range: the main age band as written (e.g. "18–24") or null, countries: [{ country: full country name, pct }] up to 5 }
rates: { instagram_reel, instagram_story, tiktok_video, youtube_video, notes: any other rates or packages as short text, or null }
currency: "GBP" | "USD" | "EUR" | other ISO code, or null
past_brands: brands they say they've worked with, up to 20
unsure: short notes on anything blurry, cropped, contradictory or ambiguous`;

export async function extractMediaKit(text: string, pages: AIImage[]): Promise<{ ok: boolean; data?: KitExtract; provider?: string; error?: string }> {
  const doc = text.replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').slice(0, 24_000);
  if (!doc.trim() && !pages.length) return { ok: false, error: 'That PDF has no readable text or pages.' };
  const r = await complete({
    system: SYSTEM,
    messages: [{ role: 'user', content: `Media kit text (may be incomplete — the page images show the design and any numbers in graphics):\n\n${doc || '(no text layer)'}` }],
    images: pages.length ? pages : undefined,
    maxTokens: 1800,
    timeoutMs: 45_000,
  });
  const j = extractJson<Record<string, unknown>>(r.text);
  if (!j) return { ok: false, error: 'Couldn’t read that kit this time — try again, or fill it in by hand.' };
  const a = (j.audience && typeof j.audience === 'object' ? j.audience : {}) as Record<string, unknown>;
  const rt = (j.rates && typeof j.rates === 'object' ? j.rates : {}) as Record<string, unknown>;
  const yt = (j.youtube && typeof j.youtube === 'object' ? j.youtube : {}) as Record<string, unknown>;
  let women = n(a.women, 100), men = n(a.men, 100);
  if (women != null && men != null && women + men > 100.5) { women = null; men = null; }
  const countries = Array.isArray(a.countries)
    ? (a.countries as Record<string, unknown>[]).map(c => ({ country: s(c?.country, 60) ?? '', pct: n(c?.pct, 100) }))
        .filter(c => c.country).slice(0, 5)
    : [];
  return { ok: true, provider: r.provider, data: {
    bio: s(j.bio, 800), location: s(j.location, 120),
    niches: list(j.niches, 5, 40), languages: list(j.languages, 5, 40), website: s(j.website, 300),
    instagram: plat(j.instagram), tiktok: plat(j.tiktok),
    youtube: { ...plat({ ...yt, followers: yt.followers ?? yt.subscribers }), avg_shorts_views: n(yt.avg_shorts_views, 2e9) },
    audience: { women, men, age_range: s(a.age_range, 40), countries },
    rates: { instagram_reel: n(rt.instagram_reel, 1e7), instagram_story: n(rt.instagram_story, 1e7), tiktok_video: n(rt.tiktok_video, 1e7), youtube_video: n(rt.youtube_video, 1e7), notes: s(rt.notes, 600) },
    currency: s(j.currency, 3)?.toUpperCase() ?? null,
    past_brands: list(j.past_brands, 20, 60),
    unsure: list(j.unsure, 8, 160),
  } };
}
