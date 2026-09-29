/**
 * Signal — creator metrics with provenance (migration 041).
 *
 * One figure = one row: its value, where it came from, and whether Signal has
 * checked it. This module is the single place that knows which figures matter
 * on which platform, how they are written, and when a verification is old
 * enough to be worth refreshing. The creator panel, the staff review and the
 * public kit all read it, so the three can never describe a figure differently.
 *
 * The platforms are deliberately NOT treated as the same thing: a TikTok's
 * value is in its views, a YouTube channel splits long-form from Shorts, an
 * Instagram account has reach. Only figures the platforms' own analytics
 * report are listed — nothing here is derived or estimated.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { COUNTRIES } from './countries';
import { kickEmail } from './db';
import { t, tk } from './i18n';
import { friendlyDbError } from './dbErrors';

export type Platform = 'instagram' | 'tiktok' | 'youtube' | 'all';
export type MetricKey =
  | 'followers' | 'engagement_rate' | 'avg_views' | 'avg_reach' | 'avg_shorts_views'
  | 'audience_gender' | 'audience_age' | 'audience_countries';
export type MetricStatus = 'unverified' | 'pending' | 'verified' | 'needs_update';
export type MetricSource = 'creator' | 'public' | 'signal';
export type EvidenceStatus = 'submitted' | 'accepted' | 'rejected' | 'info_requested';

export interface MetricDef {
  key: MetricKey;
  label: string;
  kind: 'count' | 'percent' | 'text' | 'gender' | 'countries';
  placeholder: string;
  hint?: string;
}

export interface CreatorMetric {
  id: string;
  creator_id: string;
  platform: Platform;
  metric: MetricKey;
  value_num: number | null;
  value_text: string | null;
  source: MetricSource;
  status: MetricStatus;
  as_of: string | null;
  verified_at: string | null;
  verified_by: string | null;
  verified_evidence_id: string | null;
  review_note: string | null;
  updated_at: string;
}

export interface CreatorEvidence {
  id: string;
  creator_id: string;
  platform: Platform;
  metric_keys: MetricKey[];
  file_path: string;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  note: string | null;
  status: EvidenceStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

const AUDIENCE: MetricDef[] = [
  { key: 'audience_gender', label: tk('Audience gender'), kind: 'gender', placeholder: '' },
  { key: 'audience_age', label: tk('Audience age'), kind: 'text', placeholder: '18–24 41%, 25–34 38%' },
  { key: 'audience_countries', label: tk('Top countries'), kind: 'countries', placeholder: '' },
];

// ── Structured audience values ──────────────────────────────────────────────
//
// Gender and countries used to be free text, which produced "72% women",
// "Women 64%, Men 34%" and "UK, U.K., England" for the same facts. They are
// stored as small JSON documents now (the SQL validates the shape), and
// anything older that is not JSON is shown as the creator wrote it.

export interface GenderSplit { women: number | null; men: number | null; other: number | null }
export interface CountryShare { c: string; p: number | null }

export function parseGender(text: string | null | undefined): GenderSplit | null {
  if (!text || !text.trim().startsWith('{')) return null;
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return { women: n(o.women), men: n(o.men), other: n(o.other) };
  } catch { return null; }
}

export function parseCountries(text: string | null | undefined): CountryShare[] | null {
  if (!text || !text.trim().startsWith('[')) return null;
  try {
    const a = JSON.parse(text) as Array<Record<string, unknown>>;
    return a.filter(x => typeof x?.c === 'string').map(x => ({ c: String(x.c), p: typeof x.p === 'number' ? x.p : null }));
  } catch { return null; }
}

export function countryName(code: string): string {
  return COUNTRIES.find(c => c.code === code)?.name ?? code;
}

/** Problems a creator should fix before saving, in words. */
export function validateGender(g: GenderSplit): string | null {
  const vals = [g.women, g.men, g.other].filter((v): v is number => v != null);
  if (vals.some(v => v < 0 || v > 100)) return t('Each share is between 0 and 100%.');
  const total = vals.reduce((a, b) => a + b, 0);
  if (total > 100.5) return t('These add up to {n}% — they can\'t be more than 100%.', { n: Math.round(total) });
  return null;
}

