/**
 * Signal — structured AI tasks.
 *
 * WHY THESE THREE AND NOT "EVERYTHING". Each one takes something a person
 * would otherwise spend ten to thirty minutes typing, and produces a DRAFT
 * that a person then edits. That is the shape where a language model earns
 * its cost: the input is messy prose, the output is a first pass, and being
 * wrong is free because a human reads it before it goes anywhere.
 *
 * Saving a profile, approving content, recording a payment or selecting a
 * creator are deliberately NOT here. They have one correct answer every time,
 * which makes them SQL. Routing them through a model would make them slower,
 * non-deterministic, and would add a failure mode where none existed.
 *
 * EVERY TASK IS ADDITIVE. The form each one fills can always be filled by
 * hand, and none of them writes to the database. The model proposes; the
 * person disposes. That is what stops an outage here becoming an outage in
 * the product.
 */

import { complete } from './ai-providers.js';

export interface TaskResult<T> {
  ok: boolean;
  data?: T;
  provider?: string;
  error?: string;
}

/**
 * Pull a JSON object out of a model response.
 *
 * Models wrap JSON in prose and fences however they feel that day, and a
 * task that fails because of a ```json fence is a task that fails for no
 * reason. This finds the outermost object and parses that.
 */
function extractJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

/** Only the fields we asked for, only as strings, trimmed, length-capped. */
function pickStrings<K extends string>(
  obj: Record<string, unknown> | null,
  keys: readonly K[],
  maxLen = 2000,
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!obj) return out;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, maxLen);
  }
  return out;
}

// ── 1. Call notes → a structured brief ────────────────────────────────────────

export const BRIEF_FIELDS = [
  'title', 'objective', 'target_audience', 'target_market', 'product_service',
  'required_messages', 'prohibited_claims', 'reporting_expected',
  'usage_duration', 'usage_territory', 'exclusivity_category', 'exclusivity_duration',
] as const;

export type BriefDraft = Partial<Record<typeof BRIEF_FIELDS[number], string>>;

const BRIEF_SYSTEM = `You turn messy notes from a brand call into a structured campaign brief for Signal, a creator-partnership agency.

Return ONLY a JSON object with these keys, all strings:
title, objective, target_audience, target_market, product_service, required_messages, prohibited_claims, reporting_expected, usage_duration, usage_territory, exclusivity_category, exclusivity_duration

RULES, and these matter more than completeness:
- OMIT any key the notes do not actually support. An empty field a human fills in is fine. An invented one is a term nobody agreed, sitting in a brief that goes to a creator.
- Never invent budgets, dates, rates or rights. Usage and exclusivity in particular are contractual — if the notes do not say, leave them out.
- Keep each value short and concrete. This is a working brief, not prose.
- British English.`;

export async function draftBrief(notes: string): Promise<TaskResult<BriefDraft>> {
  try {
    const r = await complete({
      system: BRIEF_SYSTEM,
      messages: [{ role: 'user', content: `Call notes:\n\n${notes.slice(0, 8000)}` }],
      maxTokens: 1200,
    });
    const parsed = extractJson<Record<string, unknown>>(r.text);
    if (!parsed) return { ok: false, error: 'The model did not return usable JSON.' };
    return { ok: true, data: pickStrings(parsed, BRIEF_FIELDS), provider: r.provider };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ── 2. Why this creator fits ──────────────────────────────────────────────────

const RATIONALE_SYSTEM = `You write one short paragraph explaining why a creator suits a campaign. A brand reads it, so it is an argument, not a description.

RULES:
- 40 to 70 words. One paragraph.
- Use only the facts given. Do not invent audience figures, past clients or results.
- No superlatives and no hype. "Her flat-lay work matches the product photography style" beats "she is an amazing creator".
- Do not mention rates or fees.
- British English.`;

export async function draftMatchRationale(input: {
  campaignTitle: string;
  objective?: string;
  targetAudience?: string;
  creatorNiche?: string;
  creatorFormats?: string[];
  creatorAudienceSize?: string;
}): Promise<TaskResult<{ rationale: string }>> {
  const facts = [
    `Campaign: ${input.campaignTitle}`,
    input.objective && `Objective: ${input.objective}`,
    input.targetAudience && `Target audience: ${input.targetAudience}`,
    input.creatorNiche && `Creator niche: ${input.creatorNiche}`,
    input.creatorFormats?.length && `Creator formats: ${input.creatorFormats.join(', ')}`,
    input.creatorAudienceSize && `Creator audience size: ${input.creatorAudienceSize}`,
  ].filter(Boolean).join('\n');

  try {
    const r = await complete({
      system: RATIONALE_SYSTEM,
      messages: [{ role: 'user', content: facts }],
      maxTokens: 300,
    });
    const rationale = r.text.trim().replace(/^["']|["']$/g, '');
    if (!rationale) return { ok: false, error: 'Empty response.' };
    return { ok: true, data: { rationale }, provider: r.provider };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ── 3. Scattered brand feedback → one instruction ─────────────────────────────

const FEEDBACK_SYSTEM = `You consolidate scattered brand feedback into one clear instruction for a creator.

Return ONLY a JSON object:
{ "summary": string, "changes": string[], "scope_concern": string }

RULES:
- "changes" is a short list of concrete actions. Merge duplicates and drop anything already addressed.
- "scope_concern" names anything the brand is asking for that goes BEYOND the original brief, or is "" when nothing does. This decides who pays for the extra round, so it matters — but flag it, never rule on it.
- Do not soften or editorialise. If the brand dislikes something, say so plainly and without adding judgement of your own.
- Never invent feedback that was not given.
- British English.`;

export interface FeedbackSummary {
  summary: string;
  changes: string[];
  scope_concern: string;
}

export async function consolidateFeedback(input: {
  brief?: string;
  feedback: string[];
}): Promise<TaskResult<FeedbackSummary>> {
  const body = [
    input.brief && `Original brief:\n${input.brief.slice(0, 3000)}`,
    `Feedback received:\n${input.feedback.map((f, i) => `${i + 1}. ${f}`).join('\n').slice(0, 5000)}`,
  ].filter(Boolean).join('\n\n');

  try {
    const r = await complete({
      system: FEEDBACK_SYSTEM,
      messages: [{ role: 'user', content: body }],
      maxTokens: 800,
    });
    const parsed = extractJson<Record<string, unknown>>(r.text);
    if (!parsed) return { ok: false, error: 'The model did not return usable JSON.' };

    const changes = Array.isArray(parsed.changes)
      ? parsed.changes.filter((c): c is string => typeof c === 'string').map(c => c.trim().slice(0, 500))
      : [];
    return {
      ok: true,
      provider: r.provider,
      data: {
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 2000) : '',
        changes,
        scope_concern: typeof parsed.scope_concern === 'string' ? parsed.scope_concern.trim().slice(0, 1000) : '',
      },
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
