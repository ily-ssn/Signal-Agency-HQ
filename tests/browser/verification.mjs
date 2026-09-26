/**
 * Creator analytics verification, end to end through the real screens.
 *
 * Creator enters figures → submits a screenshot → staff open it (signed URL)
 * → staff verify → creator sees "Signal verified" with the date → the public
 * kit says "Verified by Signal" and contains nothing about the evidence.
 * Then the rejection path.
 *
 * Supabase is replaced by a small in-memory stand-in that implements the 041
 * RPCs the way the SQL does (supabase/tests/creator_verification.sh proves
 * the SQL itself). Nothing leaves the machine.
 *
 * Run: node tests/browser/verification.mjs — against the dev server on :5199.
 */
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:5199';
const A = '00000000-0000-4000-a000-00000000000a';
const STAFF = '00000000-0000-4000-a000-00000000005f';
const PROFILES = {
  [A]: { id: A, full_name: 'Ada Creator', username: 'ada', email: 'ada@example.invalid', role: 'creator', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z',
         instagram_handle: 'ada.makes', tiktok_handle: 'ada', youtube_handle: null, niche: 'Beauty', niches: ['Beauty'],
         content_formats: ['Reels', 'Tutorials'], languages: ['English'], previous_brands: 'Glossier, Boots', bio: 'Skincare, honestly.',
         instagram_followers: 78000, tiktok_followers: 0, youtube_subscribers: 0, engagement_rate: null },
  [STAFF]: { id: STAFF, full_name: 'Eirine Staff', username: 'eirine', email: 'eirine@example.invalid', role: 'admin', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z' },
};

const db = { metrics: [], evidence: [], objects: new Set(), signed: 0, calls: [] };
let seq = 0;
const now = () => new Date().toISOString();

function rpc(name, args, who) {
  db.calls.push(name);
  if (name === 'set_my_metrics') {
    for (const it of args.p_items) {
      let m = db.metrics.find(x => x.creator_id === who && x.platform === it.platform && x.metric === it.metric);
      if (it.value_num == null && !it.value_text) { db.metrics = db.metrics.filter(x => x !== m); continue; }
      if (!m) { m = { id: `m${++seq}`, creator_id: who, platform: it.platform, metric: it.metric }; db.metrics.push(m); }
      Object.assign(m, { value_num: it.value_num, value_text: it.value_text, source: 'creator', status: 'unverified',
        verified_at: null, verified_by: null, verified_evidence_id: null, review_note: null, updated_at: now() });
    }
    return 1;
  }
  if (name === 'submit_metric_evidence') {
    if (!args.p_path.startsWith(`${who}/`) || !db.objects.has(args.p_path)) throw new Error('not yours');
    const id = `e${++seq}`;
    db.evidence.unshift({ id, creator_id: who, platform: args.p_platform, metric_keys: args.p_metrics, file_path: args.p_path,
      file_name: args.p_file_name, mime_type: args.p_mime, size_bytes: args.p_size, note: args.p_note, status: 'submitted', created_at: now() });
    for (const m of db.metrics) if (m.creator_id === who && m.platform === args.p_platform && args.p_metrics.includes(m.metric) && m.status !== 'verified') m.status = 'pending';
    return id;
  }
  if (name === 'review_metric') {
    if (who !== STAFF) throw new Error('staff only');
    const m = db.metrics.find(x => x.id === args.p_metric);
    if (args.p_action === 'verify') Object.assign(m, { value_num: args.p_value_num ?? m.value_num, value_text: args.p_value_text || m.value_text,
      source: 'signal', status: 'verified', verified_at: now(), verified_by: STAFF, verified_evidence_id: args.p_evidence });
    else Object.assign(m, { status: 'needs_update', review_note: args.p_note });
    return null;
  }
  if (name === 'review_evidence') {
    if (who !== STAFF) throw new Error('staff only');
    const e = db.evidence.find(x => x.id === args.p_evidence);
    e.status = { accept: 'accepted', reject: 'rejected', request_info: 'info_requested' }[args.p_action];
    e.review_note = args.p_note; e.reviewed_by = STAFF; e.reviewed_at = now();
    if (e.status !== 'accepted') for (const m of db.metrics) if (m.platform === e.platform && e.metric_keys.includes(m.metric) && m.status === 'pending') Object.assign(m, { status: 'needs_update', review_note: args.p_note });
    return null;
  }
  if (name === 'public_media_kit') return [PROFILES[A]];
  if (name === 'public_media_kit_metrics') return db.metrics.map(m => ({ platform: m.platform, metric: m.metric, value_num: m.value_num, value_text: m.value_text,
    state: m.status === 'verified' ? 'verified' : 'creator', verified_on: m.status === 'verified' ? m.verified_at.slice(0, 10) : null }));
  if (name === 'public_media_kit_details') return [{ content_formats: PROFILES[A].content_formats, languages: PROFILES[A].languages, previous_brands: PROFILES[A].previous_brands, youtube_handle: null }];
  return null;
}

async function session(who, viewport = { width: 1280, height: 900 }) {
  const b = await browser.newContext({ viewport });
  await b.addInitScript(u => {
    const far = Math.floor(Date.now() / 1000) + 86400;
    localStorage.setItem('signal-auth-token', JSON.stringify({ access_token: 't', refresh_token: 'r', token_type: 'bearer',
      expires_in: 86400, expires_at: far, user: { id: u, email: 'x@example.invalid', aud: 'authenticated' } }));
    localStorage.setItem(`signal_welcome_${u}`, '1');
    localStorage.setItem(`signal_onboarding_done_${u}`, '1');
    localStorage.setItem(`signal_tour_done_${u}`, '1');
    localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' }));
  }, who ?? '');
  const page = await b.newPage();
  page.on('pageerror', e => check(`no crash (${who ? 'signed in' : 'anon'})`, false, String(e).slice(0, 140)));
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/storage/v1/**', async r => {
    const url = new URL(r.request().url());
    const signM = url.pathname.match(/\/object\/sign\/creator-evidence\/(.+)$/);
    if (signM) { db.signed++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedURL: `/object/sign/creator-evidence/${signM[1]}?token=short-lived` }) }); }
    const upM = url.pathname.match(/\/object\/creator-evidence\/(.+)$/);
    if (upM && r.request().method() === 'POST') { db.objects.add(decodeURIComponent(upM[1])); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: `creator-evidence/${upM[1]}` }) }); }
    return r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('89504e470d0a1a0a', 'hex') });
  });
  await page.route('**/rest/v1/**', async r => {
    const req = r.request();
    const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: JSON.stringify(body) });
    const rpcM = url.pathname.match(/\/rpc\/(\w+)$/);
    if (rpcM) {
      try {
        const out = rpc(rpcM[1], req.postDataJSON() ?? {}, who);
        return json(single && Array.isArray(out) ? out[0] ?? null : out);
      } catch (e) { return json({ message: String(e.message), code: 'P0001' }, 400); }
    }
    const table = url.pathname.split('/').pop();
    if (table === 'creator_metrics') return json(db.metrics.filter(m => who === STAFF || m.creator_id === who));
    if (table === 'creator_evidence') {
      const st = url.searchParams.get('status');
      return json(db.evidence.filter(e => (who === STAFF || e.creator_id === who) && (!st || st === `eq.${e.status}`)));
    }
    if (table === 'profiles') {
      if (single) return json(PROFILES[who] ?? null);
      if ((url.searchParams.get('id') ?? '').startsWith('in.')) return json(Object.values(PROFILES));
      return json([PROFILES[A]]);
    }
    return json(single ? null : []);
  });
  return { ctx: b, page };
}

const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

// ── 1. Creator enters figures and sends evidence ──
{
  const { ctx, page } = await session(A);
  await page.goto(`${BASE}/dashboard/profile`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Your analytics' }).waitFor({ timeout: 8000 });
  check('creator sees why Signal asks, and that screenshots stay private',
    await page.getByText('Verify your analytics once').isVisible() && await page.getByText('Brands never see them').isVisible());
  await page.fill('#m-instagram\\:followers', '78,700');
  await page.fill('#m-instagram\\:engagement_rate', '2.37');
  await page.fill('#m-instagram\\:audience_gender-women', '64');
  await page.fill('#m-instagram\\:audience_gender-men', '34');
  await page.getByRole('button', { name: /Save Instagram figures/ }).click();
  await page.getByText('Saved.').waitFor({ timeout: 5000 });
  await page.getByText('Creator provided · not yet verified').nth(2).waitFor({ timeout: 5000 }).catch(() => {});
  check('saved figures show as creator-provided, not verified', (await page.getByText('Creator provided · not yet verified').count()) === 3);
  check('the figures reached the database as creator values',
    db.metrics.length === 3 && db.metrics.find(m => m.metric === 'followers')?.value_num === 78700 && db.metrics.every(m => m.status === 'unverified'));

  await page.locator('input[type=file][accept*="pdf"]').setInputFiles({ name: 'ig-insights.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') });
  await page.getByRole('button', { name: 'Audience gender' }).click(); // leave gender for later: evidence covers followers + engagement
  await page.getByRole('button', { name: /Send to Signal/ }).click();
  await page.getByRole('list', { name: /Instagram evidence/ }).getByText('ig-insights.png').waitFor({ timeout: 5000 });
  check('the screenshot was uploaded into the creator\'s own private folder', [...db.objects].every(p => p.startsWith(`${A}/`)) && db.objects.size === 1);
  check('covered figures now wait for review', (await page.getByText('Waiting for review').count()) >= 2);
  await ctx.close();
}

// ── 2. Staff review and verify ──
{
  const { ctx, page } = await session(STAFF);
  await page.goto(`${BASE}/dashboard/roster`, { waitUntil: 'networkidle' });
  await page.getByText('1 to review').waitFor({ timeout: 8000 });
  check('the roster flags evidence waiting for review', true);
  await page.getByText('Ada Creator').first().click();
  await page.getByRole('heading', { name: /Analytics & verification/ }).waitFor({ timeout: 5000 });
  await page.locator('img[alt*="analytics screenshot"]').waitFor({ timeout: 5000 }).catch(() => {});
  check('the private screenshot is opened through a short-lived signed URL, not a public one',
    db.signed >= 1 && (await page.locator('img[alt*="analytics screenshot"]').getAttribute('src'))?.includes('token=short-lived'));
  if (process.argv[2]) await page.locator('[role=dialog] > div').screenshot({ path: `${process.argv[2]}/verify-staff.png` });
  await page.getByRole('button', { name: /Verify 2 figures/ }).click();
  await page.getByText(/1 verified|2 verified/).first().waitFor({ timeout: 5000 });
  const f = db.metrics.find(m => m.metric === 'followers');
  check('figures are verified with who, when and which evidence', f.status === 'verified' && f.verified_by === STAFF && !!f.verified_at && !!f.verified_evidence_id);
  check('the evidence is marked accepted, not deleted', db.evidence[0]?.status === 'accepted');
  await ctx.close();
}

// ── 3. Creator sees the verified state ──
{
  const { ctx, page } = await session(A);
  await page.goto(`${BASE}/dashboard/profile`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Your analytics' }).waitFor({ timeout: 8000 });
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  if (process.argv[2]) await page.getByRole('heading', { name: 'Your analytics' }).locator('xpath=ancestor::div[4]').screenshot({ path: `${process.argv[2]}/verify-creator-ok.png` }).catch(() => {});
  check('creator sees "Signal verified" with the date', (await page.getByText('Signal verified').count()) === 2 && (await page.getByText(`· ${today}`).count()) >= 2);
  check('the unchecked figure still says so', (await page.getByText('Creator provided · not yet verified').count()) === 1);
  await ctx.close();
}

// ── 4. The public kit shows verification — and nothing of the evidence ──
{
  const { ctx, page } = await session(null);
  await page.goto(`${BASE}/kit/ada`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /Platform by/ }).waitFor({ timeout: 8000 });
  const html = await page.content();
  if (process.argv[2]) await page.screenshot({ path: `${process.argv[2]}/verify-kit.png`, fullPage: true });
  check('the kit marks checked figures "Verified by Signal"', (await page.getByText('Verified by Signal').count()) >= 2);
  check('the kit labels the unchecked figure as creator-provided', await page.getByText('Creator-provided').first().isVisible());
  check('the kit shows 78.7K from the verified figure', await page.getByText('78.7K').first().isVisible());
  check('no evidence path, file name or signed URL anywhere in the kit',
    !/creator-evidence|ig-insights|token=|\/storage\/v1/.test(html));
  check('the kit shows content formats and brands worked with',
    await page.getByRole('heading', { name: /Worked/ }).isVisible() && await page.getByRole('listitem').filter({ hasText: /^Glossier$/ }).isVisible()
    && await page.getByRole('listitem').filter({ hasText: /^Boots$/ }).isVisible());
  check('the kit shows the handle, never the email',
    await page.getByText('@ada', { exact: true }).first().isVisible() && !(await page.content()).includes('ada@example.invalid'));
  await ctx.close();
}

// ── 5. Rejection with a reason reaches the creator ──
{
  const { ctx, page } = await session(A);
  await page.goto(`${BASE}/dashboard/profile`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Your analytics' }).waitFor({ timeout: 8000 });
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles({ name: 'cropped.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') });
  await page.getByRole('button', { name: /Send to Signal/ }).click();
  await page.getByRole('list', { name: /Instagram evidence/ }).getByText('cropped.png').waitFor({ timeout: 5000 });
  await ctx.close();
}
{
  const { ctx, page } = await session(STAFF);
  await page.goto(`${BASE}/dashboard/roster`, { waitUntil: 'networkidle' });
  await page.getByText('Ada Creator').first().click();
  await page.getByRole('button', { name: 'Reject' }).click();
  await page.getByRole('button', { name: 'Reject evidence' }).click();
  check('rejecting without a reason is refused', await page.getByText('Tell the creator why').isVisible());
  await page.locator('textarea').last().fill('Cropped — please include the whole Audience tab');
  await page.getByRole('button', { name: 'Reject evidence' }).click();
  // Nothing is sent for five seconds, so Undo genuinely undoes.
  check('rejecting offers Undo before anything is sent',
    await page.getByRole('button', { name: 'Undo' }).isVisible() && !db.evidence.some(e => e.status === 'rejected'));
  await page.getByText(/Earlier evidence \(2\)/).waitFor({ timeout: 12000 });
  check('rejected evidence stays on record', db.evidence.some(e => e.status === 'rejected'));
  await ctx.close();
}
{
  const { ctx, page } = await session(A);
  await page.goto(`${BASE}/dashboard/profile`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Your analytics' }).waitFor({ timeout: 8000 });
  check('creator sees "Needs updating" and the reason', await page.getByText('Needs updating').first().isVisible()
    && (await page.getByText(/Cropped — please include/).count()) >= 1);
  await page.screenshot({ path: process.argv[2] ? `${process.argv[2]}/verify-creator.png` : '/dev/null', fullPage: false }).catch(() => {});
  await ctx.close();
}

await browser.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
