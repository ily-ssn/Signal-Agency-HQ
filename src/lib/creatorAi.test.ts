import { describe, it, expect } from 'vitest';
import { parseTodo, resultLine, whenPaid } from './creatorAi';

// Saturday 26 September 2026
const now = new Date(2026, 8, 26, 10);

describe('parseTodo', () => {
  it('reads a weekday as the next one', () => {
    expect(parseTodo('Film serum video thursday', now)).toEqual({ body: 'Film serum video', due_on: '2026-10-01' });
  });
  it('"next friday" skips a week', () => { expect(parseTodo('call Jo next friday', now).due_on).toBe('2026-10-09'); });
  it('today, tomorrow, in N days', () => {
    expect(parseTodo('edit reel tomorrow', now)).toEqual({ body: 'edit reel', due_on: '2026-09-27' });
    expect(parseTodo('send invoice in 3 days', now).due_on).toBe('2026-09-29');
    expect(parseTodo('post today', now).due_on).toBe('2026-09-26');
  });
  it('a date in words or numbers, rolling past dates into next year', () => {
    expect(parseTodo('shoot on 12 Oct', now)).toEqual({ body: 'shoot', due_on: '2026-10-12' });
    expect(parseTodo('renew kit 3/1', now).due_on).toBe('2027-01-03');
  });
  it('this weekend on a Saturday is today', () => { expect(parseTodo('batch film this weekend', now).due_on).toBe('2026-09-26'); });
  it('no date: today, text untouched', () => { expect(parseTodo('Buy ring light', now)).toEqual({ body: 'Buy ring light', due_on: '2026-09-26' }); });
  it('a leading weekday is read as the date', () => { expect(parseTodo('Sunday roast recipe reel', now)).toEqual({ body: 'roast recipe reel', due_on: '2026-09-27' }); });
});

describe('resultLine', () => {
  it('says where the result landed against the forecast', () => {
    expect(resultLine({ brand: 'Glow Co', views: 42000, forecastLow: 20000, forecastHigh: 45000 })).toBe('Glow Co reached 42k views, inside your forecast of 20k–45k.');
    expect(resultLine({ brand: 'Glow Co', views: 60000, forecastLow: 20000, forecastHigh: 45000 })).toMatch(/above your forecast/);
  });
  it('never invents a result', () => { expect(resultLine({ brand: 'Stride', views: null })).toBe('Stride: no figures recorded yet.'); });
});

describe('whenPaid', () => {
  it('reads due, overdue, sent and undated payouts', () => {
    const lines = whenPaid([
      { status: 'owed', net_pence: 72000, due_on: '2026-09-29', campaign: 'Spring Serum' },
      { status: 'owed', net_pence: 10000, due_on: '2026-09-20' },
      { status: 'sent', net_pence: 5000, sent_at: '2026-09-01T10:00:00Z' },
      { status: 'scheduled', net_pence: 3000 },
    ], now);
    expect(lines[0]).toBe('£720.00 for Spring Serum is due by Tuesday 29 September.');
    expect(lines[1]).toMatch(/was due on .* ask your manager/);
    expect(lines[2]).toMatch(/was sent on Tuesday 1 September/);
    expect(lines[3]).toMatch(/owed\. Signal pays once the brand has paid/);
  });
  it('says so when nothing is owed', () => { expect(whenPaid([], now)).toEqual(['Nothing is owed to you right now.']); });
});
