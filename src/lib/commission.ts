/**
 * Signal — creator commission.
 *
 * WHY THIS IS CODE AND NOT SCHEMA. The bands below are explicitly not final;
 * they may change before legal sign-off. A rate stored as a percentage on the
 * campaign row is a FACT about a deal that was struck and must never move
 * retroactively when the policy changes. So: the bands live here and are used
 * to PROPOSE a rate, and the rate actually agreed is written to
 * campaign_creators.commission_pct and never recomputed afterwards.
 *
 * That separation is the whole point. Recomputing an old deal's commission
 * from today's bands would silently rewrite what a creator was told they owed.
 *
 * All money is integer PENCE. Rounding happens once, at the end, on a single
 * line — never on a running total.
 */

export interface CommissionBand {
  /** Inclusive lower bound, in pence. */
  fromPence: number;
  /** Exclusive upper bound, in pence. `null` means no upper bound. */
  toPence: number | null;
  pct: number;
}

/**
 * The sliding scale, creator-friendly: the more the creator earns, the smaller
 * Signal's share. Ordered low to high; the first band whose range contains the
 * fee wins.
 */
export const COMMISSION_BANDS: CommissionBand[] = [
  { fromPence: 0,        toPence: 100_000, pct: 15 },    // under £1,000
  { fromPence: 100_000,  toPence: 250_000, pct: 12.5 },  // £1,000 – £2,499.99
  { fromPence: 250_000,  toPence: null,    pct: 10 },    // £2,500+
];

/** There is no joining fee and no monthly creator fee. Stated so it is testable. */
export const JOINING_FEE_PENCE = 0;
export const MONTHLY_CREATOR_FEE_PENCE = 0;

/**
 * Introduced-brand protection, in days.
 *
 * Signal relationships are NON-EXCLUSIVE: creators keep their own deals, their
 * existing brand relationships, and anything they source themselves, and
 * Signal takes nothing on that work. This window is the narrow exception — it
 * stops a creator contracting directly with a brand SIGNAL INTRODUCED THEM TO,
 * purely to avoid the commission. It is deliberately short. It is not a
 * non-compete and it does not give Signal ownership of the relationship.
 */
export const INTRODUCED_BRAND_PROTECTION_DAYS = 90;

/** The band that applies to a fee. Never used to rewrite an agreed rate. */
export function bandFor(feePence: number): CommissionBand {
  const fee = Math.max(0, Math.round(feePence));
  return (
    COMMISSION_BANDS.find(
      (b) => fee >= b.fromPence && (b.toPence === null || fee < b.toPence),
    ) ?? COMMISSION_BANDS[COMMISSION_BANDS.length - 1]
  );
}

/** The rate Signal would PROPOSE for this fee. A suggestion, not a record. */
export function proposedCommissionPct(feePence: number): number {
  return bandFor(feePence).pct;
}

export interface CommissionSplit {
  feePence: number;
  pct: number;
  signalFeePence: number;
  creatorNetPence: number;
}

/**
 * Split a fee at a given rate.
 *
 * `pct` is passed in rather than derived, so a historical deal splits at the
 * rate it was agreed at. Pass proposedCommissionPct(fee) only when quoting
 * something new.
 */
export function splitCommission(feePence: number, pct: number): CommissionSplit {
  // Number.isFinite, not just a null check. Math.round(NaN) is NaN and
  // Math.max(0, NaN) is NaN, so a single bad value propagated all the way to
  // "£NaN" on a creator's earnings page. Callers do guard, but this is the
  // last thing between bad data and a number somebody reads, and a money
  // function should be total.
  const fee = Number.isFinite(feePence) ? Math.max(0, Math.round(feePence)) : 0;
  const rate = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
  // Round the commission, then subtract — so the two parts always sum back to
  // the fee exactly. Rounding both independently can lose or gain a penny.
  const signalFeePence = Math.round((fee * rate) / 100);
  return {
    feePence: fee,
    pct: rate,
    signalFeePence,
    creatorNetPence: fee - signalFeePence,
  };
}

/** £1,234.50 from 123450. Never used for input parsing. */
export function formatPence(pence: number | null | undefined, currency = 'GBP'): string {
  if (pence === null || pence === undefined || !Number.isFinite(pence)) return '—';
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency, minimumFractionDigits: 2,
  }).format(pence / 100);
}

/** '1234.50' or '£1,234.50' → 123450. Returns null on anything unparseable. */
export function parsePoundsToPence(input: string): number | null {
  const cleaned = String(input).replace(/[£,\s]/g, '').trim();
  if (!cleaned || !/^-?\d*\.?\d*$/.test(cleaned)) return null;
  const pounds = Number(cleaned);
  if (!Number.isFinite(pounds)) return null;
  return Math.round(pounds * 100);
}

/**
 * When Signal's commission falls due.
 *
 * Where the brand pays the creator directly, Signal cannot invoice until the
 * creator has actually been paid — invoicing earlier bills someone for money
 * they have not received.
 */
export function commissionDueAfterCreatorPaid(paidDirectByBrand: boolean): boolean {
  return paidDirectByBrand;
}
