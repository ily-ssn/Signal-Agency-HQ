import { describe, it, expect } from 'vitest';
import { flattenDeliverables, rollUpPerformance } from './db';
import type { CreatorCampaignView } from './db';

/** A campaign with only what the test cares about set. */
function campaign(over: Partial<CreatorCampaignView> = {}): CreatorCampaignView {
  return {
    id: 'cc1', opportunity_id: 'o1', creator_id: 'c1',
    state: 'live', fee_pence: 150000, currency: 'GBP', commission_pct: 20,
    paid_direct_by_brand: false, deliverables_json: [],
    content_deadline: null, live_date: null, live_url: null,
    payment_state: 'paid', payment_state_at: '2026-03-10T00:00:00Z',
    created_at: '2026-03-01T00:00:00Z', updated_at: '2026-03-01T00:00:00Z',
    campaign_title: 'Spring drop', campaign_brand: 'Gymshark',
    campaign_stage: 'live', campaign_deadline: null,
    submissions: [],
    ...over,
  } as unknown as CreatorCampaignView;
}

describe('what a creator owes, across every campaign', () => {
  it('leaves out work the brand has not actually given them', () => {
    // Shortlisted is not work. A deadline on something that may never happen
    // reads as urgent and is not.
    const items = flattenDeliverables([
      campaign({ state: 'shortlisted' as never }),
      campaign({ id: 'cc2', state: 'declined_by_brand' as never }),
      campaign({ id: 'cc3', state: 'withdrawn' as never }),
    ]);
    expect(items).toHaveLength(0);
  });

  it('still lists a campaign whose brief was never itemised', () => {
    // Otherwise real work silently vanishes from the list because whoever
    // set the campaign up left deliverables_json empty.
    const items = flattenDeliverables([campaign({ deliverables_json: [] as never })]);
    expect(items).toHaveLength(1);
    expect(items[0].label).toBe('Content');
  });

  it('reads the shapes a brief is actually written in', () => {
    const items = flattenDeliverables([campaign({
      deliverables_json: [
        { label: 'IG Reel', quantity: 2 },
        { type: 'TikTok video', qty: 3 },
        { name: 'Story set' },
      ] as never,
    })]);
    expect(items.map(i => `${i.label}x${i.quantity}`))
      .toEqual(['IG Reelx2', 'TikTok videox3', 'Story setx1']);
  });

  it('puts the soonest first and the undated last', () => {
    // An undated item sorting to the top would read as the most urgent thing
    // a creator owes, which is the opposite of what it is.
    const items = flattenDeliverables([
      campaign({ id: 'a', content_deadline: null, deliverables_json: [{ label: 'No date' }] as never }),
      campaign({ id: 'b', content_deadline: '2026-05-01', deliverables_json: [{ label: 'May' }] as never }),
      campaign({ id: 'c', content_deadline: '2026-04-01', deliverables_json: [{ label: 'April' }] as never }),
    ]);
    expect(items.map(i => i.label)).toEqual(['April', 'May', 'No date']);
  });

  it('says where a piece of work has got to', () => {
    const notStarted = flattenDeliverables([campaign({ submissions: [] })]);
    expect(notStarted[0].state).toBe('not_started');

    const inReview = flattenDeliverables([campaign({
      submissions: [{ status: 'pending' }] as never,
    })]);
    expect(inReview[0].state).toBe('in_review');

    const changes = flattenDeliverables([campaign({
      submissions: [{ status: 'revision_requested', feedback: 'Reshoot the opener' }] as never,
    })]);
    expect(changes[0].state).toBe('changes_requested');
    expect(changes[0].note).toBe('Reshoot the opener');

    const approved = flattenDeliverables([campaign({
      submissions: [{ status: 'approved' }] as never,
    })]);
    expect(approved[0].state).toBe('approved');

    // A live URL beats everything: it is out in the world.
    const live = flattenDeliverables([campaign({
      live_url: 'https://instagram.com/p/x', submissions: [{ status: 'approved' }] as never,
    })]);
    expect(live[0].state).toBe('live');
  });

  it('carries the usage rights with the work, where a creator needs them', () => {
    const items = flattenDeliverables([campaign({
      usage_paid_media: true, usage_duration: '6 months', usage_territory: 'UK',
    })]);
    expect(items[0].usage).toMatchObject({ paid: true, duration: '6 months', territory: 'UK' });
  });
});

