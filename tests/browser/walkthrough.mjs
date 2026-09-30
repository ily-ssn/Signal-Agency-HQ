/**
 * Walkthrough: use the whole dashboard as a creator and as an admin.
 *
 * Every page in both navs, at desktop and phone width, against an in-memory
 * stand-in for Supabase holding realistic TEST data (fixed fixture people,
 * example.invalid emails). Records crashes, console errors, error screens,
 * sideways scroll, and requests the app made that the backend refused.
 *
 * Nothing leaves the machine. Run: node tests/browser/walkthrough.mjs
 * (SHOTS=dir to save a screenshot of every page).
 */
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5199';
const SHOTS = process.env.SHOTS;
const ONLY = process.env.ONLY; // 'creator' | 'staff'
const C = '00000000-0000-4000-a000-00000000000a';
const C2 = '00000000-0000-4000-a000-00000000000b';
const STAFF = '00000000-0000-4000-a000-00000000005f';
const EI = '00000000-0000-4000-a000-0000000000e1';
const O1 = '00000000-0000-4000-a000-0000000000c1';
const O2 = '00000000-0000-4000-a000-0000000000c2';
const CC1 = '00000000-0000-4000-a000-0000000000d1';
const CC2 = '00000000-0000-4000-a000-0000000000d2';
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return key(d); };
const ts = n => new Date(Date.now() + n * 86400000).toISOString();
const APPL = '00000000-0000-4000-a000-0000000000a7';
const PX = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#c96"/></svg>');

const ada = { id: C, full_name: 'Ada Creator', username: 'ada', email: 'ada@example.invalid', role: 'creator', approval_status: 'approved',
  welcomed_at: ts(-30), instagram_handle: 'ada.makes', tiktok_handle: 'adamakes', niche: 'Beauty', niches: ['Beauty', 'Lifestyle'], location: 'United Kingdom',
  bio: 'Honest skincare for sensitive skin.', avatar_url: PX, instagram_followers: 48200, tiktok_followers: 120500, joined_at: ts(-90),
  membership: 'managed', signal_stage: 'core', media_kit: { rates: { instagram_reel: 90000 } },
  signal_need: 'I get views but not much engagement, and I want my first fashion brand deal.', support_interests: ['brand_deals', 'engagement'], support_other: null, signal_need_updated_at: ts(-5) };
const bea = { id: C2, full_name: 'Bea Busy', username: 'bea', email: 'bea@example.invalid', role: 'creator', approval_status: 'approved', welcomed_at: ts(-10),
  instagram_handle: 'bea.moves', niche: 'Fitness', niches: ['Fitness'], location: 'Ireland', joined_at: ts(-40), signal_stage: 'trial' };
const shayne = { id: STAFF, full_name: 'Shayne Lewis', email: 'shayne@example.invalid', role: 'owner', approval_status: 'approved', welcomed_at: ts(-100), avatar_url: PX, staff_title: 'Manager' };
const eirine = { id: EI, full_name: 'Eirine Colleague', email: 'eirine@example.invalid', role: 'admin', approval_status: 'approved', welcomed_at: ts(-100) };

