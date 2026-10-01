import { describe, it, expect } from 'vitest';
import { SHAYNE, JAMIE, SIGNAL_CONTACTS, SIGNAL_EMAIL, supportMailto } from './contacts';

describe('who to contact', () => {
  it('is a real address, not the one that did not exist', () => {
    // "hello@withsignal.agency" was typed by hand into a message shown only
    // to people whose save had just failed, and there is no hello@.
    for (const c of SIGNAL_CONTACTS) {
      expect(c.email).toMatch(/^[a-z]+@withsignal\.agency$/);
      expect(c.email).not.toBe('hello@withsignal.agency');
    }
  });

  it('offers a second person, so support is not one inbox', () => {
    expect(SIGNAL_CONTACTS).toHaveLength(2);
    expect(SIGNAL_CONTACTS.map(c => c.email)).toContain(JAMIE.email);
    expect(SIGNAL_EMAIL).toBe(SHAYNE.email);
  });
});

describe('the support mailto', () => {
  const link = supportMailto(JAMIE, {
    message: 'Cannot read properties of undefined',
    stack: 'at Foo (bar.js:1)',
    url: 'https://withsignal.agency/dashboard',
    reference: 'abcdef12-3456',
    who: 'creator@example.com',
  });

  it('opens an email to the person who was clicked', () => {
    expect(link.startsWith(`mailto:${JAMIE.email}?`)).toBe(true);
  });

  it('writes the email, so a stuck person does not have to', () => {
    const body = decodeURIComponent(new URL(link).searchParams.get('body') ?? '');
    expect(body).toContain('Hi Jamie');
    expect(body).toContain('Cannot read properties of undefined');
    expect(body).toContain('at Foo (bar.js:1)');
    expect(body).toContain('/dashboard');
    expect(body).toContain('creator@example.com');
  });

  it('carries the reference that finds the full report', () => {
    const subject = decodeURIComponent(new URL(link).searchParams.get('subject') ?? '');
    expect(subject).toContain('abcdef12');
  });

  it('survives having nothing to report', () => {
    const bare = supportMailto(SHAYNE, {});
    expect(bare.startsWith('mailto:')).toBe(true);
    const body = decodeURIComponent(new URL(bare).searchParams.get('body') ?? '');
    expect(body).toContain('Hi Shayne');
    expect(body).toContain('No message');
  });

  it('keeps the body inside what mail clients will carry', () => {
    // Some clients truncate a mailto around 2000 characters, and a truncated
    // stack cuts off mid-line — so it is trimmed deliberately rather than by
    // the client, and the full report is in the dashboard regardless.
    const huge = supportMailto(SHAYNE, { message: 'x'.repeat(5000), stack: 'y'.repeat(9000) });
    const body = decodeURIComponent(new URL(huge).searchParams.get('body') ?? '');
    expect(body.length).toBeLessThan(2200);
  });
});