export function validateCountries(list: CountryShare[]): string | null {
  if (list.some(x => x.p != null && (x.p < 0 || x.p > 100))) return t('Each share is between 0 and 100%.');
  const total = list.reduce((a, x) => a + (x.p ?? 0), 0);
  if (total > 100.5) return t('These add up to {n}% — they can\'t be more than 100%.', { n: Math.round(total) });
  return null;
}

export const PLATFORMS: Array<{ id: Platform; label: string; evidenceHint: string; metrics: MetricDef[] }> = [
  {
    id: 'instagram',
    label: 'Instagram',
    evidenceHint: tk('Instagram app → Professional dashboard → Insights. The Overview for the last 30 days, and the Audience tab.'),
    metrics: [
      { key: 'followers', label: tk('Followers'), kind: 'count', placeholder: '78,700' },
      { key: 'engagement_rate', label: tk('Engagement rate'), kind: 'percent', placeholder: '2.4', hint: tk('As a percentage.') },
      { key: 'avg_views', label: tk('Typical Reel views'), kind: 'count', placeholder: '21,000', hint: tk('Across your recent Reels, roughly.') },
      { key: 'avg_reach', label: tk('Accounts reached (30 days)'), kind: 'count', placeholder: '140,000' },
      ...AUDIENCE,
    ],
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    evidenceHint: tk('TikTok → Profile → ☰ → Creator tools → Analytics. The Overview for the last 28 days, and the Viewers tab.'),
    metrics: [
      { key: 'followers', label: tk('Followers'), kind: 'count', placeholder: '51,200' },
      { key: 'avg_views', label: tk('Typical views per video'), kind: 'count', placeholder: '18,000', hint: tk('What a normal video gets — not your best one.') },
      { key: 'engagement_rate', label: tk('Engagement rate'), kind: 'percent', placeholder: '6.1' },
      ...AUDIENCE,
    ],
  },
  {
    id: 'youtube',
    label: 'YouTube',
    evidenceHint: tk('YouTube Studio → Analytics. The Overview for the last 28 days, the Content tab split by Videos and Shorts, and the Audience tab.'),
    metrics: [
      { key: 'followers', label: tk('Subscribers'), kind: 'count', placeholder: '8,900' },
      { key: 'avg_views', label: tk('Typical long-form views'), kind: 'count', placeholder: '6,500' },
      { key: 'avg_shorts_views', label: tk('Typical Shorts views'), kind: 'count', placeholder: '12,000' },
      { key: 'engagement_rate', label: tk('Engagement rate'), kind: 'percent', placeholder: '4.2' },
      ...AUDIENCE,
    ],
  },
  {
    // Figures from before per-platform analytics existed. Shown so nothing a
    // creator entered disappears; new figures belong under a platform.
    id: 'all',
    label: tk('Across platforms'),
    evidenceHint: tk('Screenshots from whichever platform these figures came from.'),
    metrics: [
      { key: 'engagement_rate', label: tk('Engagement rate'), kind: 'percent', placeholder: '4.8' },
      { key: 'avg_views', label: tk('Typical views'), kind: 'count', placeholder: '18,000' },
      ...AUDIENCE,
    ],
  },
];

export function platformDef(p: Platform) {
  return PLATFORMS.find(x => x.id === p)!;
}

export function metricDef(p: Platform, key: MetricKey): MetricDef | undefined {
  return platformDef(p)?.metrics.find(m => m.key === key);
}

/**
 * Verifications are dated, not permanent. After this long a verified figure
 * is flagged as due a refresh — it stays verified, with its date, but staff
 * and the creator are nudged. A figure is never silently "un-verified" by age.
 */
export const REFRESH_AFTER_DAYS = 90;

export function isStale(m: Pick<CreatorMetric, 'status' | 'verified_at'>, now = Date.now()): boolean {
  if (m.status !== 'verified' || !m.verified_at) return false;
  return now - new Date(m.verified_at).getTime() > REFRESH_AFTER_DAYS * 86_400_000;
}

