import { describe, it, expect } from 'vitest';

/**
 * The two numbers in a campaign report that are easy to get quietly wrong.
 *
 * These mirror the arithmetic in getCampaignReport(). They are tested here
 * rather than through the data layer because the risk is not the query — it
 * is the division, and specifically the cases where dividing at all is the
 * mistake:
 *
 *   - spend with no delivery reported yet
 *   - delivery with no spend recorded yet
 *   - a PARTIAL campaign, where dividing total spend by partial delivery
 *     produces a CPM that looks like a disaster and is really an incomplete
 *     row of data
 *
 * A CPM of "£240.00" on a campaign where one creator of five has reported is
 * the kind of number that gets forwarded to a brand before anybody checks it.
 */

interface Row {
  views: number | null;
  impressions: number | null;
  engagements: number | null;
  fee: number | null;
}

/** Extracted verbatim from getCampaignReport so the rule is testable. */
function compute(rows: Row[]) {
  const sum = (p: (r: Row) => number | null) => rows.reduce((t, r) => t + (p(r) ?? 0), 0);
  const views = sum(r => r.views);
  const impressions = sum(r => r.impressions);
  const engagements = sum(r => r.engagements);
  const spendPence = sum(r => r.fee);
  const reported = rows.filter(r => r.views != null || r.impressions != null).length;
  const denominator = impressions || views;
  return {
    reported,
    total: rows.length,
    spendPence,
    cpmPence: denominator > 0 && spendPence > 0
      ? Math.round((spendPence / denominator) * 1000)
      : null,
    engagementRate: denominator > 0 && engagements > 0
      ? (engagements / denominator) * 100
      : null,
  };
}

const full: Row = { views: 180_000, impressions: null, engagements: 9_400, fee: 240_000 };

describe('campaign report', () => {
  it('computes CPM and engagement from a complete campaign', () => {
    const r = compute([full]);
    // £2,400 over 180k views = £13.33 CPM
    expect(r.cpmPence).toBe(1333);
    expect(r.engagementRate).toBeCloseTo(5.22, 2);
  });

  it('gives no CPM when nothing has been reported', () => {
    const r = compute([{ views: null, impressions: null, engagements: null, fee: 240_000 }]);
    expect(r.cpmPence).toBeNull();
    expect(r.reported).toBe(0);
  });

  it('gives no CPM when there is delivery but no fee recorded', () => {
    const r = compute([{ views: 180_000, impressions: null, engagements: 100, fee: null }]);
    expect(r.cpmPence).toBeNull();
    // The engagement rate does not need spend, so it still stands.
    expect(r.engagementRate).toBeCloseTo(0.0556, 3);
  });

  it('prefers impressions over views, never a mix of the two', () => {
    const r = compute([{ views: 50_000, impressions: 200_000, engagements: 4_000, fee: 100_000 }]);
    // 100000/200000*1000 = 500, NOT 100000/250000*1000 = 400.
    expect(r.cpmPence).toBe(500);
    expect(r.engagementRate).toBeCloseTo(2, 5);
  });

  it('flags a partial campaign so the CPM is not read as final', () => {
    const rows: Row[] = [
      full,
      { views: null, impressions: null, engagements: null, fee: 240_000 },
      { views: null, impressions: null, engagements: null, fee: 240_000 },
    ];
    const r = compute(rows);
    expect(r.reported).toBe(1);
    expect(r.total).toBe(3);
    // The CPM here IS misleading on its own — £7,200 of spend over one
    // creator's delivery. The guard is that `reported` (1 of 3) is reported
    // alongside it, which is what the UI shows above the totals.
    expect(r.cpmPence).toBe(4000);
    expect(r.reported).toBeLessThan(r.total);
  });

  it('survives an entirely empty campaign without dividing by zero', () => {
    const r = compute([]);
    expect(r.cpmPence).toBeNull();
    expect(r.engagementRate).toBeNull();
    expect(r.spendPence).toBe(0);
  });
});
