#!/usr/bin/env node
/**
 * Refuse to ship a build that contains a credential.
 *
 * WHY THIS EXISTS. Production served /assets/index-*.js containing a
 * 159-character `sntrys_…` value — a Sentry ORGANISATION AUTH TOKEN, set by
 * mistake as VITE_SENTRY_DSN. Vite inlines every VITE_ variable into the
 * bundle every visitor downloads. The app already refused to USE a non-DSN
 * value at runtime, but by then it was published: a runtime check cannot
 * unpublish a string the build already wrote into a public file.
 *
 * So this runs on the COMPILED OUTPUT, after `vite build`, and fails the
 * build. On Vercel a failed build is not deployed — which is the only point
 * at which the secret can still be stopped.
 *
 * Source-level tests (src/lib/publicEnv.test.ts) cannot catch this: the
 * source only ever says `import.meta.env.VITE_SENTRY_DSN`. The secret lives
 * in the environment and appears only in the output.
 *
 * WHAT IS DELIBERATELY ALLOWED. The Supabase anon key is a JWT and is
 * public by design — row level security protects the data, not the key. So
 * JWTs are decoded and only a `service_role` one fails the build. A Sentry
 * DSN is public by design; a Sentry auth token is not.
 *
 * NEVER PRINTS A VALUE. Reports the file, the kind and the length — enough
 * to act on, and nothing that belongs in a CI log.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST = process.argv[2] || 'dist';

/** Credential shapes this project actually touches. Each is a leak if found. */
const SHAPES = [
  { kind: 'Sentry org/user auth token (sntrys_)',     re: /\bsntrys_[A-Za-z0-9+/=_-]{20,}/g },
  { kind: 'Sentry user auth token (sntryu_)',         re: /\bsntryu_[A-Za-z0-9]{20,}/g },
  { kind: 'Airtable personal access token',           re: /\bpat[A-Za-z0-9]{14}\.[A-Za-z0-9]{40,}/g },
  { kind: 'Anthropic API key',                        re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { kind: 'OpenRouter API key',                       re: /\bsk-or-v1-[A-Za-z0-9]{20,}/g },
  { kind: 'OpenAI-style secret key',                  re: /\bsk-(?:proj-)?[A-Za-z0-9]{32,}/g },
  { kind: 'Resend API key',                           re: /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/g },
  { kind: 'Google API key',                           re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: 'Turnstile/Cloudflare secret',              re: /\b0x4AAAAAAA[A-Za-z0-9_-]{20,}(?=["'])/g },
  { kind: 'private key block',                        re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g },
];

/** A Supabase JWT is fine unless it is the service role. */
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;

function jwtRole(token) {
  try {
    const payload = token.split('.')[1];
    const json = Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json).role ?? null;
  } catch {
    return null;
  }
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|mjs|cjs|html|css|json|map|txt|webmanifest)$/.test(entry)) out.push(p);
  }
  return out;
}

let files;
try {
  files = walk(DIST);
} catch {
  console.error(`[check-bundle-secrets] no build output at ${DIST}/ — run vite build first.`);
  process.exit(2);
}

const findings = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const { kind, re } of SHAPES) {
    for (const m of text.matchAll(re)) findings.push({ file, kind, length: m[0].length });
  }
  for (const m of text.matchAll(JWT)) {
    if (jwtRole(m[0]) === 'service_role') {
      findings.push({ file, kind: 'Supabase SERVICE ROLE key (bypasses all RLS)', length: m[0].length });
    }
  }
}

if (findings.length > 0) {
  console.error('\n[check-bundle-secrets] BUILD REFUSED — credentials found in the public bundle:\n');
  for (const f of findings) console.error(`  ${f.file}  ${f.kind}  (${f.length} chars)`);
  console.error(
    '\nThese would be downloaded by every visitor. Most likely an environment variable holding a\n'
    + 'secret has a VITE_ prefix. Remove the VITE_ prefix (so it stays server-side) or correct the\n'
    + 'value, then rebuild. Any value already deployed must be treated as compromised and revoked —\n'
    + 'removing it from the next build does not remove it from previous deployments or caches.\n',
  );
  process.exit(1);
}

console.log(`[check-bundle-secrets] ${files.length} files scanned in ${DIST}/ — no credentials found.`);
