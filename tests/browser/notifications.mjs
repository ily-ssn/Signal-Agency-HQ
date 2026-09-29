/**
 * Notifications behave like a real app's: the badge counts unread, clicking
 * one opens what it is about and marks it read — persisted, so a refresh
 * does not resurrect it — and "mark all read" is persisted too.
 *
 * Supabase is stubbed and records the writes. Nothing leaves the machine.
 * Run: node tests/browser/notifications.mjs — against the dev server on :5199.
 */
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5199';
const A = '00000000-0000-4000-a000-00000000000a';
const me = { id: A, full_name: 'Ada Creator', username: 'ada', email: 'ada@example.invalid', role: 'creator', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z',
  instagram_handle: 'ada.makes', niche: 'Beauty', niches: ['Beauty'] };
const notifs = [
  { id: 'n1', user_id: A, type: 'success', title: 'Your Instagram analytics are verified', message: 'Your media kit now shows them.', is_read: false,
    action_label: 'View media kit', action_page: 'media-kit', action_id: null, created_at: new Date().toISOString() },
  { id: 'n2', user_id: A, type: 'deal', title: 'You’ve been invited to Spring Launch', message: 'Have a look.', is_read: false,
    action_label: 'View opportunity', action_page: 'opportunities', action_id: '00000000-0000-4000-a000-0000000000f1', created_at: new Date(Date.now() - 60000).toISOString() },
];
const writes = [];
const deletes = [];
const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

async function open(path, viewport = { width: 1280, height: 860 }) {
  const ctx = await b.newContext({ viewport });
  await ctx.addInitScript(u => {
    const far = Math.floor(Date.now() / 1000) + 86400;
    localStorage.setItem('signal-auth-token', JSON.stringify({ access_token: 't', refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: far,
      user: { id: u, email: 'x@example.invalid', aud: 'authenticated' } }));
    for (const k of ['welcome', 'onboarding_done', 'tour_done']) localStorage.setItem(`signal_${k}_${u}`, '1');
    localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' }));
  }, A);
  const page = await ctx.newPage();
  page.on('pageerror', e => check('no crash', false, String(e).slice(0, 140)));
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/rest/v1/**', r => {
    const req = r.request(); const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const table = url.pathname.split('/').pop();
    if (req.method() === 'DELETE' && table === 'notifications') {
      const ids = (url.searchParams.get('id') ?? '').replace(/^in\.\(|\)$/g, '').split(',').filter(Boolean);
      deletes.push(ids);
      for (const id of ids) { const i = notifs.findIndex(n => n.id === id); if (i >= 0) notifs.splice(i, 1); }
      return r.fulfill({ status: 204, body: '' });
    }
    if (req.method() === 'PATCH' && table === 'notifications') {
      const ids = (url.searchParams.get('id') ?? '').replace(/^in\.\(|\)$/g, '').split(',').filter(Boolean);
      writes.push({ ids });
      for (const n of notifs) if (!ids.length || ids.includes(n.id)) n.is_read = true;
      return r.fulfill({ status: 204, body: '' });
    }
    if (table === 'notifications') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(notifs) });
    if (table === 'profiles') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? me : [me]) });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/0' }, body: single ? 'null' : '[]' });
  });
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  return { ctx, page };
}

{
  const { ctx, page } = await open('/dashboard/home');
  const bell = page.getByRole('button', { name: /^Notifications/ }).last();
  check('the bell shows the unread count, and says it', (await page.getByRole('button', { name: 'Notifications, 2 unread' }).count()) >= 1);
  await bell.click();
  await page.waitForTimeout(400);
  await page.getByText('Your Instagram analytics are verified').first().click();
  await page.waitForTimeout(700);
  check('clicking a notification opens what it is about', page.url().includes('/dashboard/media-kit'), page.url());
  check('…and the read is saved, for that one only', writes.length === 1 && writes[0].ids.join() === 'n1', JSON.stringify(writes));
  await ctx.close();
}
{
  // A fresh load: the saved read stays read.
  const { ctx, page } = await open('/dashboard/notifications');
  check('a refresh does not resurrect a read notification', notifs[0].is_read === true && (await page.getByRole('button', { name: 'Notifications, 1 unread' }).count()) >= 1);
  await page.getByRole('button', { name: /mark all/i }).first().click();
  await page.waitForTimeout(600);
  check('"mark all read" is saved', notifs.every(n => n.is_read) && writes.length >= 2, JSON.stringify(writes));
  await ctx.close();
}
{
  const { ctx, page } = await open('/dashboard/notifications', { width: 390, height: 844 });
  check('phone: no sideways scroll on notifications', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ctx.close();
}

{
  // Clear all, from the bell: Undo puts them back and nothing is deleted…
  const U = '00000000-0000-4000-a000-0000000000a1', V = '00000000-0000-4000-a000-0000000000a2';
  notifs.push({ id: U, user_id: A, type: 'info', title: 'Old one', message: 'x', is_read: true, created_at: new Date().toISOString() },
              { id: V, user_id: A, type: 'info', title: 'Another', message: 'y', is_read: false, created_at: new Date().toISOString() });
  const { ctx, page } = await open('/dashboard/home');
  // The bell in the top bar (aria-label "Notifications, N unread"), not the sidebar link.
  await page.locator('button[aria-label^="Notifications"]:visible').first().click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Clear all' }).first().click();
  await page.waitForTimeout(900); // rows animate out
  // In the dropdown (Home's own activity list refreshes on its next load).
  const left = await page.getByText('Another', { exact: true }).evaluateAll(els => els.filter(e => e.getBoundingClientRect().top < 600 && e.offsetParent !== null).length);
  check('clear all empties the list at once', left === 0 && (await page.getByText('All caught up').count()) >= 1, `still visible: ${left}`);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForTimeout(5600);
  check('undo puts them back, and nothing is deleted', deletes.length === 0 && (await page.getByText('Another', { exact: true }).count()) >= 1);
  // …and without Undo they are deleted for real, so a refresh doesn't bring them back.
  // (Clicking Undo in the toast closes the dropdown, so open it again.)
  if (!(await page.getByRole('button', { name: 'Clear all' }).count())) {
    await page.locator('button[aria-label^="Notifications"]:visible').first().click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('button', { name: 'Clear all' }).first().click();
  await page.waitForTimeout(5800);
  check('after five seconds they are deleted for real', deletes.length === 1 && deletes[0].includes(U) && deletes[0].includes(V));
  await ctx.close();
}
{
  const { ctx, page } = await open('/dashboard/notifications');
  check('the notifications page has Clear all too', (await page.getByRole('button', { name: 'Clear all' }).count()) === 1);
  // Tapping a row opens it in place — full message, not the 2-line preview.
  const row = page.locator('main [role="button"][aria-expanded]').first();
  const before = await row.getAttribute('aria-expanded');
  await row.click({ position: { x: 200, y: 20 } });
  await page.waitForTimeout(300);
  const after = await row.getAttribute('aria-expanded');
  const clamped = await row.locator('p').nth(1).evaluate(el => getComputedStyle(el).webkitLineClamp);
  check('tapping a notification expands it', before === 'false' && after === 'true' && (clamped === 'none' || clamped === ''), `${before}->${after} clamp=${clamped}`);
  await row.click({ position: { x: 200, y: 20 } });
  await page.waitForTimeout(300);
  check('tapping it again folds it back', (await row.getAttribute('aria-expanded')) === 'false');
  await ctx.close();
}

await b.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
