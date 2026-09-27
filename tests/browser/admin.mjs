/**
 * The management dashboard touches (migration 046), through the real screens:
 * needs-you-today, sidebar counts, presence, shortcuts, the integration
 * strip, email resend, bulk actions, saved replies, type-to-confirm,
 * remembered filters and staff feedback.
 *
 * Supabase and the API are replaced by an in-memory stand-in; the SQL itself
 * is proven by supabase/tests/admin_touches.sh. Nothing leaves the machine.
 *
 * Run: node tests/browser/admin.mjs — against the dev server on :5199.
 */
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:5199';
const STAFF = '00000000-0000-4000-a000-00000000005f';
const B = '00000000-0000-4000-a000-00000000000b';
const days = d => new Date(Date.now() - d * 86_400_000).toISOString();

const db = {
  calls: [],
  replies: [{ id: 'r1', title: 'Need a handle', body: 'Hi {first_name}, could you add your Instagram handle?', created_by: STAFF, updated_at: days(1) }],
  bugs: [
    { id: 'bug1', kind: 'crash', message: 'Profile page crashed', status: 'new', created_at: days(0), user_email: 'x@example.invalid' },
    { id: 'bug2', kind: 'error', message: 'Upload failed', status: 'new', created_at: days(1), user_email: 'y@example.invalid' },
  ],
  emails: [{ id: 'em1', template: 'creator_approved', to_user: B, to_name: 'Bea Creator', status: 'dead', attempts: 5, created_at: days(1), sent_at: null, last_error: 'mailbox full' }],
};
const APP = {
  id: '00000000-0000-4000-a000-0000000000a1', user_id: B, email: 'bea@example.invalid', full_name: 'Bea Creator', display_name: 'Bea Creator',
  status: 'pending', created_at: days(5), submitted_at: days(5), instagram_handle: 'bea', primary_platform: 'Instagram',
};

function rpc(name, args) {
  db.calls.push(name);
  switch (name) {
    case 'staff_queue_counts': return {
      registrations: { n: 1, oldest: days(5) }, bugs: { n: db.bugs.filter(b => b.status === 'new').length, oldest: days(1) },
      email: { n: db.emails.filter(e => e.status === 'dead').length, oldest: days(1) }, stale_figures: { n: 2 },
    };
    case 'touch_presence': return [{ user_id: 'o1', full_name: 'Eirine Colleague', page: 'registrations', record_id: APP.id, seen_at: days(0) }];
    case 'staff_resend_email': { const e = db.emails.find(x => x.id === args.p_id); if (e?.status !== 'dead') return false; e.status = 'queued'; return true; }
    case 'set_bug_status': { const b = db.bugs.find(x => x.id === args.p_id); if (b) b.status = args.p_status; return null; }
    case 'creator_timeline': return [
      { at: days(0), kind: 'application.status.needs_more_info', detail: {}, actor: 'Eirine Colleague' },
      { at: days(5), kind: 'application.submitted', detail: {}, actor: null },
    ];
    default: return null;
  }
}

