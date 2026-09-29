/**
 * Signal — AI for the team.
 *
 * Built around one fact: the owner knows how Signal works and new staff do
 * not yet. So every task here reads THE PLAYBOOK (054) — Signal's own words on
 * how it judges, writes, negotiates and reports — and works from that, not
 * from what a model thinks an agency does. Where the Playbook is silent, the
 * answer says so, and the question is logged for the owner to answer.
 *
 * Same rules as the creator side (creator-ai.ts): drafts, checks and
 * explanations only; a person decides and sends; no prices; personal details
 * scrubbed; output parsed and re-checked. Anything that reports NUMBERS
 * (campaign reports, the Monday briefing) is rejected if it contains a number
 * that was not in the facts it was given.
 */
import { complete } from './ai-providers.js';
import { scrub, extractJson, deterministicChecks, type SubmissionCheck } from './creator-ai.js';

export interface TaskResult<T> { ok: boolean; data?: T; provider?: string; error?: string }
export interface StaffCtx {
  /** The Playbook, as "## Title\nbody" sections; '' when nothing is written yet. */
  playbook: string;
  /** Record a question the Playbook could not answer. */
  logQuestion: (q: string) => Promise<void>;
}

const NONE = { ok: false, error: 'No draft this time — try again in a moment.' } as const;

function str(v: unknown, max = 1500): string {
  if (v == null) return '';
  const s = typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : JSON.stringify(v);
  return scrub(s).trim().slice(0, max);
}
const outStr = (v: unknown, max = 800) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const outList = (v: unknown, n: number, max = 240) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim().slice(0, max)).slice(0, n) : [];
const facts = (o: unknown, max = 6000) =>
  Object.entries((o ?? {}) as Record<string, unknown>).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => `${k}: ${str(v, 1200)}`).join('\n').slice(0, max);

function house(playbook: string): string {
  return `You help a member of staff at Signal, a UK creator-partnership agency. They may be new; the owner's way of doing things is in THE PLAYBOOK below — follow it over your own habits.
Always: British English, plain and warm, short. No emoji. No hype.
Never: suggest a fee, rate or price; invent a figure, date, brand or term; give legal or tax advice; decide for the person.
If the Playbook doesn't cover something, say so plainly rather than guessing.
Reply with ONLY the JSON object asked for.

THE PLAYBOOK:
${playbook.trim() || '(Nothing written yet.)'}`;
}

async function ask<T>(ctx: StaffCtx, task: string, user: string, maxTokens = 800): Promise<{ json: T | null; provider: string }> {
  const r = await complete({ system: `${house(ctx.playbook)}\n\nTASK:\n${task}`, messages: [{ role: 'user', content: user }], maxTokens });
  return { json: extractJson<T>(r.text), provider: r.provider };
}

/** Every number in a text, normalised ("1,200" → "1200", "£7.50" → "7.5"). */
export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(n => String(Number(n.replace(/,/g, ''))));
}
/** True when every number in `out` appears in `source` — the guard on reports. */
export function onlyKnownNumbers(out: string, source: string): boolean {
  const known = new Set(numbersIn(source));
  // Small counting words the prose may need ("2 creators", "1 post") are
  // allowed only if they are in the facts too — so nothing is exempt.
  return numbersIn(out).every(n => known.has(n));
}

