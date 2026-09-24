/**
 * Copy the flags Signal actually offers into public/flags.
 *
 * WHY THESE ARE OURS AND NOT A CDN'S. The first version pointed at flagcdn,
 * which works until it does not, and puts a third party in the path of the
 * sign-up form. These are 97 files, one per country in the picker, served
 * from the same origin as everything else — no extra connection, nothing to
 * be blocked by a network that dislikes unknown hosts, and they still work
 * when the CDN is having a day.
 *
 * WHY NOT EMOJI. countries.ts derives the flag from the ISO code as two
 * regional-indicator code points, and notes that Windows renders them as the
 * two letters. Windows is most of the people filling this form in, so "GB"
 * beside "United Kingdom" was the normal case rather than the fallback.
 *
 * Run after changing COUNTRIES:  node scripts/build-flags.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'flag-icons', 'flags', '4x3');
const out = join(root, 'public', 'flags');

if (!existsSync(src)) {
  console.error('flag-icons is not installed. `npm i -D flag-icons` and run this again.');
  process.exit(1);
}

const countries = readFileSync(join(root, 'src', 'lib', 'countries.ts'), 'utf8');
const codes = [...countries.matchAll(/code: '([A-Z]{2})'/g)].map(m => m[1].toLowerCase());

mkdirSync(out, { recursive: true });

let copied = 0;
const missing = [];
for (const code of codes) {
  const from = join(src, `${code}.svg`);
  if (!existsSync(from)) { missing.push(code); continue; }
  writeFileSync(join(out, `${code}.svg`), readFileSync(from));
  copied++;
}

const total = readdirSync(out).reduce((n, f) => n + statSync(join(out, f)).size, 0);
console.log(`${copied} flags → public/flags (${(total / 1024).toFixed(0)} KB)`);
if (missing.length) console.warn('No flag for:', missing.join(', '));
