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
 */

import { useEffect, useRef, useState } from 'react';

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
    if (existing) { existing.addEventListener('load', () => resolve()); return; }

    const el = document.createElement('script');
    el.id = SCRIPT_ID;
    el.src = SCRIPT_SRC;
    el.async = true;
    el.defer = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('Turnstile script failed to load'));
    document.head.appendChild(el);
  });
  return scriptPromise;
}

interface Props {
  /** Fires with a token when the challenge passes, and with '' when it lapses. */
  onToken: (token: string) => void;
  /** 'auto' follows the page; Signal's portal is dark by default. */
  theme?: 'auto' | 'light' | 'dark';
}

export default function Turnstile({ onToken, theme = 'auto' }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);

  // onToken in a ref so re-rendering the parent does not tear down and
  // re-render the widget, which would make the person solve it twice.
  const cb = useRef(onToken);
  useEffect(() => { cb.current = onToken; }, [onToken]);

  useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;

    loadScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          theme,
          callback: (token: string) => cb.current(token),
          // A token is short-lived. When it lapses the parent must be told,
          // or the form would submit a token the server will reject.
          'expired-callback': () => cb.current(''),
          'timeout-callback': () => cb.current(''),
          'error-callback': () => { cb.current(''); setFailed(true); },
        });
      })
      .catch(() => { if (!cancelled) setFailed(true); });

    return () => {
      cancelled = true;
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
          The verification check could not load. Disable any ad blocker for this
          page, or try again.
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
    return res.ok && data.ok === true;
  } catch {
    return false;
  }
}