const DB = {
  profiles: [ada, bea, shayne, eirine,
    { id: APPL, full_name: 'Ana Applicant', username: 'ana', email: 'ana@example.invalid', role: 'creator', approval_status: 'pending', instagram_handle: 'ana.films', niche: 'Fashion', niches: ['Fashion'] }],
  creator_support: [],
  opportunities: [
    { id: O1, brand_name: 'Glow Co', title: 'Spring Serum', status: 'published', visibility: 'roster', stage: 'production', deadline: day(20), campaign_start: day(-2), campaign_end: day(10), content_deadline: day(0), expected_live_date: day(2), budget_pence: 500000, description: 'Launch of a gentle serum.', deliverables: [{ type: 'IG Reel', quantity: 1 }], categories: ['Beauty'], created_at: ts(-10), published_at: ts(-9) },
    { id: O2, brand_name: 'Stride', title: 'Autumn Run Club', status: 'published', visibility: 'roster', stage: 'matching', deadline: day(14), campaign_start: day(15), campaign_end: day(30), created_at: ts(-3), published_at: ts(-3), categories: ['Fitness'] },
  ],
  campaign_creators: [
    { id: CC1, opportunity_id: O1, creator_id: C, state: 'in_production', fee_pence: 90000, currency: 'GBP', commission_pct: 20, content_deadline: day(0), live_date: day(2), deliverables_json: [{ label: 'IG Reel', quantity: 1 }], payment_state: 'not_invoiced', created_at: ts(-8), updated_at: ts(-1), agreement_state: 'signed' },
    { id: CC2, opportunity_id: O2, creator_id: C2, state: 'shortlisted', created_at: ts(-2), updated_at: ts(-2) },
  ],
  content_approvals: [
    { id: 'ca1', campaign_creator_id: CC1, creator_id: C, status: 'revision_requested', version: 1, content_url: 'https://example.invalid/v1', caption: 'First cut', feedback: 'Show the texture closer, please.', submitted_at: ts(-1), created_at: ts(-1) },
  ],
  notifications: [
    { id: 'n1', user_id: C, type: 'deal', title: 'Changes requested on Spring Serum', message: 'Glow Co asked for a closer shot.', is_read: false, action_label: 'Open', action_page: 'content', created_at: ts(-0.2) },
    { id: 'n2', user_id: STAFF, type: 'warning', title: 'New application', message: 'Cara Candidate applied.', is_read: false, action_label: 'Review', action_page: 'registrations', created_at: ts(-0.1) },
  ],
  comms_messages: [
    { id: 'm1', thread_id: C, sender_id: C, recipient_id: STAFF, body: 'Hi, when is my payout?', is_read: true, created_at: ts(-1) },
    { id: 'm2', thread_id: C, sender_id: STAFF, recipient_id: C, body: 'It goes out Friday.', is_read: false, created_at: ts(-0.5) },
  ],
  pending_registrations: [
    { id: 'pr1', user_id: 'fe000000-0000-4000-a000-000000000001', email: 'cara@example.invalid', full_name: 'Cara Candidate', display_name: 'Cara', status: 'pending', signal_need: 'I struggle with editing and want help presenting myself professionally.', support_interests: ['video_editing', 'portfolio', 'other'], support_other: 'Podcast help', instagram_handle: 'cara.cooks', primary_platform: 'Instagram', oauth_provider: 'google', created_at: ts(-3), submitted_at: ts(-3) },
    { id: 'pr3', user_id: APPL, email: 'ana@example.invalid', full_name: 'Ana Applicant', display_name: 'Ana', status: 'draft', country: 'United Kingdom',
      bio: 'Everyday fashion on a budget.', primary_niche: 'Fashion', niches: ['Fashion'], instagram_handle: 'ana.films', primary_platform: 'Instagram', instagram_followers: 1234567, average_views: 52000, audience_gender_split: '80% women 20% men', audience_countries: ['United Kingdom', 'Ireland'],
      adult_confirmed_at: ts(-1), terms_accepted_at: ts(-1), review_consent_at: ts(-1), support_interests: [], created_at: ts(-1) },
    { id: 'pr2', user_id: C, email: 'ada@example.invalid', full_name: 'Ada Creator', status: 'approved', reviewed_by: STAFF, created_at: ts(-90) },
  ],
  content_slots: [
    { id: 's1', creator_id: C, format: 'tiktok_video', goes_live_on: day(6), concept: 'Morning routine', forecast_low: 20000, forecast_high: 45000, open_to_partner: true, price_pence: null, currency: 'GBP', category: 'Beauty', commercial_format: 'open', status: 'planned', created_at: ts(-2) },
    { id: 's2', creator_id: C, format: 'instagram_reel', goes_live_on: day(-9), concept: 'Night routine', forecast_low: 10000, forecast_high: 20000, open_to_partner: true, currency: 'GBP', commercial_format: 'open', status: 'posted', created_at: ts(-20) },
  ],
  growth_requests: [{ id: 'g1', creator_id: C, kind: 'content_feedback', message: 'Can you look at my hooks?', status: 'open', created_at: ts(-2) }],
  creator_metrics: [{ id: 'cm1', creator_id: C, platform: 'instagram', metric: 'followers', value: 48200, status: 'verified', updated_at: ts(-20), created_at: ts(-20) }],
  todos: [],
  playbook_entries: [
    { id: 'pb1', slug: 'applications', title: 'Judging an application', prompt: 'What makes you say yes?', body: 'Rate card required.', position: 10, updated_at: ts(-3), updated_by: STAFF },
    { id: 'pb2', slug: 'voice', title: 'How Signal talks', prompt: 'Tone with creators.', body: '', position: 30, updated_at: ts(-3), updated_by: null },
  ],
  playbook_questions: [{ id: 'pq1', question: 'Do we allow perpetual usage?', asked_by: EI, answered: false, created_at: ts(-1) }],
  saved_replies: [{ id: 'r1', title: 'Welcome', body: 'Hi {first_name}, welcome to Signal!', created_by: STAFF, updated_at: ts(-5) }],
  bug_reports: [{ id: 'b1', kind: 'error', message: 'Example fault', status: 'new', user_email: 'ada@example.invalid', created_at: ts(-1), url: '/dashboard' }],
  invoices: [], invoice_lines: [], creator_payouts: [{ id: 'p1', campaign_creator_id: CC1, creator_id: C, gross_fee_pence: 90000, commission_pct: 20, commission_pence: 18000, net_pence: 72000, currency: 'GBP', status: 'owed', due_on: day(3), created_at: ts(-1) }],
  audit_log: [], creator_evidence: [], email_outbox_status: [], airtable_sync_status: [], airtable_invites: [],
};
// Views over the same data.
const view = {
  staff_applications: () => DB.pending_registrations,
  my_application: () => DB.pending_registrations.filter(r => r.user_id === ME),
  staff_campaigns: () => DB.opportunities,
  open_opportunities: () => DB.opportunities,
  staff_campaign_creators: () => DB.campaign_creators,
  creator_roster: () => DB.profiles.filter(p => p.role === 'creator'),
};
let ME = C;

function calendarRows(creator) {
  const rows = [];
  for (const cc of DB.campaign_creators) {
    if (!['selected', 'in_production', 'delivered', 'live'].includes(cc.state)) continue;
    if (creator && cc.creator_id !== creator) continue;
    const o = DB.opportunities.find(x => x.id === cc.opportunity_id); const p = DB.profiles.find(x => x.id === cc.creator_id);
    const t = `${o.brand_name} — ${o.title}`; const page = ME === C ? 'deals' : 'campaigns';
    rows.push({ kind: 'campaign', starts_on: o.campaign_start, ends_on: o.campaign_end, creator_id: p.id, creator_name: p.full_name, title: t, detail: 'On campaign', booked: true, page, ref_id: cc.id });
    rows.push({ kind: 'content_due', starts_on: cc.content_deadline, ends_on: cc.content_deadline, creator_id: p.id, creator_name: p.full_name, title: t, detail: 'Content due', booked: true, page, ref_id: cc.id });
    rows.push({ kind: 'goes_live', starts_on: cc.live_date, ends_on: cc.live_date, creator_id: p.id, creator_name: p.full_name, title: t, detail: 'Goes live', booked: true, page, ref_id: cc.id });
  }
  for (const s of DB.content_slots) if (!creator || s.creator_id === creator)
    rows.push({ kind: s.status === 'booked' ? 'slot_booked' : 'slot_planned', starts_on: s.goes_live_on, ends_on: s.goes_live_on, creator_id: s.creator_id, creator_name: 'Ada Creator', title: s.concept, detail: 'Open slot', booked: false, page: ME === C ? 'slots' : 'slot-inventory', ref_id: s.id });
  if (ME !== C) rows.push({ kind: 'payout_due', starts_on: day(3), ends_on: day(3), creator_id: C, creator_name: 'Ada Creator', title: 'Payout', detail: 'Payout due', booked: false, page: 'payouts', ref_id: 'p1' });
  return rows;
}

