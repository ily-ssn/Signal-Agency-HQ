/**
 * Signal — AI for creators.
 *
 * Every task here EXPLAINS, CHECKS or SUGGESTS. None of them writes to the
 * database, sends anything, sets a price, or speaks for the creator:
 *
 *   · The server owns every instruction. The client sends data, never a
 *     prompt, so nobody can talk a task out of its rules.
 *   · Personal details are scrubbed before anything leaves (scrub()): email
 *     addresses, phone numbers, card and bank numbers. Free model tiers may
 *     keep what they are sent.
 *   · Output is parsed as JSON and every field re-checked here — types,
 *     lengths, counts — so a rambling or malformed answer becomes "no
 *     suggestion this time", never broken UI.
 *   · No rates, fees or prices are ever suggested. No figures are invented:
 *     the model only reads figures it is given (or, for a screenshot, sees).
 */
import { complete, type AIImage } from './ai-providers.js';

export interface TaskResult<T> { ok: boolean; data?: T; provider?: string; error?: string }

// ── Plumbing ─────────────────────────────────────────────────────────────────

/** Remove personal details a model does not need. */
export function scrub(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b(?:GB\d{2}[A-Z]{4}\d{14}|[A-Z]{2}\d{2}[A-Z0-9]{11,30})\b/g, '[bank]')          // IBAN
    .replace(/\b\d{2}-\d{2}-\d{2}\b/g, '[bank]')                                               // sort code
    .replace(/\b(?:\d[ -]?){13,19}\b/g, '[number]')                                            // card / long numbers
    .replace(/(?:\+|\b00)\d[\d ()-]{7,}\d\b|\b0\d{3,4}[ -]?\d{3}[ -]?\d{3,4}\b/g, '[phone]');  // phones
}

/** Any value → a scrubbed, length-capped string ('' for nothing). */
function str(v: unknown, max = 1500): string {
  if (v == null) return '';
  const s = typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : JSON.stringify(v);
  return scrub(s).trim().slice(0, max);
}
function strList(v: unknown, maxItems = 20, maxLen = 300): string[] {
  return Array.isArray(v) ? v.map(x => str(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];
}

export function extractJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const c = fenced ? fenced[1] : text;
  const a = c.indexOf('{'); const b = c.lastIndexOf('}');
  if (a === -1 || b < a) return null;
  try { return JSON.parse(c.slice(a, b + 1)) as T; } catch { return null; }
}

/** Strings only, trimmed, capped — what the UI can show safely. */
function outList(v: unknown, maxItems: number, maxLen = 240): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim().slice(0, maxLen)).slice(0, maxItems) : [];
}
function outStr(v: unknown, maxLen = 600): string {
  return typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
}

const HOUSE = `You work inside Signal, a UK creator-partnership agency's dashboard, helping a creator.
Always: British English, plain words, short sentences, no emoji, no hype.
Never: suggest a rate, fee or price; invent a figure, date, brand name or term; give legal or tax advice; speak as if you were the creator's manager.
If the information you are given does not say something, say so — do not guess.
Reply with ONLY the JSON object asked for.`;

/**
 * The creator's own stated priority (055), as a personalisation signal:
 * shapes suggestions when relevant, never repeated back at them, never
 * allowed to override their real figures.
 */
function priorityNote(p: unknown): string {
  const r = (p ?? {}) as Record<string, unknown>;
  const need = str(r.need, 500);
  const interests = strList(r.interests, 16, 80);
  if (!need && !interests.length) return '';
  return `\n\nWHAT THIS CREATOR SAID THEY WANT FROM SIGNAL (use it to choose what's most useful; don't quote it back or mention it; their figures win where they disagree):\n${need ? `Need: ${need}\n` : ''}${interests.length ? `Interested in: ${interests.join(', ')}` : ''}`;
}

async function ask<T>(system: string, user: string, maxTokens = 700, images?: AIImage[]): Promise<{ json: T | null; provider: string }> {
  const r = await complete({ system: `${HOUSE}\n\n${system}`, messages: [{ role: 'user', content: user }], maxTokens, images });
  return { json: extractJson<T>(r.text), provider: r.provider };
}

