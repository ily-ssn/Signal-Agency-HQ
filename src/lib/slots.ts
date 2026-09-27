/**
 * Slots (migration 049): a creator's upcoming content, dated and forecast,
 * optionally open to a brand partner. Booked through a Deal Card; measured
 * 7 days after going live; forecast vs actual becomes forecast accuracy on
 * the creator's track record.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { DELIVERABLES, type DeliverableKind } from './dealCards';
import { t, tk } from './i18n';

export type SlotFormat = Extract<DeliverableKind,
  'tiktok_video' | 'instagram_reel' | 'instagram_post' | 'instagram_story' | 'youtube_video' | 'youtube_short'>;
export const SLOT_FORMATS: SlotFormat[] = ['tiktok_video', 'instagram_reel', 'instagram_post', 'instagram_story', 'youtube_video', 'youtube_short'];
export type SlotStatus = 'planned' | 'booked' | 'posted' | 'measured' | 'cancelled';
export type CommercialFormat = 'dedicated' | 'integrated' | 'product_placement' | 'open';

/** What kind of partnership a slot suits (050). Public; the price is not. */
export const COMMERCIAL_FORMATS: { id: CommercialFormat; label: string }[] = [
  { id: 'open', label: tk('Open to discuss') },
  { id: 'dedicated', label: tk('Dedicated to the brand') },
  { id: 'integrated', label: tk('Brand integrated into the piece') },
  { id: 'product_placement', label: tk('Product placement') },
];
export function commercialLabel(c: CommercialFormat | null | undefined): string {
  return t(COMMERCIAL_FORMATS.find(x => x.id === c)?.label ?? 'Open to discuss');
}

export interface Slot {
  id: string;
  creator_id: string;
  format: SlotFormat;
  goes_live_on: string;
  concept: string;
  forecast_low: number;
  forecast_high: number;
  open_to_partner: boolean;
  /** Indicative "from" rate: private to the creator and Signal (050). */
  price_pence: number | null;
  currency: 'GBP' | 'EUR' | 'USD';
  category: string | null;
  commercial_format: CommercialFormat;
  status: SlotStatus;
  deal_card_id: string | null;
  post_url: string | null;
  actual_views: number | null;
  actual_source: 'creator' | 'signal' | null;
  measured_at: string | null;
  // inventory only
  creator_name?: string;
  username?: string;
  proposals?: number;
}

export interface OpenSlot {
  id: string; format: SlotFormat; platform: 'instagram' | 'tiktok' | 'youtube'; goes_live_on: string;
  concept: string; category: string | null; commercial_format: CommercialFormat; forecast_low: number; forecast_high: number;
}

export interface ForecastRecord { measured: number; in_range: number; above: number; below: number; verified: number }

export function formatLabel(f: SlotFormat): string {
  const one = DELIVERABLES.find(d => d.kind === f)?.one;
  return one ? t(one) : f;
}

export function platformOf(f: SlotFormat): 'instagram' | 'tiktok' | 'youtube' {
  return f.startsWith('tiktok') ? 'tiktok' : f.startsWith('instagram') ? 'instagram' : 'youtube';
}

export function views(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

export function forecastText(low: number, high: number): string {
  return t('{low}–{high} views', { low: views(low), high: views(high) });
}

export function slotDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', opts);
}

/** The day views can be recorded: 7 days after going live. */
export function measurableFrom(goesLiveOn: string): string {
  const d = new Date(`${goesLiveOn}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

/** Where the actual landed against the forecast. */
export function outcome(s: Pick<Slot, 'actual_views' | 'forecast_low' | 'forecast_high'>): 'in_range' | 'above' | 'below' | null {
  if (s.actual_views == null) return null;
  return s.actual_views > s.forecast_high ? 'above' : s.actual_views < s.forecast_low ? 'below' : 'in_range';
}

/** "7 of 9 forecasts landed in range" — or nothing until there is history. */
export function accuracyText(r: ForecastRecord | null | undefined): string | null {
  if (!r || r.measured === 0) return null;
  return r.measured === 1
    ? t('{n} of {total} forecast landed in range', { n: r.in_range, total: r.measured })
    : t('{n} of {total} forecasts landed in range', { n: r.in_range, total: r.measured });
}

const clean = (m: string | undefined) =>
  m && !/violates|syntax|function|relation|permission denied|jwt/i.test(m) ? m : t('That did not save. Try again.');

// ── Creator ─────────────────────────────────────────────────────────────────
export async function listMySlots(userId: string): Promise<Slot[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('content_slots').select('*').eq('creator_id', userId)
    .neq('status', 'cancelled').order('goes_live_on', { ascending: true });
  if (error) { console.error('[slots]', error.message); return []; }
  return (data ?? []) as Slot[];
}

export async function saveSlot(s: {
  id?: string | null; format: SlotFormat; goes_live_on: string; concept: string; forecast_low: number; forecast_high: number;
  open_to_partner: boolean; price_pence: number | null; currency?: Slot['currency'];
  category?: string | null; commercial_format?: CommercialFormat;
}): Promise<Slot> {
  const { data, error } = await supabase.rpc('slot_save', {
    p_id: s.id ?? null, p_format: s.format, p_goes_live_on: s.goes_live_on, p_concept: s.concept,
    p_low: s.forecast_low, p_high: s.forecast_high, p_open: s.open_to_partner, p_price: s.price_pence, p_currency: s.currency ?? 'GBP',
    p_category: s.category ?? null, p_commercial: s.commercial_format ?? 'open',
  });
  if (error) throw new Error(clean(error.message));
  if (!data) throw new Error(t('That didn’t save. Refresh and try again.'));
  return data as Slot;
}

export async function cancelSlot(id: string): Promise<void> {
  const { error } = await supabase.rpc('slot_cancel', { p_id: id });
  if (error) throw new Error(clean(error.message));
}

export async function measureSlot(id: string, url: string, viewsN: number | null): Promise<Slot> {
  const { data, error } = await supabase.rpc('slot_measure', { p_id: id, p_url: url, p_views: viewsN });
  if (error) throw new Error(clean(error.message));
  if (!data) throw new Error(t('That didn’t save. Refresh and try again.'));
  return data as Slot;
}

// ── Signal ──────────────────────────────────────────────────────────────────
export async function slotInventory(days = 56): Promise<Slot[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('slot_inventory', { p_days: days });
  if (error) { console.error('[slots] inventory', error.message); return []; }
  return (data ?? []) as Slot[];
}

export async function verifySlot(id: string, viewsN: number): Promise<Slot> {
  const { data, error } = await supabase.rpc('slot_verify', { p_id: id, p_views: viewsN });
  if (error) throw new Error(clean(error.message));
  if (!data) throw new Error(t('That didn’t save. Refresh and try again.'));
  return data as Slot;
}

// ── Public ──────────────────────────────────────────────────────────────────
export async function publicOpenSlots(username: string): Promise<OpenSlot[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('public_open_slots', { p_username: username });
  if (error) return [];
  return (data ?? []) as OpenSlot[];
}
