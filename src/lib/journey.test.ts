import { describe, expect, it } from 'vitest';
import { buildJourney, stackRows } from './journey';

const L = {
  welcome: () => 'Welcomed', selected: (b: string) => `Selected · ${b}`, signed: (b: string) => `Signed · ${b}`,
  submitted: (b: string) => `Submitted · ${b}`, approved: (b: string) => `Approved · ${b}`, live: (b: string) => `Live · ${b}`,
  paid: (amt: string) => `Paid ${amt}`,
};
const NOW = new Date('2026-10-10T12:00:00Z');

describe('journey', () => {
  it('uses only recorded dates, in order, and never the future', () => {
    const ev = buildJourney({
      welcomedAt: '2026-06-01T10:00:00Z',
      campaigns: [{
        campaign_brand: 'Glow Co', selected_at: '2026-07-02T10:00:00Z', agreement_signed_at: null, live_date: '2026-12-01',
        submissions: [{ created_at: '2026-08-01T10:00:00Z', reviewed_at: '2026-08-03T10:00:00Z', status: 'approved' }],
      }],
      payouts: [{ sent_at: '2026-09-01T10:00:00Z', net_pence: 72000 }, { sent_at: null, net_pence: 5000 }],
    }, L, NOW);
    expect(ev.map(e => e.label)).toEqual(['Welcomed', 'Selected · Glow Co', 'Submitted · Glow Co', 'Approved · Glow Co', 'Paid £720']);
  });
  it('marks the first of each kind and every payment as major', () => {
    const ev = buildJourney({ campaigns: [
      { campaign_brand: 'A', selected_at: '2026-07-01T00:00:00Z' },
      { campaign_brand: 'B', selected_at: '2026-08-01T00:00:00Z' },
    ], payouts: [{ sent_at: '2026-09-01T00:00:00Z', net_pence: 100 }, { sent_at: '2026-09-20T00:00:00Z', net_pence: 100 }] }, L, NOW);
    expect(ev.map(e => e.major)).toEqual([true, false, true, true]);
  });
  it('stacks overlapping labels into rows', () => {
    expect(stackRows([{ x: 0.1, w: 0.2 }, { x: 0.15, w: 0.2 }, { x: 0.6, w: 0.2 }])).toEqual([0, 1, 0]);
  });
});
