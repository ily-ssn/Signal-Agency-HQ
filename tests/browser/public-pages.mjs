/**
 * The public site's audience routing and the /brands brief form, in a real
 * browser. /api/brand-brief is intercepted — nothing is emailed.
 *
 * Run: node tests/browser/public-pages.mjs — against the dev server on :5199.
 */
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5199';
const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

async function open(path, brief = 'ok') {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' })));
  const page = await ctx.newPage();
  const sent = [];
  page.on('pageerror', e => check(`no crash on ${path}`, false, String(e).slice(0, 120)));
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/api/brand-brief', r => {
    sent.push(JSON.parse(r.request().postData() || '{}'));
    return brief === 'ok'
      ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
      : r.fulfill({ status: 502, contentType: 'application/json', body: '{"ok":false}' });
  });
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  return { ctx, page, sent };
}

// ── Homepage: explains and routes ──
{
  const { ctx, page } = await open('/');
  const hero = page.locator('#top');
  const heroLinks = await hero.locator('a.pub-btn').allTextContents();
  check('hero offers exactly the two audience routes', heroLinks.map(t => t.trim()).join('|') === 'I’m a brand|I’m a creator', heroLinks.join('|'));
  check('hero no longer competes with Apply or Login', !(await hero.innerText()).match(/Apply to Signal|Login \/ Portal/));
  check('nav keeps Login', await page.locator('header').getByRole('link', { name: 'Login' }).count() === 1);
  check('nav has no Apply on the homepage', await page.locator('header').getByRole('link', { name: /Apply/ }).count() === 0);
  check('"What Signal does" routes to both pages',
    await page.locator('#what a[href="/brands"]').count() === 1 && await page.locator('#what a[href="/creators"]').count() === 1);
  const applies = await page.getByRole('link', { name: /Apply to Signal/ }).count();
  check('Apply appears once in the page body (plus the footer)', applies <= 2, `count=${applies}`);
  await page.locator('#what a[href="/brands"]').click();
  await page.waitForURL('**/brands');
  check('brand door opens /brands', page.url().endsWith('/brands'));
  await ctx.close();
}

// ── /creators routes to the existing application ──
{
  const { ctx, page } = await open('/creators');
  check('/creators renders', await page.getByRole('heading', { level: 1 }).innerText().then(t => /You make the work/.test(t)));
  const hrefs = await page.locator('a:has-text("Apply to Signal")').evaluateAll(as => as.map(a => a.getAttribute('href')));
  check('every Apply on /creators uses the existing /apply flow', hrefs.length > 0 && hrefs.every(h => h === '/apply'), hrefs.join(','));
  check('nav marks the current page', await page.locator('header a[aria-current="page"]').first().innerText() === 'For Creators');
  await ctx.close();
}

// ── /brands brief form ──
{
  const { ctx, page, sent } = await open('/brands');
  await page.locator('#brief').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Send brief/ }).click();
  await page.waitForTimeout(200);
  const errs = await page.locator('.pub-field-error').count();
  check('empty brief shows what is missing, and sends nothing', errs === 4 && sent.length === 0, `errors=${errs}`);
  check('focus moves to the first missing field', await page.evaluate(() => document.activeElement?.getAttribute('name')) === 'name');

  await page.fill('[name=name]', 'Sam Fixture');
  await page.fill('[name=email]', 'sam@brand.example');
  await page.fill('[name=company]', 'Fixture Co');
  await page.getByRole('button', { name: 'Finding creators' }).click();
  check('chips toggle', await page.getByRole('button', { name: 'Finding creators' }).getAttribute('aria-pressed') === 'true');
  await page.selectOption('[name=budget]', '£5k–£15k');
  await page.fill('[name=message]', 'Launching a skincare line, looking for UK creators aged 20–30.');
  await page.getByRole('button', { name: /Send brief/ }).click();
  await page.waitForTimeout(900);
  check('a complete brief is sent once', sent.length === 1, `sent=${sent.length}`);
  check('it carries the chosen needs and budget', sent[0]?.needs?.[0] === 'Finding creators' && sent[0]?.budget === '£5k–£15k');
  check('success is confirmed in place', await page.getByRole('heading', { name: /Thanks, Sam/ }).isVisible());
  await ctx.close();
}
{
  const { ctx, page } = await open('/brands', 'fail');
  await page.fill('[name=name]', 'Sam'); await page.fill('[name=email]', 'sam@brand.example');
  await page.fill('[name=company]', 'Co'); await page.fill('[name=message]', 'A real brief with enough words in it.');
  await page.getByRole('button', { name: /Send brief/ }).click();
  await page.waitForTimeout(700);
  const alert = page.getByRole('alert');
  check('a failed send says so and offers email instead', await alert.isVisible() && /mailto:/.test(await alert.locator('a').getAttribute('href') ?? ''));
  check('nothing typed is lost on failure', await page.inputValue('[name=message]') === 'A real brief with enough words in it.');
  await ctx.close();
}

// ── Phone: no sideways scroll on any public page ──
for (const path of ['/', '/brands', '/creators']) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  check(`phone ${path}: no horizontal scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ctx.close();
}

await b.close();
let fails = 0;
for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
console.log(`\n  ${out.length - fails}/${out.length}`);
process.exit(fails ? 1 : 0);
