/**
 * The warm welcome, the to-do list and the calendar.
 *
 *   · A new creator is welcomed by the manager who approved them, gets their
 *     kit link, is asked ONLY what their kit is missing, and it is recorded
 *     on the account (mark_welcomed) so no other device shows it again.
 *   · A welcomed account never sees it.
 *   · Today lists dated work and your own to-dos (saved to the account).
 *   · The calendar shows a creator's month; staff pick a creator and see
 *     booked days shaded.
 *   · Approving sends a welcome from the approver into Support.
 *
 * Supabase is stubbed and records the writes. Nothing leaves the machine.
 * Run: node tests/browser/welcome.mjs — against the dev server on :5199.
 */
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5199';
const SHOTS = process.env.SHOTS;
const C = '00000000-0000-4000-a000-00000000000a';
const STAFF = '00000000-0000-4000-a000-00000000005f';
const APP = '00000000-0000-4000-a000-0000000000a1';
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return key(d); };
const PX = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#c96"/></svg>');

const calls = { rpc: [], writes: [] };
let todos = [];
const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

const EVENTS = [
  { kind: 'campaign', starts_on: day(-1), ends_on: day(4), creator_id: C, creator_name: 'Ada Creator', title: 'Glow Co — Spring Serum', detail: 'On campaign', booked: true, page: 'deals', ref_id: 'cc1' },
  { kind: 'content_due', starts_on: day(0), ends_on: day(0), creator_id: C, creator_name: 'Ada Creator', title: 'Glow Co — Spring Serum', detail: 'Content due', booked: true, page: 'deals', ref_id: 'cc1' },
  { kind: 'goes_live', starts_on: day(1), ends_on: day(1), creator_id: C, creator_name: 'Ada Creator', title: 'Glow Co — Spring Serum', detail: 'Goes live', booked: true, page: 'deals', ref_id: 'cc1' },
  { kind: 'slot_planned', starts_on: day(9), ends_on: day(9), creator_id: C, creator_name: 'Ada Creator', title: 'Gym diary', detail: 'Open slot', booked: false, page: 'slots', ref_id: 's1' },
];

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
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/storage/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: 'avatars/x.png' }) }));
  await page.route('**/rest/v1/**', r => {
    const req = r.request(); const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: JSON.stringify(body) });
    const rpcM = url.pathname.match(/\/rpc\/(\w+)$/);
    if (rpcM) {
      const args = req.postDataJSON() ?? {};
      calls.rpc.push([rpcM[1], args]);
      if (rpcM[1] === 'my_welcome') return json([{ approver_name: 'Shayne Lewis', approver_avatar: PX, approver_title: 'Manager', approved_at: new Date().toISOString() }]);
      if (rpcM[1] === 'signal_calendar') return json(args.p_creator && args.p_creator !== C ? [] : EVENTS);
      if (rpcM[1] === 'approve_application') return json(null);
      return json(null);
    }
    const table = url.pathname.split('/').pop();
    if (table === 'todos') {
      if (req.method() === 'POST') { const b = req.postDataJSON(); const row = { id: `t${todos.length + 1}`, done_at: null, created_at: new Date().toISOString(), ...b }; todos.push(row); return json(single ? row : [row], 201); }
      if (req.method() === 'PATCH') { const id = (url.searchParams.get('id') ?? '').replace('eq.', ''); const b = req.postDataJSON(); todos = todos.map(t => t.id === id ? { ...t, ...b } : t); calls.writes.push(['todos', b]); return r.fulfill({ status: 204, body: '' }); }
      return json(todos);
    }
    if (req.method() === 'PATCH') { calls.writes.push([table, req.postDataJSON()]); return r.fulfill({ status: 204, body: '' }); }
    if (req.method() === 'POST') { calls.writes.push([table, req.postDataJSON()]); return json([], 201); }
    if (table === 'profiles') {
      if (single) return json(me);
      if (url.searchParams.get('select')?.includes('signal_stage')) return json([{ id: C, full_name: 'Ada Creator', username: 'ada', email: 'ada@example.invalid', approval_status: 'approved' }]);
      return json([]);
    }
    if (table === 'staff_applications') return json([{ id: APP, user_id: C, email: 'ada@example.invalid', full_name: 'Ada Creator', display_name: 'Ada', status: 'pending', created_at: new Date().toISOString(), submitted_at: new Date().toISOString(), oauth_provider: 'email' }]);
    return json(single ? null : []);
  });
  return { ctx, page };
}

const newCreator = { id: C, full_name: 'Ada Creator', username: 'ada', email: 'ada@example.invalid', role: 'creator', approval_status: 'approved',
  instagram_handle: 'ada.makes', niche: 'Beauty', niches: ['Beauty'], location: null, bio: null, avatar_url: null, welcomed_at: null };

