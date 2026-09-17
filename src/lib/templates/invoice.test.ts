import { describe, it, expect } from 'vitest';
import {
  DEFAULT_INVOICE, lineTotalPence, invoiceTotals, formatPence,
  parsePoundsToPence, formatInvoiceDate, invoiceWarnings,
  type InvoiceModel,
} from './invoice';

const base = (over: Partial<InvoiceModel> = {}): InvoiceModel => ({
  ...DEFAULT_INVOICE,
  invoiceNumber: 'SIG-001',
  issueDate: '2026-04-01',
  dueDate: '2026-05-01',
  billTo: 'Vorn',
  sortCode: '00-00-00',
  accountNumber: '12345678',
  items: [{ description: 'Campaign management', quantity: 1, unitPence: 150000 }],
  ...over,
});

describe('lineTotalPence', () => {
  it('multiplies quantity by unit price', () => {
    expect(lineTotalPence({ description: '', quantity: 3, unitPence: 25000 })).toBe(75000);
  });

  it('handles fractional quantities without leaving a fraction of a penny', () => {
    expect(lineTotalPence({ description: '', quantity: 0.5, unitPence: 12345 })).toBe(6173);
  });

  it('treats a missing or non-finite value as zero rather than NaN', () => {
    // NaN in one line silently poisons the whole total.
    expect(lineTotalPence({ description: '', quantity: NaN, unitPence: 1000 })).toBe(0);
    expect(lineTotalPence({ description: '', quantity: 2, unitPence: Infinity })).toBe(0);
  });
});

describe('invoiceTotals', () => {
  it('sums the line totals', () => {
    const t = invoiceTotals(base({
      items: [
        { description: 'a', quantity: 2, unitPence: 50000 },
        { description: 'b', quantity: 1, unitPence: 25000 },
      ],
    }));
    expect(t.subtotalPence).toBe(125000);
    expect(t.totalPence).toBe(125000);
  });

  it('applies a negative adjustment as a discount', () => {
    const t = invoiceTotals(base({ adjustmentPence: -25000 }));
    expect(t.totalPence).toBe(125000);
  });

  it('applies a positive adjustment as a surcharge', () => {
    const t = invoiceTotals(base({ adjustmentPence: 5000 }));
    expect(t.totalPence).toBe(155000);
  });

  it('rounds each LINE before summing, so the column adds up to the total', () => {
    // Three lines of £3.335 each. Rounding only at the end gives 1001p, but
    // the printed lines would each read £3.34 and visibly sum to £10.02 — a
    // document that disagrees with itself.
    const t = invoiceTotals(base({
      items: [
        { description: 'a', quantity: 1, unitPence: 333.5 },
        { description: 'b', quantity: 1, unitPence: 333.5 },
        { description: 'c', quantity: 1, unitPence: 333.5 },
      ],
    }));
    expect(t.subtotalPence).toBe(1002);
  });

  it('does not drift on amounts that float-point badly', () => {
    const t = invoiceTotals(base({
      items: Array.from({ length: 10 }, () => ({ description: 'x', quantity: 1, unitPence: 10 })),
    }));
    expect(t.subtotalPence).toBe(100);
  });

  it('has no VAT in the result at all', () => {
    // Signal Agency is not VAT registered; displaying VAT without a
    // registration is an offence, so it is absent from the model rather than
    // hidden in the UI.
    const t = invoiceTotals(base());
    expect(Object.keys(t)).toEqual(['subtotalPence', 'adjustmentPence', 'totalPence']);
  });
});

describe('formatPence', () => {
  it('formats pounds with two decimals and thousands separators', () => {
    expect(formatPence(150000)).toBe('£1,500.00');
    expect(formatPence(5)).toBe('£0.05');
    expect(formatPence(0)).toBe('£0.00');
  });

  it('puts the sign before the currency symbol', () => {
    expect(formatPence(-2500)).toBe('-£25.00');
  });

  it('never prints NaN', () => {
    expect(formatPence(NaN)).toBe('£0.00');
  });
});

describe('parsePoundsToPence', () => {
  it('accepts what a person actually types', () => {
    expect(parsePoundsToPence('1250')).toBe(125000);
    expect(parsePoundsToPence('£1,250.50')).toBe(125050);
    expect(parsePoundsToPence(' 1250.5 ')).toBe(125050);
    expect(parsePoundsToPence('-40')).toBe(-4000);
  });

  it('returns 0 rather than NaN for nonsense', () => {
    expect(parsePoundsToPence('')).toBe(0);
    expect(parsePoundsToPence('abc')).toBe(0);
    expect(parsePoundsToPence('1.2.3')).toBe(0);
  });

  it('round-trips through formatPence', () => {
    for (const s of ['0.01', '99.99', '1250.50']) {
      expect(formatPence(parsePoundsToPence(s))).toBe(`£${Number(s).toLocaleString('en-GB', { minimumFractionDigits: 2 })}`);
    }
  });
});

describe('formatInvoiceDate', () => {
  it('renders a readable UK date', () => {
    expect(formatInvoiceDate('2026-04-20')).toBe('20 April 2026');
  });

  it('does not shift the day across a timezone boundary', () => {
    // Parsing "2026-01-01" as UTC midnight renders as 31 December west of
    // Greenwich. The date is pinned to local midnight instead.
    expect(formatInvoiceDate('2026-01-01')).toBe('1 January 2026');
  });

  it('shows a dash rather than "Invalid Date"', () => {
    expect(formatInvoiceDate('')).toBe('—');
    expect(formatInvoiceDate('not-a-date')).toBe('—');
  });
});

describe('invoiceWarnings', () => {
  it('is empty for a complete invoice', () => {
    expect(invoiceWarnings(base())).toEqual([]);
  });

  it('names what is missing', () => {
    const w = invoiceWarnings({ ...DEFAULT_INVOICE });
    expect(w).toContain('Invoice number');
    expect(w).toContain('Who it is billed to');
    expect(w).toContain('At least one line item');
    expect(w).toContain('Payment details');
  });

  it('catches a due date before the issue date', () => {
    const w = invoiceWarnings(base({ issueDate: '2026-05-01', dueDate: '2026-04-01' }));
    expect(w.some(x => x.includes('due date'))).toBe(true);
  });

  it('does not count an empty or zero line as a real line', () => {
    expect(invoiceWarnings(base({ items: [{ description: 'x', quantity: 1, unitPence: 0 }] })))
      .toContain('At least one line item');
    expect(invoiceWarnings(base({ items: [{ description: '', quantity: 1, unitPence: 5000 }] })))
      .toContain('At least one line item');
  });
});
