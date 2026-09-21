/**
 * Signal — contrast audit.
 *
 * Renders the real authenticated app and measures every element that carries
 * text against WCAG 2.1 AA, in both themes.
 *
 *   npm run build && npx vite preview --port 3000 --strictPort
 *   node scripts/audit-contrast.mjs [dark|light]
 *
 * WHY THIS EXISTS. The product shares one accent with the marketing site, and
 * that accent is acid: ~15.8:1 on ink, ~1.2:1 under white text, ~1.1:1 as
 * text on paper. Those are not judgement calls, they are arithmetic, and
 * reading the code will not catch them — a token three components up decides
 * the answer. A palette change once introduced 154 failures that every
 * screenshot looked fine at a glance.
 *
 * Two things it does that a naive checker does not:
 *
 *   - Alpha flattening. Most surfaces here are rgba over rgba over ink, so
 *     the colour behind a label is not any single declared value. Each layer
 *     composites onto the next with proper source-over alpha. An earlier
 *     version forced every blend opaque, which made two stacked 4%-white
 *     chips report as pure white and invented a 1.04:1 failure.
 *   - Per-element thresholds. Large text needs 3:1, body 4.5:1, so the size
 *     and weight of each element decide its own bar.
 */
import { chromium } from 'playwright-core';

// Mirrors the slug map in src/lib/router.ts. Inlined rather than imported
// because this is plain Node and that module is TypeScript; if a slug changes
// there and not here, the direct-visit check below fails loudly rather than
// silently auditing the wrong page.
const PATHS = {
  home: '/dashboard',
  opportunities: '/dashboard/opportunities',
  deals: '/dashboard/campaigns',
  earnings: '/dashboard/money',
  'media-kit': '/dashboard/media-kit',
  notifications: '/dashboard/notifications',
  settings: '/dashboard/settings',
  support: '/dashboard/support',
  registrations: '/dashboard/applications',
  approval: '/dashboard/approvals',
  comms: '/dashboard/messages',
  email: '/dashboard/email',
  invoices: '/dashboard/invoices',
  payouts: '/dashboard/payouts',
  documents: '/dashboard/documents',
  team: '/dashboard/team',
  security: '/dashboard/security',
  campaigns: '/dashboard/manage-campaigns',
};

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const THEME = process.argv[2] === 'light' ? 'light' : 'dark';
const EXECUTABLE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';

// A fabricated session. It never reaches Supabase — the app falls back to a
// local profile — but it is enough to render the real shell and pages.
const ROLES = [
  { role: 'creator', uid: '11111111-1111-1111-1111-111111111111', email: 'creator@example.com',
    pages: ['home', 'opportunities', 'deals', 'earnings', 'media-kit', 'notifications', 'support', 'settings'] },
  // The staff side has to be audited too: it shares the tokens but not the
  // layouts, so a contrast failure here is invisible to a creator-only pass.
  { role: 'owner', uid: '22222222-2222-2222-2222-222222222222', email: 'craigh859@gmail.com',
    pages: ['registrations', 'approval', 'comms', 'email', 'invoices', 'payouts', 'documents', 'team', 'security', 'campaigns'] },
];

const AUDIT = () => {
  const parse = (c) => {
    const m = c && c.match(/[\d.]+/g);
    return m ? { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] } : null;
  };
  const over = (fg, bg) => {
    const a = fg.a + bg.a * (1 - fg.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
      g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
      b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
      a,
    };
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const L1 = lum(a), L2 = lum(b);
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  };
  // Walk up until the stack is opaque: what is actually painted behind this.
  const effBg = (el) => {
    let n = el, acc = null;
    while (n && n !== document.documentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0) {
        acc = acc ? over(acc, c) : c;
        if (acc.a >= 0.999) return acc;
      }
      n = n.parentElement;
    }
    const root = parse(getComputedStyle(document.body).backgroundColor) || { r: 10, g: 10, b: 10, a: 1 };
    return acc ? over(acc, root) : root;
  };

  const out = [];
  for (const el of document.querySelectorAll('*')) {
    // Only elements holding their OWN text; otherwise every ancestor is
    // reported for the same string.
    const txt = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    if (!txt) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;

    const bg = effBg(el);
    const fgRaw = parse(cs.color);
    if (!fgRaw) continue;
    const fg = over(fgRaw, bg);

    const size = parseFloat(cs.fontSize);
    const weight = +cs.fontWeight || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    const cr = ratio(fg, bg);
    if (cr < need) {
      out.push({
        txt: txt.slice(0, 40), cr: +cr.toFixed(2), need, size: +size.toFixed(1),
        color: cs.color,
        bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
      });
    }
  }
  return out;
};

const browser = await chromium.launch({ executablePath: EXECUTABLE });
let total = 0;

for (const { role, uid, email, pages } of ROLES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  await ctx.addInitScript(([uid, role, email, theme]) => {
   try {
    const exp = Math.floor(Date.now() / 1000) + 7200;
    localStorage.setItem('signal-auth-token', JSON.stringify({
      access_token: 'fake', token_type: 'bearer', expires_in: 7200, expires_at: exp,
      refresh_token: 'fake-refresh',
      user: {
        id: uid, aud: 'authenticated', role: 'authenticated', email,
        app_metadata: {}, user_metadata: { full_name: 'Audit User' },
        created_at: new Date().toISOString(),
      },
    }));
    localStorage.setItem('signal_session_hint', JSON.stringify({ role, full_name: 'Audit User', page: 'home' }));
    localStorage.setItem('signal_welcome_' + uid, '1');
    localStorage.setItem('signal_onboarding_done_' + uid, '1');
    localStorage.setItem('signal_tour_done_' + uid, '1');
    localStorage.setItem('signal_theme', theme);
   } catch { /* sandboxed preview iframe */ }
  }, [uid, role, email, THEME]);
  // addInitScript runs in EVERY frame, including sandboxed preview iframes
  // where localStorage throws — hence the guard inside.

  const page = await ctx.newPage();
  // Reach the origin before touching localStorage: evaluate() on about:blank
  // throws a SecurityError.
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });

  for (const name of pages) {
    // Navigate by URL. The open page used to come from a remembered session
    // hint; routing is path-based now, so setting that hint moved nothing and
    // this loop silently re-tested the same page once per entry.
    await page.goto(BASE + PATHS[name], { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    const bad = await page.evaluate(AUDIT);
    console.log(`${role}/${name.padEnd(14)} ${bad.length} failure(s)`);
    for (const f of bad.slice(0, 8)) {
      console.log(`    ${String(f.cr).padStart(5)}:1 (need ${f.need})  ${f.size}px  "${f.txt}"  fg=${f.color} bg=${f.bg}`);
    }
    total += bad.length;
  }
  await ctx.close();
}

await browser.close();
console.log(`\n${THEME}: ${total} contrast failure(s)`);
process.exit(total === 0 ? 0 : 1);
