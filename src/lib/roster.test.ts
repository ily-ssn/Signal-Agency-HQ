/**
 * The roster follows the creator, it does not freeze them.
 *
 * The distinction this tests: an application is what somebody typed the day
 * they applied; the profile is what is true now. A roster built from
 * applications shows a bio they have since rewritten and a city they have
 * since left. So the profile wins on everything it has a column for, and the
 * application is only consulted for the things it alone holds — rates, the
 * categories somebody refuses, who they have worked with.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = {
  profiles: [] as Record<string, unknown>[],
  apps: [] as Record<string, unknown>[],
  work: [] as Record<string, unknown>[],
  queried: [] as string[],
};

vi.mock('./supabaseClient', () => {
  const table = (name: string) => {
    state.queried.push(name);
    const rows = name === 'profiles' ? state.profiles
      : name === 'staff_applications' ? state.apps
      : name === 'staff_campaign_creators' ? state.work
      : [];
    const result = { data: rows, error: null };
    const q: Record<string, unknown> = {};
    q.select = () => q; q.eq = () => q; q.order = () => Promise.resolve(result);
    q.then = (r: (v: unknown) => unknown) => r(result);
    return q;
  };
  return { isSupabaseConfigured: true, supabase: { from: table } };
});

const { getRoster } = await import('./db');

beforeEach(() => {
  state.queried = [];
  state.profiles = [{
    id: 'c1', full_name: 'Yomi Adeyemi', username: 'yomi', email: 'yomi@example.com',
    role: 'creator', approval_status: 'approved', niche: 'Fitness',
    bio: 'The bio as it stands today', location: 'United Kingdom',
    instagram_followers: 24800,
  }];
  state.apps = [{
    user_id: 'c1', phone: '+44 7700900123', city: 'Manchester',
    rate_card: 'Reel £800', previous_brands: 'Gymshark',
    bio: 'The bio from the day they applied',
    submitted_at: '2026-02-01',
  }];
  state.work = [];
});

describe('the roster', () => {
  it('reads profiles, not the applications queue', async () => {
    await getRoster();
    expect(state.queried).toContain('profiles');
  });

  it('shows the profile bio, not the one frozen in the application', async () => {
    const [r] = await getRoster();
    expect(r.bio).toBe('The bio as it stands today');
  });

  it('still brings across what only the application holds', async () => {
    const [r] = await getRoster();
    expect(r.rate_card).toBe('Reel £800');
    expect(r.phone).toBe('+44 7700900123');
    expect(r.city).toBe('Manchester');
    expect(r.previous_brands).toBe('Gymshark');
  });

  it('includes a creator who has no application at all', async () => {
    state.apps = [];
    const [r] = await getRoster();
    expect(r.full_name).toBe('Yomi Adeyemi');
    expect(r.rate_card).toBeNull();
  });

  it('counts only the campaigns somebody is actually working on', async () => {
    state.work = [
      { creator_id: 'c1', state: 'live' },
      { creator_id: 'c1', state: 'in_production' },
      // Shortlisted is not work: the brand has not chosen them, and the
      // creator is not even told. Counting it would say "on 3 campaigns"
      // about somebody who is on two.
      { creator_id: 'c1', state: 'shortlisted' },
      { creator_id: 'c1', state: 'closed' },
    ];
    const [r] = await getRoster();
    expect(r.live_campaigns).toBe(2);
    expect(r.total_campaigns).toBe(4);
  });

  it('is empty rather than broken when the roster is empty', async () => {
    state.profiles = [];
    expect(await getRoster()).toEqual([]);
  });
});