export function formatValue(def: Pick<MetricDef, 'kind'> | undefined, m: Pick<CreatorMetric, 'value_num' | 'value_text'>): string {
  if (def?.kind === 'gender') {
    const g = parseGender(m.value_text);
    if (!g) return m.value_text ?? '';
    return [[t('Women'), g.women], [t('Men'), g.men], [t('Other'), g.other]]
      .filter(([, v]) => v != null).map(([k, v]) => `${k} ${v}%`).join(' · ');
  }
  if (def?.kind === 'countries') {
    const list = parseCountries(m.value_text);
    if (!list) return m.value_text ?? '';
    return list.map(x => `${countryName(x.c)}${x.p != null ? ` ${x.p}%` : ''}`).join(' · ');
  }
  if (!def || def.kind === 'text') return m.value_text ?? '';
  if (m.value_num == null) return '';
  if (def.kind === 'percent') return `${Number(m.value_num).toLocaleString('en-GB', { maximumFractionDigits: 2 })}%`;
  const n = Number(m.value_num);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 10_000) return `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  return n.toLocaleString('en-GB');
}

/** "24 Sep 2026" — the date a figure was checked. */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** What the creator is asked to type, from what is stored. */
export function toInput(def: MetricDef, m?: Pick<CreatorMetric, 'value_num' | 'value_text'> | null): string {
  if (!m) return '';
  if (def.kind === 'text' || def.kind === 'gender' || def.kind === 'countries') return m.value_text ?? '';
  return m.value_num == null ? '' : String(m.value_num);
}

/** And back. Counts accept "78,700" and "78.7k"; percentages accept "2.4%". */
export function fromInput(def: MetricDef, raw: string): { value_num: number | null; value_text: string | null } {
  const t = raw.trim();
  if (!t) return { value_num: null, value_text: null };
  if (def.kind === 'text' || def.kind === 'gender' || def.kind === 'countries') return { value_num: null, value_text: t.slice(0, 300) };
  const k = /k$/i.test(t) ? 1000 : /m$/i.test(t) ? 1_000_000 : 1;
  const n = Number(t.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return { value_num: null, value_text: null };
  return { value_num: def.kind === 'count' ? Math.round(n * k) : Math.round(n * 100) / 100, value_text: null };
}

// ── Data ────────────────────────────────────────────────────────────────────

const EVIDENCE_BUCKET = 'creator-evidence';
export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
export const EVIDENCE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'application/pdf'];

/** Figures and evidence for one creator. RLS: the creator themself, or staff. */
export async function getCreatorMetrics(creatorId: string): Promise<{ metrics: CreatorMetric[]; evidence: CreatorEvidence[] }> {
  if (!isSupabaseConfigured) return { metrics: [], evidence: [] };
  const [m, e] = await Promise.all([
    supabase.from('creator_metrics').select('*').eq('creator_id', creatorId),
    supabase.from('creator_evidence').select('*').eq('creator_id', creatorId).order('created_at', { ascending: false }),
  ]);
  if (m.error || e.error) throw new Error(t('Analytics could not be loaded.'));
  return { metrics: (m.data ?? []) as CreatorMetric[], evidence: (e.data ?? []) as CreatorEvidence[] };
}

export async function saveMyMetrics(items: Array<{ platform: Platform; metric: MetricKey; value_num: number | null; value_text: string | null }>): Promise<{ ok: boolean; error?: string }> {
  if (!items.length) return { ok: true };
  const { error } = await supabase.rpc('set_my_metrics', { p_items: items });
  if (error) {
    console.error('[metrics] save:', error.message);
    return { ok: false, error: /percentage|range/i.test(error.message) ? error.message : t('Signal could not save those figures. Try again.') };
  }
  return { ok: true };
}

/**
 * Upload a screenshot into the creator's own PRIVATE folder, then record it.
 * The file has no public URL; staff read it through a short-lived signed one.
 */
export async function submitEvidence(creatorId: string, file: File, platform: Platform, metrics: MetricKey[], note: string): Promise<{ ok: boolean; error?: string }> {
  if (!EVIDENCE_TYPES.includes(file.type)) return { ok: false, error: t('Use a screenshot (PNG, JPG, WebP or HEIC) or a PDF.') };
  if (file.size > EVIDENCE_MAX_BYTES) return { ok: false, error: t('Files must be under 10 MB.') };
  if (!metrics.length) return { ok: false, error: t('Choose which figures the screenshot shows.') };
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
  const path = `${creatorId}/${platform}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const up = await supabase.storage.from(EVIDENCE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) {
    console.error('[metrics] evidence upload:', up.error.message);
    return { ok: false, error: /bucket/i.test(up.error.message) ? t('Evidence uploads are not set up yet. Tell Signal.') : t('That upload did not go through. Try again.') };
  }
  const { error } = await supabase.rpc('submit_metric_evidence', {
    p_platform: platform, p_metrics: metrics, p_path: path,
    p_file_name: file.name, p_mime: file.type, p_size: file.size, p_note: note || null,
  });
  if (error) {
    console.error('[metrics] evidence submit:', error.message);
    return { ok: false, error: /Enter the figure/.test(error.message) ? t('Save the figures first, then add evidence for them.') : t('That did not go through. Try again.') };
  }
  return { ok: true };
}

