/**
 * People: creators see WHO answered in Support (photo, name, "Signal · title"),
 * staff can delete old applications from the list, and remove someone from
 * the roster — deleted if on no campaign, marked inactive if on one.
 *
 * Supabase and the API are stubbed and record the writes. Nothing leaves the machine.
 * Run: node tests/browser/people.mjs — against the dev server on :5199.
 */
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5199';
const SHOTS = process.env.SHOTS;
const C = '00000000-0000-4000-a000-00000000000a';
const STAFF = '00000000-0000-4000-a000-00000000005f';
const EI = '00000000-0000-4000-a000-0000000000e1';
const OLD = '00000000-0000-4000-a000-0000000000f1';
const REJ = '00000000-0000-4000-a000-0000000000c2';
const BUSY = '00000000-0000-4000-a000-0000000000c3';
const days = n => new Date(Date.now() - n * 86400000).toISOString();
const PX = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#c96"/></svg>');

const calls = { api: [], rpc: [], patch: [] };
const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

async function session(uid, me, viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(u => {
    try { localStorage.length; } catch { return; }
    const far = Math.floor(Date.now() / 1000) + 86400;
    localStorage.setItem('signal-auth-token', JSON.stringify({ access_token: 't', refresh_token: 'r', token_type: 'bearer',
      expires_in: 86400, expires_at: far, user: { id: u, email: 'x@example.invalid', aud: 'authenticated' } }));
    localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' }));
    for (const k of ['welcome', 'onboarding_done', 'tour_done']) localStorage.setItem(`signal_${k}_${u}`, '1');
  }, uid);
  const page = await ctx.newPage();
  page.on('pageerror', e => check('no crash', false, String(e).slice(0, 160)));
  await page.route('**/api/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/creators/remove') {
      const body = r.request().postDataJSON(); calls.api.push(body.userId);
      if (body.userId === BUSY) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'They are on 2 campaigns.' }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/rest/v1/**', r => {
    const req = r.request(); const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: JSON.stringify(body) });
    const rpcM = url.pathname.match(/\/rpc\/(\w+)$/);
    if (rpcM) {
      calls.rpc.push([rpcM[1], req.postDataJSON()]);
      if (rpcM[1] === 'support_staff_cards') return json([
        { id: STAFF, name: 'Shayne Lewis', avatar_url: PX, title: 'Manager' },
        { id: EI, name: 'Eirine Papadopoulou', avatar_url: null, title: 'Manager' }]);
      if (rpcM[1] === 'staff_delete_orphan_application') return json(true);
      return json(null);
    }
    const table = url.pathname.split('/').pop();
    if (req.method() === 'PATCH') { calls.patch.push([table, req.postDataJSON(), url.search]); return r.fulfill({ status: 204, body: '' }); }
    if (req.method() === 'POST') return json([], 201);
    if (table === 'profiles') {
      if (single) return json(me);
      if (url.searchParams.get('select')?.includes('signal_stage')) return json([
        { id: REJ, full_name: 'Rita Declined', username: 'rita', email: 'rita@example.invalid', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z', joined_at: days(40) },
        { id: BUSY, full_name: 'Bea Busy', username: 'bea', email: 'bea@example.invalid', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z', joined_at: days(90) }]);
      return json([]);
    }
    if (table === 'staff_campaign_creators') return json([{ creator_id: BUSY, state: 'live' }, { creator_id: BUSY, state: 'paid' }]);
    if (table === 'staff_applications') return json([
      { id: OLD, user_id: null, email: 'old@example.invalid', full_name: 'Olive Oldrow', status: 'rejected', created_at: days(300), oauth_provider: 'email' },
      { id: 'app-rej', user_id: REJ, email: 'rita@example.invalid', full_name: 'Rita Declined', status: 'rejected', created_at: days(40), oauth_provider: 'email' }]);
    if (table === 'comms_messages') return json([
      { id: 'm1', body: 'Hi, when is my payout?', created_at: days(1), is_read: true, sender_id: C },
      { id: 'm2', body: 'Hey! It goes out Friday.', created_at: days(1), is_read: true, sender_id: STAFF },
      { id: 'm3', body: 'I will send the remittance too.', created_at: days(1), is_read: true, sender_id: STAFF },
      { id: 'm4', body: 'Thanks!', created_at: days(0.5), is_read: true, sender_id: C },
      { id: 'm5', body: 'Covering for Shayne today — all set.', created_at: days(0.2), is_read: false, sender_id: EI }]);
    return json(single ? null : []);
  });
  return { ctx, page };
}

// ── The creator sees who answered ──
{
  const me = { id: C, full_name: 'Ada Creator', username: 'ada', email: 'ada@example.invalid', role: 'creator', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z', instagram_handle: 'ada.makes', niche: 'Beauty', niches: ['Beauty'] };
  const { ctx, page } = await session(C, me);
  await page.goto(`${BASE}/dashboard/support`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  check('support asks for who wrote in this thread only', calls.rpc.some(([n, a]) => n === 'support_staff_cards' && a.p_thread === C));
  check('Shayne’s reply shows his name', (await page.getByText('Shayne Lewis', { exact: true }).count()) === 1, 'name once per run of replies');
  check('…with the Signal title', (await page.getByText('Signal · Manager').count()) === 2);
  check('…and his photo', (await page.locator(`img[src^="data:image/svg"]`).count()) === 1);
  check('Eirine’s reply shows her name and initials', (await page.getByText('Eirine Papadopoulou').count()) === 1 && (await page.getByText('EP', { exact: true }).count()) === 1);
  check('no anonymous "Signal Support" label left', (await page.getByText('Signal Support').count()) === 0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/support-desktop.png` });
  await ctx.close();
  const p2 = await session(C, me, { width: 390, height: 844 });
  await p2.page.goto(`${BASE}/dashboard/support`, { waitUntil: 'networkidle' });
  await p2.page.waitForTimeout(1000);
  check('phone: no sideways scroll in support', await p2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (SHOTS) await p2.page.screenshot({ path: `${SHOTS}/support-phone.png` });
  await p2.ctx.close();
}

const staffMe = { id: STAFF, full_name: 'Shayne Lewis', email: 'staff@example.invalid', role: 'owner', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z', avatar_url: PX };

// ── Deleting old applications ──
{
  const { ctx, page } = await session(STAFF, staffMe);
  await page.goto(`${BASE}/dashboard/applications`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Filter: All' }).or(page.getByRole('button', { name: /^All/ })).first().click().catch(() => {});
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Delete Olive Oldrow' }).click();
  const del = page.getByRole('button', { name: 'Delete Olive Oldrow' }).last();
  check('an application with no account says so', (await page.getByText('There is no account behind it').count()) === 1);
  check('delete is locked until the name is typed', await page.getByRole('button', { name: /^Delete Olive Oldrow$/ }).last().isDisabled());
  await page.getByLabel(/to confirm/).fill('olive oldrow');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/applications-delete.png` });
  await page.getByRole('group', { name: 'Remove Olive Oldrow' }).getByRole('button', { name: /^Delete Olive Oldrow$/ }).click();
  await page.waitForTimeout(600);
  check('the orphan row is deleted by id, not by account', calls.rpc.some(([n, a]) => n === 'staff_delete_orphan_application' && a.p_id === OLD) && calls.api.length === 0);
  void del;

  await page.getByRole('button', { name: 'Delete Rita Declined' }).click();
  check('an application with an account explains the account goes too', (await page.getByText(/sign-in, profile and application/).count()) === 1);
  await page.getByLabel(/to confirm/).fill('Rita Declined');
  await page.getByRole('group', { name: 'Remove Rita Declined' }).getByRole('button', { name: /^Delete Rita Declined$/ }).click();
  await page.waitForTimeout(600);
  check('…and uses the guarded account delete', calls.api.includes(REJ));
  await ctx.close();
}

// ── Removing from the roster ──
{
  const { ctx, page } = await session(STAFF, staffMe);
  await page.goto(`${BASE}/dashboard/roster`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.getByText('Bea Busy').first().click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Remove from roster' }).click();
  check('on a campaign: not deletable, explained', (await page.getByText(/is on 2 campaigns/).count()) === 1 && (await page.getByLabel(/to confirm/).count()) === 0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/roster-inactive.png` });
  await page.getByRole('button', { name: 'Mark inactive' }).click();
  await page.waitForTimeout(600);
  check('…marked inactive instead, keeping their history', calls.patch.some(([t, b, q]) => t === 'profiles' && b.signal_stage === 'inactive' && q.includes(BUSY)));

  await page.getByText('Rita Declined').first().click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Remove from roster' }).click();
  await page.getByLabel(/to confirm/).fill('Rita Declined');
  const before = calls.api.length;
  await page.getByRole('group', { name: 'Remove Rita Declined' }).getByRole('button', { name: /^Delete Rita Declined$/ }).click();
  await page.waitForTimeout(600);
  check('on no campaign: the account is deleted', calls.api.length === before + 1 && calls.api.at(-1) === REJ);
  await ctx.close();
}

await browser.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
