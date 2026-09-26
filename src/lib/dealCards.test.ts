import { describe, expect, it } from 'vitest';
import { defaultTerms, diffTerms, termRows, usageText, turnText, deliverablesText, money } from './dealCards';

const base = { ...defaultTerms(), deliverables: [{ kind: 'tiktok_video' as const, qty: 2 }, { kind: 'instagram_story' as const, qty: 3 }],
  fee_pence: 150000, usage_months: 6, revisions: 1, deadline: '2026-10-21', payment_days: 14, exclusivity_category: 'Skincare', exclusivity_days: 30 };

describe('reading a Deal Card', () => {
  it('describes the terms the way people say them', () => {
    const rows = Object.fromEntries(termRows(base).map(r => [r.label, r.value]));
    expect(rows.Deliverables).toBe('2 TikTok videos + 3 Instagram stories');
    expect(rows.Fee).toBe('£1,500');
    expect(rows.Usage).toBe('Organic · 6 months');
    expect(rows.Exclusivity).toBe('Skincare · 30 days');
    expect(rows.Payment).toBe('Net 14');
    expect(rows.Deadline).toBe('21 October 2026');
  });
  it('handles singulars, no usage and other currencies', () => {
    expect(deliverablesText([{ kind: 'youtube_short', qty: 1 }])).toBe('1 YouTube Short');
    expect(usageText({ usage_organic: false, usage_paid: false, usage_months: 0 })).toBe('No usage rights');
    expect(money(250000, 'USD')).toBe('$2,500');
  });
});

describe('diffTerms: a counter shows exactly what moved', () => {
  it('lists only the changed fields, from and to', () => {
    const counter = { ...base, fee_pence: 185000, usage_months: 3, revisions: 2 };
    expect(diffTerms(base, counter)).toEqual([
      { key: 'fee', label: 'Fee', from: '£1,500', to: '£1,850' },
      { key: 'usage', label: 'Usage', from: 'Organic · 6 months', to: 'Organic · 3 months' },
      { key: 'revisions', label: 'Revision rounds', from: '1', to: '2' },
    ]);
  });
  it('is empty when nothing changed', () => {
    expect(diffTerms(base, { ...base })).toEqual([]);
  });
});

describe('turnText', () => {
  it('speaks from the viewer’s side', () => {
    expect(turnText({ status: 'proposed', turn: 'creator' }, 'creator')).toBe('Your move');
    expect(turnText({ status: 'proposed', turn: 'creator' }, 'brand')).toBe('Waiting on the other side');
    expect(turnText({ status: 'agreed', turn: null }, 'brand')).toBe('Agreed');
  });
});

describe('no anchoring', () => {
  it('a new proposal starts with no fee — the brand names it', () => {
    const t = defaultTerms();
    expect(t.fee_pence).toBe(0);
    expect(termRows(t).find(r => r.key === 'fee')?.value).toBe('Not set yet');
  });
});
