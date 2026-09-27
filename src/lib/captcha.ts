/**
 * Signal — how a Turnstile token reaches the thing that enforces it.
 *
 * WHY THIS EXISTS. The sign-in page used to verify the token itself (via
 * /api/turnstile/verify) and then call Supabase Auth, which was never given
 * the token. A bot does not use the page: it calls Supabase's auth API
 * directly with the public anon key, so that check protected nothing — and
 * when the widget could not load, the page skipped it on purpose.
 *
 * The only place a CAPTCHA can be enforced is the auth server. Supabase does
 * this when "CAPTCHA protection" (Turnstile) is enabled for the project: it
 * verifies `options.captchaToken` on sign-up, password sign-in and password
 * reset, and refuses the request without a valid one, whoever sent it.
 *
 * Turnstile tokens are SINGLE-USE. Pre-verifying on our own server would
 * spend the token and make Supabase's check fail, so the token goes to
 * Supabase alone, and the widget is reset after every attempt.
 *
 * NO PERMANENT LOCKOUT, NO SILENT BYPASS. If the widget cannot run, the page
 * says so and offers a retry and Google sign-in (OAuth is not behind the
 * CAPTCHA). It does not pretend the check happened.
 */

import { tk } from './i18n';

/** Auth options carrying the token, when there is one. */
export function captchaOptions(token: string): { captchaToken?: string } {
  return token ? { captchaToken: token } : {};
}

/** Did Supabase refuse the request over the CAPTCHA? */
export function isCaptchaRefusal(message: string | undefined | null): boolean {
  return !!message && /captcha/i.test(message);
}

export const CAPTCHA_REFUSED =
  tk("The bot check didn't go through, so nothing was sent. It has been reset — wait a moment and try again. If it will not load, allow challenges.cloudflare.com for this page, or use Continue with Google.");

export const CAPTCHA_PENDING = tk('One moment — the bot check is still running. Try again in a second.');

/**
 * May the form be submitted yet? Only when there is a token, or when the
 * widget has said it cannot run — in which case the attempt goes ahead and
 * the auth server decides. If Supabase enforces the CAPTCHA it refuses, and
 * the person gets CAPTCHA_REFUSED with a way forward, not a dead end.
 */
export function readyToSubmit(enabled: boolean, token: string, unavailable: boolean): boolean {
  return !enabled || unavailable || token.length > 0;
}