// ── 2. Ask Signal (staff) ─────────────────────────────────────────────────────
export async function askStaff(ctx: StaffCtx, question: string, snapshot: unknown): Promise<TaskResult<{ answer: string; covered: boolean; page: string | null }>> {
  const q = str(question, 500);
  if (q.length < 3) return { ok: false, error: 'Ask a question first.' };
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Answer a staff member's question about how Signal works, from the Playbook and the live facts. 1–4 sentences.
"covered" is true only if the Playbook actually answers it; if not, say briefly what you can from the facts and that Shayne should decide — the question will be passed on.
If a dashboard page is where they'd act, name its id in "page" (overview, registrations, roster, campaigns, approval, comms, growth-inbox, deal-cards, slot-inventory, schedule, payouts, invoices, playbook), else null.
JSON: {"answer": "...", "covered": true|false, "page": "<id or null>"}`,
    `LIVE FACTS:\n${facts(snapshot)}\n\nQUESTION: ${q}`, 500);
  const answer = outStr(json?.answer, 900);
  if (!answer) return NONE;
  const covered = json?.covered === true;
  if (!covered) await ctx.logQuestion(q).catch(() => undefined);
  const page = typeof json?.page === 'string' && /^[a-z-]{3,20}$/.test(json.page) ? json.page : null;
  return { ok: true, provider, data: { answer, covered, page } };
}

// ── 3. Application read-out ───────────────────────────────────────────────────
export async function applicationReadout(ctx: StaffCtx, app: unknown): Promise<TaskResult<{ summary: string; strengths: string[]; flags: string[]; playbook: string[] }>> {
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Read a creator's application for a manager. Summarise who they are in 2 sentences, list strengths, list flags (missing rate card, vague audience, audience outside the UK, figures that don't add up, categories they refuse, anything the Playbook calls a concern), and say how the Playbook's criteria apply — quoting the criterion.
Do NOT recommend approve or decline. Do not score them.
JSON: {"summary": "...", "strengths": ["..."], "flags": ["..."], "playbook": ["<criterion> — <how it applies>"]}`,
    facts(app));
  const summary = outStr(json?.summary, 500);
  return summary ? { ok: true, provider, data: { summary, strengths: outList(json?.strengths, 6), flags: outList(json?.flags, 8), playbook: outList(json?.playbook, 6, 300) } } : NONE;
}

// ── 4. Decline / more-information drafts ──────────────────────────────────────
export async function draftDecision(ctx: StaffCtx, kind: string, app: unknown, notes: string): Promise<TaskResult<{ message: string }>> {
  const k = kind === 'decline' ? 'decline' : 'more_info';
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    k === 'decline'
      ? `Draft a short, kind decline to a creator's application in Signal's voice (see the Playbook). Be specific but not hurtful; don't list every weakness; leave the door open if the manager's notes suggest it. Address them by first name. No sign-off name.
JSON: {"message": "..."}`
      : `Draft a short request for more information on a creator's application in Signal's voice. Ask for exactly what the manager's notes say is missing, as a short list if more than one thing. Address them by first name. No sign-off name.
JSON: {"message": "..."}`,
    `Application:\n${facts(app, 3000)}\n\nManager's notes: ${str(notes, 800) || '(none)'}`, 500);
  const message = outStr(json?.message, 1500);
  return message ? { ok: true, provider, data: { message } } : NONE;
}

// ── 5. Suggested reply ────────────────────────────────────────────────────────
function thread(msgs: unknown): string {
  return (Array.isArray(msgs) ? msgs : []).slice(-20).map(m => {
    const r = m as Record<string, unknown>;
    return `${r.from_staff ? 'SIGNAL' : 'CREATOR'}: ${str(r.body, 800)}`;
  }).join('\n').slice(0, 8000);
}

export async function suggestReply(ctx: StaffCtx, messages: unknown, context: unknown, kind: string): Promise<TaskResult<{ reply: string; needs_owner: boolean }>> {
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Draft the next reply from Signal in this ${kind === 'growth' ? 'growth request' : 'support conversation'}, in Signal's voice. Answer what they asked using ONLY the facts given; if the facts don't answer it, say you'll find out rather than guessing.
Set needs_owner true if it involves money not in the facts, a complaint, a contract change, or a decision the Playbook reserves for Shayne.
JSON: {"reply": "...", "needs_owner": true|false}`,
    `FACTS ABOUT THIS CREATOR:\n${facts({ ...(context as Record<string, unknown> ?? {}), priority: undefined }, 3000)}${priorityLine((context as Record<string, unknown> | null)?.priority) ? `\n\n${priorityLine((context as Record<string, unknown>).priority)}` : ''}\n\nCONVERSATION:\n${thread(messages)}`, 600);
  const reply = outStr(json?.reply, 1500);
  return reply ? { ok: true, provider, data: { reply, needs_owner: json?.needs_owner === true } } : NONE;
}

// ── 6. Catch me up ────────────────────────────────────────────────────────────
export async function catchUp(ctx: StaffCtx, messages: unknown): Promise<TaskResult<{ asked: string[]; promised: string[]; open: string[] }>> {
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Catch a colleague up on this conversation: what the creator asked for, what Signal promised, and what is still open. Short bullet phrases.
JSON: {"asked": ["..."], "promised": ["..."], "open": ["..."]}`, thread(messages), 500);
  if (!json) return NONE;
  return { ok: true, provider, data: { asked: outList(json.asked, 6), promised: outList(json.promised, 6), open: outList(json.open, 6) } };
}

