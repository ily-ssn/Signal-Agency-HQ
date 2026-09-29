/**
 * The sign-in CAPTCHA, driven in a real browser.
 *
 * Run: node tests/browser/captcha.mjs  — against a dev server started with:
 *   VITE_SUPABASE_URL=https://stubproj.supabase.co VITE_SUPABASE_ANON_KEY=stub-anon-key \
 *   VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA npx vite --port 5199
 *
 * Cloudflare's script and Supabase Auth are both stubbed: the fake widget
 * hands out numbered tokens on demand, and the fake auth server records
 * what it was sent and can refuse over the CAPTCHA the way Supabase does.
 * Nothing leaves the machine.
 */
import { chromium } from 'playwright-core';

const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

/** One page with a given Cloudflare behaviour: 'ok' | 'blocked' | 'error'. */
async function open(cf, { refuse = false } = {}) {
  const page = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  page.on('pageerror', e => check(`no crash (${cf})`, false, String(e).slice(0, 120)));
  const sent = { verifyCalls: 0, auth: [] };

  // Order matters: Playwright uses the LAST matching route registered.
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/api/turnstile/verify', r => { sent.verifyCalls++; r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/auth/v1/**', r => {
    const req = r.request();
    if (req.method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    const body = JSON.parse(req.postData() || '{}');
    const token = body.gotrue_meta_security?.captcha_token ?? null;
    sent.auth.push({ path: new URL(req.url()).pathname, token });
    if (refuse || !token) {
      return r.fulfill({ status: 400, contentType: 'application/json',
        body: JSON.stringify({ code: 'captcha_failed', error_code: 'captcha_failed', msg: 'captcha protection: request disallowed (no captcha response)' }) });
    }
    return r.fulfill({ status: 400, contentType: 'application/json',
      body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' }) });
  });

  await page.route('https://challenges.cloudflare.com/**', r => {
    if (cf === 'blocked') return r.abort();
    r.fulfill({ status: 200, contentType: 'application/javascript', body: `
      let n = 0;
      window.turnstile = {
        render(el, o) {
          window.__lastOpts = o;
          ${cf === 'error' ? 'setTimeout(() => o["error-callback"](), 50);' : 'setTimeout(() => o.callback("tok-" + (++n)), 50);'}
          window.__expire = () => o['expired-callback']();
          return 'w' + n;
        },
        remove() {},
        // Cloudflare re-runs the challenge on reset; the 'error' fixture fails again.
        reset() { ${cf === 'error' ? 'setTimeout(() => window.__lastOpts["error-callback"]("300030"), 50);' : ''} },
      };` });
  });

  await page.goto('http://localhost:5199/login', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  // Sign in, not apply.
  await page.fill('input[type="email"]', 'fixture@example.invalid');
  await page.fill('input[type="password"]', 'not-a-real-password');
  return { page, sent };
}
const submit = page => page.locator('button[type="submit"]').first().click();
const errorText = page => page.locator('.portal-error').first().innerText().catch(() => '');

// ── 1. Success path: the token reaches Supabase, and our server is not asked ──
{
  const { page, sent } = await open('ok');
  await page.waitForTimeout(300);
  await submit(page); await page.waitForTimeout(600);
  const first = sent.auth[0];
  check('token is sent to Supabase Auth', first?.token === 'tok-1', JSON.stringify(first));
  check('page no longer spends the token on /api/turnstile/verify', sent.verifyCalls === 0, `calls=${sent.verifyCalls}`);
  check('a normal auth error is shown as usual', /password|credentials|email/i.test(await errorText(page)), await errorText(page));
  // ── 2. Single use: the second attempt carries a NEW token ──
  await page.waitForTimeout(300);
  await submit(page); await page.waitForTimeout(600);
  check('the widget is reset: second attempt uses a fresh token', sent.auth[1]?.token === 'tok-2', JSON.stringify(sent.auth[1]));
  // ── 3. Expiry: no token → no request, a clear wait message ──
  await page.evaluate(() => window.__expire());
  await page.waitForTimeout(100);
  const before = sent.auth.length;
  await submit(page); await page.waitForTimeout(400);
  check('an expired token blocks submission until a new one arrives', sent.auth.length === before, `sent=${sent.auth.length - before}`);
  check('and says why', /still running/i.test(await errorText(page)), await errorText(page));
  await page.close();
}

// ── 4. Supabase refuses over the CAPTCHA: honest message, a way forward ──
{
  const { page, sent } = await open('ok', { refuse: true });
  await page.waitForTimeout(300);
  await submit(page); await page.waitForTimeout(600);
  const msg = await errorText(page);
  check('a CAPTCHA refusal is explained, with Google as the way forward', /bot check/i.test(msg) && /Google/.test(msg), msg);
  check('refusal request did carry a token', sent.auth[0]?.token === 'tok-1');
  await page.close();
}

// ── 5. Outage: script blocked — no silent bypass, no dead end ──
for (const cf of ['blocked', 'error']) {
  const { page, sent } = await open(cf);
  // blocked: the widget is given 12s; error: one quiet retry (1.2s) first.
  await page.waitForTimeout(cf === 'blocked' ? 12800 : 2000);
  const retry = page.getByRole('button', { name: /retry bot check/i });
  check(`${cf}: a Retry bot check control is offered`, await retry.count() === 1);
  check(`${cf}: Google sign-in is still available`, await page.getByRole('button', { name: /google/i }).count() >= 1);
  // Submit first re-runs the check and waits up to 9s for it to pass.
  await submit(page); await page.waitForTimeout(10500);
  check(`${cf}: the attempt goes to the auth server with NO token (it decides, not the page)`,
        sent.auth.length === 1 && sent.auth[0].token === null, JSON.stringify(sent.auth));
  check(`${cf}: the page does not claim a check happened`, sent.verifyCalls === 0);
  check(`${cf}: Supabase's refusal is explained, not a raw error`, /bot check/i.test(await errorText(page)), await errorText(page));
  await page.close();
}

// ── 6. A blip, then Retry: the retry must really retry ──
// (It used to reuse the failed script load for ever, so Retry could never work.)
{
  const page = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  let blocked = true;
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('https://challenges.cloudflare.com/**', r => blocked ? r.abort() : r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.turnstile = { render(el, o) { setTimeout(() => o.callback('tok-late'), 50); return 'w1'; }, remove() {}, reset() {} };` }));
  await page.goto('http://localhost:5199/login', { waitUntil: 'networkidle' });
  const retry = page.getByRole('button', { name: /retry bot check/i });
  await retry.waitFor({ timeout: 15000 }).catch(() => {});
  check('blip: the failure is shown', await retry.count() === 1);
  blocked = false;
  await retry.click().catch(() => {});
  await page.waitForTimeout(800);
  check('blip: after Retry the check runs and the warning goes away',
        (await page.getByText(/Couldn.t run the bot check/i).count()) === 0);
  await page.close();
}

// ── 7. Blocked at first, fine by the time they press the button ──
// Submit re-runs the check itself, so the request carries a real token
// instead of being sent without one and refused.
{
  const page = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  let blocked = true; const tokens = [];
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/auth/v1/**', r => {
    const req = r.request();
    if (req.method() === 'POST') tokens.push(JSON.parse(req.postData() || '{}').gotrue_meta_security?.captcha_token ?? null);
    r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid_grant', msg: 'Invalid login credentials' }) });
  });
  await page.route('https://challenges.cloudflare.com/**', r => blocked ? r.abort() : r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.turnstile = { render(el, o) { setTimeout(() => o.callback('tok-rerun'), 50); return 'w1'; }, remove() {}, reset() {} };` }));
  await page.goto('http://localhost:5199/login', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /retry bot check/i }).waitFor({ timeout: 15000 }).catch(() => {});
  await page.fill('input[type="email"]', 'fixture@example.invalid');
  await page.fill('input[type="password"]', 'not-a-real-password');
  blocked = false;
  await submit(page); await page.waitForTimeout(2500);
  check('rerun on submit: the request carries the fresh token', tokens[0] === 'tok-rerun', JSON.stringify(tokens));
  await page.close();
}

await b.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
