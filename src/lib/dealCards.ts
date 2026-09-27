/**
 * Deal Cards (migration 048): one partnership as one object.
 *
 * Terms are structured, so a counter-proposal is a set of changed FIELDS,
 * and `diffTerms` can show exactly what moved ("£1,500 → £1,850"). The
 * database validates every term again (deal_terms_clean); this file only
 * describes, compares and calls.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { kickEmail } from './db';
import { t, tk } from './i18n';

export type DeliverableKind =
  | 'tiktok_video' | 'instagram_reel' | 'instagram_post' | 'instagram_story'
  | 'youtube_video' | 'youtube_short' | 'ugc_video' | 'event_appearance';

export const DELIVERABLES: { kind: DeliverableKind; one: string; many: string }[] = [
  { kind: 'tiktok_video', one: tk('TikTok video'), many: tk('TikTok videos') },
  { kind: 'instagram_reel', one: tk('Instagram Reel'), many: tk('Instagram Reels') },
  { kind: 'instagram_post', one: tk('Instagram post'), many: tk('Instagram posts') },
  { kind: 'instagram_story', one: tk('Instagram story'), many: tk('Instagram stories') },
  { kind: 'youtube_video', one: tk('YouTube video'), many: tk('YouTube videos') },
  { kind: 'youtube_short', one: tk('YouTube Short'), many: tk('YouTube Shorts') },
  { kind: 'ugc_video', one: tk('UGC video (not posted)'), many: tk('UGC videos (not posted)') },
  { kind: 'event_appearance', one: tk('Event appearance'), many: tk('Event appearances') },
];

export interface DealTerms {
  deliverables: { kind: DeliverableKind; qty: number }[];
  fee_pence: number;
  currency: 'GBP' | 'EUR' | 'USD';
  usage_organic: boolean;
  usage_paid: boolean;
  usage_months: number;
  exclusivity_category: string | null;
  exclusivity_days: number;
  revisions: number;
  deadline: string;
  payment_days: number;
  notes?: string | null;
}

export type DealStatus = 'proposed' | 'countered' | 'agreed' | 'declined' | 'withdrawn';
export type DealAction = 'accept' | 'counter' | 'decline' | 'withdraw';

export interface DealEvent {
  version: number;
  action: 'proposed' | 'countered' | 'accepted' | 'declined' | 'withdrawn';
  party: 'brand' | 'creator' | 'signal';
  terms: DealTerms | null;
  note: string | null;
  at: string;
  by?: string | null;
}

export interface DealCard {
  id: string;
  title: string;
  status: DealStatus;
  turn: 'creator' | 'brand' | null;
  version: number;
  terms: DealTerms;
  brand_company: string;
  brand_contact: string;
  brand_email?: string | null;
  creator: { name: string; username: string; avatar_url: string | null } | null;
  campaign_creator_id: string | null;
  /** The creator's slot this card books, when it came from one (049). */
  slot?: { id: string; format: DeliverableKind; goes_live_on: string; concept: string; category?: string | null; commercial_format?: string;
          forecast_low: number; forecast_high: number; status: string; indicative_pence?: number | null } | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  events: DealEvent[];
}

const SYMBOL = { GBP: '£', EUR: '€', USD: '$' } as const;
export function money(pence: number, ccy: DealTerms['currency'] = 'GBP'): string {
  return `${SYMBOL[ccy] ?? ''}${(pence / 100).toLocaleString('en-GB', { maximumFractionDigits: 0 })}`;
}

export function deliverablesText(d: DealTerms['deliverables']): string {
  return d.map(x => {
    const def = DELIVERABLES.find(k => k.kind === x.kind);
    return `${x.qty} ${x.qty === 1 ? (def ? t(def.one) : x.kind) : (def ? t(def.many) : x.kind)}`;
  }).join(' + ');
}

export function usageText(terms: Pick<DealTerms, 'usage_organic' | 'usage_paid' | 'usage_months'>): string {
  const kinds = [terms.usage_organic && t('Organic'), terms.usage_paid && t('Paid ads')].filter(Boolean).join(' + ') || t('No usage rights');
  if (!terms.usage_organic && !terms.usage_paid) return kinds;
  return terms.usage_months > 0 ? `${kinds} · ${terms.usage_months === 1 ? t('{n} month', { n: terms.usage_months }) : t('{n} months', { n: terms.usage_months })}` : `${kinds} · ${t('no time limit set')}`;
}

export function exclusivityText(terms: Pick<DealTerms, 'exclusivity_category' | 'exclusivity_days'>): string {
  return terms.exclusivity_days > 0 && terms.exclusivity_category ? `${terms.exclusivity_category} · ${t('{n} days', { n: terms.exclusivity_days })}` : t('None');
}

