import { describe, it, expect } from 'vitest';
import {
  compensationLabel, daysUntilDeadline, deliverablesSummary, fitReasons,
  interestCta, isClosingSoon, isExpired, matchesFilter, matchesSearch,
  opportunityBadges, parseDeliverables, provenanceLabel, readOpportunityDeepLink,
  respondByLabel, sortOpportunities, summariseOpportunities,
  type CreatorOpportunity, type InterestStatus,
} from './opportunities';
import type { Profile } from '../types';

const NOW = new Date('2026-09-16T10:00:00Z');

function opp(over: Partial<CreatorOpportunity> = {}): CreatorOpportunity {
  return {
    id: '11111111-1111-4111-a111-111111111111',
    brand_name: 'GlowSkin', title: 'Summer Skin Launch', description: '',
    platform: 'instagram', pay_min: 450, pay_max: 450,
    deadline: '2026-09-24', spots_available: 3, spots_taken: 0,
    created_at: '2026-09-01T00:00:00Z', status: 'published', currency: 'GBP',
    ...over,
  };
}
const withInterest = (status: InterestStatus, over: Partial<CreatorOpportunity> = {}) =>
  opp({ interest: { opportunity_id: 'o1', creator_id: 'c1', status }, ...over });

const creator: Profile = {
  id: 'c1', username: 'maya', full_name: 'Maya Thompson', email: 'm@x.co',
  role: 'creator', niche: 'beauty', tier: 'micro', instagram_handle: '@maya',
};

// ── Deadlines ─────────────────────────────────────────────────

describe('deadlines', () => {
  it('counts calendar days, so "today" is 0', () => {
    expect(daysUntilDeadline('2026-09-16', NOW)).toBe(0);
    expect(daysUntilDeadline('2026-09-19', NOW)).toBe(3);
    expect(daysUntilDeadline('2026-09-14', NOW)).toBe(-2);
    expect(daysUntilDeadline(null, NOW)).toBeNull();
  });

  it('flags closing soon only inside the window, never once expired', () => {
    expect(isClosingSoon(opp({ deadline: '2026-09-18' }), NOW)).toBe(true);
    expect(isClosingSoon(opp({ deadline: '2026-09-19' }), NOW)).toBe(true);
    expect(isClosingSoon(opp({ deadline: '2026-09-25' }), NOW)).toBe(false);
    expect(isClosingSoon(opp({ deadline: '2026-09-10' }), NOW)).toBe(false);
    expect(isExpired(opp({ deadline: '2026-09-10' }), NOW)).toBe(true);
  });

  it('words the response deadline without inventing dates', () => {
    expect(respondByLabel('2026-09-16', NOW)).toBe('Respond today');
    expect(respondByLabel('2026-09-17', NOW)).toBe('Respond by tomorrow');
    expect(respondByLabel('2026-09-21', NOW)).toBe('Respond within 5 days');
    expect(respondByLabel('2026-09-10', NOW)).toBe('Closed');
    expect(respondByLabel(null, NOW)).toBeNull();
  });
});

// ── Compensation (honesty rules) ──────────────────────────────

describe('compensationLabel', () => {
  it('never describes a gifted campaign as paid', () => {
    expect(compensationLabel(opp({ compensation_type: 'gifted', pay_min: 0, pay_max: 0 })))
      .toBe('Gifted product');
  });

  it('never renders a missing amount as £0', () => {
    expect(compensationLabel(opp({ compensation_type: null, pay_min: 0, pay_max: 0 })))
      .toBe('Compensation details will be confirmed');
    expect(compensationLabel(opp({ compensation_type: 'tbc', pay_min: 0, pay_max: 0 })))
      .toBe('Compensation to be confirmed');
    expect(compensationLabel(opp({ compensation_type: 'paid', pay_min: 0, pay_max: 0 })))
      .toBe('Paid — amount to be confirmed');
  });

  it('formats fixed amounts and ranges in the stored currency', () => {
    expect(compensationLabel(opp({ compensation_type: 'paid' }))).toBe('£450');
    expect(compensationLabel(opp({ compensation_type: 'paid', pay_min: 400, pay_max: 800 })))
      .toBe('£400–£800');
    expect(compensationLabel(opp({ compensation_type: 'paid', currency: 'USD' }))).toContain('450');
    expect(compensationLabel(opp({ compensation_type: 'paid', currency: 'USD' }))).not.toContain('£');
  });

  it('distinguishes paid + product and negotiable', () => {
    expect(compensationLabel(opp({ compensation_type: 'paid_gifted' }))).toBe('£450 + product');
    expect(compensationLabel(opp({ compensation_type: 'negotiable' }))).toBe('£450 (negotiable)');
  });
});

