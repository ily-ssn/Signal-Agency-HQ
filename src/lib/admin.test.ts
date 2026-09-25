import { describe, expect, it, beforeEach } from 'vitest';
import { needsToday, describeTimeline, fillReply } from './admin';
import { readStored, writeStored } from './useStoredState';

const NOW = new Date('2026-09-25T12:00:00Z').getTime();
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

describe('needsToday', () => {
  it('is empty when nothing is waiting', () => {
    expect(needsToday({}, NOW)).toEqual([]);
    expect(needsToday({ registrations: { n: 0, oldest: null } }, NOW)).toEqual([]);
  });
  it('puts overdue work first, most costly first within it', () => {
    const items = needsToday({
      registrations: { n: 2, oldest: ago(1) },
      payouts: { n: 1, oldest: ago(20) },
      approval: { n: 3, oldest: ago(4) },
    }, NOW);
    expect(items.map(i => i.key)).toEqual(['approval', 'payouts', 'registrations']);
    expect(items[1]).toMatchObject({ text: 'A payout to send', tone: 'late', days: 20 });
    expect(items[2]).toMatchObject({ text: '2 applications to decide', tone: 'waiting' });
  });
  it('treats any new fault or undelivered email as urgent', () => {
    const items = needsToday({ bugs: { n: 1, oldest: ago(0) }, email: { n: 2, oldest: ago(0) } }, NOW);
    expect(items.every(i => i.tone === 'late')).toBe(true);
  });
  it('names stale figures and sends staff to the roster', () => {
    expect(needsToday({ stale_figures: { n: 3 } }, NOW)[0]).toMatchObject({ page: 'roster', text: '3 creators’ figures are over 90 days old' });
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