const NONE = { ok: false, error: 'No suggestion this time — try again in a moment.' } as const;

// ── 1. Read an analytics screenshot ─────────────────────────────────────────

export interface ScreenshotFigures {
  platform: 'instagram' | 'tiktok' | 'youtube' | null;
  followers: number | null;
  avg_views: number | null;
  avg_reach: number | null;
  engagement_rate: number | null;
  audience_gender: { female: number; male: number; other: number } | null;
  audience_age: string | null;
  audience_countries: { country: string; pct: number }[];
  /** What the model could not read, in words, so the creator knows to check. */
  unsure: string[];
}

const num = (v: unknown, max: number): number | null => {
  let n = NaN;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') {
    // "48.2K", "1.3M", "12,400" — models copy the screen's own formatting.
    const t = v.trim().replace(/,/g, '');
    const mult = /k$/i.test(t) ? 1e3 : /m$/i.test(t) ? 1e6 : 1;
    n = Math.round(Number(t.replace(/[^\d.]/g, '')) * mult * 100) / 100;
  }
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};

export async function readAnalyticsScreenshot(image: AIImage, platformHint: string): Promise<TaskResult<ScreenshotFigures>> {
  const { json, provider } = await ask<Record<string, unknown>>(
    `Read the analytics screenshot and return the figures it SHOWS. Do not estimate, round up, or fill gaps.
JSON keys:
platform: "instagram" | "tiktok" | "youtube" | null
followers, avg_views, avg_reach: whole numbers or null ("12.4K" → 12400)
engagement_rate: percent number or null (4.2 for 4.2%)
audience_gender: {"female": n, "male": n, "other": n} percentages, or null
audience_age: text like "18–24 41%, 25–34 38%" or null
audience_countries: [{"country": "United Kingdom", "pct": 62}] up to 5, or []
unsure: short strings naming anything that was blurry, cropped or ambiguous`,
    `The creator says this is from: ${str(platformHint, 20) || 'unknown'}. Read the attached screenshot.`, 600, [image]);
  if (!json) return NONE;
  const g = json.audience_gender as Record<string, unknown> | null;
  const gender = g && typeof g === 'object'
    ? { female: num(g.female, 100) ?? 0, male: num(g.male, 100) ?? 0, other: num(g.other, 100) ?? 0 } : null;
  const plat = ['instagram', 'tiktok', 'youtube'].includes(String(json.platform)) ? json.platform as ScreenshotFigures['platform'] : null;
  return { ok: true, provider, data: {
    platform: plat,
    followers: num(json.followers, 1e9), avg_views: num(json.avg_views, 1e9), avg_reach: num(json.avg_reach, 1e9),
    engagement_rate: num(json.engagement_rate, 100),
    audience_gender: gender && gender.female + gender.male + gender.other > 0 && gender.female + gender.male + gender.other <= 101 ? gender : null,
    audience_age: outStr(json.audience_age, 200) || null,
    audience_countries: Array.isArray(json.audience_countries)
      ? (json.audience_countries as Record<string, unknown>[]).map(c => ({ country: outStr(c?.country, 60), pct: num(c?.pct, 100) ?? 0 }))
          .filter(c => c.country && c.pct > 0).slice(0, 5)
      : [],
    unsure: outList(json.unsure, 6, 120),
  } };
}

// ── 2. Application coach ─────────────────────────────────────────────────────

