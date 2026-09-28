import { describe, it, expect, beforeEach } from 'vitest';
import { nextStreak, localDay, dayGap } from './streak';
import { claimOnce, __resetSessionMemory, isWinNotification, isRecent, type KV } from './celebrate';

describe('check-in streak', () => {
  it('starts at 1, holds within a day, grows day to day, resets after a gap', () => {
    const a = nextStreak(null, '2026-09-01');
    expect(a).toEqual({ last: '2026-09-01', count: 1, best: 1 });
    expect(nextStreak(a, '2026-09-01')).toBe(a);
    const b = nextStreak(a, '2026-09-02');
    expect(b.count).toBe(2);
    const c = nextStreak(b, '2026-09-03');
    expect(c).toEqual({ last: '2026-09-03', count: 3, best: 3 });
    const d = nextStreak(c, '2026-09-05');
    expect(d).toEqual({ last: '2026-09-05', count: 1, best: 3 });
  });

  it('crosses months, years and DST changes by calendar day', () => {
    expect(dayGap('2026-01-31', '2026-02-01')).toBe(1);
    expect(dayGap('2025-12-31', '2026-01-01')).toBe(1);
    expect(dayGap('2026-03-28', '2026-03-29')).toBe(1); // EU clocks go forward
    expect(dayGap('2026-10-24', '2026-10-25')).toBe(1); // EU clocks go back
    expect(nextStreak({ last: '2024-02-28', count: 4, best: 4 }, '2024-02-29').count).toBe(5);
  });

  it('uses the local calendar day, not UTC', () => {
    // 23:30 local on the 1st is the 1st, whatever UTC says.
    expect(localDay(new Date(2026, 8, 1, 23, 30))).toBe('2026-09-01');
    expect(localDay(new Date(2026, 8, 2, 0, 10))).toBe('2026-09-02');
  });

  it('ignores a clock that went backwards and survives junk', () => {
    const s = { last: '2026-09-10', count: 5, best: 7 };
    expect(nextStreak(s, '2026-09-09')).toBe(s);
    expect(nextStreak({ last: 'nope', count: 9, best: 9 } as never, '2026-09-10')).toEqual({ last: '2026-09-10', count: 1, best: 9 });
  });
});

function memStore(): KV & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return { data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
}

describe('celebrate once per event', () => {
  beforeEach(() => __resetSessionMemory());

  it('fires the first time only, across page sessions', () => {
    const s = memStore();
    expect(claimOnce('deal:1', s)).toBe(true);
    expect(claimOnce('deal:1', s)).toBe(false);
    __resetSessionMemory(); // a reload
    expect(claimOnce('deal:1', s)).toBe(false);
    expect(claimOnce('deal:2', s)).toBe(true);
  });

  it('works without storage, once per session', () => {
    expect(claimOnce('x', null)).toBe(true);
    expect(claimOnce('x', null)).toBe(false);
  });

  it('keeps storage bounded and tolerates corrupt data', () => {
    const s = memStore();
    s.data['signal:celebrated'] = '{bad json';
    expect(claimOnce('a', s)).toBe(true);
    for (let i = 0; i < 250; i++) claimOnce(`e${i}`, s);
    expect(JSON.parse(s.data['signal:celebrated']).length).toBe(200);
  });

  it('recognises the win notifications and nothing else', () => {
    expect(isWinNotification({ title: 'Content approved' })).toBe(true);
    expect(isWinNotification({ title: 'You have been selected' })).toBe(true);
    expect(isWinNotification({ title: 'Payment paid' })).toBe(true);
    expect(isWinNotification({ title: 'Acme accepted — it\'s agreed' })).toBe(true);
    expect(isWinNotification({ title: 'Payment processing' })).toBe(false);
    expect(isWinNotification({ title: 'Revision requested' })).toBe(false);
    expect(isWinNotification({ title: 'New proposal from Acme' })).toBe(false);
  });

  it('only treats recent events as news', () => {
    const now = Date.parse('2026-09-28T12:00:00Z');
    expect(isRecent('2026-09-27T12:00:00Z', 3, now)).toBe(true);
    expect(isRecent('2026-09-20T12:00:00Z', 3, now)).toBe(false);
    expect(isRecent(null, 3, now)).toBe(false);
  });
});
