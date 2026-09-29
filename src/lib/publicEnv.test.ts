/**
 * Nothing secret may travel in a VITE_ variable.
 *
 * WHY THIS EXISTS. Production shipped with VITE_SENTRY_DSN set to a value
 * beginning `sntrys_` — a Sentry ORGANISATION AUTH TOKEN, not a DSN. Vite
 * inlines every VITE_-prefixed variable into the bundle, so it was published
 * to every visitor, and Sentry's own rejection message printed it in full to
 * anybody who opened the console.
 *
 * Nothing caught it. The value was syntactically fine, the build succeeded,
 * and the only symptom was error reporting quietly not working.
 *
 * A test cannot see the deployment's environment. What it CAN do is refuse
 * the two things that made the mistake possible: a client file reading a
 * variable whose name implies a secret, and a credential-shaped literal
 * committed to the source.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(p);
  }
  return out;
}

/**
 * Test files are excluded.
 *
 * The guards have to NAME the things they forbid — secrets.test.ts says
 * VITE_AIRTABLE_TOKEN precisely so that reading it is impossible — and a
 * rule that cannot be written down is not enforceable.
 */
const clientFiles = walk('src').filter(f => !/\.test\.tsx?$/.test(f));

/**
 * The VITE_ variables Signal is allowed to publish, and why each is safe.
 *
 *   VITE_SUPABASE_URL       a public address
 *   VITE_SUPABASE_ANON_KEY  public by design; row level security is what
 *                           protects the data, not this key
 *   VITE_SENTRY_DSN         public by design; a DSN can only send events IN
 *   VITE_POSTHOG_KEY        a public project key, same reasoning
 *   VITE_POSTHOG_HOST       an address
 *   VITE_TURNSTILE_SITE_KEY the site key is meant to be in the page; the
 *                           SECRET key is server-side and named differently
 *   VITE_VAPID_PUBLIC_KEY   the PUBLIC half of the push key pair; browsers
 *                           need it to subscribe. The private half is
 *                           VAPID_PRIVATE_KEY, server-only (062)
 */
const ALLOWED = new Set([
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SENTRY_DSN',
  'VITE_POSTHOG_KEY',
  'VITE_POSTHOG_HOST',
  'VITE_TURNSTILE_SITE_KEY',
  'VITE_VAPID_PUBLIC_KEY',
  'VITE_APP_URL',
  'VITE_API_URL',
]);

/** Words that mean "this is a credential", whatever it is attached to. */
const SECRET_WORDS = /_(SECRET|TOKEN|PASSWORD|PRIVATE|SERVICE_ROLE|API_KEY|AUTH)/;

describe('what Signal publishes to the browser', () => {
  it('reads only VITE_ variables that are safe to publish', () => {
    const found = new Set<string>();
    for (const f of clientFiles) {
      for (const m of readFileSync(f, 'utf8').matchAll(/import\.meta\.env\.(VITE_[A-Z0-9_]+)/g)) {
        found.add(m[1]);
      }
    }
    const unknown = [...found].filter(v => !ALLOWED.has(v));
    expect(
      unknown,
      `client code reads VITE_ variables that are not on the allowlist: ${unknown.join(', ')}. `
      + 'If one is genuinely public, add it to ALLOWED with a sentence saying why.',
    ).toEqual([]);
  });

  it('never names a VITE_ variable that sounds like a secret', () => {
    // VITE_ANYTHING_TOKEN is a contradiction: the prefix means "publish
    // this" and the word means "do not".
    const offenders: string[] = [];
    for (const f of clientFiles) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bVITE_[A-Z0-9_]+/g)) {
        if (SECRET_WORDS.test(m[0])) offenders.push(`${f}: ${m[0]}`);
      }
    }
    expect(offenders, `secret-sounding VITE_ variables: ${offenders.join(', ')}`).toEqual([]);
  });

  it('has no credential-shaped literal committed in client code', () => {
    // The shapes of the credentials this project actually touches. A value
    // matching one of these in source is either a real leak or a sample that
    // will be mistaken for one.
    const SHAPES: [string, RegExp][] = [
      ['Sentry org auth token', /\bsntrys_[A-Za-z0-9+/=]{20,}/],
      ['Airtable personal access token', /\bpat[A-Za-z0-9]{14,}\.[A-Za-z0-9]{40,}/],
      ['Supabase service role key', /\bservice_role\b[^\n]{0,40}eyJ[A-Za-z0-9_-]{20,}/],
      ['Anthropic API key', /\bsk-ant-[A-Za-z0-9-]{20,}/],
      ['OpenAI-style API key', /\bsk-[A-Za-z0-9]{32,}/],
      ['Resend API key', /\bre_[A-Za-z0-9]{20,}/],
    ];
    const offenders: string[] = [];
    for (const f of clientFiles) {
      const text = readFileSync(f, 'utf8');
      for (const [name, re] of SHAPES) {
        // Report the file and the KIND, never the value.
        if (re.test(text)) offenders.push(`${f}: ${name}`);
      }
    }
    expect(offenders, `credential-shaped literals in client code: ${offenders.join(', ')}`)
      .toEqual([]);
  });
});