/** Staff: a link to the private file that works for five minutes. */
export async function evidenceUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(EVIDENCE_BUCKET).createSignedUrl(path, 300);
  if (error) { console.error('[metrics] signed url:', error.message); return null; }
  return data?.signedUrl ?? null;
}

export async function reviewMetric(metricId: string, action: 'verify' | 'needs_update', opts: { value_num?: number | null; value_text?: string | null; evidenceId?: string | null; note?: string } = {}): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.rpc('review_metric', {
    p_metric: metricId, p_action: action,
    p_value_num: opts.value_num ?? null, p_value_text: opts.value_text ?? null,
    p_evidence: opts.evidenceId ?? null, p_note: opts.note ?? null, p_as_of: null,
  });
  if (error) { console.error('[metrics] review:', error.message); return { ok: false, error: error.message }; }
  return { ok: true };
}

export async function reviewEvidence(evidenceId: string, action: 'accept' | 'reject' | 'request_info', note?: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.rpc('review_evidence', { p_evidence: evidenceId, p_action: action, p_note: note ?? null });
  if (error) { console.error('[metrics] evidence review:', error.message); return { ok: false, error: error.message }; }
  kickEmail(); // the creator's email is queued with the decision (043)
  return { ok: true };
}

/** Staff roster: how many submissions each creator has waiting. */
export async function getOpenEvidenceCounts(): Promise<Record<string, number>> {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase.from('creator_evidence').select('creator_id').eq('status', 'submitted');
  if (error) { console.error('[metrics] open evidence:', error.message); return {}; }
  const out: Record<string, number> = {};
  for (const r of data ?? []) out[r.creator_id as string] = (out[r.creator_id as string] ?? 0) + 1;
  return out;
}

export type VerifyMethod = 'public_profile' | 'insights_evidence' | 'live_check' | 'connected_account';
export interface KitMetric { platform: Platform; metric: MetricKey; value_num: number | null; value_text: string | null; state: 'verified' | 'creator' | 'public'; verified_on: string | null; method?: VerifyMethod | null }

/** Brand-facing: values and state only. Never evidence. */
export async function getKitMetrics(username: string): Promise<KitMetric[]> {
  const { data, error } = await supabase.rpc('public_media_kit_metrics', { p_username: username });
  if (error) { console.error('[media kit] metrics:', error.message); return []; }
  return (data ?? []) as KitMetric[];
}

export async function getKitDetails(username: string): Promise<{ content_formats: string[] | null; languages: string[] | null; previous_brands: string | null; youtube_handle: string | null } | null> {
  const { data, error } = await supabase.rpc('public_media_kit_details', { p_username: username }).maybeSingle();
  if (error) { console.error('[media kit] details:', error.message); return null; }
  return (data as never) ?? null;
}

// ── Staff verification without a submission (061) ─────────────────────────

/** How a figure was checked, as brands and staff read it. */
export const METHOD_LABEL: Record<VerifyMethod, string> = {
  public_profile: tk('Checked on their public profile'),
  insights_evidence: tk('Verified from their analytics'),
  live_check: tk('Verified on a live call'),
  connected_account: tk('Verified from their connected account'),
};

/** What a public profile can show: followers, and views on TikTok/YouTube. Mirrors metric_publicly_visible(). */
export function publiclyVisible(platform: Platform, metric: MetricKey): boolean {
  return metric === 'followers' || ((metric === 'avg_views' || metric === 'avg_shorts_views') && (platform === 'tiktok' || platform === 'youtube'));
}

