import { describe, it, expect } from 'vitest';
import { appPath, parseAppPath, duplicateSlugs } from './router';

describe('appPath', () => {
  it('renders Home as the bare app root, with no trailing slug', () => {
    expect(appPath('home')).toBe('/dashboard');
  });

  it('uses the product label, not the internal id', () => {
    // "deals" and "earnings" are data-model names; people read and share
    // these URLs, so they follow what the navigation actually says.
    expect(appPath('deals')).toBe('/dashboard/campaigns');
    expect(appPath('earnings')).toBe('/dashboard/money');
    expect(appPath('registrations')).toBe('/dashboard/applications');
  });

  it('appends the record id on pages that address one', () => {
    expect(appPath('deals', 'abc12345')).toBe('/dashboard/campaigns/abc12345');
    expect(appPath('opportunities', 'abc12345')).toBe('/dashboard/opportunities/abc12345');
  });

  it('ignores an id on pages that do not address a record', () => {
    // Money has no detail view; /dashboard/money/<id> would 404 on refresh.
    expect(appPath('earnings', 'abc12345')).toBe('/dashboard/money');
    expect(appPath('settings', 'abc12345')).toBe('/dashboard/settings');
  });
});

describe('parseAppPath', () => {
  it('reads the app root as Home', () => {
    expect(parseAppPath('/dashboard')).toEqual({ page: 'home', id: null });
    expect(parseAppPath('/dashboard/')).toEqual({ page: 'home', id: null });
  });

  it('round-trips every page through appPath', () => {
    const pages = ['home', 'opportunities', 'deals', 'earnings', 'media-kit',
                   'notifications', 'settings', 'registrations', 'approval',
                   'comms', 'invoices'] as const;
    for (const page of pages) {
      expect(parseAppPath(appPath(page))).toEqual({ page, id: null });
    }
  });

  it('round-trips a record id', () => {
    const id = '11111111-1111-1111-1111-111111111111';
    expect(parseAppPath(appPath('deals', id))).toEqual({ page: 'deals', id });
  });

  it('falls back to Home for a slug that no longer exists', () => {
    // A bookmark from before the surfaces were cut must land somewhere real
    // rather than rendering nothing.
    expect(parseAppPath('/dashboard/academy')).toEqual({ page: 'home', id: null });
    expect(parseAppPath('/dashboard/brain-feed')).toEqual({ page: 'home', id: null });
  });

  it('drops a malformed record id rather than passing it downstream', () => {
    expect(parseAppPath('/dashboard/campaigns/../../etc')).toEqual({ page: 'deals', id: null });
    expect(parseAppPath('/dashboard/campaigns/x')).toEqual({ page: 'deals', id: null });
  });

  it('rejects an id that is not a real uuid', () => {
    // Carried over from the deep-link reader this replaced, which enforced a
    // strict UUID. The value reaches a parameterised query and RLS decides
    // access, but the check is cheap and was there on purpose.
    expect(parseAppPath('/dashboard/campaigns/1; DROP TABLE deals').id).toBeNull();
    expect(parseAppPath('/dashboard/campaigns/not-a-uuid').id).toBeNull();
    expect(parseAppPath('/dashboard/campaigns/11111111111111111111').id).toBeNull();
    expect(parseAppPath('/dashboard/campaigns/11111111-1111-4111-a111-111111111111').id)
      .toBe('11111111-1111-4111-a111-111111111111');
  });

  it('ignores an id segment on a page with no detail view', () => {
    expect(parseAppPath('/dashboard/money/11111111-1111-1111-1111-111111111111')).toEqual({ page: 'earnings', id: null });
  });

  it('tolerates a path outside the app root', () => {
    expect(parseAppPath('/')).toEqual({ page: 'home', id: null });
  });
});

describe('slug uniqueness', () => {
  it('never lets two pages share a slug', () => {
    // A collision is silent: BY_SLUG is a reverse map, so the last entry wins
    // and the earlier page becomes unreachable by URL. The staff Campaigns
    // page did exactly this to the creator `deals` page.
    expect(duplicateSlugs()).toEqual([]);
  });

  it('keeps the creator campaigns URL and gives staff their own', () => {
    expect(appPath('deals')).toBe('/dashboard/campaigns');
    expect(appPath('campaigns')).toBe('/dashboard/manage-campaigns');
    expect(parseAppPath('/dashboard/campaigns')).toEqual({ page: 'deals', id: null });
    expect(parseAppPath('/dashboard/manage-campaigns')).toEqual({ page: 'campaigns', id: null });
  });
});
