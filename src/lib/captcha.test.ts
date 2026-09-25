/**
 * The token goes to Supabase, and the page never waves a request through on
 * its own say-so. Browser behaviour (success, expiry, refusal, outage) is
 * driven for real in captcha.check.mjs; these pin the rules underneath.
 */
import { describe, it, expect } from 'vitest';
import { captchaOptions, isCaptchaRefusal, readyToSubmit } from './captcha';

describe('captchaOptions', () => {
  it('carries the token to Supabase when there is one', () => {
    expect(captchaOptions('tok')).toEqual({ captchaToken: 'tok' });
  });
  it('sends no empty token — Supabase would only refuse it as malformed', () => {
    expect(captchaOptions('')).toEqual({});
  });
});

describe('isCaptchaRefusal', () => {
  it.each([
    'captcha protection: request disallowed (no captcha response)',
    'captcha verification process failed',
  ])('recognises Supabase refusal: %s', m => expect(isCaptchaRefusal(m)).toBe(true));

  it.each(['Invalid login credentials', '', null, undefined])('ignores %s', m =>
    expect(isCaptchaRefusal(m)).toBe(false));
});

describe('readyToSubmit', () => {
  it('waits for a token while the widget is running', () => {
    expect(readyToSubmit(true, '', false)).toBe(false);
  });
  it('submits with a token', () => {
    expect(readyToSubmit(true, 'tok', false)).toBe(true);
  });
  it('lets an outage reach the auth server, which decides — no permanent lockout on our side', () => {
    expect(readyToSubmit(true, '', true)).toBe(true);
  });
  it('is not in the way when Turnstile is not configured', () => {
    expect(readyToSubmit(false, '', false)).toBe(true);
  });
});