// ── Deliverables ──────────────────────────────────────────────

describe('deliverables', () => {
  it('parses valid rows and discards malformed ones instead of throwing', () => {
    const parsed = parseDeliverables([
      { quantity: 1, description: 'Instagram Reel', platform: 'instagram' },
      { description: 'Story' },
      { quantity: 2 },                 // no description → dropped
      'nonsense',                      // not an object → dropped
      null,
    ]);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].description).toBe('Instagram Reel');
  });

  it('returns [] for non-array input rather than crashing a render', () => {
    expect(parseDeliverables(null)).toEqual([]);
    expect(parseDeliverables({ description: 'x' })).toEqual([]);
  });

  it('summarises with an overflow count', () => {
    const list = [
      { quantity: 1, description: 'Reel' },
      { quantity: 2, description: 'Stories' },
      { quantity: 3, description: 'Photos' },
    ];
    expect(deliverablesSummary(list)).toBe('Reel + 2 × Stories +1 more');
    expect(deliverablesSummary([])).toBeNull();
  });
});

// ── Provenance ────────────────────────────────────────────────

describe('provenanceLabel', () => {
  it('attributes a staff-created opportunity to Signal on behalf of the brand', () => {
    const p = provenanceLabel(opp({
      created_by_role: 'admin', posted_by_name: 'Shayne Lewis',
      on_behalf_of_brand_name: 'GlowSkin',
    }));
    expect(p?.viaSignal).toBe(true);
    expect(p?.full).toBe('Posted by Shayne Lewis · Signal Team, on behalf of GlowSkin');
    expect(p?.short).toBe('Signal Team · for GlowSkin');
  });

  it('never claims the brand posted something Signal staff created', () => {
    const p = provenanceLabel(opp({ created_by_role: 'ops', posted_by_name: 'Sam' }));
    expect(p?.viaSignal).toBe(true);
    expect(p?.full).not.toMatch(/^Posted by GlowSkin/);
  });

  it('attributes a brand-created opportunity to the brand user', () => {
    const p = provenanceLabel(opp({ created_by_role: 'creator', posted_by_name: 'Nike Team' }));
    expect(p?.viaSignal).toBe(false);
    expect(p?.full).toBe('Posted by Nike Team');
  });

  it('falls back to the brand name and never to a hard-coded person', () => {
    const p = provenanceLabel(opp({ created_by_role: null, posted_by_name: null }));
    expect(p?.full).toBe('Posted by GlowSkin');
  });
});

// ── Interest state → CTA ──────────────────────────────────────

describe('interestCta', () => {
  it('offers interest by default, with a decline option', () => {
    const cta = interestCta(opp(), NOW);
    expect(cta).toMatchObject({ label: "I'm interested", enabled: true, canDecline: true });
  });

  it('locks the CTA once interest is recorded and explains it is not a booking', () => {
    const cta = interestCta(withInterest('interested'), NOW);
    expect(cta.enabled).toBe(false);
    expect(cta.label).toBe('Interest submitted');
    expect(cta.hint).toMatch(/considered/i);
  });

  it('lets a creator who passed change their mind while the campaign is open', () => {
    const cta = interestCta(withInterest('declined'), NOW);
    expect(cta.enabled).toBe(true);
    expect(cta.canDecline).toBe(false);
  });

  it('disables everything once closed, archived or past the deadline', () => {
    expect(interestCta(opp({ status: 'closed' }), NOW).enabled).toBe(false);
    expect(interestCta(opp({ status: 'archived' }), NOW).enabled).toBe(false);
    const expired = interestCta(opp({ deadline: '2026-09-10' }), NOW);
    expect(expired.enabled).toBe(false);
    expect(expired.canDecline).toBe(false);
  });

  it('shows selection outcomes without implying the campaign is confirmed', () => {
    expect(interestCta(withInterest('selected'), NOW).hint).toMatch(/before it becomes a campaign/i);
    expect(interestCta(withInterest('not_selected'), NOW).enabled).toBe(false);
  });
});