export async function staffRecordMetric(args: {
  creatorId: string; platform: Platform; metric: MetricKey; value_num?: number | null; value_text?: string | null;
  method: Exclude<VerifyMethod, 'connected_account'>; note?: string; evidenceId?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.rpc('staff_record_metric', {
    p_creator: args.creatorId, p_platform: args.platform, p_metric: args.metric,
    p_value_num: args.value_num ?? null, p_value_text: args.value_text ?? null,
    p_method: args.method, p_note: args.note ?? null, p_evidence: args.evidenceId ?? null,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message, t('That didn’t save.')) };
  return { ok: true };
}

// ── The new-creator verification checklist ────────────────────────────────
export type CheckItem = 'identity' | 'followers_match' | 'active_account' | 'engagement_plausible' | 'comments_genuine'
  | 'no_growth_spikes' | 'views_ratio' | 'audience_location' | 'location_claim' | 'brand_safety' | 'ad_disclosure' | 'past_brand_work';
export type CheckResult = 'pass' | 'concern' | 'fail' | 'na';
export interface CreatorCheck { item: CheckItem; result: CheckResult; note: string | null; checked_by: string | null; checked_at: string }

/** The checklist, in the order you'd work through it, with how to check each. */
export const CHECKLIST: { item: CheckItem; label: string; how: string }[] = [
  { item: 'identity', label: tk('The accounts are really theirs'), how: tk('Ask them to DM Signal from the account, or add a word we give them to their bio for a day.') },
  { item: 'followers_match', label: tk('Follower counts match what they told us'), how: tk('Open each profile and compare. Then record the real count below as “Checked on their public profile”.') },
  { item: 'active_account', label: tk('The account is active'), how: tk('Posted in the last 30 days, and regularly before that.') },
  { item: 'engagement_plausible', label: tk('Engagement is believable'), how: tk('Add up likes + comments on their last 9 posts, divide by 9, then by followers. Use the calculator below. Very low (<0.5%) or very high (>15%) needs a closer look.') },
  { item: 'comments_genuine', label: tk('Comments are from real people'), how: tk('Read comments on a few posts. Emoji-only, generic (“Nice pic!”) or the same accounts every time suggests bots or engagement groups.') },
  { item: 'no_growth_spikes', label: tk('No unexplained follower jumps'), how: tk('Check their growth history (e.g. Social Blade). A sudden jump with no viral post behind it often means bought followers.') },
  { item: 'views_ratio', label: tk('Views make sense for their size'), how: tk('On Reels/TikTok/YouTube, typical views vs followers. A big account with very few views is a red flag.') },
  { item: 'audience_location', label: tk('Audience looks like where they say'), how: tk('Language and location of commenters, local references. Useful when a brand wants a country (e.g. UK).') },
  { item: 'location_claim', label: tk('They live where they say'), how: tk('Their content, tagged places and what they told us agree.') },
  { item: 'brand_safety', label: tk('Brand safe'), how: tk('Scroll back a few months: nothing a mainstream brand wouldn’t be associated with.') },
  { item: 'ad_disclosure', label: tk('Discloses ads properly'), how: tk('Past paid posts are marked #ad / “Paid partnership”.') },
  { item: 'past_brand_work', label: tk('Past brand work checks out'), how: tk('Brands they listed actually appear in their posts.') },
];

export async function getCreatorChecks(creatorId: string): Promise<CreatorCheck[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('creator_checks').select('item, result, note, checked_by, checked_at').eq('creator_id', creatorId);
  if (error) { console.error('[checks] get:', error.message); return []; }
  return (data ?? []) as CreatorCheck[];
}

export async function setCreatorCheck(creatorId: string, item: CheckItem, result: CheckResult | null, note?: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.rpc('set_creator_check', { p_creator: creatorId, p_item: item, p_result: result, p_note: note ?? null });
  if (error) return { ok: false, error: friendlyDbError(error.message, t('That didn’t save.')) };
  return { ok: true };
}

/** Roster: how far each creator's checklist has got. */
export async function getChecksProgress(): Promise<Record<string, { done: number; flagged: number }>> {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase.from('creator_checks').select('creator_id, result');
  if (error) return {};
  const out: Record<string, { done: number; flagged: number }> = {};
  for (const r of (data ?? []) as { creator_id: string; result: CheckResult }[]) {
    const o = (out[r.creator_id] ??= { done: 0, flagged: 0 });
    o.done++; if (r.result === 'concern' || r.result === 'fail') o.flagged++;
  }
  return out;
}

/** Engagement rate from the last posts: (likes + comments) / posts / followers, in %. */
export function engagementRate(totalInteractions: number, posts: number, followers: number): number | null {
  if (!(totalInteractions >= 0) || !(posts > 0) || !(followers > 0)) return null;
  return Math.round((totalInteractions / posts / followers) * 1000) / 10;
}
