/**
 * Deal Cards end to end, through the real screens:
 *   brand proposes from the kit → lands on its private card
 *   → creator counters (fee + revisions) → brand sees exactly what changed
 *   → brand accepts → both sides see it agreed. Plus phone width.
 *
 * The in-memory stand-in follows the 048 rules (turns, versions, diffs); the
 * SQL itself is proven by supabase/tests/deal_cards.sh. Nothing leaves the machine.
 *
 * Run: node tests/browser/deals.mjs [shotsDir] — against the dev server on :5199.
 */
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:5199';
const A = '00000000-0000-4000-a000-00000000000a';
const SHOTS = process.argv[2];
const PROFILE = { id: A, full_name: 'Amara Okafor', username: 'amara', email: 'amara@example.invalid', role: 'creator', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z',
  instagram_handle: 'amara.okafor', tiktok_handle: 'amaraokafor', niche: 'Beauty', niches: ['Beauty'], bio: 'Skincare, honestly.', instagram_followers: 128000 };
let card = null; const TOKEN = 'tok_browsertest_0123456789abcdefghijklmnop';
const now = () => new Date().toISOString();

function apply(side, version, action, terms, note) {
  if (!card.turn) throw new Error('This proposal is already closed.');
  if (version !== card.version) throw new Error('This proposal changed while you were looking. Reload to see the latest version.');
  if ((action === 'accept' || action === 'counter') && card.turn !== side) throw new Error("It is the other side's turn to respond.");
  if (action === 'counter') {
    card.version += 1; card.terms = terms; card.status = 'countered'; card.turn = side === 'brand' ? 'creator' : 'brand';
    card.events.push({ version: card.version, action: 'countered', party: side === 'brand' ? 'brand' : 'creator', terms, note: note ?? null, at: now() });
  } else if (action === 'accept') {
    card.status = 'agreed'; card.turn = null; card.closed_at = now();
    card.events.push({ version: card.version, action: 'accepted', party: side === 'brand' ? 'brand' : 'creator', terms: null, note: null, at: now() });
  }
  card.updated_at = now();
  return card;
}

const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