// ── Badges ────────────────────────────────────────────────────

describe('opportunityBadges', () => {
  it('caps at two badges so cards stay calm', () => {
    const badges = opportunityBadges(
      withInterest('interested', { is_invited: true, deadline: '2026-09-17' }), NOW);
    expect(badges.length).toBeLessThanOrEqual(2);
  });

  it('surfaces a direct invite when there is no interest yet', () => {
    expect(opportunityBadges(opp({ is_invited: true }), NOW)[0])
      .toMatchObject({ label: 'Direct invite' });
  });

  it('labels a passed opportunity rather than hiding it', () => {
    expect(opportunityBadges(withInterest('declined'), NOW)[0])
      .toMatchObject({ label: 'Passed' });
  });
});

// ── Filtering / search / summary ──────────────────────────────

describe('filtering', () => {
  const list: CreatorOpportunity[] = [
    opp({ id: 'a', is_invited: true }),
    withInterest('interested', { id: 'b' }),
    withInterest('declined', { id: 'c' }),
    opp({ id: 'd', deadline: '2026-09-17' }),
    opp({ id: 'e', deadline: '2026-09-10' }),   // expired
  ];

  it('separates available from answered and expired', () => {
    const available = list.filter(o => matchesFilter(o, 'available', NOW)).map(o => o.id);
    expect(available).toEqual(['a', 'd']);           // not b/c (answered), not e (expired)
  });

  it('counts interested without counting a pass', () => {
    expect(list.filter(o => matchesFilter(o, 'interested', NOW)).map(o => o.id)).toEqual(['b']);
  });

  it('summarises exactly what the creator can see', () => {
    expect(summariseOpportunities(list, NOW)).toEqual({
      available: 2, invited: 1, interested: 1, closing: 1,
    });
  });

  it('searches brand, title and category', () => {
    const o = opp({ brand_name: 'GlowSkin', title: 'Summer Launch', category: 'Beauty' });
    expect(matchesSearch(o, 'glow')).toBe(true);
    expect(matchesSearch(o, 'beauty')).toBe(true);
    expect(matchesSearch(o, 'summer')).toBe(true);
    expect(matchesSearch(o, 'fitness')).toBe(false);
    expect(matchesSearch(o, '   ')).toBe(true);     // blank matches everything
  });

  it('sorts invited first, then by soonest deadline', () => {
    const sorted = sortOpportunities([
      opp({ id: 'far', deadline: '2026-10-30' }),
      opp({ id: 'soon', deadline: '2026-09-18' }),
      opp({ id: 'invited', deadline: '2026-10-20', is_invited: true }),
    ], NOW);
    expect(sorted.map(o => o.id)).toEqual(['invited', 'soon', 'far']);
  });
});

// ── Fit reasons (grounded, never a fabricated score) ───────────

describe('fitReasons', () => {
  it('returns nothing when there is no real basis, rather than inventing a match', () => {
    const bare: Profile = { ...creator, niche: null, tier: null, instagram_handle: null };
    expect(fitReasons(opp({ required_niche: [], required_tier: [] }), bare)).toEqual([]);
  });

  it('cites only stored, checkable facts', () => {
    const reasons = fitReasons(
      opp({ required_niche: ['beauty'], required_tier: ['micro'], is_invited: true }),
      creator,
    );
    expect(reasons.join(' ')).toContain('invited');
    expect(reasons.join(' ')).toContain('beauty');
    expect(reasons.join(' ')).toContain('micro');
    expect(reasons.join(' ')).not.toMatch(/\d+%/);   // never a match percentage
  });
});

// ── Deep links ────────────────────────────────────────────────

describe('readOpportunityDeepLink', () => {
  it('extracts a valid uuid', () => {
    expect(readOpportunityDeepLink('#opportunity=11111111-1111-4111-a111-111111111111'))
      .toBe('11111111-1111-4111-a111-111111111111');
  });

  it('rejects anything that is not a uuid', () => {
    expect(readOpportunityDeepLink('#opportunity=not-a-uuid')).toBeNull();
    expect(readOpportunityDeepLink('#opportunity=1; DROP TABLE opportunities')).toBeNull();
    expect(readOpportunityDeepLink('#something-else')).toBeNull();
    expect(readOpportunityDeepLink('')).toBeNull();
  });
});