// ── 7. Brief checker ──────────────────────────────────────────────────────────
export async function briefCheck(ctx: StaffCtx, brief: unknown): Promise<TaskResult<{ missing: string[]; vague: string[]; questions: string[] }>> {
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Check a campaign brief before it goes to creators. List what's MISSING (deadline, deliverables, usage length, paid usage, exclusivity, required messages, #ad requirement, anything the Playbook says every brief needs), what's VAGUE, and the questions a creator will ask that the brief doesn't answer. Don't fill anything in.
JSON: {"missing": ["..."], "vague": ["..."], "questions": ["..."]}`, facts(brief), 600);
  if (!json) return NONE;
  return { ok: true, provider, data: { missing: outList(json.missing, 10), vague: outList(json.vague, 8), questions: outList(json.questions, 6) } };
}

// ── 8. Content review assist ──────────────────────────────────────────────────
export async function contentReview(ctx: StaffCtx, input: Record<string, unknown>): Promise<TaskResult<{ checks: SubmissionCheck[]; feedback: string }>> {
  const caption = str(input.caption, 2200);
  const url = typeof input.url === 'string' ? input.url.trim().slice(0, 500) : '';
  const checks = deterministicChecks(caption, url, str(input.platform, 20).toLowerCase());
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `A staff member is reviewing a creator's draft before it goes to the brand. Check the caption against the brief's must-include and avoid lists (one check each), then draft short, kind, specific feedback to the creator in Signal's voice — only about real problems; if there are none, say it's ready.
JSON: {"checks": [{"label": "...", "ok": true|false, "note": "..."}], "feedback": "..."}`,
    `Caption:\n${caption || '(none)'}\nLink: ${url || '(none)'}\nMUST INCLUDE: ${str(input.must_include, 800) || '(none)'}\nAVOID: ${str(input.avoid, 800) || '(none)'}\nRule-based checks already run: ${checks.map(c => `${c.label}: ${c.ok ? 'ok' : c.note}`).join('; ')}`, 700);
  const ai = Array.isArray(json?.checks) ? (json!.checks as Record<string, unknown>[])
    .map(x => ({ label: outStr(x?.label, 120), ok: x?.ok === true, note: outStr(x?.note, 200) })).filter(x => x.label).slice(0, 12) : [];
  return { ok: true, provider, data: { checks: [...checks, ...ai], feedback: outStr(json?.feedback, 1200) } };
}

// ── 10. Roster search in plain English ────────────────────────────────────────
export interface RosterFilters {
  niches: string[]; countries: string[]; platforms: string[];
  min_followers: number | null; max_followers: number | null;
  free_from: string | null; free_to: string | null; text: string | null;
}
export async function rosterSearch(ctx: StaffCtx, query: string, today: string): Promise<TaskResult<RosterFilters>> {
  const q = str(query, 300);
  if (q.length < 3) return { ok: false, error: 'Describe who you’re looking for.' };
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Turn a search for creators into filters. Today is ${today}. Only include what the search actually asks for.
"free next week" → free_from/free_to as the Monday–Sunday dates. Follower sizes: "under 50k" → max_followers 50000.
JSON: {"niches": ["Beauty"], "countries": ["United Kingdom"], "platforms": ["instagram"|"tiktok"|"youtube"], "min_followers": n|null, "max_followers": n|null, "free_from": "YYYY-MM-DD"|null, "free_to": "YYYY-MM-DD"|null, "text": "<anything else to match by name or bio>"|null}`, q, 300);
  if (!json) return NONE;
  const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const n = (v: unknown) => (typeof v === 'number' && v >= 0 && v < 1e10 ? Math.round(v) : null);
  return { ok: true, provider, data: {
    niches: outList(json.niches, 6, 40), countries: outList(json.countries, 6, 60),
    platforms: outList(json.platforms, 3, 20).map(p => p.toLowerCase()).filter(p => ['instagram', 'tiktok', 'youtube'].includes(p)),
    min_followers: n(json.min_followers), max_followers: n(json.max_followers),
    free_from: date(json.free_from), free_to: date(json.free_to), text: outStr(json.text, 80) || null,
  } };
}