function rpc(name, args) {
  switch (name) {
    case 'my_welcome': return [{ approver_name: 'Shayne Lewis', approver_avatar: PX, approver_title: 'Manager', approved_at: ts(-90) }];
    case 'signal_calendar': return calendarRows(ME === C ? C : args.p_creator);
    case 'support_staff_cards': return [{ id: STAFF, name: 'Shayne Lewis', avatar_url: PX, title: 'Manager' }];
    case 'staff_queue_counts': return { registrations: { n: 1, oldest: ts(-3) }, approval: { n: 1, oldest: ts(-1) }, 'growth-inbox': { n: 1, oldest: ts(-2) }, comms: { n: 1, oldest: ts(-1) }, bugs: { n: 1, oldest: ts(-1) }, roster: { n: 0 }, email: { n: 0 }, airtable: { n: 0 }, 'deal-cards': { n: 0 }, stale_figures: { n: 1 }, payouts: { n: 1, overdue: 0, undated: 0, next_due: day(3), oldest: ts(-1) } };
    case 'deal_card_list': return [{ id: 'dc1', title: 'Summer glow', status: 'proposed', turn: 'creator', version: 1, brand_company: 'Glow Co', brand_contact: 'Jo', terms: { fee_pence: 120000, currency: 'GBP', deliverables: [{ kind: 'instagram_reel', qty: 1 }], revisions: 1, deadline: day(12), usage_organic: true, usage_paid: false, usage_months: 3, exclusivity_category: null, exclusivity_days: 0, payment_days: 30 }, creator: { name: 'Ada Creator', username: 'ada', avatar_url: PX }, creator_id: C, slot: null, events: [], created_at: ts(-1), updated_at: ts(-1) }];
    case 'slot_inventory': return DB.content_slots.map(s => ({ ...s, creator_name: 'Ada Creator', username: 'ada', proposals: 0 }));
    case 'creator_timeline': return [{ at: ts(-1), kind: 'application.submitted', detail: {}, actor: null }];
    case 'touch_presence': return [];
    case 'deal_card_respond': { const c = rpc('deal_card_list')[0]; return { ...c, status: args.p_action === 'accept' ? 'agreed' : args.p_action === 'decline' ? 'declined' : 'countered', turn: args.p_action === 'counter' ? 'brand' : null, version: c.version + 1 }; }
    case 'slot_measure': { const x = DB.content_slots.find(q => q.id === args.p_id); Object.assign(x, { post_url: args.p_url, actual_views: args.p_views, status: args.p_views ? 'measured' : x.status }); return x; }
    case 'slot_save': { const row = { id: `s${Date.now()}`, creator_id: C, format: args.p_format, goes_live_on: args.p_goes_live_on, concept: args.p_concept, forecast_low: args.p_low, forecast_high: args.p_high, open_to_partner: args.p_open, currency: 'GBP', commercial_format: args.p_commercial ?? 'open', category: args.p_category, status: 'planned', created_at: new Date().toISOString() }; DB.content_slots.push(row); return row; }
    case 'slot_cancel': return null;
    case 'public_track_record': return { completed: 3, active: 1, brands: 2, rehired: 1, deal_cards: 1, member_since: 2026 };
    default: return null;
  }
}

