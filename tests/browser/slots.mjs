/**
 * Slots end to end, and how they connect:
 *   creator plans an open slot → it appears on the kit → a brand books it →
 *   the Deal Card starts from it and says so → the kit shows forecast
 *   accuracy → the creator measures a past slot → Signal verifies it.
 *
 * In-memory stand-in follows 049's rules; the SQL is proven by
 * supabase/tests/slots.sh. Run: node tests/browser/slots.mjs [shotsDir].
 */
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:5199';
const A = '00000000-0000-4000-a000-00000000000a';
const S = '00000000-0000-4000-a000-00000000005f';
const SHOTS = process.argv[2];
const day = n => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const CREATOR = { id: A, full_name: 'Amara Okafor', username: 'amara', email: 'a@example.invalid', role: 'creator', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z',
  instagram_handle: 'amara.okafor', tiktok_handle: 'amaraokafor', niche: 'Beauty', niches: ['Beauty'], bio: 'Skincare, honestly.', instagram_followers: 128000 };
const STAFF = { id: S, full_name: 'Sam Staff', email: 's@example.invalid', role: 'admin', approval_status: 'approved', welcomed_at: '2026-01-01T00:00:00Z' };
const db = {
  slots: [{ id: 's-past', creator_id: A, format: 'instagram_reel', goes_live_on: day(-9), concept: 'Morning routine', forecast_low: 20000, forecast_high: 30000,
    open_to_partner: false, price_pence: null, currency: 'GBP', status: 'posted', deal_card_id: null, post_url: 'https://www.instagram.com/p/x', actual_views: null, actual_source: null, measured_at: null }],
  proposed: null,
};
let seq = 0;

