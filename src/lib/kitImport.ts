/**
 * Staff filling in a creator's media kit — by hand, or from the creator's own
 * media kit PDF.
 *
 *   readPdf        text of every page + the first pages as small JPEGs (a
 *                  designed kit puts its numbers in graphics). pdf.js loads
 *                  only when someone imports; the PDF never leaves the browser
 *                  except as that text and those images, and is not stored.
 *   extractKit     the server reads them (api/_lib/kit-import.ts).
 *   saveStaffKit   profile fields → profiles; rates → the kit document (look
 *                  and posts untouched); figures → staff_set_creator_metrics
 *                  (069), recorded as the creator's unverified claim.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { post } from './creatorAi';
import { getMediaKit, saveMediaKit, updateProfile } from './db';
import { isoForCountryName } from './geo';
import { t } from './i18n';

export interface KitPlatform { handle: string | null; followers: number | null; avg_views: number | null; engagement_rate: number | null }
export interface KitExtract {
  bio: string | null; location: string | null; niches: string[]; languages: string[]; website: string | null;
  instagram: KitPlatform; tiktok: KitPlatform; youtube: KitPlatform & { avg_shorts_views: number | null };
  audience: { women: number | null; men: number | null; age_range: string | null; countries: { country: string; pct: number | null }[] };
  rates: { instagram_reel: number | null; instagram_story: number | null; tiktok_video: number | null; youtube_video: number | null; notes: string | null };
  currency: string | null; past_brands: string[]; unsure: string[];
}

/** The form staff edit. Strings, so an input can hold any half-typed value. */
export interface KitDraft {
  bio: string; location: string; niches: string; languages: string; website: string;
  instagram_handle: string; instagram_followers: string;
  tiktok_handle: string; tiktok_followers: string;
  youtube_handle: string; youtube_subscribers: string;
  engagement_rate: string; average_views: string; shorts_views: string;
  audience_women: string; audience_men: string; audience_age_range: string; audience_countries: string;
  rate_base: string; rate_reel: string; rate_story: string; rate_youtube: string; rate_card: string;
  previous_brands: string;
}
export const DRAFT_KEYS = [
  'bio', 'location', 'niches', 'languages', 'website',
  'instagram_handle', 'instagram_followers', 'tiktok_handle', 'tiktok_followers', 'youtube_handle', 'youtube_subscribers',
  'engagement_rate', 'average_views', 'shorts_views',
  'audience_women', 'audience_men', 'audience_age_range', 'audience_countries',
  'rate_base', 'rate_reel', 'rate_story', 'rate_youtube', 'rate_card', 'previous_brands',
] as const satisfies readonly (keyof KitDraft)[];

const str = (v: unknown) => (v == null ? '' : String(v));
const numOrNull = (s: string): number | null => {
  const x = Number(s.replace(/[,\s£$€]/g, ''));
  return s.trim() && Number.isFinite(x) && x >= 0 ? x : null;
};
const splitList = (s: string) => s.split(/[,\n]/).map(x => x.trim()).filter(Boolean);

/** What's on file now, as a draft. */
export async function loadKitDraft(creatorId: string): Promise<{ draft: KitDraft; name: string; username: string | null } | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', creatorId).maybeSingle();
  if (error || !data) { console.error('[kit] load:', error?.message); return null; }
  const p = data as Record<string, unknown>;
  const kit = (p.media_kit ?? {}) as { rates?: Record<string, number> };
  const r = kit.rates ?? {};
  let women = '', men = '';
  const g = str(p.audience_gender_split).match(/(\d+(?:\.\d+)?)%\s*women.*?(\d+(?:\.\d+)?)%\s*men/i);
  if (g) { women = g[1]; men = g[2]; }
  const countries = Array.isArray(p.audience_countries) ? (p.audience_countries as string[]).join(', ') : str(p.audience_countries);
  return {
    name: str(p.full_name), username: (p.username as string) ?? null,
    draft: {
      bio: str(p.bio), location: str(p.location),
      niches: Array.isArray(p.niches) ? (p.niches as string[]).join(', ') : str(p.niche),
      languages: Array.isArray(p.languages) ? (p.languages as string[]).join(', ') : '',
      website: str(p.website_url),
      instagram_handle: str(p.instagram_handle), instagram_followers: str(p.instagram_followers ?? ''),
      tiktok_handle: str(p.tiktok_handle), tiktok_followers: str(p.tiktok_followers ?? ''),
      youtube_handle: str(p.youtube_handle), youtube_subscribers: str(p.youtube_subscribers ?? ''),
      engagement_rate: str(p.engagement_rate ?? ''), average_views: str(p.average_views ?? ''), shorts_views: '',
      audience_women: women, audience_men: men, audience_age_range: str(p.audience_age_range), audience_countries: countries,
      rate_base: str(r.base ?? ''), rate_reel: str(r.reel ?? ''), rate_story: str(r.story ?? ''), rate_youtube: str(r.youtube ?? ''),
      rate_card: str(p.rate_card), previous_brands: str(p.previous_brands),
    },
  };
}

