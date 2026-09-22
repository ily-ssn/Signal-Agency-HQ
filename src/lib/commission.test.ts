import { describe, it, expect } from 'vitest';
import {
  COMMISSION_BANDS, bandFor, proposedCommissionPct, splitCommission,
  formatPence, parsePoundsToPence, JOINING_FEE_PENCE, MONTHLY_CREATOR_FEE_PENCE,
  INTRODUCED_BRAND_PROTECTION_DAYS, commissionDueAfterCreatorPaid,
} from './commission';

describe('commission bands', () => {
  it('puts the boundaries exactly where the policy says', () => {
    // £999.99 is still the 15% band; £1,000.00 is not. Boundaries are where
    // sliding scales get argued about, so they are pinned.
    expect(proposedCommissionPct(99_999)).toBe(15);
    expect(proposedCommissionPct(100_000)).toBe(12.5);
    expect(proposedCommissionPct(249_999)).toBe(12.5);
    expect(proposedCommissionPct(250_000)).toBe(10);
    expect(proposedCommissionPct(1_000_000)).toBe(10);
  });

  it('is creator-friendly: the rate never rises with the fee', () => {
    const rates = COMMISSION_BANDS.map(b => b.pct);
    expect(rates).toEqual([...rates].sort((a, b) => b - a));
  });

  it('handles zero and negative input without falling off the scale', () => {
    expect(proposedCommissionPct(0)).toBe(15);
    expect(bandFor(-500).pct).toBe(15);
  });
});

describe('splitting a fee', () => {
  it('always sums back to the fee exactly', () => {
    // Rounding each part independently can lose or gain a penny. This is the
    // property that matters: creator + Signal == fee, for every input.
    for (const fee of [1, 7, 99, 100_000, 123_457, 249_999, 999_983]) {
      for (const pct of [10, 12.5, 15, 33.33]) {
        const s = splitCommission(fee, pct);
        expect(s.signalFeePence + s.creatorNetPence).toBe(fee);
      }
    }
  });

  it('splits a £1,200 fee at 12.5%', () => {
    const s = splitCommission(120_000, 12.5);
    expect(s.signalFeePence).toBe(15_000);
    expect(s.creatorNetPence).toBe(105_000);
  });

  it('takes the rate it is given, not the current band', () => {
    // A deal struck at 20% must still split at 20% after the bands change.
    // Recomputing history would rewrite what a creator was told they owed.
    const s = splitCommission(500_000, 20);
    expect(s.pct).toBe(20);
    expect(s.signalFeePence).toBe(100_000);
  });

  it('clamps a nonsense rate rather than producing negative pay', () => {
    expect(splitCommission(10_000, 150).creatorNetPence).toBe(0);
    expect(splitCommission(10_000, -5).signalFeePence).toBe(0);
  });
});

describe('money formatting', () => {
  it('round-trips pounds through pence', () => {
    expect(parsePoundsToPence('1234.50')).toBe(123_450);
    expect(parsePoundsToPence('£1,234.50')).toBe(123_450);
    expect(parsePoundsToPence('  2500 ')).toBe(250_000);
  });

  it('returns null rather than 0 for unparseable input', () => {
    // 0 would silently become "free"; null makes the caller decide.
    expect(parsePoundsToPence('abc')).toBeNull();
    expect(parsePoundsToPence('')).toBeNull();
    expect(parsePoundsToPence('12.3.4')).toBeNull();
  });

  it('shows an em dash for nothing, never £0.00', () => {
    expect(formatPence(null)).toBe('—');
    expect(formatPence(undefined)).toBe('—');
    expect(formatPence(123_450)).toBe('£1,234.50');
  });
});

describe('the stated commercial terms', () => {
  it('charges creators nothing to join or to stay', () => {
    expect(JOINING_FEE_PENCE).toBe(0);
    expect(MONTHLY_CREATOR_FEE_PENCE).toBe(0);
  });

  it('keeps introduced-brand protection short', () => {
    // Narrow and reasonable by design — not a non-compete, and not ownership
    // of the relationship. A year here would be a different company.
    expect(INTRODUCED_BRAND_PROTECTION_DAYS).toBe(90);
    expect(INTRODUCED_BRAND_PROTECTION_DAYS).toBeLessThanOrEqual(180);
  });

  it('defers commission when the brand pays the creator directly', () => {
    expect(commissionDueAfterCreatorPaid(true)).toBe(true);
    expect(commissionDueAfterCreatorPaid(false)).toBe(false);
  });

  /**
   * Found in the P0 acceptance pass: splitCommission(NaN, 15) returned
   * NaN/NaN, which formats as "£NaN" on a creator's earnings page. Call sites
   * do guard, but a money function has to be total — this is the last thing
   * between bad data and a number somebody reads.
   */
  it('never returns NaN, whatever it is handed', () => {
    const junk: unknown[] = [NaN, undefined, null, Infinity, -Infinity, 'abc'];
    for (const bad of junk) {
      const s = splitCommission(bad as number, 15);
      expect(Number.isFinite(s.signalFeePence)).toBe(true);
      expect(Number.isFinite(s.creatorNetPence)).toBe(true);
      expect(s.signalFeePence + s.creatorNetPence).toBe(s.feePence);
    }
    for (const bad of junk) {
      const s = splitCommission(60000, bad as number);
      expect(Number.isFinite(s.signalFeePence)).toBe(true);
      expect(Number.isFinite(s.creatorNetPence)).toBe(true);
      expect(s.signalFeePence + s.creatorNetPence).toBe(60000);
    }
  });
});
