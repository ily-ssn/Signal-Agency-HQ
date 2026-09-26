import { describe, it, expect } from 'vitest';
import { buildToday, byDay, addDays, monthGrid, dayKey, type CalEvent } from './calendar';

const ev = (p: Partial<CalEvent>): CalEvent => ({
  kind: 'content_due', starts_on: '2026-09-26', ends_on: '2026-09-26', creator_id: 'c1', creator_name: 'Ada Creator',
  title: 'Glow Co — Spring', detail: 'Content due', booked: true, page: 'deals', ref_id: 'r1', ...p,
});

describe('buildToday', () => {
  const today = '2026-09-26';
  it('puts overdue before today before tomorrow', () => {
    const out = buildToday({ today, staff: false, events: [
      ev({ ref_id: 'a', starts_on: '2026-09-27', ends_on: '2026-09-27' }),
      ev({ ref_id: 'b', starts_on: '2026-09-26', ends_on: '2026-09-26' }),
      ev({ ref_id: 'c', starts_on: '2026-09-20', ends_on: '2026-09-20' }),
    ] });
    expect(out.map(x => x.when)).toEqual(['overdue', 'today', 'soon']);
    expect(out[0].text).toMatch(/^Content overdue/);
  });
  it('drops delivered content and far-off dates', () => {
    const out = buildToday({ today, staff: false, events: [
      ev({ detail: 'Content delivered' }),
      ev({ ref_id: 'x', starts_on: '2026-10-10', ends_on: '2026-10-10' }),
    ] });
    expect(out).toEqual([]);
  });
  it('never lists a past go-live or post as a to-do', () => {
    const out = buildToday({ today, staff: false, events: [
      ev({ kind: 'goes_live', starts_on: '2026-09-25', ends_on: '2026-09-25' }),
      ev({ kind: 'slot_booked', ref_id: 's', starts_on: '2026-09-26', ends_on: '2026-09-26', title: 'Morning routine' }),
    ] });
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe('Post today: Morning routine');
  });
  it('names the creator for staff, and shows payouts only to staff', () => {
    const pay = ev({ kind: 'payout_due', ref_id: 'p', detail: 'Payout due', starts_on: '2026-09-24', ends_on: '2026-09-24' });
    expect(buildToday({ today, staff: false, events: [pay] })).toEqual([]);
    const staff = buildToday({ today, staff: true, events: [pay, ev({})] });
    expect(staff.map(x => x.text)).toContain('Payout overdue');
    expect(staff.every(x => x.who === 'Ada Creator')).toBe(true);
  });
  it('adds revisions, deals waiting and posts to measure for creators', () => {
    const out = buildToday({ today, staff: false, events: [],
      revisions: [{ id: 'r', campaign: 'Glow Co — Spring' }],
      dealsWaiting: [{ id: 'd', title: 'Summer' }],
      toMeasure: [{ id: 'm', concept: 'Gym diary' }] });
    expect(out.map(x => x.page)).toEqual(['content', 'proposals', 'slots']);
  });
});

describe('byDay', () => {
  it('lays a campaign window on every day it covers, clipped to the view', () => {
    const m = byDay([ev({ kind: 'campaign', starts_on: '2026-09-28', ends_on: '2026-10-03' })], '2026-09-29', '2026-10-01');
    expect([...m.keys()]).toEqual(['2026-09-29', '2026-09-30', '2026-10-01']);
  });
});

describe('dates', () => {
  it('adds days across a month end', () => { expect(addDays('2026-09-30', 1)).toBe('2026-10-01'); });
  it('starts the grid on a Monday and holds six weeks', () => {
    const g = monthGrid(2026, 8);
    expect(g).toHaveLength(42);
    expect(g[0].getDay()).toBe(1);
    expect(g.some(d => dayKey(d) === '2026-09-01')).toBe(true);
  });
});