// ── A new creator is welcomed ──
{
  const { ctx, page } = await session(C, newCreator);
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  check('welcomed by the manager who approved them', (await page.getByText('Shayne Lewis', { exact: true }).count()) === 1 && (await page.getByText('Signal · Manager').count()) === 1);
  check('…with their face', (await page.locator('img[src^="data:image/svg"]').count()) >= 1);
  check('the kit link is there to copy', (await page.getByText(/\/kit\/ada$/).count()) === 1);
  check('only the missing kit questions are asked (photo, bio, where)', (await page.getByText('3 quick questions to finish your kit').count()) === 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-hello.png` });
  await page.getByRole('button', { name: /Complete my kit/ }).click();
  await page.waitForTimeout(400);
  check('question 1: a photo', (await page.getByRole('heading', { name: 'Add a photo' }).count()) === 1);
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await page.waitForTimeout(400);
  await page.getByLabel('Your bio').fill('Honest skincare for sensitive skin, filmed at home.');
  await page.getByRole('button', { name: /^Save/ }).click();
  await page.waitForTimeout(500);
  check('the bio is saved in their own words', calls.writes.some(([t, b]) => t === 'profiles' && b.bio === 'Honest skincare for sensitive skin, filmed at home.'));
  check('question 3: category and where', (await page.getByRole('heading', { name: /category, and where/ }).count()) === 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-where.png` });
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Take me in/ }).click();
  await page.waitForTimeout(900);
  check('seen is recorded on the account', calls.rpc.some(([n]) => n === 'mark_welcomed'));
  check('…and they land on Home', (await page.getByRole('dialog', { name: 'Welcome to Signal' }).count()) === 0);
  await ctx.close();
}

const welcomed = { ...newCreator, welcomed_at: '2026-01-01T00:00:00Z', bio: 'x', location: 'United Kingdom', avatar_url: PX };

// ── A welcomed creator: no welcome; Today and the calendar ──
{
  const { ctx, page } = await session(C, welcomed);
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1400);
  check('a welcomed account never sees it again', (await page.getByRole('dialog', { name: 'Welcome to Signal' }).count()) === 0);
  const today = page.getByRole('region', { name: 'Today' });
  check('Today lists content due today', (await today.getByText('Content due today: Glow Co — Spring Serum').count()) === 1);
  check('…and tomorrow’s go-live', (await today.getByText('Goes live tomorrow: Glow Co — Spring Serum').count()) === 1);
  await page.getByLabel('Add a to-do').fill('Buy ring light bulbs');
  await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
  await page.waitForTimeout(500);
  check('your own to-do is saved to the account', todos.length === 1 && todos[0].body === 'Buy ring light bulbs');
  await page.getByRole('checkbox', { name: 'Done: Buy ring light bulbs' }).click();
  await page.waitForTimeout(400);
  check('ticking it off is saved', calls.writes.some(([t, b]) => t === 'todos' && b.done_at));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/today-creator.png`, fullPage: false });

  await page.goto(`${BASE}/dashboard/schedule`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  check('the calendar shows their month', (await page.locator('.scal-chip').count()) >= 4);
  check('the picked day (today) lists what is on', (await page.getByRole('region', { name: 'The selected day' }).getByText('Content due').count()) >= 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-creator.png` });
  await ctx.close();
  const p2 = await session(C, welcomed, { width: 390, height: 844 });
  await p2.page.goto(`${BASE}/dashboard/schedule`, { waitUntil: 'networkidle' });
  await p2.page.waitForTimeout(1000);
  check('phone: no sideways scroll on the calendar', await p2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (SHOTS) await p2.page.screenshot({ path: `${SHOTS}/calendar-phone.png` });
  await p2.page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await p2.page.waitForTimeout(1000);
  check('phone: no sideways scroll on Home with Today', await p2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p2.ctx.close();
}

const staffMe = { id: STAFF, full_name: 'Shayne Lewis', email: 'staff@example.invalid', role: 'owner', approval_status: 'approved', avatar_url: PX, welcomed_at: '2026-01-01T00:00:00Z' };

// ── Staff: calendar by creator, and the welcome on approval ──
{
  const { ctx, page } = await session(STAFF, staffMe);
  await page.goto(`${BASE}/dashboard/schedule`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  check('with everyone shown, a day says how many are booked', (await page.getByText('1 booked').count()) >= 1);
  await page.getByRole('button', { name: 'Everyone' }).first().click();
  await page.getByRole('option', { name: 'Ada Creator' }).click().catch(async () => { await page.getByText('Ada Creator', { exact: true }).last().click(); });
  await page.waitForTimeout(800);
  check('picking a creator asks for their calendar only', calls.rpc.some(([n, a]) => n === 'signal_calendar' && a.p_creator === C));
  check('…and shades their booked days', (await page.locator('.scal-cell', { hasText: 'Booked' }).count()) >= 5);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-staff.png` });

  await page.goto(`${BASE}/dashboard/overview`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  check('staff Overview has Today, naming the creator', (await page.getByRole('region', { name: 'Today' }).getByText('Ada Creator').count()) >= 1);

  await page.goto(`${BASE}/dashboard/applications`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Review application' }).first().click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /^Approve/ }).first().click();
  await page.waitForTimeout(600);
  const msg = page.getByLabel('Welcome message');
  const text = await msg.inputValue().catch(() => '');
  check('approving pre-fills a welcome from you, by name', text.includes('Hi Ada') && text.includes('I’m Shayne'), text.slice(0, 80));
  await msg.fill('Hi Ada, welcome aboard — Shayne');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/approve-welcome.png` });
  await page.getByRole('button', { name: 'Approve and send welcome' }).click();
  await page.waitForTimeout(900);
  check('approval runs', calls.rpc.some(([n]) => n === 'approve_application'));
  check('…and the welcome goes into their Support thread, from the approver', calls.writes.some(([t, b]) => t === 'comms_messages' && b.thread_id === C && b.sender_id === STAFF && b.body === 'Hi Ada, welcome aboard — Shayne'));
  await ctx.close();
}

await browser.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