describe('rolling up what a creator has done', () => {
  it('counts nothing as nothing, rather than as zero performance', () => {
    const p = rollUpPerformance([]);
    expect(p.views).toBe(0);
    // Null, not 0%. Nobody has an engagement rate of zero; they have no data.
    expect(p.engagementRate).toBeNull();
    expect(p.completionRate).toBeNull();
    expect(p.best).toBeNull();
  });

  it('only counts money that was actually paid', () => {
    const p = rollUpPerformance([
      campaign({ id: 'a', fee_pence: 100000, payment_state: 'paid' as never }),
      campaign({ id: 'b', fee_pence: 900000, payment_state: 'invoiced' as never }),
      campaign({ id: 'c', fee_pence: 500000, payment_state: 'estimated' as never }),
    ]);
    // An estimate rendering as earnings is the money bug this codebase has
    // already been bitten by once.
    expect(p.earnedPence).toBe(100000);
  });

  it('ignores campaigns that never got off the ground', () => {
    const p = rollUpPerformance([
      campaign({ id: 'a', state: 'shortlisted' as never, metric_views: 999999 as never }),
      campaign({ id: 'b', state: 'live' as never, metric_views: 1000 as never }),
    ]);
    expect(p.views).toBe(1000);
  });

  it('says how much of the picture is missing', () => {
    // Every figure here was typed in by hand. A total built from one campaign
    // out of four, presented as the whole, is a lie of omission.
    const p = rollUpPerformance([
      campaign({ id: 'a', metric_views: 1000 as never, metric_engagements: 80 as never }),
      campaign({ id: 'b' }),
      campaign({ id: 'c' }),
    ]);
    expect(p.missingMetrics).toBe(2);
    expect(p.views).toBe(1000);
  });

  it('works out engagement from what is there', () => {
    const p = rollUpPerformance([
      campaign({ metric_views: 10000 as never, metric_engagements: 450 as never }),
    ]);
    expect(p.engagementRate).toBeCloseTo(4.5, 5);
  });

  it('finds the best piece of work by reach', () => {
    const p = rollUpPerformance([
      campaign({ id: 'a', campaign_title: 'Small', metric_views: 900 as never }),
      campaign({ id: 'b', campaign_title: 'Big', metric_views: 90000 as never,
                 live_url: 'https://x/y' }),
    ]);
    expect(p.best?.title).toBe('Big');
    expect(p.best?.url).toBe('https://x/y');
  });

  it('reads the platform off the brief rather than guessing', () => {
    const p = rollUpPerformance([
      campaign({ id: 'a', metric_views: 500 as never,
                 deliverables_json: [{ label: 'TikTok video' }] as never }),
      campaign({ id: 'b', metric_views: 300 as never,
                 deliverables_json: [{ label: 'IG Reel' }] as never }),
      campaign({ id: 'c', metric_views: 100 as never,
                 deliverables_json: [{ label: 'Newsletter' }] as never }),
    ]);
    expect(p.byPlatform).toEqual([
      { platform: 'TikTok', views: 500 },
      { platform: 'Instagram', views: 300 },
      { platform: 'Other', views: 100 },
    ]);
  });

  it('groups money by month, oldest first', () => {
    const p = rollUpPerformance([
      campaign({ id: 'a', fee_pence: 100000, payment_state_at: '2026-05-02T00:00:00Z' }),
      campaign({ id: 'b', fee_pence: 200000, payment_state_at: '2026-03-02T00:00:00Z' }),
      campaign({ id: 'c', fee_pence: 50000,  payment_state_at: '2026-03-20T00:00:00Z' }),
    ]);
    expect(p.byMonth).toEqual([
      { month: '2026-03', pence: 250000 },
      { month: '2026-05', pence: 100000 },
    ]);
  });

  it('measures completion against what was actually started', () => {
    // Against every campaign ever, a creator who was shortlisted ten times
    // and completed both jobs they were given would score 20%.
    const p = rollUpPerformance([
      campaign({ id: 'a', state: 'complete' as never }),
      campaign({ id: 'b', state: 'complete' as never }),
      campaign({ id: 'c', state: 'live' as never }),
      campaign({ id: 'd', state: 'shortlisted' as never }),
      campaign({ id: 'e', state: 'shortlisted' as never }),
    ]);
    expect(p.completionRate).toBeCloseTo((2 / 3) * 100, 5);
  });
});