export function deadlineText(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The card as rows a person reads, in the order a deal is discussed. */
export function termRows(terms: DealTerms): { key: string; label: string; value: string }[] {
  return [
    { key: 'deliverables', label: t('Deliverables'), value: deliverablesText(terms.deliverables) },
    { key: 'fee', label: t('Fee'), value: terms.fee_pence > 0 ? money(terms.fee_pence, terms.currency) : t('Not set yet') },
    { key: 'usage', label: t('Usage'), value: usageText(terms) },
    { key: 'exclusivity', label: t('Exclusivity'), value: exclusivityText(terms) },
    { key: 'revisions', label: t('Revision rounds'), value: String(terms.revisions) },
    { key: 'deadline', label: t('Deadline'), value: deadlineText(terms.deadline) },
    { key: 'payment', label: t('Payment'), value: terms.payment_days === 0 ? t('On delivery') : t('Net {n}', { n: terms.payment_days }) },
  ];
}

/** Exactly what changed between two versions of the terms. */
export function diffTerms(from: DealTerms, to: DealTerms): { key: string; label: string; from: string; to: string }[] {
  const a = termRows(from); const b = termRows(to);
  return b.flatMap((row, i) => (row.value !== a[i].value ? [{ key: row.key, label: row.label, from: a[i].value, to: row.value }] : []));
}

export function defaultTerms(): DealTerms {
  const d = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  return {
    // No default fee: a number here would anchor the negotiation. The brand names it.
    deliverables: [{ kind: 'tiktok_video', qty: 1 }], fee_pence: 0, currency: 'GBP',
    usage_organic: true, usage_paid: false, usage_months: 6,
    exclusivity_category: null, exclusivity_days: 0, revisions: 1, deadline: d, payment_days: 30, notes: null,
  };
}

/** Whose move, in plain words, from the viewer's side. */
export function turnText(card: Pick<DealCard, 'status' | 'turn'>, viewer: 'brand' | 'creator'): string {
  if (card.status === 'agreed') return t('Agreed');
  if (card.status === 'declined') return t('Declined');
  if (card.status === 'withdrawn') return t('Withdrawn');
  return card.turn === viewer ? t('Your move') : t('Waiting on the other side');
}

const clean = (m: string | undefined) =>
  m && !/violates|syntax|function|relation|permission denied|jwt/i.test(m) ? m : t('That did not go through. Try again.');

// ── Brand side (no account; the link is the key) ────────────────────────────
export async function proposeDeal(body: {
  username: string; company: string; contact: string; email: string; title: string; terms: DealTerms; company_url_confirm?: string; slot_id?: string | null;
}): Promise<{ ok: true; token: string | null } | { ok: false; error?: string; errors?: Record<string, string> }> {
  try {
    const r = await fetch('/api/deals/propose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) return { ok: false, error: j.error, errors: j.errors };
    return { ok: true, token: j.token ?? null };
  } catch {
    return { ok: false, error: t('Could not reach Signal. Check your connection and try again.') };
  }
}

export async function getBrandCard(token: string): Promise<DealCard | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('deal_card_brand_get', { p_token: token });
  if (error) return null;
  return (data as DealCard) ?? null;
}

export async function brandRespond(token: string, version: number, action: DealAction, terms?: DealTerms, note?: string): Promise<DealCard> {
  const { data, error } = await supabase.rpc('deal_card_brand_respond', {
    p_token: token, p_version: version, p_action: action, p_terms: terms ?? null, p_note: note ?? null,
  });
  if (error) throw new Error(clean(error.message));
  void fetch('/api/deals/nudge', { method: 'POST' }).catch(() => undefined);
  if (!data) throw new Error(t('That didn’t go through. Refresh and try again.'));
  return data as DealCard;
}

// ── Creator and Signal side ─────────────────────────────────────────────────
export async function listDealCards(): Promise<DealCard[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('deal_card_list');
  if (error) { console.error('[deals]', error.message); return []; }
  return (data ?? []) as DealCard[];
}

export async function respondDealCard(id: string, version: number, action: DealAction, terms?: DealTerms, note?: string): Promise<DealCard> {
  const { data, error } = await supabase.rpc('deal_card_respond', {
    p_card: id, p_version: version, p_action: action, p_terms: terms ?? null, p_note: note ?? null,
  });
  if (error) throw new Error(clean(error.message));
  kickEmail();
  if (!data) throw new Error(t('That didn’t go through. Refresh and try again.'));
  return data as DealCard;
}

export async function getTrackRecord(username: string): Promise<{ completed: number; active: number; brands: number; rehired: number; deal_cards: number; member_since: number } | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('public_track_record', { p_username: username });
  if (error) return null;
  return (data as never) ?? null;
}