/** An extraction, as a draft — only the fields the document actually gave. */
export function draftFromExtract(x: KitExtract): Partial<KitDraft> {
  const out: Partial<KitDraft> = {};
  const set = (k: keyof KitDraft, v: unknown) => { if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) out[k] = Array.isArray(v) ? v.join(', ') : String(v); };
  set('bio', x.bio); set('location', x.location); set('niches', x.niches); set('languages', x.languages); set('website', x.website);
  set('instagram_handle', x.instagram.handle); set('instagram_followers', x.instagram.followers);
  set('tiktok_handle', x.tiktok.handle); set('tiktok_followers', x.tiktok.followers);
  set('youtube_handle', x.youtube.handle); set('youtube_subscribers', x.youtube.followers);
  // One engagement / views figure on the kit: the first platform that gives one.
  set('engagement_rate', x.instagram.engagement_rate ?? x.tiktok.engagement_rate ?? x.youtube.engagement_rate);
  set('average_views', x.youtube.avg_views ?? x.tiktok.avg_views ?? x.instagram.avg_views);
  set('shorts_views', x.youtube.avg_shorts_views);
  set('audience_women', x.audience.women); set('audience_men', x.audience.men);
  set('audience_age_range', x.audience.age_range);
  set('audience_countries', x.audience.countries.map(c => (c.pct != null ? `${c.country} ${c.pct}%` : c.country)));
  set('rate_reel', x.rates.instagram_reel); set('rate_story', x.rates.instagram_story);
  set('rate_youtube', x.rates.youtube_video);
  // The kit has no TikTok rate of its own, so it rides in the rate notes.
  set('rate_card', [x.rates.tiktok_video != null ? `TikTok video ${x.rates.tiktok_video}` : null, x.rates.notes,
    x.currency && x.currency !== 'GBP' ? t('Rates on their kit are in {c}.', { c: x.currency }) : null].filter(Boolean).join(' · '));
  set('previous_brands', x.past_brands);
  return out;
}

// ── Reading the PDF ─────────────────────────────────────────────────────────
export const KIT_PDF_MAX_BYTES = 20 * 1024 * 1024;

export async function readPdf(file: File): Promise<{ text: string; pages: { mime: 'image/jpeg'; base64: string }[] }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const texts: string[] = [];
  const pages: { mime: 'image/jpeg'; base64: string }[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 12); i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    texts.push(tc.items.map(it => ('str' in it ? it.str : '')).join(' '));
    if (i <= 3) {
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(2, 1100 / base.width) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        pages.push({ mime: 'image/jpeg', base64: canvas.toDataURL('image/jpeg', 0.72).split(',')[1] ?? '' });
      }
    }
  }
  return { text: texts.join('\n\n'), pages: pages.filter(p => p.base64) };
}

/** Staff read any creator's kit; an applicant reads their own (apply-kit). */
export function extractKit(text: string, pages: { mime: 'image/jpeg'; base64: string }[], who: 'staff' | 'applicant' = 'staff') {
  return post<KitExtract>(who === 'staff' ? '/api/ai/kit-import' : '/api/ai/apply-kit', { text, pages });
}

