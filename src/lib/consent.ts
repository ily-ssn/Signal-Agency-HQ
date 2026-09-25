/**
 * Signal — the visitor's analytics choice.
 *
 * Analytics (PostHog) is non-essential storage, so under PECR / UK GDPR it
 * may only start AFTER a visitor agrees, declining must be as easy as
 * agreeing, and the choice must be changeable at any time. This module is
 * the single record of that choice; observability.ts reads it before
 * starting anything.
 *
 * The record itself lives in localStorage under `signal_consent`. Storing a
 * visitor's refusal is strictly necessary — without it we would ask again
 * on every page — so it needs no consent of its own.
 *
 * VERSIONED. If what analytics collects changes, bump CONSENT_VERSION and
 * everyone is asked again: agreement to the old description is not
 * agreement to the new one.
 */

export const CONSENT_KEY = 'signal_consent';
export const CONSENT_VERSION = 1;

export interface ConsentRecord {
  analytics: boolean;
  v: number;
  /** ISO timestamp — when the choice was made, for our own records. */
  at: string;
}

/** The stored choice, or null if the visitor has not chosen (or chose under an older version). */
export function readConsent(): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const rec = JSON.parse(raw) as Partial<ConsentRecord>;
    if (rec.v !== CONSENT_VERSION || typeof rec.analytics !== 'boolean') return null;
    return rec as ConsentRecord;
  } catch {
    return null;
  }
}

export function analyticsConsented(): boolean {
  return readConsent()?.analytics === true;
}

type Listener = (rec: ConsentRecord) => void;
const listeners = new Set<Listener>();

/** Record the choice and tell whoever is listening (observability starts or stops PostHog). */
export function saveConsent(analytics: boolean): ConsentRecord {
  const rec: ConsentRecord = { analytics, v: CONSENT_VERSION, at: new Date().toISOString() };
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify(rec)); } catch { /* storage blocked: applies for this visit only */ }
  for (const l of listeners) l(rec);
  return rec;
}

export function onConsentChange(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/**
 * Reopen the banner — the "Cookie settings" links call this. An event
 * rather than an import of the component, so a footer link on the public
 * site does not have to know where the banner is mounted.
 */
export const OPEN_CONSENT_EVENT = 'signal:open-consent';

export function openConsentSettings(): void {
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}
