/**
 * Signal — who to contact, in one place.
 *
 * These addresses were typed out by hand in eleven files, and one of them was
 * hello@withsignal.agency, which does not exist — so the sentence offering
 * help sent people nowhere, and it was only ever shown to people whose
 * something had just failed.
 *
 * Adding somebody to the team should be one edit, not a search.
 */

import { tk } from './i18n';

export interface SignalContact {
  name: string;
  email: string;
  /** What they are the right person for, in a few words. */
  role: string;
}

export const SHAYNE: SignalContact = {
  name: 'Shayne',
  email: 'shayne@withsignal.agency',
  role: tk('Founder'),
};

export const JAMIE: SignalContact = {
  name: 'Jamie',
  email: 'jamie@withsignal.agency',
  role: tk('Partnerships'),
};

/** Everyone a creator or a brand may reasonably write to. */
export const SIGNAL_CONTACTS: SignalContact[] = [SHAYNE, JAMIE];

/** The address used as a from/reply-to and printed on documents. */
export const SIGNAL_EMAIL = SHAYNE.email;

/**
 * A mailto link with the whole report already written.
 *
 * Long bodies are what `mailto` is worst at — some clients truncate around
 * 2000 characters — so the stack is trimmed rather than silently cut in the
 * middle of the line that matters. The full report is in the dashboard
 * either way; this is the copy a person can send from their own inbox.
 */
export function supportMailto(contact: SignalContact, report: {
  message?: string | null;
  stack?: string | null;
  url?: string | null;
  reference?: string | null;
  who?: string | null;
}): string {
  const subject = `Signal — something went wrong${report.reference ? ` (${report.reference.slice(0, 8)})` : ''}`;
  const body = [
    `Hi ${contact.name},`,
    '',
    'Signal stopped working while I was using it. Here is what it reported.',
    '',
    report.who ? `Account: ${report.who}` : null,
    report.url ? `Page: ${report.url}` : null,
    report.reference ? `Reference: ${report.reference}` : null,
    '',
    'What it said:',
    (report.message ?? 'No message').slice(0, 400),
    '',
    report.stack ? 'Details:' : null,
    report.stack ? report.stack.slice(0, 1200) : null,
    '',
    'What I was doing when it happened:',
    '',
  ].filter(v => v !== null).join('\n');

  return `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