function filterRows(rows, url) {
  let out = rows;
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'or', 'and', 'on_conflict', 'columns'].includes(k)) continue;
    const m = v.match(/^(eq|neq|in|is|gte|lte|gt|lt|not\.is|ilike)\.(.*)$/); if (!m) continue;
    const [, op, raw] = m; const col = k.split('.').pop();
    out = out.filter(r => {
      const x = r[col];
      if (!(col in r) && op !== 'is' && op !== 'not.is') return true; // column unknown to the fixture: don't filter
      switch (op) {
        case 'eq': return String(x) === raw;
        case 'neq': return String(x) !== raw;
        case 'in': return raw.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/"/g, '')).includes(String(x));
        case 'is': return raw === 'null' ? x == null : String(x) === raw;
        case 'not.is': return x != null;
        default: return true;
      }
    });
  }
  const lim = Number(url.searchParams.get('limit')); if (lim) out = out.slice(0, lim);
  return out;
}
// PostgREST-style joins: `alias:table!fk_column(...)` and `opportunities(...)`.
function embed(table, rows, select) {
  if (!select) return rows;
  const joins = [...select.matchAll(/(?:(\w+):)?(\w+)!(\w+)\(([^()]*(?:\([^()]*\))?[^()]*)\)/g)];
  return rows.map(r => {
    const o = { ...r };
    for (const [, alias, t, fk, inner] of joins) {
      const col = fk.endsWith('_fkey') ? fk.replace(`${table}_`, '').replace(/_fkey$/, '') : fk;
      const target = (DB[t] ?? []).find(x => x.id === r[col]);
      let v = target ?? null;
      if (v && /opportunities\(/.test(inner)) v = { ...v, opportunities: DB.opportunities.find(x => x.id === v.opportunity_id) };
      o[alias ?? t] = v;
    }
    if (table === 'campaign_creators' && /(^|,)\s*opportunities/.test(select)) o.opportunities = DB.opportunities.find(x => x.id === r.opportunity_id);
    return o;
  });
}

const AI_CALLS = [];
function aiReply(path, body) {
  if (path === '/api/ai/vision') return { ok: true, provider: 'gemini', data: { platform: 'instagram', followers: 51200, avg_views: 18300, avg_reach: 22000, engagement_rate: 4.3,
    audience_gender: { female: 71, male: 28, other: 1 }, audience_age: '18–24 38%, 25–34 41%', audience_countries: [{ country: 'United Kingdom', pct: 62 }, { country: 'Ireland', pct: 9 }], unsure: ['Reach was partly cropped'] } };
  if (path === '/api/ai/staff') switch (body.task) {
    case 'ask_staff': return { ok: true, data: { answer: 'The Playbook says: reply within one working day.', covered: true, page: 'comms' } };
    case 'application_readout': return { ok: true, data: { summary: 'Cara makes cooking reels for UK students.', strengths: ['Clear audience'], flags: ['No rate card'], playbook: [] } };
    case 'draft_decision': return { ok: true, data: { message: 'Hi Cara, thanks for applying…' } };
    case 'suggest_reply': return { ok: true, data: { reply: 'Hi Ada — it goes out Friday.', needs_owner: false } };
    case 'catch_up': return { ok: true, data: { asked: ['Payout date'], promised: ['Friday'], open: [] } };
    case 'brief_check': return { ok: true, data: { missing: ['Usage length'], vague: [], questions: ['Can I post a Story too?'] } };
    case 'content_review': return { ok: true, data: { checks: [{ label: 'Marked as an ad', ok: false, note: 'Add #ad' }], feedback: 'Please add #ad at the start.' } };
    case 'roster_search': return { ok: true, data: { niches: ['Beauty'], countries: ['United Kingdom'], platforms: [], min_followers: null, max_followers: 200000, free_from: null, free_to: null, text: null } };
    case 'explain_deal_staff': return { ok: true, data: { changed: ['Fee unchanged'], playbook: ['The Playbook doesn’t cover this'], ask_brand: ['Paid usage length?'] } };
    case 'chase_draft': return { ok: true, data: { subject: 'Your payment', message: 'Hi Ada, £720.00 is on its way.' } };
    case 'report_writeup': return { ok: true, data: { summary: 'The campaign went live.', highlights: [] } };
    case 'briefing': return { ok: true, data: { headline: 'One application waiting.', first: ['Review Cara'], also: [] } };
    case 'support_summary': return { ok: true, data: { goal: 'A polished portfolio and steady brand work', pain_point: 'Editing takes her too long', focus: 'Editing support and a portfolio page' } };
    default: return { ok: false, error: 'Unknown task.' };
  }
  if (path === '/api/ai/task') return { ok: true, data: { rationale: 'Beauty audience in the UK.' } };
  if (path === '/api/ai/apply-coach') return { ok: true, data: { tips: [{ field: 'rate_card', tip: 'Add a rate card so a manager can see where you start.' }] } };
  switch (body.task) {
    case 'explain_brief': return { ok: true, provider: 'openrouter', data: { summary: 'Glow Co wants one Instagram Reel about their serum.', make: ['1 Instagram Reel'], due: 'Content today; live in 2 days', must_include: ['Mention it is fragrance-free'], avoid: ['Medical claims'], rights: 'Organic use only.' } };
    case 'ask_campaign': return { ok: true, data: body.input.question.includes('hotel') ? { answer: 'The brief doesn’t say — your manager can answer.', found: false } : { answer: 'Content is due today.', found: true } };
    case 'hook_ideas': return { ok: true, data: { ideas: [{ hook: 'My skin hated every serum. Until this.', angle: 'Relatable problem first' }] } };
    case 'check_submission': return { ok: true, data: { checks: [{ label: 'Marked as an ad', ok: /#ad/i.test(body.input.caption ?? ''), note: 'UK rules need paid posts labelled.' }, { label: 'Mentions fragrance-free', ok: false, note: 'Not in the caption yet.' }] } };
    case 'revision_checklist': return { ok: true, data: { items: ['Film the texture closer', 'Keep the product label in shot'] } };
    case 'explain_deal': return { ok: true, data: { plain: ['£1,200 for one Instagram Reel.', 'They can use it organically for 3 months.'], changed: [], watch: body.input.clashes ?? [] } };
    case 'slot_ideas': return { ok: true, data: { ideas: [{ concept: 'Sensitive-skin morning routine', why: 'Your routines outperform' }] } };
    case 'kit_feedback': return { ok: true, data: { tips: ['Say who your audience is — age and where they are.'] } };
    case 'ask_signal': return { ok: true, data: { answer: 'Your £720 for Spring Serum is due in 3 days.', page: 'earnings', handoff: false } };
    default: return { ok: false, error: 'Unknown task.' };
  }
}

const findings = [];
const note = (who, page, what) => { findings.push(`[${who}] ${page}: ${what}`); };

async function session(uid, viewport) {
  ME = uid;
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(u => {
    try { localStorage.length; } catch { return; }
    const far = Math.floor(Date.now() / 1000) + 86400;
    localStorage.setItem('signal-auth-token', JSON.stringify({ access_token: 't', refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: far, user: { id: u, email: 'x@example.invalid', aud: 'authenticated' } }));
    localStorage.setItem('signal_consent', JSON.stringify({ analytics: false, v: 1, at: 'x' }));
    for (const k of ['welcome', 'onboarding_done', 'tour_done']) localStorage.setItem(`signal_${k}_${u}`, '1');
  }, uid);
  const page = await ctx.newPage();
  const state = { page: '', who: uid === C ? 'creator' : 'admin' };
  page.on('pageerror', e => note(state.who, state.page, `CRASH ${String(e).slice(0, 200)}`));
  page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/Failed to load resource|ERR_|net::|posthog|sentry|favicon|google|WebSocket/i.test(t)) note(state.who, state.page, `console: ${t.slice(0, 200)}`); } });
  await page.route('**/api/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/admin/health') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ airtable: { ok: true, note: 'ok' }, email: { ok: true, note: 'ok' }, crons: { ok: true, note: 'ok' }, ai: { ok: true, note: 'ok' } }) });
    if (u.pathname.startsWith('/api/crm/')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ records: [], offset: null }) });
    if (u.pathname.startsWith('/api/ai/')) {
      const body = r.request().postDataJSON() ?? {};
      AI_CALLS.push([u.pathname, body.task ?? null, body]);
      const out = aiReply(u.pathname, body);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/auth/v1/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/factors') && r.request().method() === 'POST') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'f1', type: 'totp', totp: { qr_code: PX, secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://x' } }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: uid, email: 'x@example.invalid', aud: 'authenticated', factors: [] }) });
  });
  await page.route('**/storage/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"Key":"x"}' }));
  await page.route('**/rest/v1/**', r => {
    const req = r.request(); const url = new URL(req.url());
    const single = req.headers()['accept']?.includes('vnd.pgrst.object');
    const json = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'content-range': `0-0/${Array.isArray(b) ? b.length : 1}` }, body: JSON.stringify(b) });
    const m = url.pathname.match(/\/rpc\/(\w+)$/);
    if (m) return json(rpc(m[1], req.postDataJSON() ?? {}));
    const table = url.pathname.split('/').pop();
    if (req.method() === 'POST') { const b = req.postDataJSON(); const rows = (Array.isArray(b) ? b : [b]).map((x, i) => ({ id: `new-${Date.now()}-${i}`, created_at: new Date().toISOString(), ...x })); (DB[table] ??= []).push(...rows); return json(single ? rows[0] : rows, 201); }
    if (req.method() === 'PATCH') { const rows = filterRows(DB[table] ?? [], url); const b = req.postDataJSON(); rows.forEach(x => Object.assign(x, b)); if (single) return json(rows[0] ?? null); return /return=representation/.test(req.headers()['prefer'] ?? '') ? json(rows) : r.fulfill({ status: 204, body: '' }); }
    if (req.method() === 'DELETE') { const rows = new Set(filterRows(DB[table] ?? [], url)); DB[table] = (DB[table] ?? []).filter(x => !rows.has(x)); return r.fulfill({ status: 204, body: '' }); }
    // Row security, where it changes what a page sees: an applicant reads only their own application.
    const own = table === 'pending_registrations' && ![STAFF, EI].includes(uid) ? (DB[table] ?? []).filter(r => r.user_id === uid) : null;
    const src = own ?? (view[table] ? view[table]() : DB[table]);
    if (!src) { return json(single ? null : []); }
    let rows = embed(table, filterRows(src, url), url.searchParams.get('select'));
    if (table === 'profiles' && single) return json(rows.find(x => x.id === (url.searchParams.get('id') ?? '').replace('eq.', '')) ?? DB.profiles.find(p => p.id === uid));
    return json(single ? (rows[0] ?? null) : rows);
  });
  return { ctx, page, state };
}

