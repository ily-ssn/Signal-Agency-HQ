import { describe, it, expect } from 'vitest';
import { engagementRate, publiclyVisible, CHECKLIST } from './metrics';

describe('what a public profile can prove', () => {
  it('followers everywhere; views only on TikTok and YouTube', () => {
    expect(publiclyVisible('instagram', 'followers')).toBe(true);
    expect(publiclyVisible('tiktok', 'avg_views')).toBe(true);
    expect(publiclyVisible('youtube', 'avg_shorts_views')).toBe(true);
    expect(publiclyVisible('instagram', 'avg_views')).toBe(false);
    expect(publiclyVisible('instagram', 'engagement_rate')).toBe(false);
    expect(publiclyVisible('all', 'audience_countries')).toBe(false);
  });
});

describe('engagement calculator', () => {
  it('(likes + comments) / posts / followers, as a percentage to 1dp', () => {
    expect(engagementRate(36_000, 9, 100_000)).toBe(4);
    expect(engagementRate(1_234, 9, 50_000)).toBe(0.3);
  });
  it('says nothing rather than dividing by zero', () => {
    expect(engagementRate(100, 0, 1000)).toBeNull();
    expect(engagementRate(100, 9, 0)).toBeNull();
    expect(engagementRate(NaN, 9, 1000)).toBeNull();
  });
});

describe('the checklist', () => {
  it('has the twelve items the database accepts, each with how-to', () => {
    expect(CHECKLIST.map(c => c.item)).toEqual(['identity', 'followers_match', 'active_account', 'engagement_plausible', 'comments_genuine',
      'no_growth_spikes', 'views_ratio', 'audience_location', 'location_claim', 'brand_safety', 'ad_disclosure', 'past_brand_work']);
    expect(CHECKLIST.every(c => c.label && c.how)).toBe(true);
  });
});
