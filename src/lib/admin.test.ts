import { describe, expect, it, beforeEach } from 'vitest';
import { needsToday, describeTimeline, fillReply, businessDaysSince } from './admin';
import { readStored, writeStored } from './useStoredState';

const NOW = new Date('2026-09-25T12:00:00Z').getTime();
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

describe('needsToday', () => {
  // Thursday 24 Sept 2026, midday UTC.
  const THU = new Date('2026-09-24T12:00:00Z').getTime();
  const at = (iso: string) => new Date(iso).toISOString();
  it('is empty when nothing is waiting', () => {
    expect(needsToday({}, NOW)).toEqual([]);
    expect(needsToday({ registrations: { n: 0, oldest: null } }, NOW)).toEqual([]);
  });
  it('applications are overdue after 2 working days, not 2 calendar days', () => {
    // Tuesday 11:00 → due Thursday 11:00: overdue at Thursday midday.
    expect(needsToday({ registrations: { n: 1, oldest: at('2026-09-22T11:00:00Z') } }, THU)[0].tone).toBe('late');
    // Tuesday 13:00 → due Thursday 13:00: not yet.
    expect(needsToday({ registrations: { n: 1, oldest: at('2026-09-22T13:00:00Z') } }, THU)[0].tone).toBe('waiting');
    // Friday evening → the weekend does not count: due Tuesday.
    const fri = at('2026-09-18T18:00:00Z');
    expect(needsToday({ registrations: { n: 1, oldest: fri } }, new Date('2026-09-21T23:00:00Z').getTime())[0].tone).toBe('waiting');
    expect(needsToday({ registrations: { n: 1, oldest: fri } }, new Date('2026-09-23T09:00:00Z').getTime())[0].tone).toBe('late');
  });
  it('messages and content are overdue after 1 working day, growth after 3', () => {
    const wed = at('2026-09-23T10:00:00Z');
    const items = needsToday({ comms: { n: 1, oldest: wed }, approval: { n: 2, oldest: wed }, 'growth-inbox': { n: 1, oldest: wed } }, THU);
    expect(items.filter(i => i.tone === 'late').map(i => i.key)).toEqual(['comms', 'approval']);
    expect(items.find(i => i.key === 'growth-inbox')?.tone).toBe('waiting');
  });
  it('payouts are overdue only against a recorded due date', () => {
    expect(needsToday({ payouts: { n: 2, undated: 2, overdue: 0, oldest: ago(60) } }, NOW)[0])
      .toMatchObject({ tone: 'waiting', text: '2 payouts are owed with no due date recorded' });
    expect(needsToday({ payouts: { n: 2, undated: 0, overdue: 1, oldest: ago(3) } }, NOW)[0])
      .toMatchObject({ tone: 'late', text: 'A payout is past its due date' });
  });
  it('treats any new fault, undelivered email or failed Airtable write as urgent', () => {
    const items = needsToday({ bugs: { n: 1, oldest: ago(0) }, email: { n: 2, oldest: ago(0) }, airtable: { n: 1, oldest: ago(0) } }, NOW);
    expect(items.every(i => i.tone === 'late')).toBe(true);
  });
  it('names stale figures and sends staff to the roster', () => {
    expect(needsToday({ stale_figures: { n: 3 } }, NOW)[0]).toMatchObject({ page: 'roster', text: '3 creators’ figures are over 90 days old' });
  });
});

describe('businessDaysSince', () => {
  it('skips weekends', () => {
    expect(businessDaysSince('2026-09-18T18:00:00Z', new Date('2026-09-21T09:00:00Z').getTime())).toBe(1);
    expect(businessDaysSince('2026-09-25T09:00:00Z', NOW)).toBe(0);
  });
});

describe('describeTimeline', () => {
  it('reads staff decisions as sentences', () => {
    expect(describeTimeline({ kind: 'application.status.rejected', detail: {} })).toBe('Application declined');
    expect(describeTimeline({ kind: 'content.status.revision_requested', detail: {} })).toBe('Content asked for changes');
    expect(describeTimeline({ kind: 'creator.stage.onboarding', detail: {} })).toBe('Account moved to onboarding');
    expect(describeTimeline({ kind: 'application.deleted', detail: {} })).toBe('Application deleted');
  });
  it('reads creator actions and emails', () => {
    expect(describeTimeline({ kind: 'application.submitted', detail: {} })).toBe('Submitted an application');
    expect(describeTimeline({ kind: 'campaign.added', detail: { title: 'Spring', brand: 'Acme' } })).toBe('Added to Spring for Acme');
    expect(describeTimeline({ kind: 'email.sent', detail: { template: 'creator_approved' } })).toBe('Emailed: approval');
    expect(describeTimeline({ kind: 'email.dead', detail: { template: 'x_y' } })).toBe('Email not delivered: an email');
  });
  it('falls back to naming what changed', () => {
    expect(describeTimeline({ kind: 'creator.update', detail: { to: { min_rate_pence: 1 } } })).toBe('Account: min rate pence changed');
  });
});

describe('fillReply', () => {
  it('personalises and never leaves a placeholder behind', () => {
    expect(fillReply('Hi {first_name},', 'Amara Okafor')).toBe('Hi Amara,');
    expect(fillReply('Hi {first_name} ({name})', '')).toBe('Hi there (there)');
  });
});

describe('stored preferences', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), clear: () => m.clear(),
    };
  });
  it('round-trips and rejects values the page no longer offers', () => {
    writeStored('f', 'rejected');
    expect(readStored('f', 'pending', ['pending', 'rejected'] as const)).toBe('rejected');
    writeStored('f', 'gone');
    expect(readStored('f', 'pending', ['pending', 'rejected'] as const)).toBe('pending');
  });
  it('survives corrupt storage', () => {
    localStorage.setItem('signal:pref:f', '{nope');
    expect(readStored('f', 'all')).toBe('all');
    writeStored('n', 3);
    expect(readStored('n', 'x')).toBe('x');
  });
});