import { readFileSync } from 'node:fs';
const perm = readFileSync(new URL('../../src/lib/permissions.ts', import.meta.url), 'utf8');
const ids = block => [...perm.slice(perm.indexOf(block)).split('];')[0].matchAll(/id: '([a-z-]+)'/g)].map(m => m[1]);
const slugSrc = readFileSync(new URL('../../src/lib/router.ts', import.meta.url), 'utf8');
const slugOf = id => { const m = slugSrc.match(new RegExp(`(?:'${id}'|\\b${id}):\\s*'([^']*)'`)); return m ? m[1] : id; };

/**
 * Press every button on the page that is not navigation, sign-out or
 * destructive, filling any empty field first, and record what breaks.
 */
const SKIP = /sign out|log out|delete|remove|decline|withdraw|reset|revoke|danger|mark all|clear read|download|print|google|copy/i;
async function monkey(page, state, who, url) {
  const base = state.page;
  for (let i = 0; i < 40; i++) {
    const main = page.locator('main, [role="main"], .page-pad').first();
    const buttons = main.locator('button:visible:enabled');
    const n = await buttons.count().catch(() => 0);
    if (i >= n) break;
    const btn = buttons.nth(i);
    const label = ((await btn.getAttribute('aria-label').catch(() => null)) || (await btn.innerText().catch(() => '')) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!label || SKIP.test(label)) continue;
    // Fill empty text fields so submit buttons have something to submit.
    for (const f of await main.locator('input[type="text"]:visible:enabled, input:not([type]):visible:enabled, textarea:visible:enabled').all()) {
      if (!(await f.inputValue().catch(() => 'x'))) await f.fill('Walkthrough test text').catch(() => {});
    }
    state.page = `${base} › "${label}"`;
    await btn.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(350);
    const body = (await page.textContent('body').catch(() => '')) ?? '';
    if (/Something went wrong|hit a snag/i.test(body)) note(who, state.page, 'ERROR SCREEN after click');
    await page.keyboard.press('Escape').catch(() => {});
    if (page.url() !== url) { await page.goto(url, { waitUntil: 'networkidle' }).catch(() => {}); await page.waitForTimeout(500); }
  }
  state.page = base;
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

// ── Your look, countries/cities, languages (LOOKS=1) ────────────────────────
if (process.env.LOOKS) {
  const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
  { const { ctx, page } = await session(C, { width: 1280, height: 900 });
    await page.goto(`${BASE}/dashboard/settings`, { waitUntil: 'networkidle' }); await page.waitForTimeout(900);
    const look = page.getByRole('region', { name: 'Your look' });
    await look.scrollIntoViewIfNeeded();
    await look.getByRole('radio', { name: 'Ocean' }).click(); await page.waitForTimeout(200);
    const v = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); return [s.getPropertyValue('--accent').trim(), s.getPropertyValue('--on-accent').trim()]; });
    check('picking a colour changes the whole dashboard at once', v[0] === '#2563eb' && v[1] === '#ffffff', v.join(' '));
    await look.getByRole('combobox').selectOption('dm-sans'); await page.waitForTimeout(300);
    check('…and the font', (await page.evaluate(() => getComputedStyle(document.body).fontFamily)).includes('DM Sans'));
    await look.getByRole('button', { name: /Save my look/ }).click(); await page.waitForTimeout(500);
    check('it saves to their account', ada.ui_prefs?.accent === '#2563eb' && ada.ui_prefs?.font === 'dm-sans', JSON.stringify(ada.ui_prefs));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/look-settings.png` });
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' }); await page.waitForTimeout(900);
    check('…and it is still theirs after a reload', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())) === '#2563eb');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/look-home.png` });
    await ctx.close(); }
  { const { ctx, page } = await session(APPL, { width: 390, height: 844 });
    const r = DB.pending_registrations.find(x => x.user_id === APPL); r.country = null; r.city = null; r.status = 'draft'; r.languages = [];
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    // Step 1: the phone's dialling code fills the country and its capital.
    await page.getByRole('button', { name: /^Code/ }).first().click();
    await page.waitForTimeout(300);
    await page.keyboard.type('Alger'); await page.waitForTimeout(300);
    await page.getByRole('option', { name: /Algeria/ }).first().click().catch(e => check('dial picker has Algeria', false, String(e).slice(0, 80)));
    await page.waitForTimeout(400);
    const body = await page.textContent('body');
    check('picking the phone country fills the country and its capital', /Algeria/.test(body) && /Algiers/.test(body), body.slice(0, 0));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-country.png`, fullPage: true });
    await ctx.close(); }
  let fails = 0;
  for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
  for (const f of findings) console.log(`  FINDING ${f}`);
  console.log(`\n  ${out.length - fails}/${out.length}`);
  await browser.close(); process.exit(fails || findings.length ? 1 : 0);
}

// ── What a creator needs from Signal, end to end (NEEDS=1) ──────────────────
if (process.env.NEEDS) {
  const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
  const appRow = () => DB.pending_registrations.find(r => r.user_id === APPL);

  // 1. The applicant reaches the last step
  { const { ctx, page } = await session(APPL, { width: 390, height: 844 });
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    let audienceDone = false;
    for (let i = 0; i < 8 && !(await page.getByText('What you need', { exact: false }).count() && await page.getByRole('button', { name: /Submit application/ }).count()); i++) {
      if (!audienceDone && await page.getByText('Your own figures are fine here').count()) {
        audienceDone = true;
        const vals = await page.locator('input').evaluateAll(els => els.map(e => e.value));
        check('big numbers show commas', vals.includes('1,234,567') && vals.includes('52,000'), vals.filter(Boolean).slice(0, 8).join(' | '));
        check('an old “80% women 20% men” reads into the gender inputs', vals.includes('80') && vals.includes('20'));
        check('countries are real, picked countries', (await page.getByText('United Kingdom', { exact: true }).count()) >= 1 && (await page.getByRole('combobox').count()) >= 1);
        await page.locator('#app-gender-women').fill('79'); await page.locator('#app-gender-other').fill('1');
        await page.locator('#app-countries-search').fill('fra'); await page.waitForTimeout(300);
        await page.getByRole('option', { name: /France/ }).click(); await page.waitForTimeout(200);
        // Only the country list's own options — the language picker's <select> has native options too.
        check('the country list closes after a pick, so it can’t cover Continue', (await page.locator('[role="listbox"] [role="option"]').count()) === 0);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/audience-step.png`, fullPage: true });
      }
      await page.getByRole('button', { name: /^Continue/ }).click().catch(() => {}); await page.waitForTimeout(600);
    }
    check('the picked country is saved as a name, with the others', JSON.stringify(appRow().audience_countries) === JSON.stringify(['United Kingdom', 'Ireland', 'France']), JSON.stringify(appRow().audience_countries));
    check('gender saves as readable text', appRow().audience_gender_split === '79% women, 20% men, 1% other', appRow().audience_gender_split);
    check('numbers save without commas', appRow().instagram_followers === 1234567);
    check('the application ends with “what you need”', (await page.getByText('Before you finish — tell us what would genuinely make Signal useful to you.').count()) === 1);
    check('…financial support is never promised', (await page.getByText('Financial / production support where eligible').count()) === 1);
    await page.getByRole('button', { name: /Submit application/ }).click(); await page.waitForTimeout(500);
    check('submitting without the answer is stopped, with a reason', (await page.getByText('Tell us, in a sentence, the one thing you need most from Signal.').count()) >= 1 && appRow().status === 'draft');
    await page.locator('[data-field="signal_need"], textarea').last().fill('I need help improving engagement and landing fashion brand deals.');
    for (const l of ['Brand deals / paid opportunities', 'Improving engagement', 'Other']) await page.getByRole('checkbox', { name: l, exact: true }).click();
    await page.getByRole('button', { name: /Submit application/ }).click(); await page.waitForTimeout(500);
    check('ticking Other asks what it is', (await page.getByText('You ticked Other — tell us briefly what it is.').count()) >= 1);
    await page.getByLabel(/Other — what is it/).fill('Help with a podcast');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/needs-apply-phone.png`, fullPage: true });
    check('phone: no sideways scroll on the last step', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.getByRole('button', { name: /Submit application/ }).click(); await page.waitForTimeout(900);
    const r = appRow();
    check('submitted, with the answer, the interests and Other saved', r.status === 'pending' && /engagement and landing fashion/.test(r.signal_need ?? '')
      && JSON.stringify(r.support_interests) === JSON.stringify(['brand_deals', 'engagement', 'other']) && r.support_other === 'Help with a podcast', JSON.stringify({ s: r.status, n: r.signal_need, i: r.support_interests, o: r.support_other }));
    await ctx.close(); }

  // 2. Management: application, then the roster
  { const { ctx, page } = await session(STAFF, { width: 1280, height: 900 });
    await page.goto(`${BASE}/dashboard/applications`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
    await page.getByRole('button', { name: 'Review application' }).first().click(); await page.waitForTimeout(900);
    const card = page.getByRole('region', { name: 'Working relationship' });
    check('the application opens with their need, in their words', (await card.getByText('“I struggle with editing and want help presenting myself professionally.”').count()) === 1);
    check('…and their support interests, Other included', (await card.getByText('Video editing').count()) === 1 && (await card.getByText('Other: Podcast help').count()) === 1);
    await card.getByRole('button', { name: /Draft summary/ }).click(); await page.waitForTimeout(600);
    check('the AI drafts the team’s summary from their words and figures', (await card.getByLabel('What we focus on first').inputValue()) === 'Editing support and a portfolio page');
    const sent = AI_CALLS.find(c => c[1] === 'support_summary')?.[2]?.input ?? {};
    check('…sending their need and interests, plus evidence', /editing/.test(sent.need) && sent.interests?.includes('Video editing') && typeof sent.context === 'object' && 'niches' in sent.context);
    await card.getByRole('button', { name: /^Save/ }).click(); await page.waitForTimeout(600);
    check('the team saves it to the creator’s record', DB.creator_support.some(x => x.focus === 'Editing support and a portfolio page'));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/needs-application.png`, fullPage: true });
    await page.getByRole('button', { name: /Read this application/ }).click(); await page.waitForTimeout(500);
    const ro = AI_CALLS.find(c => c[1] === 'application_readout')?.[2]?.input?.application ?? {};
    check('the application read-out sees what they need', /editing/.test(ro.what_they_need_from_signal ?? ''));

    await page.goto(`${BASE}/dashboard/roster`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
    check('the roster row says what they came for', (await page.getByText(/Needs:/).count()) >= 1);
    await page.getByText('Ada Creator').first().click(); await page.waitForTimeout(600);
    check('their roster record opens on it', (await page.getByRole('region', { name: 'Working relationship' }).getByText(/fashion brand deal/).count()) === 1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/needs-roster.png` });
    await page.goto(`${BASE}/dashboard/roster`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    await page.getByText('Bea Busy').first().click(); await page.waitForTimeout(600);
    check('a creator who joined before we asked degrades gracefully', (await page.getByText(/haven’t said yet/).count()) === 1);
    await ctx.close(); }

  // 3. The creator updates it; the AI takes it as context
  { const { ctx, page } = await session(C, { width: 1280, height: 900 });
    await page.goto(`${BASE}/dashboard/profile`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
    const ed = page.getByRole('region', { name: 'What you need from Signal' });
    check('their profile shows their answer', (await ed.locator('textarea').inputValue()).includes('fashion brand deal'));
    await ed.getByRole('button', { name: 'Negotiation and rates' }).click();
    await ed.getByRole('button', { name: /^Save/ }).click(); await page.waitForTimeout(600);
    check('they can update it', JSON.stringify(ada.support_interests) === JSON.stringify(['brand_deals', 'engagement', 'negotiation']));
    check('no internal notes on the creator side', (await page.getByText(/team only|What we focus on first/).count()) === 0);
    await page.goto(`${BASE}/dashboard/campaigns/${CC1}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(900);
    await page.getByRole('button', { name: /Suggest hooks/ }).click(); await page.waitForTimeout(400);
    const hp = AI_CALLS.find(c => c[1] === 'hook_ideas')?.[2]?.input?.priority;
    check('creator AI gets their priority as context', hp && /engagement/.test(hp.need) && hp.interests.includes('Improving engagement'));
    await ctx.close(); }

  let fails = 0;
  for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
  for (const f of findings) console.log(`  FINDING ${f}`);
  console.log(`\n  ${out.length - fails}/${out.length}`);
  await browser.close();
  process.exit(fails || findings.length ? 1 : 0);
}

