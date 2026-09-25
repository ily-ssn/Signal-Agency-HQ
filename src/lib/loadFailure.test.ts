/**
 * Empty and failed are different answers.
 *
 * getOpportunities and getGrowthRequests used to return [] when the query
 * failed, so a creator saw "no opportunities" or "Nothing yet" — a quiet week
 * and a broken query looked identical, and the Opportunities page's own
 * retry state could never appear. They throw now; [] means genuinely none.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const fail = { message: 'relation does not exist' };
const state = {
  errors: {} as Record<string, typeof fail | null>,
  rows: {} as Record<string, unknown[]>,
};

vi.mock('./supabaseClient', () => {
  const table = (name: string) => {
    const result = () => ({ data: state.errors[name] ? null : (state.rows[name] ?? []), error: state.errors[name] ?? null });
    const q: Record<string, unknown> = {};
    q.select = () => q; q.eq = () => q; q.order = () => q;
    q.then = (r: (v: unknown) => unknown, j?: (e: unknown) => unknown) => Promise.resolve(result()).then(r, j);
    return q;
  };
  return { isSupabaseConfigured: true, supabase: { from: table } };
});
vi.mock('./observability', () => ({ track: () => {}, feeBand: () => undefined, captureError: () => {} }));

const { getOpportunities, getGrowthRequests, getCreatorHome } = await import('./db');

beforeEach(() => {
  state.errors = {};
  state.rows = {};
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getOpportunities', () => {
  it('returns [] when there genuinely are none', async () => {
    await expect(getOpportunities('c1')).resolves.toEqual([]);
  });

  it('throws when both the feed and its fallback fail', async () => {
    state.errors.opportunity_feed = fail;
    state.errors.open_opportunities = fail;
    await expect(getOpportunities('c1')).rejects.toThrow(/could not be loaded/);
  });

  it('throws rather than showing every card as "not interested" when interests fail', async () => {
    state.rows.opportunity_feed = [{ id: 'o1' }];
    state.errors.opportunity_interests = fail;
    await expect(getOpportunities('c1')).rejects.toThrow();
  });

  it('marks the Home module as failed instead of empty', async () => {
    state.errors.opportunity_feed = fail;
    state.errors.open_opportunities = fail;
    const home = await getCreatorHome('c1');
    expect(home.errors.opportunities).toBe(true);
  });
});

describe('getGrowthRequests', () => {
  it('returns [] when there genuinely are none', async () => {
    await expect(getGrowthRequests('c1')).resolves.toEqual([]);
  });

  it('throws when the query fails', async () => {
    state.errors.growth_requests = fail;
    await expect(getGrowthRequests('c1')).rejects.toThrow(/could not be loaded/);
  });
});
