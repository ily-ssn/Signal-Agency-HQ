/**
 * What happened with five people on a busy database, replayed:
 *   · profile reads time out (504) for a while, then recover
 *   · the session is dropped by the server
 *   · people switch tabs a lot
 * Signal must keep people signed in, say "Reconnecting" (never the login
 * page, never "account doesn't exist"), and not hammer the database.
 * Supabase is stubbed. Run against the dev server on :5199.
 */
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5199';
const A = '00000000-0000-4000-a000-00000000000a';
const me = { id: A, full_name: 'Ada Creator', username: 'ada', email: 'ada@example.invalid', role: 'creator', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z', instagram_handle: 'ada.makes', niche: 'Beauty' };
const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

async function open({ failProfiles = 0, userError = null } = {}) {
  const st = { profileCalls: 0, failProfiles };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript(u => {
    const far = Math.floor(Date.now() / 1000) + 86400;
    localStorage.setItem('signal-auth-token', JSON.stringify({ access_token: 't', refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: far, user: { id: u, email: 'x@example.invalid', aud: 'authenticated' } }));
    localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' }));
  }, A);
  const page = await ctx.newPage();
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/auth/v1/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/user') && userError) return r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 403, error_code: 'session_not_found', msg: userError }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: A, email: 'x@example.invalid', aud: 'authenticated' }) });
  });
  await page.route('**/rest/v1/**', r => {
    const url = new URL(r.request().url()); const table = url.pathname.split('/').pop();
    const single = r.request().headers()['accept']?.includes('vnd.pgrst.object');
    if (table === 'profiles' && single) {
      st.profileCalls++;
      if (st.profileCalls <= st.failProfiles) return r.fulfill({ status: 504, contentType: 'application/json', body: JSON.stringify({ message: 'upstream request timeout' }) });
      if (userError) return r.fulfill({ status: 406, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', message: 'no rows' }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(me) });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/0' }, body: single ? 'null' : '[]' });
  });
  return { ctx, page, st };
}

{ // Profile reads time out for a while (6 × 504), then recover.
  const { ctx, page, st } = await open({ failProfiles: 6 });
  await page.goto(`${BASE}/dashboard`); await page.waitForTimeout(9000);
  const body = await page.textContent('body');
  check('a busy database shows "Reconnecting", not the login page', /Reconnecting/.test(body) && !/Sign in to Signal|Welcome back/i.test(body), body.slice(0, 120));
  check('…and never says the account is gone', !/no longer exists/i.test(body));
  await page.waitForTimeout(14000);
  check('when it recovers, they are in — without signing in again', (await page.getByText(/Good (morning|afternoon|evening)/).count()) >= 1, `profile calls: ${st.profileCalls}`);
  await ctx.close();
}
{ // Signed in; lots of tab switching.
  const { ctx, page, st } = await open();
  await page.goto(`${BASE}/dashboard`); await page.waitForTimeout(3000);
  const before = st.profileCalls;
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(400);
  }
  check('switching tabs does not reload the profile', st.profileCalls === before, `${before} → ${st.profileCalls}`);
  check('…and they stay signed in', (await page.getByText(/Good (morning|afternoon|evening)/).count()) >= 1);
  await ctx.close();
}
{ // The server dropped the session.
  const { ctx, page } = await open({ userError: 'Session from session_id claim in JWT does not exist' });
  await page.goto(`${BASE}/dashboard`); await page.waitForTimeout(5000);
  const body = await page.textContent('body');
  check('a dropped session says “sign in again”, not “account doesn’t exist”', /Your session ended/.test(body) && !/no longer exists/.test(body), body.slice(0, 160));
  await ctx.close();
}

await b.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
