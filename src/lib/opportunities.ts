/**
 * Signal — opportunity presentation logic (pure, testable)
 *
 * Every rule that decides what a creator is TOLD about an opportunity lives
 * here, not inside components: interest state, closing-soon thresholds,
 * compensation wording, provenance attribution, deliverable formatting and
 * filtering. Authorization is NOT decided here — the database decides that.
 * This module only formats rows the caller was already allowed to read.
 */

import type { Opportunity, Profile, UserRole } from '../types';

// ── Interest state ────────────────────────────────────────────

export type InterestStatus =
  | 'interested' | 'declined' | 'selected' | 'not_selected' | 'withdrawn';

export interface OpportunityInterest {
  opportunity_id: string;
  creator_id: string;
  status: InterestStatus;
  decline_reason?: string | null;
  expressed_at?: string;
  updated_at?: string;
}

/** An opportunity plus this creator's own interest row (if any). */
export interface CreatorOpportunity extends Opportunity {
  interest?: OpportunityInterest | null;
}

// ── Deadlines ─────────────────────────────────────────────────

const DAY_MS = 86_400_000;
/** Opportunities closing within this many days are flagged. */
export const CLOSING_SOON_DAYS = 3;

export function daysUntilDeadline(deadline: string | null | undefined, now = new Date()): number | null {
  if (!deadline) return null;
  const d = new Date(deadline);
  if (isNaN(d.getTime())) return null;
  const a = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const b = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((b - a) / DAY_MS);
}

export function isClosingSoon(o: Opportunity, now = new Date()): boolean {
  const d = daysUntilDeadline(o.deadline, now);
  return d !== null && d >= 0 && d <= CLOSING_SOON_DAYS;
}

export function isExpired(o: Opportunity, now = new Date()): boolean {
  const d = daysUntilDeadline(o.deadline, now);
  return d !== null && d < 0;
}

/** Creator-facing deadline wording. Never invents a date. */
export function respondByLabel(deadline: string | null | undefined, now = new Date()): string | null {
  const d = daysUntilDeadline(deadline, now);
  if (d === null) return null;
  if (d < 0) return 'Closed';
  if (d === 0) return 'Respond today';
  if (d === 1) return 'Respond by tomorrow';
  if (d <= 14) return `Respond within ${d} days`;
  return `Respond by ${new Date(deadline as string).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

// ── Badges ────────────────────────────────────────────────────

export type BadgeTone = 'green' | 'amber' | 'neutral' | 'accent';
export interface OpportunityBadge { label: string; tone: BadgeTone }

/**
 * At most two badges per card — state first, then urgency. Keeping this
 * capped is what stops a card turning into a wall of pills.
 */
export function opportunityBadges(o: CreatorOpportunity, now = new Date()): OpportunityBadge[] {
  const out: OpportunityBadge[] = [];
  const status = o.interest?.status;

  if (status === 'selected')          out.push({ label: 'Selected', tone: 'green' });
  else if (status === 'interested')   out.push({ label: 'Interested', tone: 'green' });
  else if (status === 'declined')     out.push({ label: 'Passed', tone: 'neutral' });
  else if (status === 'not_selected') out.push({ label: 'Not selected', tone: 'neutral' });
  else if (o.is_invited)              out.push({ label: 'Direct invite', tone: 'accent' });

  // Invited creators still deserve to see the invite badge alongside state
  if (o.is_invited && status && status !== 'declined' && out.length < 2) {
    out.push({ label: 'Direct invite', tone: 'accent' });
  }
  if (out.length < 2 && isClosingSoon(o, now)) {
    out.push({ label: 'Closing soon', tone: 'amber' });
  }
  return out.slice(0, 2);
}

// ── Call to action ────────────────────────────────────────────

export interface InterestCta {
  /** Primary button label */
  label: string;
  /** false when the action is already recorded / no longer possible */
  enabled: boolean;
  /** Short explanation shown under the CTA */
  hint?: string;
  /** Whether a "Not for me" secondary action should be offered */
  canDecline: boolean;
}

export function interestCta(o: CreatorOpportunity, now = new Date()): InterestCta {
  if (o.status === 'closed' || o.status === 'archived') {
    return { label: 'Opportunity closed', enabled: false, canDecline: false,
      hint: 'This opportunity is no longer accepting responses.' };
  }
  if (isExpired(o, now)) {
    return { label: 'Response deadline passed', enabled: false, canDecline: false,
      hint: 'The deadline for this opportunity has passed.' };
  }
  switch (o.interest?.status) {
    case 'interested':
      return { label: 'Interest submitted', enabled: false, canDecline: true,
        hint: 'Signal and the brand can see you would like to be considered.' };
    case 'selected':
      return { label: 'Selected for this campaign', enabled: false, canDecline: false,
        hint: 'Signal will confirm scope and terms with you before it becomes a campaign.' };
    case 'not_selected':
      return { label: 'Not selected', enabled: false, canDecline: false,
        hint: 'You were not selected for this campaign this time.' };
    case 'declined':
      return { label: "I'm interested after all", enabled: true, canDecline: false,
        hint: 'You passed on this opportunity. You can still change your mind while it is open.' };
    case 'withdrawn':
      return { label: "I'm interested", enabled: true, canDecline: true };
    default:
      return { label: "I'm interested", enabled: true, canDecline: true };
  }
}

// ── Compensation ──────────────────────────────────────────────

export function formatCurrency(amount: number, currency = 'GBP'): string {
  try {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency', currency, maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString('en-GB')}`;
  }
}

