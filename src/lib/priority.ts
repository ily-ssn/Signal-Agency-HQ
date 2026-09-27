/**
 * Signal — Creator priority engine
 *
 * Pure functions that derive "what should this creator do next" from the
 * canonical workflow entities (deals, briefs, content approvals,
 * opportunities). No fetching, no JSX — fully unit-testable, and the single
 * place priority rules live so UI components never encode them.
 *
 * A rule only surfaces work where the CREATOR is the required actor.
 * States that are waiting on the brand or on Signal staff (e.g. a draft
 * awaiting review, a payment being processed by the agency) never become
 * the creator's Next Action.
 */

import type {
  Deal, Opportunity, Brief, ContentApproval, Profile,
} from '../types';
import { t } from './i18n';

// ── Output shapes ─────────────────────────────────────────────

export type NextActionKind =
  | 'revision'      // brand/Signal requested changes — creator must act
  | 'upload'        // deliverable due — creator must submit
  | 'agreement'     // campaign agreement awaiting creator
  | 'opportunity'   // opportunity expiring — creator must respond
  | 'profile';      // profile/setup gap blocking work

export interface NextAction {
  kind: NextActionKind;
  urgency: number;            // comparable score; higher = more urgent
  eyebrow: string;            // "REVISION REQUESTED"
  headline: string;           // campaign / opportunity name
  detail?: string;            // deliverable · platform line
  dueLabel?: string;          // human deadline framing
  cta: { label: string; page: string };
}

export interface TimelineItem {
  date: Date;
  dateLabel: string;          // "Tomorrow", "21 Sep"
  label: string;              // "Draft due — GlowSkin Summer"
  kind: 'deliverable' | 'campaign' | 'opportunity' | 'payment';
  page: string;
}

export interface PriorityInput {
  profile: Profile;
  deals: Deal[];
  briefs: Brief[];
  approvals: ContentApproval[];
  opportunities: Opportunity[];
  now?: Date;
}

// ── Date helpers ──────────────────────────────────────────────

const DAY_MS = 86_400_000;

function daysUntil(dateStr: string | null | undefined, now: Date): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  // Compare calendar days, not raw ms, so "due today" is 0
  const a = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const b = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((b - a) / DAY_MS);
}

export function dueLabel(dateStr: string | null | undefined, now: Date): string | undefined {
  const days = daysUntil(dateStr, now);
  if (days === null) return undefined;
  if (days < -1) return t('Overdue by {n} days', { n: -days });
  if (days === -1) return t('Overdue by 1 day');
  if (days === 0) return t('Due today');
  if (days === 1) return t('Due tomorrow');
  if (days <= 7) return t('Due in {n} days', { n: days });
  const d = new Date(dateStr as string);
  return t('Due {date}', { date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) });
}