async function session(who, viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(u => {
    try { localStorage.length; } catch { return; }
    localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' }));
    if (!u) return;
    localStorage.setItem('signal-auth-token', JSON.stringify({ access_token: 't', refresh_token: 'r', token_type: 'bearer',
      expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: u, email: 'x@example.invalid', aud: 'authenticated' } }));
    for (const k of ['signal_welcome_', 'signal_onboarding_done_', 'signal_tour_done_']) localStorage.setItem(k + u, '1');
  }, who ?? '');
  const page = await ctx.newPage();
  page.on('pageerror', e => check('no crash', false, String(e).slice(0, 160)));
  await page.route('**/api/**', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/deals/propose') {
      const b = r.request().postDataJSON();
      card = { id: 'c1', title: b.title, status: 'proposed', turn: 'creator', version: 1, terms: b.terms, brand_company: b.company,
        brand_contact: b.contact, creator: { name: PROFILE.full_name, username: 'amara', avatar_url: null }, campaign_creator_id: null,
        created_at: now(), updated_at: now(), closed_at: null, events: [{ version: 1, action: 'proposed', party: 'brand', terms: b.terms, note: null, at: now() }] };
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, token: TOKEN }) });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/rest/v1/**', async r => {
    const req = r.request(); const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const json = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: JSON.stringify(single && Array.isArray(b) ? b[0] ?? null : b) });
    const m = url.pathname.match(/\/rpc\/(\w+)$/);
    if (m) {
      const a = req.postDataJSON() ?? {};
      try {
        switch (m[1]) {
          case 'public_media_kit': return json([{ ...PROFILE }]);
          case 'deal_card_brand_get': return json(a.p_token === TOKEN ? card : null);
          case 'deal_card_brand_respond': return json(apply('brand', a.p_version, a.p_action, a.p_terms, a.p_note));
          case 'deal_card_list': return json(card ? [card] : []);
          case 'deal_card_respond': return json(apply('creator', a.p_version, a.p_action, a.p_terms, a.p_note));
          default: return json(null);
        }
      } catch (e) { return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: e.message, code: 'P0001' }) }); }
    }
    if (url.pathname.endsWith('/profiles')) return json(single ? PROFILE : [PROFILE]);
    return json(single ? null : []);
  });
  return { ctx, page };
}

// 1 ── A brand proposes from the kit
{
  const { ctx, page } = await session(null);
  await page.goto(`${BASE}/kit/amara/deal`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /Work with/ }).waitFor({ timeout: 8000 });
  check('the composer names the creator', await page.getByRole('heading', { name: 'Work with Amara' }).isVisible());
  await page.getByLabel('Company').fill('Glow Beauty');
  await page.getByLabel('Your name').fill('Jo Doe');
  await page.getByLabel(/Work email/).fill('jo@glow.example');
  await page.getByLabel('Campaign').fill('Summer Skin Launch');
  await page.getByLabel('Deliverable 1').selectOption('tiktok_video');
  await page.getByRole('button', { name: /More tiktok video count/ }).click();
  await page.getByRole('button', { name: 'Add a deliverable' }).click();
  await page.getByLabel('Deliverable 2').selectOption('instagram_story');
  await page.getByRole('button', { name: /More instagram story count/ }).click();
  await page.getByRole('button', { name: /More instagram story count/ }).click();
  await page.getByLabel('Fee').fill('1500');
  await page.getByLabel('Exclusivity category').fill('Skincare');
  await page.getByLabel('Payment').selectOption('14');
  check('the summary reads back the deal', await page.getByText('2 TikTok videos + 3 Instagram stories').first().isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/deal-compose.png`, fullPage: true });
  await page.getByRole('button', { name: /Send proposal/ }).click();
  await page.waitForURL(`**/deal/${TOKEN}`, { timeout: 8000 }).catch(() => {});
  check('the brand lands on its private card', page.url().endsWith(`/deal/${TOKEN}`));
  await page.getByText('Waiting on Amara').waitFor({ timeout: 8000 }).catch(() => {});
  check('it is the creator’s move, and the brand is told so', await page.getByText('Waiting on Amara').isVisible());
  check('the brand cannot accept its own proposal', (await page.getByRole('button', { name: 'Accept' }).count()) === 0);
  check('the card shows the fee and terms', await page.getByText('£1,500').first().isVisible() && await page.getByText('Net 14').isVisible());
  await ctx.close();
}

// 2 ── The creator counters: fee and revisions, not an email
{
  const { ctx, page } = await session(A);
  await page.goto(`${BASE}/dashboard/proposals`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Counter' }).waitFor({ timeout: 10000 });
  check('the creator sees Accept / Counter / Decline', await page.getByRole('button', { name: 'Accept' }).isVisible() && await page.getByRole('button', { name: 'Decline' }).isVisible());
  await page.getByRole('button', { name: 'Counter' }).click();
  await page.getByLabel('Fee').fill('1850');
  await page.getByRole('button', { name: 'More revision rounds' }).click();
  check('the counter previews exactly what changes', await page.getByText('You’re changing').isVisible()
    && await page.locator('.dc-diff s', { hasText: '£1,500' }).isVisible() && await page.locator('.dc-diff strong', { hasText: '£1,850' }).isVisible());
  await page.getByLabel(/A line to/).fill('Two rounds so we get it right');
  await page.getByRole('button', { name: 'Send counter' }).click();
  await page.getByText('Waiting on Glow Beauty').waitFor({ timeout: 8000 }).catch(() => {});
  check('after countering it is the brand’s move', await page.getByText('Waiting on Glow Beauty').isVisible());
  check('version 2 is recorded', card?.version === 2 && card?.terms?.fee_pence === 185000 && card?.terms?.revisions === 2);
  await ctx.close();
}

// 3 ── The brand sees what moved, and accepts
{
  const { ctx, page } = await session(null);
  await page.goto(`${BASE}/deal/${TOKEN}`, { waitUntil: 'networkidle' });
  await page.getByText('Amara changed').waitFor({ timeout: 8000 });
  const diff = page.locator('.dc-diff');
  check('the brand sees exactly what changed', await diff.getByText('£1,850').isVisible() && await diff.getByText('Revision rounds').isVisible()
    && !(await diff.getByText('Deliverables').isVisible()));
  check('…with the creator’s note', await page.getByText('Two rounds so we get it right').isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/deal-counter.png`, fullPage: true });
  await page.getByRole('button', { name: 'Accept' }).click();
  await page.getByText(/Agreed in principle/).waitFor({ timeout: 8000 }).catch(() => {});
  check('accepting agrees it', card?.status === 'agreed' && await page.getByText(/Agreed in principle/).isVisible());
  check('no more moves once agreed', (await page.getByRole('button', { name: 'Counter' }).count()) === 0);
  await ctx.close();
}

// 4 ── The creator sees it agreed; phone width holds
{
  const { ctx, page } = await session(A, { width: 390, height: 844 });
  await page.goto(`${BASE}/dashboard/proposals`, { waitUntil: 'networkidle' });
  await page.getByText(/It’s now a campaign/).waitFor({ timeout: 10000 }).catch(() => {});
  check('the creator sees it agreed and becoming a campaign', await page.getByText(/It’s now a campaign/).isVisible());
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check('no sideways scroll on a phone (dashboard)', w <= 390, String(w));
  await ctx.close();
  const b = await session(null, { width: 390, height: 844 });
  await b.page.goto(`${BASE}/deal/${TOKEN}`, { waitUntil: 'networkidle' });
  await b.page.waitForTimeout(800);
  const w2 = await b.page.evaluate(() => document.documentElement.scrollWidth);
  check('no sideways scroll on a phone (brand card)', w2 <= 390, String(w2));
  if (SHOTS) await b.page.screenshot({ path: `${SHOTS}/deal-phone.png`, fullPage: true });
  await b.ctx.close();
}

await browser.close();
let fails = 0;
for (const [n, ok, d] of out) { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ` — ${d}` : ''}`); if (!ok) fails++; }
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