/**
 * Honest compensation wording. A gifted campaign is never described as paid,
 * and a missing amount is never rendered as "£0".
 */
export function compensationLabel(o: Opportunity): string {
  const currency = o.currency ?? 'GBP';
  const min = o.pay_min ?? 0;
  const max = o.pay_max ?? 0;
  const hasAmount = min > 0 || max > 0;
  const range = !hasAmount ? null
    : min === max || !min || !max
      ? formatCurrency(max || min, currency)
      : `${formatCurrency(min, currency)}–${formatCurrency(max, currency)}`;

  switch (o.compensation_type) {
    case 'gifted':      return 'Gifted product';
    case 'paid_gifted': return range ? `${range} + product` : 'Paid + product';
    case 'negotiable':  return range ? `${range} (negotiable)` : 'Negotiable';
    case 'tbc':         return 'Compensation to be confirmed';
    case 'paid':        return range ?? 'Paid — amount to be confirmed';
    default:            return range ?? 'Compensation details will be confirmed';
  }
}

// ── Deliverables ──────────────────────────────────────────────

export interface Deliverable { quantity?: number; description: string; platform?: string }

/** Tolerates malformed rows rather than throwing inside a render. */
export function parseDeliverables(raw: unknown): Deliverable[] {
  if (!Array.isArray(raw)) return [];
  const out: Deliverable[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const description = typeof d.description === 'string' ? d.description.trim() : '';
    if (!description) continue;
    out.push({
      description,
      quantity: typeof d.quantity === 'number' && d.quantity > 0 ? d.quantity : undefined,
      platform: typeof d.platform === 'string' ? d.platform : undefined,
    });
  }
  return out;
}

export function deliverableLabel(d: Deliverable): string {
  return d.quantity && d.quantity > 1 ? `${d.quantity} × ${d.description}` : d.description;
}

/** One-line card summary, e.g. "1 × Reel + 2 × Stories". */
export function deliverablesSummary(raw: unknown, max = 2): string | null {
  const list = parseDeliverables(raw);
  if (list.length === 0) return null;
  const shown = list.slice(0, max).map(deliverableLabel).join(' + ');
  return list.length > max ? `${shown} +${list.length - max} more` : shown;
}

// ── Provenance ────────────────────────────────────────────────

const STAFF_ROLES: UserRole[] = ['owner', 'admin', 'ops'];

export interface Provenance {
  /** Card-sized attribution */
  short: string;
  /** Detail-page attribution */
  full: string;
  /** True when Signal posted it for a brand, rather than the brand itself */
  viaSignal: boolean;
}

/**
 * Accurate attribution from stored relationships — never a hard-coded name,
 * and never claims the brand posted something Signal staff created.
 */
export function provenanceLabel(o: Opportunity): Provenance | null {
  const poster = o.posted_by_name?.trim();
  const isStaff = !!o.created_by_role && STAFF_ROLES.includes(o.created_by_role);

  if (isStaff) {
    const onBehalfOf = o.on_behalf_of_brand_name?.trim() || o.brand_name?.trim();
    const who = poster ? `${poster} · Signal Team` : 'Signal Team';
    return {
      short: onBehalfOf ? `Signal Team · for ${onBehalfOf}` : 'Posted by Signal Team',
      full: onBehalfOf ? `Posted by ${who}, on behalf of ${onBehalfOf}` : `Posted by ${who}`,
      viaSignal: true,
    };
  }
  if (poster) {
    return { short: `Posted by ${poster}`, full: `Posted by ${poster}`, viaSignal: false };
  }
  if (o.brand_name) {
    return { short: `Posted by ${o.brand_name}`, full: `Posted by ${o.brand_name}`, viaSignal: false };
  }
  return null;
}

