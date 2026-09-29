/**
 * Signal — server-only third-party services.
 *
 * Everything here needs a secret, which is precisely why it is here and not
 * in src/. A Turnstile secret or a Resend key in the browser bundle is a live
 * leak: the first lets anyone mint valid-looking verifications, the second
 * lets anyone send mail as withsignal.agency.
 *
 * Both functions degrade deliberately rather than silently:
 *
 *   - Turnstile verification FAILS CLOSED. If the secret is missing or
 *     Cloudflare is unreachable, a token is not accepted. "Cannot check"
 *     must never mean "allow" on the endpoint that exists to stop abuse.
 *   - Email FAILS OPEN, in the sense that a send failure is reported to the
 *     caller rather than thrown. A campaign notification that does not go out
 *     must not roll back the campaign change it was describing.
 */

import { Resend } from 'resend';

// ── Turnstile ─────────────────────────────────────────────────────────────────

const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY;
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export interface TurnstileResult {
  ok: boolean;
  /** Safe to log. Cloudflare's own codes, e.g. 'timeout-or-duplicate'. */
  codes?: string[];
}

/**
 * Check a Turnstile token with Cloudflare.
 *
 * A token is SINGLE USE and short-lived. Verifying the same one twice returns
 * 'timeout-or-duplicate' and fails, which is the behaviour we want: a replayed
 * token is exactly what this is here to stop.
 */
export async function verifyTurnstile(token: string, remoteIp?: string): Promise<TurnstileResult> {
  if (!TURNSTILE_SECRET) {
    // Not configured. Refuse rather than wave it through — a deploy that
    // loses this variable should break loudly, not quietly stop protecting
    // the sign-in form.
    console.error('[turnstile] TURNSTILE_SECRET_KEY is not set — refusing to verify');
    return { ok: false, codes: ['not-configured'] };
  }
  if (!token) return { ok: false, codes: ['missing-input-response'] };

  const body = new URLSearchParams({ secret: TURNSTILE_SECRET, response: token });
  if (remoteIp) body.set('remoteip', remoteIp);

  try {
    // Bounded: Cloudflare being slow must not hold a sign-in request open
    // indefinitely. A timeout is a failure, and a failure is a refusal.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST', body, signal: controller.signal,
    });
    clearTimeout(timer);

    const data = await res.json() as { success?: boolean; 'error-codes'?: string[] };
    return { ok: Boolean(data.success), codes: data['error-codes'] };
  } catch (e) {
    console.error('[turnstile] verification failed:', e);
    return { ok: false, codes: ['verification-unavailable'] };
  }
}

// ── Resend ────────────────────────────────────────────────────────────────────

const RESEND_KEY = process.env.RESEND_API_KEY;
const resend = RESEND_KEY ? new Resend(RESEND_KEY) : null;

/**
 * The addresses Signal sends from.
 *
 * These are Resend-verified on withsignal.agency and have no Google Workspace
 * inbox behind them — which is why REPLY_TO points at a real human mailbox.
 * Mail that nobody can reply to is how an agency loses a creator.
 */
export const FROM = {
  notifications: 'Signal <notifications@withsignal.agency>',
  security:      'Signal <security@withsignal.agency>',
  noreply:       'Signal <noreply@withsignal.agency>',
} as const;

export const REPLY_TO = 'shayne@withsignal.agency';

export interface SendResult { ok: boolean; id?: string; error?: string }

/**
 * Send a transactional email.
 *
 * NOT for Supabase Auth mail. Password resets, confirmations and magic links
 * are sent by Supabase itself from its own SMTP settings — routing those
 * through Resend is done by putting Resend's SMTP credentials into the
 * Supabase dashboard, not by calling this. This is for Signal's OWN mail:
 * shortlist notifications, campaign updates, creator invitations.
 */
export async function sendEmail(opts: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  /** Resend refuses a second send with the same key — a retry after a crash
   *  between sending and recording cannot deliver twice. */
  idempotencyKey?: string;
}): Promise<SendResult> {
  if (!resend) {
    console.error('[resend] RESEND_API_KEY is not set — email not sent');
    return { ok: false, error: 'Email is not configured.' };
  }

  try {
    const { data, error } = await resend.emails.send({
      from: opts.from ?? FROM.notifications,
      to: Array.isArray(opts.to) ? opts.to : [opts.to],
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
      replyTo: opts.replyTo ?? REPLY_TO,
    }, opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : undefined);

    if (error) {
      // The message is Resend's, and it can name the recipient — logged, but
      // the caller gets something safe to put in front of a user.
      console.error('[resend] send failed:', error);
      return { ok: false, error: 'That email could not be sent.' };
    }
    return { ok: true, id: data?.id };
  } catch (e) {
    console.error('[resend] send threw:', e);
    return { ok: false, error: 'That email could not be sent.' };
  }
}