function shortDate(d: Date, now: Date): string {
  const days = daysUntil(d.toISOString(), now);
  if (days === 0) return t('Today');
  if (days === 1) return t('Tomorrow');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// Deal stages in which the campaign is genuinely in-flight for the creator
export const ACTIVE_DEAL_STAGES = new Set([
  'contracted', 'brief_delivered', 'content_live', 'payment_pending',
]);

// ── Candidate builders (one per rule) ─────────────────────────

function fromRevisions(approvals: ContentApproval[], briefs: Brief[], now: Date): NextAction[] {
  return approvals
    .filter(a => a.status === 'revision_requested')
    .map(a => {
      const brief = briefs.find(b => b.id === a.brief_id);
      const ageDays = daysUntil(a.reviewed_at ?? a.created_at, now) ?? 0;
      return {
        kind: 'revision' as const,
        // Revisions block the whole campaign — always near the top,
        // and older unanswered revisions climb higher.
        urgency: 100 + Math.min(10, -ageDays),
        eyebrow: t('Revision requested'),
        headline: brief?.title ?? t('Campaign content'),
        detail: a.feedback ? `“${a.feedback.slice(0, 90)}${a.feedback.length > 90 ? '…' : ''}”` : t('The brand requested changes to your draft'),
        dueLabel: t('Respond as soon as you can'),
        cta: { label: t('Review feedback'), page: 'deals' },
      };
    });
}

function fromBriefs(briefs: Brief[], now: Date): NextAction[] {
  // 'sent' means the brief is with the creator; 'draft' is still with staff
  return briefs
    .filter(b => b.status === 'sent')
    .map(b => {
      const days = daysUntil(b.deadline, now);
      let urgency = 55;
      if (days !== null) {
        if (days < 0) urgency = 96;
        else if (days === 0) urgency = 92;
        else if (days === 1) urgency = 86;
        else if (days <= 3) urgency = 72;
        else urgency = 58;
      }
      return {
        kind: 'upload' as const,
        urgency,
        eyebrow: t('Upload draft'),
        headline: b.title,
        detail: b.deliverables?.length ? b.deliverables.slice(0, 2).join(' · ') : undefined,
        dueLabel: dueLabel(b.deadline, now),
        cta: { label: t('Upload draft'), page: 'deals' },
      };
    });
}

function fromDeals(deals: Deal[], now: Date): NextAction[] {
  const out: NextAction[] = [];
  for (const d of deals) {
    if (d.stage === 'contracted' && d.contract_url) {
      out.push({
        kind: 'agreement',
        urgency: 80,
        eyebrow: t('Sign agreement'),
        headline: `${d.brand_name} — ${d.title}`,
        detail: t('Campaign agreement awaiting your signature'),
        cta: { label: t('Review agreement'), page: 'deals' },
      });
    }
    if (d.stage === 'brief_delivered') {
      const days = daysUntil(d.deadline, now);
      out.push({
        kind: 'upload',
        urgency: days === null ? 50 : days < 0 ? 94 : days <= 1 ? 84 : days <= 3 ? 68 : 52,
        eyebrow: t('Content due'),
        headline: `${d.brand_name} — ${d.title}`,
        detail: d.deliverables || undefined,
        dueLabel: dueLabel(d.deadline, now),
        cta: { label: t('Open campaign'), page: 'deals' },
      });
    }
    // payment_pending / content_live are awaiting Signal or the platform,
    // not the creator — deliberately no action generated.
  }
  return out;
}

function fromOpportunities(opps: Opportunity[], now: Date): NextAction[] {
  const out: NextAction[] = [];
  for (const o of opps) {
    if (o.has_expressed_interest || (o.status ?? 'published') !== 'published') continue;
    const days = daysUntil(o.deadline, now);
    if (days !== null && days < 0) continue; // expired — not actionable
    const expiring = days !== null && days <= 2;
    out.push({
      kind: 'opportunity',
      urgency: expiring ? 64 : 38,
      eyebrow: o.is_invited ? t('You were invited') : t('New opportunity'),
      headline: `${o.brand_name} — ${o.title}`,
      detail: o.platform !== 'multi' ? o.platform : undefined,
      dueLabel: days === null ? undefined
        : days === 0 ? t('Respond today')
        : days === 1 ? t('Respond by tomorrow')
        : t('Respond within {n} days', { n: days }),
      cta: { label: t('View opportunity'), page: 'opportunities' },
    });
  }
  return out;
}

function fromProfile(profile: Profile): NextAction[] {
  const missingHandle = !profile.instagram_handle && !profile.tiktok_handle && !profile.youtube_handle;
  if (!missingHandle) return [];
  return [{
    kind: 'profile',
    urgency: 30,
    eyebrow: t('Complete your profile'),
    headline: t('Add your social handles'),
    detail: t('Brands can’t match you to campaigns without them'),
    cta: { label: t('Complete profile'), page: 'settings' },
  }];
}

// ── Public API ────────────────────────────────────────────────

/** Highest-priority creator-actionable item, or null when all caught up. */
export function deriveNextAction(input: PriorityInput): NextAction | null {
  const now = input.now ?? new Date();
  const candidates = [
    ...fromRevisions(input.approvals, input.briefs, now),
    ...fromBriefs(input.briefs, now),
    ...fromDeals(input.deals, now),
    ...fromOpportunities(input.opportunities, now),
    ...fromProfile(input.profile),
  ];
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.urgency - a.urgency)[0];
}

