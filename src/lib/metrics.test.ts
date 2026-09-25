/** Formatting, parsing and staleness — the rules every surface shares. */
import { describe, it, expect, vi } from 'vitest';
vi.mock('./supabaseClient', () => ({ supabase: {}, isSupabaseConfigured: false }));
const { fromInput, formatValue, isStale, metricDef, PLATFORMS, REFRESH_AFTER_DAYS } = await import('./metrics');

describe('platform catalogue', () => {
  it('treats platforms differently', () => {
    expect(metricDef('youtube', 'avg_shorts_views')).toBeTruthy();
    expect(metricDef('tiktok', 'avg_shorts_views')).toBeUndefined();
    expect(metricDef('instagram', 'avg_reach')).toBeTruthy();
    expect(metricDef('youtube', 'followers')?.label).toBe('Subscribers');
  });
  it('only uses metric keys the database accepts', () => {
    const allowed = ['followers', 'engagement_rate', 'avg_views', 'avg_reach', 'avg_shorts_views', 'audience_gender', 'audience_age', 'audience_countries'];
    for (const p of PLATFORMS) for (const m of p.metrics) expect(allowed).toContain(m.key);
  });
});

describe('what creators type', () => {
  const count = metricDef('instagram', 'followers')!;
  const pct = metricDef('instagram', 'engagement_rate')!;
  it.each([['78,700', 78700], ['78.7k', 78700], ['1.2M', 1200000], ['', null]])('%s → %s', (raw, n) => {
    expect(fromInput(count, raw as string).value_num).toBe(n);
  });
  it('keeps percentages to two places', () => expect(fromInput(pct, '2.371%').value_num).toBe(2.37));
});

describe('display', () => {
  it('compacts counts and keeps percentages exact', () => {
    expect(formatValue({ kind: 'count' }, { value_num: 78700, value_text: null })).toBe('78.7K');
    expect(formatValue({ kind: 'percent' }, { value_num: 2.37, value_text: null })).toBe('2.37%');
  });
});

describe('staleness', () => {
  const day = 86_400_000;
  it('flags a verification older than the refresh window, and only verified figures', () => {
    const now = Date.now();
    expect(isStale({ status: 'verified', verified_at: new Date(now - (REFRESH_AFTER_DAYS + 1) * day).toISOString() }, now)).toBe(true);
    expect(isStale({ status: 'verified', verified_at: new Date(now - 5 * day).toISOString() }, now)).toBe(false);
    expect(isStale({ status: 'unverified', verified_at: null }, now)).toBe(false);
  });
});