// ── Saving ──────────────────────────────────────────────────────────────────
export async function saveStaffKit(creatorId: string, d: KitDraft): Promise<{ ok: boolean; error?: string; figuresSkipped?: boolean }> {
  const niches = splitList(d.niches);
  const countries = splitList(d.audience_countries);
  const women = numOrNull(d.audience_women), men = numOrNull(d.audience_men);
  if (women != null && men != null && women + men > 100.5) return { ok: false, error: t('Audience women and men can’t add up to more than 100%.') };

  const profileOk = await updateProfile(creatorId, {
    bio: d.bio.trim() || null, location: d.location.trim() || null,
    niche: niches[0] ?? null, niches: niches.length ? niches : null,
    languages: splitList(d.languages), website_url: d.website.trim() || null,
    instagram_handle: d.instagram_handle.trim().replace(/^@+/, '') || null,
    tiktok_handle: d.tiktok_handle.trim().replace(/^@+/, '') || null,
    youtube_handle: d.youtube_handle.trim().replace(/^@+/, '') || null,
    average_views: numOrNull(d.average_views),
    audience_age_range: d.audience_age_range.trim() || null,
    audience_gender_split: women != null || men != null ? [women != null ? `${women}% women` : null, men != null ? `${men}% men` : null].filter(Boolean).join(', ') : null,
    audience_countries: countries.map(c => c.replace(/\s*\d+(?:\.\d+)?%$/, '')),
    rate_card: d.rate_card.trim() || null, previous_brands: d.previous_brands.trim() || null,
  } as Record<string, unknown>);
  if (!profileOk) return { ok: false, error: t('Their profile didn’t save. Check your connection and try again.') };

  // Rates merge into the kit document; their look, posts and visibility stay.
  const kit = (await getMediaKit(creatorId)) ?? {};
  const rates = { ...(kit.rates ?? {}) } as Record<string, number | undefined>;
  const put = (k: string, v: string) => { const n = numOrNull(v); if (n != null) rates[k] = n; else delete rates[k]; };
  put('base', d.rate_base); put('reel', d.rate_reel); put('story', d.rate_story); put('youtube', d.rate_youtube);
  const kitOk = await saveMediaKit(creatorId, { ...kit, rates });
  if (!kitOk) return { ok: false, error: t('The profile saved, but their rates didn’t. Try saving again.') };

  // Figures: the creator's claim, unverified; a verified figure is kept.
  const items: { platform: string; metric: string; value_num: number | null; value_text: string | null }[] = [];
  const fig = (platform: string, metric: string, v: string) => { const n = numOrNull(v); if (n != null) items.push({ platform, metric, value_num: n, value_text: null }); };
  fig('instagram', 'followers', d.instagram_followers);
  fig('tiktok', 'followers', d.tiktok_followers);
  fig('youtube', 'followers', d.youtube_subscribers);
  fig('all', 'engagement_rate', d.engagement_rate);
  fig('all', 'avg_views', d.average_views);
  fig('youtube', 'avg_shorts_views', d.shorts_views);
  if (women != null || men != null) items.push({ platform: 'all', metric: 'audience_gender', value_num: null, value_text: JSON.stringify({ women, men }) });
  const iso = countries.map(c => {
    const m = c.match(/^(.*?)\s*(\d+(?:\.\d+)?)%$/);
    const code = isoForCountryName((m ? m[1] : c).trim());
    return code ? { c: code, p: m ? Number(m[2]) : null } : null;
  }).filter((x): x is { c: string; p: number | null } => !!x).slice(0, 5);
  if (iso.length) items.push({ platform: 'all', metric: 'audience_countries', value_num: null, value_text: JSON.stringify(iso) });
  if (!items.length) return { ok: true };
  const { error } = await supabase.rpc('staff_set_creator_metrics', { p_creator: creatorId, p_items: items });
  if (error) {
    console.error('[kit] figures:', error.message);
    if (/staff_set_creator_metrics|function .* does not exist|schema cache/i.test(error.message)) return { ok: true, figuresSkipped: true };
    return { ok: false, error: /percent|100%|countries|range/i.test(error.message) ? error.message : t('The profile and rates saved, but the audience figures didn’t. Try again.') };
  }
  return { ok: true };
}