export async function applicationCoach(fields: Record<string, unknown>): Promise<TaskResult<{ tips: { field: string; tip: string }[] }>> {
  const allowed = ['display_name', 'bio', 'primary_platform', 'instagram_handle', 'tiktok_handle', 'youtube_handle', 'niches', 'creator_type',
    'audience_description', 'rate_card', 'previous_brands', 'dream_brands', 'excluded_categories', 'city', 'country', 'available_for_paid', 'why_signal'];
  const given = allowed.map(k => `${k}: ${str(fields[k], 600) || '(empty)'}`).join('\n');
  const { json, provider } = await ask<{ tips?: unknown }>(
    `A creator is filling in an application to join Signal. Give up to 5 short, specific tips that would make it stronger for a manager reading it.
Point at what is missing or vague. Do NOT write their answers for them and do not quote example text longer than a few words.
Do not suggest what their rates should be — only whether a rate card is present.
JSON: {"tips": [{"field": "<one of the field names>", "tip": "<one sentence>"}]}`, given);
  const tips = Array.isArray(json?.tips) ? (json!.tips as Record<string, unknown>[])
    .map(t => ({ field: allowed.includes(String(t?.field)) ? String(t.field) : '', tip: outStr(t?.tip, 200) })).filter(t => t.tip).slice(0, 5) : [];
  return tips.length ? { ok: true, provider, data: { tips } } : NONE;
}

// ── 3. Kit feedback ──────────────────────────────────────────────────────────

export async function kitFeedback(input: Record<string, unknown>): Promise<TaskResult<{ tips: string[] }>> {
  const { json, provider } = await ask<{ tips?: unknown }>(
    `Give 2–3 concrete suggestions that would make this creator's media kit clearer to a brand.
Suggestions only: never rewrite the bio for them. Refer to what is missing or unclear (audience, location, category, platforms, photo).
JSON: {"tips": ["...", "..."]}`,
    `Bio: ${str(input.bio, 400) || '(none)'}\nCategory: ${str(input.niche) || '(none)'}\nOther categories: ${strList(input.niches, 8).join(', ')}\nBased in: ${str(input.location) || '(none)'}\nPlatforms: ${strList(input.platforms, 5).join(', ') || '(none)'}\nHas a photo: ${input.has_photo ? 'yes' : 'no'}\nHas figures: ${input.has_figures ? 'yes' : 'no'}${priorityNote(input.priority)}`, 400);
  const tips = outList(json?.tips, 3, 200);
  return tips.length ? { ok: true, provider, data: { tips } } : NONE;
}

// ── 4. Explain this brief ────────────────────────────────────────────────────

export interface BriefExplained { summary: string; make: string[]; due: string; must_include: string[]; avoid: string[]; rights: string }

function briefText(b: Record<string, unknown>): string {
  return Object.entries(b ?? {}).filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => `${k}: ${str(v, 800)}`).join('\n').slice(0, 6000);
}

export async function explainBrief(brief: Record<string, unknown>): Promise<TaskResult<BriefExplained>> {
  const { json, provider } = await ask<Record<string, unknown>>(
    `Explain this campaign brief to the creator in plain English, using ONLY what it says.
JSON: {"summary": "<one sentence: who, what>", "make": ["<each deliverable>"], "due": "<dates as stated, or 'Not stated'>",
"must_include": ["..."], "avoid": ["..."], "rights": "<usage and exclusivity in plain words, e.g. 'The brand can use it as a paid ad for 3 months', or 'Not stated'>"}`,
    briefText(brief));
  if (!json) return NONE;
  const data = { summary: outStr(json.summary, 300), make: outList(json.make, 8), due: outStr(json.due, 160) || 'Not stated',
    must_include: outList(json.must_include, 10), avoid: outList(json.avoid, 10), rights: outStr(json.rights, 300) || 'Not stated' };
  return data.summary ? { ok: true, provider, data } : NONE;
}

// ── 5. Explain this deal ─────────────────────────────────────────────────────