async function session(viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(u => {
    // Also runs in the sandboxed email preview frame, where storage is off.
    try { localStorage.length; } catch { return; }
    const far = Math.floor(Date.now() / 1000) + 86400;
    localStorage.setItem('signal-auth-token', JSON.stringify({ access_token: 't', refresh_token: 'r', token_type: 'bearer',
      expires_in: 86400, expires_at: far, user: { id: u, email: 'staff@example.invalid', aud: 'authenticated' } }));
    localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' }));
    localStorage.setItem(`signal_welcome_${u}`, '1');
    localStorage.setItem(`signal_onboarding_done_${u}`, '1');
    localStorage.setItem(`signal_tour_done_${u}`, '1');
  }, STAFF);
  const page = await ctx.newPage();
  page.on('pageerror', e => check('no crash', false, String(e).slice(0, 160)));
  await page.route('**/api/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/admin/health') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      airtable: { ok: true, note: 'Answering (120 ms)' }, email: { ok: false, note: '1 not delivered in the last day' },
      crons: { ok: true, note: 'Daily email sweep and Monday digest are scheduled' }, ai: { ok: true, note: 'Configured' } }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/rest/v1/**', async r => {
    const req = r.request();
    const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: JSON.stringify(body) });
    const rpcM = url.pathname.match(/\/rpc\/(\w+)$/);
    if (rpcM) return json(rpc(rpcM[1], req.postDataJSON() ?? {}));
    const table = url.pathname.split('/').pop();
    if (table === 'profiles') {
      if (single) return json({ id: STAFF, full_name: 'Sam Staff', email: 'staff@example.invalid', role: 'admin', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z' });
      return json([]);
    }
    if (table === 'staff_applications') return json([APP]);
    if (table === 'bug_reports') return json(db.bugs);
    if (table === 'email_outbox_status') {
      const st = url.searchParams.get('status');
      return json(db.emails.filter(e => !st || st.includes(e.status)));
    }
    if (table === 'saved_replies') {
      if (req.method() === 'POST') { const b = req.postDataJSON(); const row = { id: `r${db.replies.length + 1}`, created_by: STAFF, updated_at: days(0), ...b }; db.replies.push(row); return json(single ? row : [row], 201); }
      return json(db.replies);
    }
    if (table === 'audit_log') {
      const row = { action: 'application.status.needs_more_info', created_at: days(0), actor: { full_name: 'Eirine Colleague' } };
      return json(single ? row : [row]);
    }
    return json(single ? null : []);
  });
  return { ctx, page };
}

const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

{
  const { ctx, page } = await session();
  await page.goto(`${BASE}/dashboard/overview`, { waitUntil: 'networkidle' });
  await page.getByText('Needs you today').waitFor({ timeout: 10000 });
  check('headline names the most urgent thing', await page.getByRole('heading', { name: '2 new fault reports' }).isVisible());
  for (const t of ['An application to decide', 'An email could not be delivered', '2 creators’ figures are over 90 days old']) {
    check(`needs-you-today lists: ${t}`, await page.getByText(t).first().isVisible());
  }
  check('an overdue application is marked overdue, in working days', (await page.getByText(/Oldest has waited \d+ working days?/).count()) > 0);
  check('sidebar badge on Applications, red when overdue', await page.locator('aside').getByRole('button', { name: /^Applications 1 waiting, overdue/ }).isVisible());
  check('sidebar badge on Bugs', await page.locator('aside').getByRole('button', { name: /^Bugs & Errors 2 waiting, overdue/ }).isVisible());
  check('integration strip shows Airtable working', await page.getByText('Answering (120 ms)').isVisible());
  check('…and email failing, in words', await page.getByText('1 not delivered in the last day').isVisible());
  // Live presence has no Realtime here, so this is the touch_presence
  // fallback, which starts once the channel has not joined within 5 seconds.
  check('presence: a colleague online is shown', await page.getByRole('group', { name: /Also online: Eirine Colleague/ }).waitFor({ timeout: 12000 }).then(() => true, () => false));
  // Their face goes to where they are: the page, and the application they have open.
  await page.getByRole('button', { name: /Go to where Eirine is/ }).click();
  check('clicking a colleague’s face opens what they have open',
    await page.getByText('Eirine is reviewing this').waitFor({ timeout: 8000 }).then(() => true, () => false) && page.url().endsWith('/dashboard/applications'));
  await page.goto(`${BASE}/dashboard/overview`, { waitUntil: 'networkidle' });
  await page.getByText('Needs you today').waitFor({ timeout: 10000 });

  // Shortcuts
  await page.keyboard.press('?');
  check('? opens the shortcut list', await page.getByRole('dialog', { name: 'Keyboard shortcuts' }).isVisible());
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Keyboard shortcuts' }).waitFor({ state: 'detached' });
  await page.keyboard.press('g'); await page.keyboard.press('b');
  await page.waitForURL('**/dashboard/bugs', { timeout: 5000 }).catch(() => {});
  check('g then b jumps to Bugs', page.url().endsWith('/dashboard/bugs'));

  // Bulk actions on Bugs
  await page.getByText('Select all 2').waitFor({ timeout: 8000 });
  await page.getByText('Select all 2').click();
  check('selecting shows the bulk bar', await page.getByRole('region', { name: 'Bulk actions' }).getByText('2 selected').isVisible());
  await page.getByRole('button', { name: 'Mark resolved' }).click();
  await page.getByText('2 updated').waitFor({ timeout: 5000 }).catch(() => {});
  check('both reports resolved in one go', db.bugs.every(b => b.status === 'resolved'), db.bugs.map(b => b.status).join());
  check('…and the queue count refreshed', db.calls.filter(c => c === 'staff_queue_counts').length >= 3);

  // Email delivery: resend
  await page.keyboard.press('g'); await page.keyboard.press('e');
  await page.getByRole('region', { name: 'Email delivery' }).or(page.getByLabel('Email delivery')).first().waitFor({ timeout: 8000 });
  check('a failed email is listed by recipient name', await page.getByText('to Bea Creator').isVisible());
  await page.getByRole('button', { name: 'Send again' }).click();
  await page.getByText('Queued again for Bea Creator').waitFor({ timeout: 5000 }).catch(() => {});
  check('Send again queues it', db.emails[0].status === 'queued' && db.calls.includes('staff_resend_email'));

  // Application detail: presence, changed-by, timeline, saved replies, type-to-confirm
  await page.goto(`${BASE}/dashboard/applications`, { waitUntil: 'networkidle' });
  check('faces on the list row: who has it open', await page.getByRole('img', { name: 'Eirine is reviewing this' }).waitFor({ timeout: 12000 }).then(() => true, () => false));
  await page.getByRole('button', { name: 'Review application' }).first().click();
  await page.getByText('Delete the account').waitFor({ timeout: 8000 });
  check('a colleague on the same application is named', await page.getByText('Eirine is reviewing this').isVisible());
  check('changed by: who and when', await page.getByText(/asked for more information by Eirine Colleague/).waitFor({ timeout: 5000 }).then(() => true, () => false));
  check('timeline shows the history with the actor', await page.getByText('Submitted an application').isVisible());
  await page.getByRole('button', { name: /Request more information/ }).click();
  await page.getByRole('button', { name: 'Saved replies' }).click();
  await page.getByText('Need a handle').click();
  check('a saved reply fills in with the creator’s first name',
    (await page.getByLabel('What information is needed').inputValue()) === 'Hi Bea, could you add your Instagram handle?');
  await page.getByRole('button', { name: 'Save this reply' }).click();
  await page.getByLabel('Name for this saved reply').fill('Handle, personalised');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Saved for the whole team').waitFor({ timeout: 5000 }).catch(() => {});
  check('staff can save a new reply for the team', db.replies.some(r => r.title === 'Handle, personalised'));
  await page.getByRole('button', { name: 'Cancel' }).first().click();
  await page.getByRole('button', { name: /Delete the account/ }).click();
  const del = page.getByRole('button', { name: 'Yes, delete the account' });
  check('delete stays disabled until the name is typed', await del.isDisabled());
  await page.getByLabel(/Type Bea Creator to confirm/).fill('bea  creator');
  check('…and enables once it matches', await del.isEnabled());

  // Remembered filters
  await page.goto(`${BASE}/dashboard/growth-requests`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Everything' }).click();
  await page.reload({ waitUntil: 'networkidle' });
  check('a filter survives a reload', (await page.evaluate(() => localStorage.getItem('signal:pref:growth.filter'))) === '"all"');

  // Staff feedback
  await page.getByRole('button', { name: 'Send feedback' }).first().click();
  check('staff can send feedback', await page.getByRole('dialog').first().isVisible());
  await ctx.close();
}

// Mobile: nav sheet carries the counts and feedback
{
  const { ctx, page } = await session({ width: 390, height: 844 });
  await page.goto(`${BASE}/dashboard/overview`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.waitForTimeout(500);
  check('mobile nav shows the Applications count', (await page.getByLabel('1 waiting, overdue').count()) > 0);
  check('mobile nav offers feedback', await page.getByRole('button', { name: 'Send feedback' }).last().isVisible());
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check('no sideways scroll on a phone', w <= 390, String(w));
  await ctx.close();
}

await browser.close();
let fails = 0;
for (const [n, ok, d] of out) { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ` — ${d}` : ''}`); if (!ok) fails++; }
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