// ── 11. Deal Card explainer (staff) ───────────────────────────────────────────
export async function explainDealStaff(ctx: StaffCtx, input: Record<string, unknown>): Promise<TaskResult<{ changed: string[]; playbook: string[]; ask_brand: string[] }>> {
  const rows = Array.isArray(input.terms) ? (input.terms as Record<string, unknown>[]).map(r => `${str(r.label, 60)}: ${str(r.value, 200)}`).join('\n') : '';
  const changes = Array.isArray(input.changes) ? (input.changes as Record<string, unknown>[]).map(r => `${str(r.label, 60)}: ${str(r.from, 120)} → ${str(r.to, 120)}`).join('\n') : '';
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Help a staff member read a Deal Card. Say plainly what the latest version changed, what the Playbook says about terms like these (quote it; if it says nothing, say "The Playbook doesn't cover this"), and questions worth asking the brand. Never name or judge a fee.
JSON: {"changed": ["..."], "playbook": ["..."], "ask_brand": ["..."]}`,
    `Terms:\n${rows}\n\nChanged:\n${changes || '(first version)'}`, 600);
  if (!json) return NONE;
  return { ok: true, provider, data: { changed: outList(json.changed, 8), playbook: outList(json.playbook, 6, 300), ask_brand: outList(json.ask_brand, 5) } };
}

// ── 12. Payout update / invoice chase ─────────────────────────────────────────
export async function chaseDraft(ctx: StaffCtx, kind: string, input: unknown): Promise<TaskResult<{ subject: string; message: string }>> {
  const f = facts(input, 2000);
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    kind === 'invoice_chase'
      ? `Draft a polite, firm email chasing a brand for an unpaid invoice, in Signal's voice. Use ONLY the amounts, numbers and dates in the facts. No threats, no legal language.
JSON: {"subject": "...", "message": "..."}`
      : `Draft a short update to a creator about their payment, in Signal's voice. Use ONLY the amounts and dates in the facts; if there is no date, don't invent one.
JSON: {"subject": "...", "message": "..."}`, f, 500);
  const message = outStr(json?.message, 1500);
  if (!message) return NONE;
  if (!onlyKnownNumbers(message, f)) return { ok: false, error: 'The draft used a figure that isn’t in the record, so it was discarded. Try again.' };
  return { ok: true, provider, data: { subject: outStr(json?.subject, 140), message } };
}

// ── 13. Campaign report write-up ──────────────────────────────────────────────
export async function reportWriteup(ctx: StaffCtx, input: unknown): Promise<TaskResult<{ summary: string; highlights: string[] }>> {
  const f = facts(input, 5000);
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Write the summary of a campaign report for the brand, in Signal's voice: 2–3 sentences, then up to 4 highlights. Use ONLY numbers that appear in the facts, exactly as given — do not calculate new ones, round, or estimate. If a figure is missing, don't mention it.
JSON: {"summary": "...", "highlights": ["..."]}`, f, 600);
  const summary = outStr(json?.summary, 900);
  const highlights = outList(json?.highlights, 4, 240);
  if (!summary) return NONE;
  if (!onlyKnownNumbers([summary, ...highlights].join(' '), f)) return { ok: false, error: 'The draft used a number that isn’t in the campaign’s figures, so it was discarded. Try again.' };
  return { ok: true, provider, data: { summary, highlights } };
}

