/**
 * The analytics consent banner, driven in a real browser.
 *
 * Run: node tests/browser/consent.mjs  — against a dev server started with
 *   VITE_SUPABASE_URL=https://stubproj.supabase.co VITE_SUPABASE_ANON_KEY=stub-anon-key \
 *   VITE_POSTHOG_KEY=phc_testfixture npx vite --port 5199
 *
 * PostHog's servers are intercepted and counted; nothing leaves the machine.
 * Optional first argument: a directory to write screenshots into.
 */
import { chromium } from 'playwright-core';

const SHOTS = process.argv[2];
const BASE = 'http://localhost:5199';
const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

async function fresh(viewport = { width: 1280, height: 860 }) {
  const ctx = await b.newContext({ viewport });
  const page = await ctx.newPage();
  const ph = { requests: 0 };
  page.on('pageerror', e => check('no crash', false, String(e).slice(0, 120)));
  await page.route('**/*posthog.com/**', r => { ph.requests++; r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  return { ctx, page, ph };
}
const banner = page => page.getByRole('dialog', { name: /help us make signal better/i });
const cookieKeys = async page => (await page.context().cookies()).map(c => c.name).filter(n => n.startsWith('ph_'));

// ── First visit: asked, nothing tracked ──
{
  const { ctx, page, ph } = await fresh();
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  check('first visit shows the banner', await banner(page).isVisible());
  check('nothing is sent to PostHog before a choice', ph.requests === 0, `requests=${ph.requests}`);
  check('no PostHog cookie before a choice', (await cookieKeys(page)).length === 0);
  const [dec, acc] = [page.getByRole('button', { name: 'Decline' }), page.getByRole('button', { name: 'Accept' })];
  const [bd, ba] = [await dec.boundingBox(), await acc.boundingBox()];
  check('Decline and Accept are the same size', Math.abs(bd.width - ba.width) < 1 && Math.abs(bd.height - ba.height) < 1,
    `${bd.width}x${bd.height} vs ${ba.width}x${ba.height}`);
  check('buttons meet the 44px touch target', bd.height >= 44);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/consent-desktop.png` });

  // ── Decline ──
  await dec.click();
  await page.waitForTimeout(400);
  check('Decline closes the banner', !(await banner(page).isVisible().catch(() => false)));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(600);
  check('a decline is remembered', !(await banner(page).isVisible().catch(() => false)));
  check('still nothing sent after Decline', ph.requests === 0, `requests=${ph.requests}`);

  // ── Reopen from the footer ──
  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await page.waitForTimeout(300);
  check('footer Cookie settings reopens the banner', await banner(page).isVisible());
  check('it says the current choice', /analytics off/i.test(await banner(page).innerText()));
  check('focus moves into it', await page.evaluate(() => document.activeElement?.id === 'sg-consent-title'));

  // ── Accept ──
  await page.getByRole('button', { name: 'Accept' }).click();
  await page.waitForTimeout(1500);
  check('Accept starts analytics (PostHog contacted)', ph.requests > 0, `requests=${ph.requests}`);
  check('PostHog storage appears only now', (await cookieKeys(page)).length > 0
    || await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('ph_'))));

  // ── Withdraw from the Cookie Policy page ──
  await page.goto(BASE + '/cookies', { waitUntil: 'networkidle' }); await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Change cookie settings' }).click();
  await page.waitForTimeout(300);
  check('Cookie Policy button reopens the banner', await banner(page).isVisible());
  await page.getByRole('button', { name: 'Decline' }).click();
  await page.waitForTimeout(500);
  check('withdrawing removes PostHog cookies', (await cookieKeys(page)).length === 0, (await cookieKeys(page)).join(','));
  check('withdrawing removes PostHog local storage',
    await page.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('ph_'))));
  const before = ph.requests;
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  check('nothing sent on the next visit after withdrawing', ph.requests === before, `+${ph.requests - before}`);
  await ctx.close();
}

// ── Phone ──
{
  const { ctx, page } = await fresh({ width: 375, height: 740 });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const box = await banner(page).boundingBox();
  check('phone: banner fits the screen with a gutter', box && box.x >= 8 && box.x + box.width <= 375 - 8, JSON.stringify(box));
  check('phone: no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/consent-mobile.png` });
  await ctx.close();
}

// ── Inside the app (the portal) ──
{
  const { ctx, page } = await fresh();
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  check('the banner also shows on the portal', await banner(page).isVisible());
  // It must never sit over the thing the person came to do.
  const [bb, sb] = [await banner(page).boundingBox(), await page.locator('button[type="submit"]').first().boundingBox()];
  const overlap = !(bb.x > sb.x + sb.width || bb.x + bb.width < sb.x || bb.y > sb.y + sb.height || bb.y + bb.height < sb.y);
  check('portal: the banner does not cover the Sign in button', !overlap, JSON.stringify({ bb, sb }));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/consent-portal.png` });
  await ctx.close();
}

await b.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