export async function explainDeal(input: Record<string, unknown>): Promise<TaskResult<{ plain: string[]; changed: string[]; watch: string[] }>> {
  const rows = Array.isArray(input.terms) ? (input.terms as Record<string, unknown>[]).map(r => `${str(r.label, 60)}: ${str(r.value, 200)}`).join('\n') : '';
  const changes = Array.isArray(input.changes) ? (input.changes as Record<string, unknown>[]).map(r => `${str(r.label, 60)}: ${str(r.from, 120)} → ${str(r.to, 120)}`).join('\n') : '';
  const clashes = strList(input.clashes, 6);
  const { json, provider } = await ask<Record<string, unknown>>(
    `Explain a partnership proposal's terms to the creator. Explain what each term MEANS for them — not whether the fee is fair.
Never say a fee is high, low, fair or worth countering. Do not recommend accepting or declining.
JSON: {"plain": ["<one line per important term, in plain words>"], "changed": ["<what the latest counter changed, plainly>"], "watch": ["<points worth a second look, e.g. exclusivity length, paid usage, short deadlines>"]}`,
    `Terms:\n${rows}\n\nChanged in the latest version:\n${changes || '(first version)'}\n\nAlready detected clashes with their other work:\n${clashes.join('\n') || '(none)'}`);
  if (!json) return NONE;
  const data = { plain: outList(json.plain, 10), changed: outList(json.changed, 8), watch: [...clashes, ...outList(json.watch, 5)].slice(0, 8) };
  return data.plain.length ? { ok: true, provider, data } : NONE;
}

// ── 6. Ask about this campaign ───────────────────────────────────────────────

export async function askCampaign(question: string, brief: Record<string, unknown>): Promise<TaskResult<{ answer: string; found: boolean }>> {
  const q = str(question, 400);
  if (q.length < 3) return { ok: false, error: 'Ask a question first.' };
  const { json, provider } = await ask<Record<string, unknown>>(
    `Answer the creator's question using ONLY the campaign information given. If it does not answer the question, set found to false and say briefly that the brief doesn't say — their manager can answer.
JSON: {"answer": "<2–3 sentences>", "found": true|false}`,
    `Campaign:\n${briefText(brief)}\n\nQuestion: ${q}`, 400);
  if (!json) return NONE;
  return { ok: true, provider, data: { answer: outStr(json.answer, 600), found: json.found === true } };
}

// ── 7. Check before I submit ─────────────────────────────────────────────────

export interface SubmissionCheck { label: string; ok: boolean; note: string }