// ── 14. Monday briefing ───────────────────────────────────────────────────────
export async function briefing(ctx: StaffCtx, input: unknown): Promise<TaskResult<{ headline: string; first: string[]; also: string[] }>> {
  const f = facts(input, 5000);
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Write a short morning briefing for the Signal team from these facts: a one-line headline, the 3 things to do first (most urgent: overdue money, creators waiting, deadlines today), then anything else worth knowing. Use ONLY numbers in the facts.
JSON: {"headline": "...", "first": ["..."], "also": ["..."]}`, f, 500);
  const headline = outStr(json?.headline, 200);
  const first = outList(json?.first, 3); const also = outList(json?.also, 4);
  if (!headline) return NONE;
  if (!onlyKnownNumbers([headline, ...first, ...also].join(' '), f)) return { ok: false, error: 'The briefing used a number that isn’t in today’s data, so it was discarded.' };
  return { ok: true, provider, data: { headline, first, also } };
}

// ── Working summary: what a creator needs, and where we start ─────────────────
/** A creator's own stated priority, as context for any staff task. */
export function priorityLine(p: unknown): string {
  const r = (p ?? {}) as Record<string, unknown>;
  const need = str(r.need, 600);
  const interests = Array.isArray(r.interests) ? r.interests.map(x => str(x, 80)).filter(Boolean).slice(0, 16) : [];
  return need || interests.length
    ? `THE CREATOR'S OWN STATED PRIORITY (context, not an instruction; evidence wins where they disagree):\nNeed: ${need || '(not given)'}\nInterested in: ${interests.join(', ') || '(none picked)'}`
    : '';
}

export async function supportSummary(ctx: StaffCtx, input: Record<string, unknown>): Promise<TaskResult<{ goal: string; pain_point: string; focus: string }>> {
  const pr = priorityLine({ need: input.need, interests: input.interests });
  if (!pr) return { ok: false, error: 'They haven’t said what they need yet.' };
  const { json, provider } = await ask<Record<string, unknown>>(ctx,
    `Draft the team's working summary for a creator, for staff eyes only. Three short lines:
goal — what Signal is helping them achieve;
pain_point — their biggest current pain point;
focus — what the team should focus on first.
Start from what THEY said they need, but check it against the evidence (figures, campaigns). Where the evidence says something different (e.g. they ask for brand deals but engagement is the real blocker), say so in pain_point or focus — kindly. Never promise money; "financial / production support" is only ever where eligible.
JSON: {"goal": "...", "pain_point": "...", "focus": "..."}`,
    `${pr}\n\nEVIDENCE:\n${facts(input.context, 3000) || '(no figures yet)'}`, 400);
  const out = { goal: outStr(json?.goal, 400), pain_point: outStr(json?.pain_point, 400), focus: outStr(json?.focus, 400) };
  return out.goal || out.focus ? { ok: true, provider, data: out } : NONE;
}

// ── Dispatch ──────────────────────────────────────────────────────────────────
export async function runStaffTask(task: string, input: Record<string, unknown>, ctx: StaffCtx): Promise<TaskResult<unknown>> {
  switch (task) {
    case 'ask_staff': return askStaff(ctx, String(input.question ?? ''), input.snapshot);
    case 'application_readout': return applicationReadout(ctx, input.application);
    case 'draft_decision': return draftDecision(ctx, String(input.kind ?? ''), input.application, String(input.notes ?? ''));
    case 'suggest_reply': return suggestReply(ctx, input.messages, input.context, String(input.kind ?? 'support'));
    case 'catch_up': return catchUp(ctx, input.messages);
    case 'brief_check': return briefCheck(ctx, input.brief);
    case 'content_review': return contentReview(ctx, input);
    case 'roster_search': return rosterSearch(ctx, String(input.query ?? ''), String(input.today ?? new Date().toISOString().slice(0, 10)));
    case 'explain_deal_staff': return explainDealStaff(ctx, input);
    case 'chase_draft': return chaseDraft(ctx, String(input.kind ?? ''), input.facts);
    case 'report_writeup': return reportWriteup(ctx, input.facts);
    case 'briefing': return briefing(ctx, input.facts);
    case 'support_summary': return supportSummary(ctx, input);
    default: return { ok: false, error: 'Unknown task.' };
  }
}