function rpc(name, a, who) {
  switch (name) {
    case 'public_media_kit': return [CREATOR];
    case 'public_media_kit_metrics': return [];
    case 'public_media_kit_details': return [null];
    case 'public_media_kit_rates': return null;
    case 'public_track_record': return { completed: 0, active: 1, brands: 1, rehired: 0, deal_cards: 1, member_since: 2026,
      forecasts: { measured: 2, in_range: 1, above: 1, below: 0, verified: 1 } };
    case 'public_open_slots': return db.slots.filter(s => s.status === 'planned' && s.open_to_partner && s.goes_live_on > day(0))
      .map(s => ({ id: s.id, format: s.format, platform: s.format.split('_')[0], goes_live_on: s.goes_live_on, concept: s.concept,
        category: s.category ?? null, commercial_format: s.commercial_format ?? 'open', forecast_low: s.forecast_low, forecast_high: s.forecast_high }));
    case 'slot_save': {
      if (a.p_goes_live_on <= day(0)) throw new Error('A slot is declared before it happens: choose a date from tomorrow.');
      const s = { id: `s${++seq}`, creator_id: who, format: a.p_format, goes_live_on: a.p_goes_live_on, concept: a.p_concept, forecast_low: a.p_low,
        forecast_high: a.p_high, open_to_partner: a.p_open, price_pence: a.p_price, currency: 'GBP', category: a.p_category, commercial_format: a.p_commercial, status: 'planned', deal_card_id: null, post_url: null,
        actual_views: null, actual_source: null, measured_at: null };
      db.slots.push(s); return s;
    }
    case 'slot_measure': { const s = db.slots.find(x => x.id === a.p_id); Object.assign(s, { post_url: a.p_url, actual_views: a.p_views, actual_source: a.p_views != null ? 'creator' : null, status: a.p_views != null ? 'measured' : 'posted' }); return s; }
    case 'slot_inventory': return db.slots.map(s => ({ ...s, creator_name: CREATOR.full_name, username: 'amara', proposals: db.proposed?.slot_id === s.id ? 1 : 0 }));
    case 'slot_verify': { if (who !== S) throw new Error('Only Signal staff verify slots.'); const s = db.slots.find(x => x.id === a.p_id); Object.assign(s, { actual_views: a.p_views, actual_source: 'signal', status: 'measured' }); return s; }
    case 'deal_card_brand_get': return db.proposed ? { id: 'c1', title: db.proposed.title, status: 'proposed', turn: 'creator', version: 1, terms: db.proposed.terms,
      brand_company: db.proposed.company, brand_contact: db.proposed.contact, creator: { name: CREATOR.full_name, username: 'amara', avatar_url: null },
      campaign_creator_id: null, slot: (() => { const s = db.slots.find(x => x.id === db.proposed.slot_id); return s && { id: s.id, format: s.format, goes_live_on: s.goes_live_on, concept: s.concept, forecast_low: s.forecast_low, forecast_high: s.forecast_high, status: s.status }; })(),
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(), closed_at: null, events: [{ version: 1, action: 'proposed', party: 'brand', terms: db.proposed.terms, note: null, at: new Date().toISOString() }] } : null;
    default: return null;
  }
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
    if (new URL(r.request().url()).pathname === '/api/deals/propose') {
      db.proposed = r.request().postDataJSON();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, token: 'tok_slots_0123456789abcdefghijklmnopqrst' }) });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/rest/v1/**', async r => {
    const req = r.request(); const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const json = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: JSON.stringify(single && Array.isArray(b) ? b[0] ?? null : b) });
    const m = url.pathname.match(/\/rpc\/(\w+)$/);
    if (m) { try { return json(rpc(m[1], req.postDataJSON() ?? {}, who)); } catch (e) { return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: e.message, code: 'P0001' }) }); } }
    if (url.pathname.endsWith('/content_slots')) return json(db.slots.filter(s => s.creator_id === who));
    if (url.pathname.endsWith('/profiles')) return json(single ? (who === S ? STAFF : CREATOR) : [CREATOR]);
    return json(single ? null : []);
  });
  return { ctx, page };
}

// 1 ── The creator plans an open slot
{
  const { ctx, page } = await session(A);
  await page.goto(`${BASE}/dashboard/slots`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Plan a slot' }).click();
  await page.getByLabel('Goes live').fill(day(14));
  await page.getByLabel('Format').selectOption('tiktok_video');
  await page.getByLabel('What it is, in a line').fill('What I actually spend in a week');
  await page.getByLabel('Forecast: at least').fill('180000');
  await page.getByLabel('Forecast: up to').fill('260000');
  await page.getByLabel('Category').fill('Money');
  await page.getByLabel('Partnership that fits').selectOption('integrated');
  await page.getByLabel(/from” rate/).fill('1400');
  check('the rate is explained as private', await page.getByText(/private to you and Signal — brands never see it/).isVisible());
  await page.getByRole('button', { name: 'Plan this slot' }).click();
  await page.getByText('Open on your kit').waitFor({ timeout: 8000 }).catch(() => {});
  check('the slot is planned and open on the kit', await page.getByText('Open on your kit').isVisible() && db.slots.some(s => s.concept === 'What I actually spend in a week'));
  check('the forecast reads back as a range', await page.getByText('Forecast 180K–260K views').isVisible());
  check('a past slot asks for its numbers', await page.getByRole('region', { name: 'Went live — add the numbers' }).isVisible());
  await page.getByLabel('Views at 7 days').fill('45000');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('beat it').waitFor({ timeout: 6000 }).catch(() => {});
  check('measuring shows where it landed against the forecast', await page.getByText('beat it').isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/slots-creator.png`, fullPage: true });
  await ctx.close();
}

// 2 ── A brand sees it on the kit, books it, and the Deal Card starts from it
{
  const { ctx, page } = await session(null);
  await page.goto(`${BASE}/kit/amara`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /Open\s*slots/ }).waitFor({ timeout: 8000 });
  check('the kit offers the open slot', await page.getByText('What I actually spend in a week').isVisible() && await page.getByText('180K–260K views').first().isVisible());
  check('…with its category and partnership fit', await page.getByText('Brand integrated into the piece').isVisible());
  check('…and no price anywhere on the kit', !(await page.content()).includes('1,400'));
  check('the passport shows forecast accuracy', await page.getByText('1 of 2 forecasts landed in range').isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/slots-kit.png`, fullPage: true });
  await page.getByRole('link', { name: /Propose for this slot/ }).click();
  await page.getByText(/Booking Amara’s slot/).waitFor({ timeout: 8000 });
  check('the Deal Card starts from the slot — but the brand names the fee', (await page.getByLabel('Campaign').inputValue()) === 'What I actually spend in a week'
    && (await page.getByLabel('Fee').inputValue()) === '' && (await page.getByLabel('Deadline').inputValue()) === day(14));
  await page.getByLabel('Fee').fill('1250');
  await page.getByLabel('Company').fill('Glow Beauty');
  await page.getByLabel('Your name').fill('Jo Doe');
  await page.getByLabel(/Work email/).fill('jo@glow.example');
  await page.getByRole('button', { name: /Send proposal/ }).click();
  await page.waitForURL('**/deal/**', { timeout: 8000 }).catch(() => {});
  check('the proposal carries the slot', !!db.proposed?.slot_id && db.slots.some(s => s.id === db.proposed.slot_id));
  await page.getByText(/Books Amara’s slot/).waitFor({ timeout: 8000 }).catch(() => {});
  check('the card says which slot it books', await page.getByText(/Books Amara’s slot/).isVisible());
  await ctx.close();
}

// 3 ── Signal sees the inventory and verifies the measured slot
{
  const { ctx, page } = await session(S);
  await page.goto(`${BASE}/dashboard/slot-inventory`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Slot inventory' }).waitFor({ timeout: 10000 });
  check('the upcoming slot is in the week view with its proposal', await page.getByText('What I actually spend in a week').isVisible() && await page.getByText('1 proposal').isVisible());
  await page.getByLabel(/Verified views for Morning routine/).fill('44000');
  await page.getByRole('button', { name: 'Verify' }).click();
  await page.waitForTimeout(600);
  check('staff verify the actual', db.slots.find(s => s.id === 's-past')?.actual_source === 'signal');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/slots-inventory.png`, fullPage: true });
  await ctx.close();
}

// 4 ── Phone width
{
  const { ctx, page } = await session(null, { width: 390, height: 844 });
  db.proposed = null;
  db.slots.push({ id: 's-open2', creator_id: A, format: 'youtube_short', goes_live_on: day(20), concept: 'Q&A', forecast_low: 5000, forecast_high: 9000, open_to_partner: true, price_pence: 60000, currency: 'GBP', status: 'planned' });
  await page.goto(`${BASE}/kit/amara`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check('no sideways scroll on a phone', w <= 390, String(w));
  await ctx.close();
}

await browser.close();
let fails = 0;
for (const [n, ok, d] of out) { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ` — ${d}` : ''}`); if (!ok) fails++; }
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