/** Count of distinct items currently requiring creator action. */
export function pendingActionCount(input: PriorityInput): number {
  const now = input.now ?? new Date();
  return (
    fromRevisions(input.approvals, input.briefs, now).length +
    fromBriefs(input.briefs, now).length +
    fromDeals(input.deals, now).length
  );
}

/** Chronological projection of upcoming creator-relevant dates. */
export function deriveUpcoming(input: PriorityInput, limit = 5): TimelineItem[] {
  const now = input.now ?? new Date();
  const items: TimelineItem[] = [];

  for (const b of input.briefs) {
    if (b.status !== 'sent' || !b.deadline) continue;
    const d = new Date(b.deadline);
    if ((daysUntil(b.deadline, now) ?? -1) < 0) continue;
    items.push({ date: d, dateLabel: shortDate(d, now), label: t('Draft due — {title}', { title: b.title }), kind: 'deliverable', page: 'deals' });
  }
  for (const deal of input.deals) {
    if (!ACTIVE_DEAL_STAGES.has(deal.stage) || !deal.deadline) continue;
    if ((daysUntil(deal.deadline, now) ?? -1) < 0) continue;
    const d = new Date(deal.deadline);
    items.push({ date: d, dateLabel: shortDate(d, now), label: `${deal.brand_name} — ${deal.title}`, kind: 'campaign', page: 'deals' });
  }
  for (const o of input.opportunities) {
    if (o.has_expressed_interest) continue;
    if ((daysUntil(o.deadline, now) ?? -1) < 0) continue;
    const d = new Date(o.deadline);
    items.push({ date: d, dateLabel: shortDate(d, now), label: t('Opportunity closes — {brand}', { brand: o.brand_name }), kind: 'opportunity', page: 'opportunities' });
  }

  return items.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, limit);
}

// ── Money snapshot (authoritative deal states only) ───────────

export interface MoneySnapshot {
  currency: string;               // dominant currency of the summed rows
  mixedCurrencies: boolean;       // true if other currencies were excluded
  earnedThisMonth: number;        // stage = closed, closed this month
  earnedTotal: number;            // stage = closed, all time
  pending: number;                // active campaigns not yet paid out
  processing: number;             // stage = payment_pending
}

/**
 * Sums creator payouts from deal stages. Never fabricates payment dates.
 * Rows are grouped by stored currency; only the dominant currency is
 * summed (no silent cross-currency addition).
 */
export function deriveMoney(deals: Deal[], now = new Date()): MoneySnapshot {
  const byCurrency = new Map<string, Deal[]>();
  for (const d of deals) {
    const c = (d.currency ?? 'GBP').toUpperCase();
    byCurrency.set(c, [...(byCurrency.get(c) ?? []), d]);
  }
  const dominant = [...byCurrency.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const currency = dominant?.[0] ?? 'GBP';
  const rows = dominant?.[1] ?? [];

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  let earnedThisMonth = 0, earnedTotal = 0, pending = 0, processing = 0;
  for (const d of rows) {
    const payout = d.creator_payout ?? 0;
    if (d.stage === 'closed') {
      earnedTotal += payout;
      const closedAt = new Date(d.updated_at ?? d.created_at);
      if (closedAt >= monthStart) earnedThisMonth += payout;
    } else if (d.stage === 'payment_pending') {
      processing += payout;
      pending += payout;
    } else if (ACTIVE_DEAL_STAGES.has(d.stage)) {
      pending += payout;
    }
  }
  return {
    currency,
    mixedCurrencies: byCurrency.size > 1,
    earnedThisMonth, earnedTotal, pending, processing,
  };
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency', currency, maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString('en-GB')}`;
  }
}