// ── Fit (grounded, never a fabricated score) ──────────────────

/**
 * Plain-language reasons this creator may suit the campaign, derived only
 * from stored data. Returns [] when there is nothing real to say — callers
 * omit the section rather than inventing a match percentage.
 */
export function fitReasons(o: CreatorOpportunity, profile: Profile): string[] {
  const out: string[] = [];

  if (o.is_invited) out.push('You were invited to this campaign directly.');

  const niche = profile.niche?.trim().toLowerCase();
  if (niche) {
    const required = (o.required_niche ?? []).map(n => n.toLowerCase());
    if (required.includes(niche)) {
      out.push(`Your ${profile.niche} focus matches what this campaign is looking for.`);
    } else if (o.category && o.category.toLowerCase() === niche) {
      out.push(`This is a ${o.category} campaign, which matches your niche.`);
    }
  }

  if (profile.tier && (o.required_tier ?? []).includes(profile.tier)) {
    out.push(`Your audience size fits this campaign's ${profile.tier} tier requirement.`);
  }

  const platform = o.platform;
  if (platform && platform !== 'multi') {
    const handle = platform === 'instagram' ? profile.instagram_handle
      : platform === 'tiktok' ? profile.tiktok_handle
      : platform === 'youtube' ? profile.youtube_handle : null;
    if (handle) out.push(`You publish on ${platform}, the platform for this campaign.`);
  }

  return out;
}

// ── Filtering ─────────────────────────────────────────────────

export type OpportunityFilter = 'all' | 'invited' | 'available' | 'interested' | 'closing';

export function matchesFilter(o: CreatorOpportunity, filter: OpportunityFilter, now = new Date()): boolean {
  const status = o.interest?.status;
  switch (filter) {
    case 'invited':    return !!o.is_invited;
    case 'interested': return status === 'interested' || status === 'selected';
    case 'available':  return !status && !isExpired(o, now);
    case 'closing':    return isClosingSoon(o, now);
    default:           return true;
  }
}

export function matchesSearch(o: Opportunity, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [o.brand_name, o.title, o.category, o.campaign_type, o.description]
    .some(v => typeof v === 'string' && v.toLowerCase().includes(q));
}

export interface OpportunityCounts {
  available: number; invited: number; interested: number; closing: number;
}

/** Summary counts derived from the rows the creator can actually see. */
export function summariseOpportunities(list: CreatorOpportunity[], now = new Date()): OpportunityCounts {
  return {
    available:  list.filter(o => matchesFilter(o, 'available', now)).length,
    invited:    list.filter(o => matchesFilter(o, 'invited', now)).length,
    interested: list.filter(o => matchesFilter(o, 'interested', now)).length,
    closing:    list.filter(o => matchesFilter(o, 'closing', now)).length,
  };
}

/** Invited first, then closing soonest, then newest. */
export function sortOpportunities(list: CreatorOpportunity[], now = new Date()): CreatorOpportunity[] {
  return [...list].sort((a, b) => {
    if (!!a.is_invited !== !!b.is_invited) return a.is_invited ? -1 : 1;
    const da = daysUntilDeadline(a.deadline, now);
    const db = daysUntilDeadline(b.deadline, now);
    if (da !== null && db !== null && da !== db) return da - db;
    return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
  });
}

// ── Deep links ────────────────────────────────────────────────
// The app shell navigates by page state rather than URL routes, so an
// opportunity deep link rides in the hash: #opportunity=<uuid>. That keeps
// the link genuinely shareable and refresh-safe without adding a router.

const DEEP_LINK_KEY = 'opportunity';
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Reads the currently deep-linked opportunity id, if any. */
export function readOpportunityDeepLink(hash = typeof window === 'undefined' ? '' : window.location.hash): string | null {
  const m = new RegExp(`${DEEP_LINK_KEY}=([0-9a-fA-F-]+)`).exec(hash);
  return m && UUID_RE.test(m[1]) ? m[1] : null;
}

/** Sets (or clears) the deep link without adding a history entry. */
export function setOpportunityDeepLink(id: string | null): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.hash = id ? `${DEEP_LINK_KEY}=${id}` : '';
  window.history.replaceState(null, '', url.toString());
}

// ── Decline reasons ───────────────────────────────────────────

export const DECLINE_REASONS = [
  'Compensation',
  'Timing',
  "Brand isn't a fit",
  'Deliverables',
  'Usage rights',
  'Exclusivity',
  'Not interested',
  'Other',
] as const;
export type DeclineReason = typeof DECLINE_REASONS[number];
