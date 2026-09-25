/**
 * The Airtable token must never reach a browser.
 *
 * This is a test rather than a code review note because the failure is
 * silent and total: one `VITE_AIRTABLE_TOKEN` anywhere and Vite inlines a
 * full-access credential for the CRM into a file every visitor downloads.
 * Nothing would look wrong. The CRM would work perfectly.
 *
 * So the rule is enforced where it cannot be forgotten.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry)) out.push(p);
  }
  return out;
}

/**
 * Test files are excluded, not just this one.
 *
 * A guard has to NAME the thing it forbids — publicEnv.test.ts explains why
 * a VITE_-prefixed Airtable token would be catastrophic, and cannot do that
 * without writing it down. Excluding only THIS file meant the two guards
 * caught each other, which is noise rather than safety.
 */
const clientFiles = walk('src').filter(f => !/\.test\.tsx?$/.test(f));

describe('the Airtable credential stays on the server', () => {
  it('is never READ by client code', () => {
    /**
     * The risk is a client file ACCESSING the variable, not a help message
     * mentioning its name — "Add AIRTABLE_TOKEN in Vercel" is instruction,
     * not a leak, and this test flagged exactly that when it was written to
     * match the bare word.
     *
     * Matching the access patterns instead keeps the guard on the thing that
     * would actually publish a credential, and lets the product tell a
     * manager what to set.
     */
    const ACCESS = /(?:import\.meta\.env|process\.env)\s*(?:\.\s*|\[\s*['"`])\w*AIRTABLE/;
    const offenders = clientFiles.filter(f => ACCESS.test(readFileSync(f, 'utf8')));
    expect(offenders, `these client files read the Airtable token: ${offenders.join(', ')}`)
      .toEqual([]);
  });

  it('has no VITE_-prefixed Airtable variable anywhere', () => {
    // The prefix is the whole mechanism: Vite inlines VITE_* into the bundle
    // and leaves everything else on the server. A prefixed token is not a
    // style mistake, it is a published secret.
    const offenders = clientFiles.filter(f =>
      /VITE_AIRTABLE/.test(readFileSync(f, 'utf8')));
    expect(offenders, `VITE_AIRTABLE_* found in: ${offenders.join(', ')}`).toEqual([]);
  });

  it('never reads process.env from the browser', () => {
    // Vite does not define process.env in the client, so this is dead code at
    // best — and at worst somebody "fixes" it by adding a define, which
    // exposes the whole server environment.
    const offenders = clientFiles.filter(f => /process\.env\./.test(readFileSync(f, 'utf8')));
    expect(offenders, `process.env read in client code: ${offenders.join(', ')}`).toEqual([]);
  });

  it('reaches Airtable only through Signal’s own API', () => {
    // A direct api.airtable.com call from the browser would need a token in
    // the browser. There is no other way to make one.
    const offenders = clientFiles.filter(f =>
      /api\.airtable\.com/.test(readFileSync(f, 'utf8')));
    expect(offenders, `client code calls Airtable directly: ${offenders.join(', ')}`).toEqual([]);
  });
});
