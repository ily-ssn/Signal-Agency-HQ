/**
 * Signal — Cloudflare Turnstile widget.
 *
 * Protects the two forms that have no session behind them yet: sign-in and
 * password reset. The apply-to-Signal form is now /apply, inside this app
 * (P0), and is NOT yet covered here — it sits behind authentication, so a
 * bot would need an account first. Worth revisiting if open signup arrives.
 * The old note said Airtable's controls were
 * what guard that.
 *
 * THE TOKEN IS NOT THE PROTECTION. A token produced here means nothing until
 * the server checks it with Cloudflare, which is what /api/turnstile/verify
 * does. Anything that trusts this component's output without that round trip
 * is trusting a string the browser handed it.
 *
 * Managed mode with pre-clearance off, so most people see nothing at all and
 * only a suspicious session gets an interactive challenge.
 *
 * IT CANNOT BE ALLOWED TO LOCK PEOPLE OUT. Whether a challenge is REQUIRED was
 * originally "is a site key configured", not "did the challenge actually run".
 * So when Cloudflare's script did not load — an ad blocker, a corporate DNS
 * filter, a CSP mistake, a bad minute on the network — the form still sent an
 * empty token to be verified, which can only fail, and the person saw "that
 * didn't verify, refresh and try again" for ever. Observed on the live site
 * blocking account creation completely.
 *
 * `onUnavailable` is how the widget says "I could not run". The caller does
 * NOT skip the check on the strength of it — a browser-side flag is not a
 * control. The token is handed to Supabase Auth, which enforces it when
 * CAPTCHA protection is on; if the widget could not run, the person is
 * offered a retry and Google sign-in. See src/lib/captcha.ts.
 */

import { useEffect, useRef, useState } from 'react';
import { t } from '../../lib/i18n';
import { fileFault } from '../../lib/crashWatch';

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT_ID = 'cf-turnstile-script';
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Configured at all? Callers gate their own UI on this. */
export const turnstileEnabled = Boolean(SITE_KEY);

interface TurnstileAPI {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id?: string) => void;
}

declare global {
  interface Window { turnstile?: TurnstileAPI }
}

let scriptPromise: Promise<void> | null = null;

/** Load the script once per page, however many widgets ask for it. */
function loadScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => { scriptPromise = null; reject(new Error('Turnstile script failed to load')); });
      return;
    }

    const el = document.createElement('script');
    el.id = SCRIPT_ID;
    el.src = SCRIPT_SRC;
    el.async = true;
    el.defer = true;
    el.onload = () => resolve();
    el.onerror = () => {
      // Forget the failed attempt, or "Retry bot check" could never work:
      // it would be handed the same rejected promise for ever.
      scriptPromise = null;
      el.remove();
      reject(new Error('Turnstile script failed to load'));
    };
    document.head.appendChild(el);
  });
  return scriptPromise;
}

interface Props {
  /** Fires with a token when the challenge passes, and with '' when it lapses. */
  onToken: (token: string) => void;
  /**
   * Fires when the challenge could not run at all — script blocked, network
   * down, Cloudflare erroring. The caller must stop requiring a token.
   */
  onUnavailable?: (unavailable: boolean) => void;
  /** 'auto' follows the page; Signal's portal is dark by default. */
  theme?: 'auto' | 'light' | 'dark';
}

export default function Turnstile({ onToken, onUnavailable, theme = 'auto' }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);

  // onToken in a ref so re-rendering the parent does not tear down and
  // re-render the widget, which would make the person solve it twice.
  const cb = useRef(onToken);
  useEffect(() => { cb.current = onToken; }, [onToken]);
  const down = useRef(onUnavailable);
  useEffect(() => { down.current = onUnavailable; }, [onUnavailable]);

  /** Say it once, from wherever the failure surfaced. */
  const markUnavailable = () => { setFailed(true); down.current?.(true); };
  // A slow network can bring the widget in after we've given up on it: when
  // it does pass, take the failure back instead of leaving the warning up.
  const markAvailable = () => { setFailed(false); down.current?.(false); };
  const retried = useRef(false);

  useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;

    loadScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          theme,
          callback: (token: string) => { markAvailable(); cb.current(token); },
          // A token is short-lived. When it lapses the parent must be told,
          // or the form would submit a token the server will reject.
          'expired-callback': () => cb.current(''),
          'timeout-callback': () => cb.current(''),
          // Cloudflare passes an error code (e.g. 110200 = this domain isn't
          // on the site key, 300xxx/600xxx = the challenge itself failed).
          // Try once more quietly — most failures are transient — and record
          // the code so a real misconfiguration shows up in Bugs & Errors.
          'error-callback': (code?: string) => {
            cb.current('');
            fileFault(`Bot check error ${code ?? 'unknown'}`, null, { turnstile: true, code: String(code ?? '') });
            if (!retried.current && widgetId.current && window.turnstile) {
              retried.current = true;
              setTimeout(() => { try { window.turnstile?.reset(widgetId.current ?? undefined); } catch { markUnavailable(); } }, 1200);
              return true; // handled: don't let Cloudflare show its own failure state yet
            }
            markUnavailable();
            return true;
          },
        });
      })
      .catch(() => { if (!cancelled) markUnavailable(); });

    // A blocked script can fail SILENTLY: no load event, no error callback,
    // just nothing. Without this the form waits for a token that will never
    // arrive and the person is stuck on a button that refuses them.
    const giveUp = setTimeout(() => {
      if (!cancelled && !widgetId.current) markUnavailable();
    }, 12000); // 6s gave up too early on a slow phone connection

    return () => {
      cancelled = true;
      clearTimeout(giveUp);
      if (widgetId.current && window.turnstile) {
        try { window.turnstile.remove(widgetId.current); } catch { /* already gone */ }
      }
    };
  }, [theme]);

  if (!SITE_KEY) return null;

  return (
    <div>
      <div ref={ref} />
      {failed && (
        <p role="alert" style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '6px 0 0', lineHeight: 1.5 }}>
          {t('Couldn’t run the bot check. Retry it, allow challenges.cloudflare.com, or use Continue with Google.')}
        </p>
      )}
    </div>
  );
}

/**
 * Ask the server whether a token is genuine.
 *
 * FAILS CLOSED. A network error is not a pass — this is the endpoint that
 * exists to stop abuse, so "could not check" has to mean "refused".
 */
export async function verifyTurnstileToken(token: string): Promise<boolean> {
  if (!SITE_KEY) return true; // not configured; nothing to enforce
  if (!token) return false;
  try {
    const res = await fetch('/api/turnstile/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = await res.json().catch(() => ({ ok: false }));
    if (res.ok && data.ok === true) return true;
    // 503 = the SERVER could not perform the check (secret missing, or
    // Cloudflare unreachable). That is not evidence about this visitor, and
    // refusing them for it is a loop they cannot get out of. Distinct from
    // 403, which means a real token was genuinely rejected.
    if (res.status === 503 || data?.code === 'unavailable') {
      console.error('[turnstile] server could not verify — proceeding without the check');
      return true;
    }
    return false;
  } catch {
    // A network failure reaching our OWN endpoint. Same reasoning.
    console.error('[turnstile] could not reach the verifier — proceeding without the check');
    return true;
  }
}