// ── The creator AI features, used end to end (AI=1) ─────────────────────────
if (process.env.AI) {
  const out = []; const check = (n, ok, d = '') => out.push([n, ok, d]);
  const { ctx, page, state } = await session(C, { width: 1280, height: 900 });
  state.page = 'ai';
  const go = async slug => { await page.goto(`${BASE}/dashboard/${slug}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(900); };
  const region = name => page.getByRole('region', { name });

  // Campaign: explain, ask, hooks, check before submit
  await go(`campaigns/${CC1}`);
  await region('Explain this brief').getByRole('button', { name: /Explain/ }).click(); await page.waitForTimeout(500);
  check('explain this brief shows the summary', (await page.getByText('Glow Co wants one Instagram Reel about their serum.').count()) === 1);
  const briefSent = AI_CALLS.find(c => c[1] === 'explain_brief')?.[2]?.input?.brief ?? {};
  check('…built from the real campaign', briefSent.title === 'Spring Serum' && briefSent.brand === 'Glow Co', JSON.stringify(briefSent).slice(0, 160));
  const askBox = region('Ask about this campaign').locator('input').first();
  await askBox.fill('Can I film at a hotel?');
  await region('Ask about this campaign').getByRole('button', { name: /^Ask/ }).first().click().catch(() => {}); await page.waitForTimeout(500);
  check('an unanswerable question offers the manager', (await page.getByRole('button', { name: 'Ask my manager' }).count()) >= 1);
  await region('Hook ideas').getByRole('button', { name: /Suggest hooks/ }).click(); await page.waitForTimeout(400);
  check('hook ideas appear', (await page.getByText('My skin hated every serum. Until this.').count()) === 1);
  const cap = page.getByLabel(/caption/i).first();
  if (await cap.count()) {
    await cap.fill('Loving this serum');
    const sendBtn = page.getByRole('button', { name: /Send for review/ }).first();
    const disabledBefore = await sendBtn.isDisabled().catch(() => null);
    await region('Check before I submit').getByRole('button', { name: /Check/ }).click(); await page.waitForTimeout(500);
    check('check before submit flags the missing #ad', (await page.getByText('Not in the caption yet.').count()) === 1 && (await page.getByText('UK rules need paid posts labelled.').count()) === 1);
    check('…and never changes whether you can send', disabledBefore !== null && (await sendBtn.isDisabled()) === disabledBefore, `before=${disabledBefore}`);
  } else check('check before submit: caption field found', false, 'no caption field on campaign page');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-campaign.png`, fullPage: true });

  // Content: revision checklist
  await go('content');
  await page.getByRole('button', { name: /Make checklist/ }).first().click(); await page.waitForTimeout(400);
  check('feedback becomes a checklist', (await page.getByText('Film the texture closer').count()) === 1);
  check('…built from the brand’s feedback', JSON.stringify(AI_CALLS.find(c => c[1] === 'revision_checklist')?.[2] ?? {}).includes('texture closer'));

  // Proposals: explain the deal (creator only)
  await go('proposals');
  await page.getByRole('button', { name: /^Explain$/ }).first().click(); await page.waitForTimeout(500);
  check('explain this deal, in plain words', (await page.getByText('£1,200 for one Instagram Reel.').count()) === 1);
  check('…without advice to accept', (await page.getByText(/doesn’t tell you whether to accept/).count()) === 1);

  // Slots: ideas → Use this fills the planner
  await go('slots');
  await page.getByRole('button', { name: /Suggest ideas/ }).click(); await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Use this/ }).first().click(); await page.waitForTimeout(400);
  check('"Use this" starts a slot with that concept', (await page.locator('input, textarea').evaluateAll(els => els.some(e => e.value === 'Sensitive-skin morning routine'))));

  // Money: when do I get paid, and no forecast
  await go('money');
  check('when do I get paid, from the payout record', (await page.getByText(/£720\.00 .*is due by/).count()) === 1);
  check('the AI earnings forecast is gone', (await page.getByText(/forecast/i).count()) === 0);

  // Performance: in plain words (no AI)
  await go('performance');
  check('results in plain English', (await page.getByText('In plain words').count()) >= 1);

  // Media kit: suggestions
  await go('media-kit');
  await page.getByRole('button', { name: /Get suggestions/ }).click(); await page.waitForTimeout(400);
  check('kit suggestions appear', (await page.getByText('Say who your audience is — age and where they are.').count()) === 1);

  // Analytics: fill from a screenshot (fills, doesn't save)
  await go('profile');
  const fileInput = page.locator('input[type="file"][accept*="image/png"]').first();
  if (await fileInput.count()) {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const writesBefore = JSON.stringify(DB.creator_metrics);
    await fileInput.setInputFiles({ name: 'insights.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(1200);
    check('screenshot figures are filled in', await page.locator('input').evaluateAll(els => els.some(e => /51[,.]?200|51\.2k/i.test(e.value))));
    check('…with a "check, then save" note and what was unsure', (await page.getByText(/check each figure, then save/).count()) === 1 && (await page.getByText(/partly cropped/).count()) === 1);
    check('…and nothing saved yet', JSON.stringify(DB.creator_metrics) === writesBefore);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-screenshot.png` });
  } else check('screenshot button present', false, 'no image file input on profile');

  // Ask Signal from the search box
  await go('');
  await page.keyboard.press('Control+k'); await page.waitForTimeout(300);
  if (!(await page.getByPlaceholder(/ask a question/i).count())) { await page.getByRole('button', { name: /Search/ }).first().click(); await page.waitForTimeout(300); }
  await page.getByPlaceholder(/ask a question/i).fill('when do I get paid?'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  check('Ask Signal answers from their data', (await page.getByText('Your £720 for Spring Serum is due in 3 days.').count()) === 1);
  const snap = AI_CALLS.find(c => c[1] === 'ask_signal')?.[2]?.input?.snapshot ?? {};
  check('…with a snapshot of their bookings and money', Array.isArray(snap.money) && snap.money.some(m => /£720/.test(m)) && Array.isArray(snap.next_two_weeks));
  check('…and a button to the right page', (await page.getByRole('button', { name: 'Open Money' }).count()) === 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-ask.png` });
  await page.keyboard.press('Escape');

  // To-dos understand dates
  await go('');
  await page.getByLabel('Add a to-do').fill('film serum video tomorrow'); await page.getByRole('button', { name: 'Add to-do' }).click(); await page.waitForTimeout(500);
  const t = DB.todos.at(-1);
  check('a to-do "…tomorrow" is dated tomorrow', t && t.body === 'film serum video' && t.due_on === day(1), JSON.stringify(t));
  await ctx.close();

  // Staff never get the creator-only deal explainer
  const s2 = await session(STAFF, { width: 1280, height: 900 });
  await s2.page.goto(`${BASE}/dashboard/proposals-all`, { waitUntil: 'networkidle' }); await s2.page.waitForTimeout(900);
  check('staff don’t see "Explain this deal"', (await s2.page.getByRole('region', { name: 'Explain this deal' }).count()) === 0);
  await s2.ctx.close();

  let fails = 0;
  for (const [n, ok, d] of out) { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n}${!ok && d ? ` — ${d}` : ''}`); }
  for (const f of findings) console.log(`  FINDING ${f}`);
  console.log(`\n  ${out.length - fails}/${out.length}`);
  await browser.close();
  process.exit(fails || findings.length ? 1 : 0);
}

for (const [who, uid, list] of [['creator', C, ids('CREATOR_NAV')], ['admin', STAFF, ids('AGENCY_NAV')]]) {
  if (ONLY && ONLY !== who) continue;
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const { ctx, page, state } = await session(uid, vp);
    for (const id of list) {
      state.page = `${id}@${vp.width}`;
      await page.goto(`${BASE}/dashboard/${slugOf(id)}`, { waitUntil: 'networkidle' }).catch(e => note(who, state.page, `nav ${e.message.slice(0, 80)}`));
      await page.waitForTimeout(900);
      const body = (await page.textContent('body').catch(() => '')) ?? '';
      if (/Something went wrong|Signal was just updated|hit a snag|crashed/i.test(body)) note(who, state.page, 'ERROR SCREEN shown');
      if (vp.width < 500 && !(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))) note(who, state.page, `sideways scroll (${await page.evaluate(() => document.documentElement.scrollWidth)}px)`);
      if (/undefined|NaN|\[object Object\]/.test(body.replace(/<[^>]+>/g, ''))) {
        const hit = body.match(/.{0,40}(undefined|NaN|\[object Object\]).{0,40}/)?.[0];
        note(who, state.page, `suspicious text: "${hit}"`);
      }
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${who}-${id}-${vp.width}.png` });
      if (process.env.MONKEY && (vp.width === 1280 || process.env.MONKEY === 'all')) await monkey(page, state, who, `${BASE}/dashboard/${slugOf(id)}`);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(findings.length ? findings.join('\n') : 'NO FINDINGS');
console.log(`\n${findings.length} finding(s)`);