/** The checks that need no model — always run, and first. */
export function deterministicChecks(caption: string, url: string, platform = ''): SubmissionCheck[] {
  const c = caption.toLowerCase();
  const disclosed = /(^|\s|#)(ad|advert|advertisement|sponsored|paidpartnership|paid partnership|gifted)\b/.test(c) || /#ad\b/.test(c);
  const out: SubmissionCheck[] = [
    { label: 'Marked as an ad', ok: disclosed,
      note: disclosed ? 'The caption says it’s an ad.' : 'UK rules (ASA/CMA) need paid posts clearly labelled — “#ad” at the start of the caption is the usual way.' },
  ];
  if (url) {
    let valid = false; try { valid = ['http:', 'https:'].includes(new URL(url).protocol); } catch { /* not a URL */ }
    out.push({ label: 'Link works as a link', ok: valid, note: valid ? 'Looks like a proper link.' : 'That doesn’t look like a full link (it should start with https://).' });
    if (valid && platform) {
      const host = new URL(url).hostname;
      const fits = platform === 'instagram' ? /instagram\.com$/.test(host) : platform === 'tiktok' ? /tiktok\.com$/.test(host) : platform === 'youtube' ? /(youtube\.com|youtu\.be)$/.test(host) : true;
      if (!fits) out.push({ label: 'Link matches the platform', ok: false, note: `The brief is for ${platform}, but the link is to ${host}.` });
    }
  }
  return out;
}

export async function checkSubmission(input: Record<string, unknown>): Promise<TaskResult<{ checks: SubmissionCheck[] }>> {
  const caption = str(input.caption, 2200);
  const url = typeof input.url === 'string' ? input.url.trim().slice(0, 500) : '';
  const checks = deterministicChecks(caption, url, str(input.platform, 20).toLowerCase());
  const must = strList(input.must_include, 12, 200);
  const avoid = strList(input.avoid, 12, 200);
  if (!caption || (!must.length && !avoid.length)) return { ok: true, data: { checks } };
  try {
    const { json, provider } = await ask<{ checks?: unknown }>(
      `Check a creator's caption against the brief's requirements. For each MUST-INCLUDE item, is it clearly in the caption? For each AVOID item, is it absent?
Be literal and fair: a paraphrase that clearly carries the point counts. One check per item.
JSON: {"checks": [{"label": "<the requirement, short>", "ok": true|false, "note": "<one short sentence, e.g. what's missing>"}]}`,
      `Caption:\n${caption}\n\nMUST INCLUDE:\n${must.join('\n') || '(none)'}\n\nAVOID:\n${avoid.join('\n') || '(none)'}`, 700);
    const ai = Array.isArray(json?.checks) ? (json!.checks as Record<string, unknown>[])
      .map(x => ({ label: outStr(x?.label, 120), ok: x?.ok === true, note: outStr(x?.note, 200) })).filter(x => x.label).slice(0, 20) : [];
    return { ok: true, provider, data: { checks: [...checks, ...ai] } };
  } catch {
    // The rule-based checks still stand on their own.
    return { ok: true, data: { checks } };
  }
}

// ── 8. Revision checklist ────────────────────────────────────────────────────

export async function revisionChecklist(feedback: string[]): Promise<TaskResult<{ items: string[] }>> {
  const fb = feedback.map(f => str(f, 1200)).filter(Boolean).slice(0, 8);
  if (!fb.length) return { ok: false, error: 'There’s no feedback to turn into a list.' };
  const { json, provider } = await ask<{ items?: unknown }>(
    `Turn the brand's feedback into a short checklist of concrete changes, one action per item, in the order they'd be done. Keep the brand's meaning exactly; do not add requests.
JSON: {"items": ["...", "..."]}`, fb.map((f, i) => `Round ${i + 1}: ${f}`).join('\n\n'), 500);
  const items = outList(json?.items, 12, 200);
  return items.length ? { ok: true, provider, data: { items } } : NONE;
}

// ── 9. Hook and caption ideas ────────────────────────────────────────────────

export async function hookIdeas(input: Record<string, unknown>): Promise<TaskResult<{ ideas: { hook: string; angle: string }[] }>> {
  const { json, provider } = await ask<{ ideas?: unknown }>(
    `Suggest 4 opening hooks for a short-form video, as starting points the creator will rewrite in their own voice. Each is under 12 words, fits the brief, and makes no claim the brief doesn't support.
JSON: {"ideas": [{"hook": "<the first line>", "angle": "<why it works, 6-10 words>"}]}`,
    `Category: ${str(input.niche) || 'unknown'}\nPlatform: ${str(input.platform) || 'unknown'}\nBrief:\n${briefText((input.brief ?? {}) as Record<string, unknown>)}${priorityNote(input.priority)}`, 500);
  const ideas = Array.isArray(json?.ideas) ? (json!.ideas as Record<string, unknown>[])
    .map(i => ({ hook: outStr(i?.hook, 120), angle: outStr(i?.angle, 120) })).filter(i => i.hook).slice(0, 4) : [];
  return ideas.length ? { ok: true, provider, data: { ideas } } : NONE;
}

// ── 11. Slot ideas ───────────────────────────────────────────────────────────

export async function slotIdeas(input: Record<string, unknown>): Promise<TaskResult<{ ideas: { concept: string; why: string }[] }>> {
  const recent = Array.isArray(input.recent) ? (input.recent as Record<string, unknown>[]).slice(0, 10)
    .map(r => `${str(r.concept, 140)}${r.views != null ? ` — ${str(r.views, 20)} views` : ''}`).join('\n') : '';
  const { json, provider } = await ask<{ ideas?: unknown }>(
    `Suggest 3 content concepts a creator could plan as future posts that a brand might partner on. Build on what has worked for them before (given below) and their category. Concepts only — no forecasts, no brands named.
JSON: {"ideas": [{"concept": "<under 12 words>", "why": "<under 14 words>"}]}`,
    `Category: ${str(input.niche) || 'unknown'}\nPlatform: ${str(input.platform) || 'unknown'}\nPast posts:\n${recent || '(none yet)'}${priorityNote(input.priority)}`, 400);
  const ideas = Array.isArray(json?.ideas) ? (json!.ideas as Record<string, unknown>[])
    .map(i => ({ concept: outStr(i?.concept, 120), why: outStr(i?.why, 140) })).filter(i => i.concept).slice(0, 3) : [];
  return ideas.length ? { ok: true, provider, data: { ideas } } : NONE;
}

// ── 14. Ask Signal ───────────────────────────────────────────────────────────

/** How the creator dashboard works, so answers point at real pages. */
export const HELP = `Pages: Home (today's to-dos and setup), Opportunities (campaigns open to you; say you're interested), Proposals (Deal Cards from brands: accept, counter or decline), Calendar (everything you're booked for), Slots (plan future posts brands can book; add views 7 days after posting), Campaigns (work you've been selected for, briefs, agreements), Content (submit drafts, see changes requested), Money (payouts: owed, scheduled, sent), Performance (results of campaigns), Media Kit (your public kit at /kit/username; rates, accent colour, posts), Profile (details, analytics figures and screenshots for verification), Growth (ask Signal for help with content, strategy, brands), Notifications, Support (message your manager), Settings (account, two-factor, notifications).
Figures are verified by Signal from screenshots. Payouts are sent by Signal after the brand pays; due dates come from the agreement. Signal takes the commission agreed per campaign.`;

const PAGES = ['home', 'opportunities', 'proposals', 'schedule', 'slots', 'deals', 'content', 'earnings', 'performance', 'media-kit', 'profile', 'growth', 'notifications', 'support', 'settings'];

export async function askSignal(question: string, snapshot: Record<string, unknown>, priority?: unknown): Promise<TaskResult<{ answer: string; page: string | null; handoff: boolean }>> {
  const q = str(question, 400);
  if (q.length < 3) return { ok: false, error: 'Ask a question first.' };
  const facts = Object.entries(snapshot ?? {}).map(([k, v]) => `${k}: ${str(v, 600)}`).join('\n').slice(0, 5000);
  const { json, provider } = await ask<Record<string, unknown>>(
    `Answer a creator's question about their Signal dashboard, using the help text and THEIR facts below. Be brief (1–3 sentences).
If it needs a person (a decision, money not shown, anything about a specific brand's intentions, a complaint), set handoff to true and say their manager can help in Support.
If a page is where they'd do it, name its id in "page" (one of: ${PAGES.join(', ')}), else null.
JSON: {"answer": "...", "page": "<id or null>", "handoff": true|false}`,
    `HELP:\n${HELP}\n\nTHEIR FACTS:\n${facts || '(none)'}${priorityNote(priority)}\n\nQUESTION: ${q}`, 400);
  if (!json) return NONE;
  const page = PAGES.includes(String(json.page)) ? String(json.page) : null;
  const answer = outStr(json.answer, 600);
  return answer ? { ok: true, provider, data: { answer, page, handoff: json.handoff === true } } : NONE;
}

// ── Dispatch ─────────────────────────────────────────────────────────────────

export const CREATOR_TASKS = ['application_coach', 'kit_feedback', 'explain_brief', 'explain_deal', 'ask_campaign',
  'check_submission', 'revision_checklist', 'hook_ideas', 'slot_ideas', 'ask_signal'] as const;

export async function runCreatorTask(task: string, input: Record<string, unknown>): Promise<TaskResult<unknown>> {
  switch (task) {
    case 'application_coach': return applicationCoach((input.fields ?? {}) as Record<string, unknown>);
    case 'kit_feedback': return kitFeedback(input);
    case 'explain_brief': return explainBrief((input.brief ?? {}) as Record<string, unknown>);
    case 'explain_deal': return explainDeal(input);
    case 'ask_campaign': return askCampaign(String(input.question ?? ''), (input.brief ?? {}) as Record<string, unknown>);
    case 'check_submission': return checkSubmission(input);
    case 'revision_checklist': return revisionChecklist(Array.isArray(input.feedback) ? input.feedback.map(String) : []);
    case 'hook_ideas': return hookIdeas(input);
    case 'slot_ideas': return slotIdeas(input);
    case 'ask_signal': return askSignal(String(input.question ?? ''), (input.snapshot ?? {}) as Record<string, unknown>, input.priority);
    default: return { ok: false, error: 'Unknown task.' };
  }
}
