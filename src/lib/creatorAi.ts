/**
 * Signal — creator AI, client side, plus the helpers that need no model.
 *
 * The server owns every instruction (api/creator-ai.ts); this file only sends
 * data and reads back a checked result. Three of the "AI" features are not AI
 * at all, because a rule does them better and never gets them wrong:
 *   · parseTodo — "film serum video thursday" → a to-do dated Thursday
 *   · resultLine — results in plain English, numbers filled in by code
 *   · whenPaid — the answer to "when do I get paid?" from payout records
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { t } from './i18n';

export interface AiResult<T> { ok: boolean; data?: T; provider?: string; error?: string }

export async function post<T>(path: string, body: unknown): Promise<AiResult<T>> {
  if (!isSupabaseConfigured) return { ok: false, error: t('The assistant isn’t available here.') };
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { ok: false, error: t('Sign in again to use the assistant.') };
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({})) as AiResult<T>;
    if (res.status === 429) return { ok: false, error: (json as { error?: string }).error ?? t('That’s a lot of questions — try again shortly.') };
    if (!res.ok && !json.error) return { ok: false, error: t('The assistant is unavailable right now.') };
    return json;
  } catch {
    return { ok: false, error: t('The assistant is unavailable right now.') };
  }
}

export type CreatorTask = 'kit_feedback' | 'explain_brief' | 'explain_deal' | 'ask_campaign' | 'check_submission'
  | 'revision_checklist' | 'hook_ideas' | 'slot_ideas' | 'ask_signal';

export function creatorAi<T>(task: CreatorTask, input: Record<string, unknown>): Promise<AiResult<T>> {
  return post<T>('/api/ai/creator', { task, input });
}

export function applicationCoach(fields: Record<string, unknown>): Promise<AiResult<{ tips: { field: string; tip: string }[] }>> {
  return post('/api/ai/apply-coach', { fields });
}

// ── Types the tasks return ───────────────────────────────────────────────────
export interface BriefExplained { summary: string; make: string[]; due: string; must_include: string[]; avoid: string[]; rights: string }
export interface DealExplained { plain: string[]; changed: string[]; watch: string[] }
export interface SubmissionCheck { label: string; ok: boolean; note: string }
export interface ScreenshotFigures {
  platform: 'instagram' | 'tiktok' | 'youtube' | null;
  followers: number | null; avg_views: number | null; avg_reach: number | null; engagement_rate: number | null;
  audience_gender: { female: number; male: number; other: number } | null;
  audience_age: string | null;
  audience_countries: { country: string; pct: number }[];
  unsure: string[];
}

// ── Screenshot → figures ─────────────────────────────────────────────────────

/** Shrink to at most 1600px on the long side, as JPEG — a phone screenshot is 3–6 MB raw. */
export async function downscale(file: File, max = 1600): Promise<{ base64: string; mime: 'image/jpeg' }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const r = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const b64 = c.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
    return { base64: b64, mime: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}

export async function readScreenshot(file: File, platform: string): Promise<AiResult<ScreenshotFigures>> {
  if (!/^image\/(png|jpe?g|webp|heic)$/i.test(file.type)) return { ok: false, error: t('Use a screenshot (PNG, JPG or WebP).') };
  let img: { base64: string; mime: 'image/jpeg' };
  try { img = await downscale(file); } catch { return { ok: false, error: t('That image couldn’t be opened.') }; }
  return post('/api/ai/vision', { image: img.base64, mime: img.mime, platform });
}

// ── No model needed ──────────────────────────────────────────────────────────

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * "Film serum video thursday" → { body: "Film serum video", due_on: <next Thursday> }.
 * Understands today, tomorrow, weekday names (the next one; "next friday" skips
 * a week), "in 3 days", "on 12 oct" / "12/10", "this weekend", "next week".
 * Anything it doesn't understand stays in the text, and the to-do is for today.
 */
export function parseTodo(input: string, now = new Date()): { body: string; due_on: string } {
  let text = ` ${input.trim()} `;
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let due: Date | null = null;
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => Date | null) => {
    if (due) return;
    const m = text.match(re);
    if (!m) return;
    const d = fn(m);
    if (d) { due = d; text = text.replace(m[0], ' '); }
  };
  const plus = (n: number) => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };

  take(/\s(?:by |on |for )?today\s/i, () => plus(0));
  take(/\s(?:by |on |for )?(?:tomorrow|tmrw|tmr)\s/i, () => plus(1));
  take(/\sin (\d{1,2}) days?\s/i, m => plus(Number(m[1])));
  take(/\s(?:by |on |for )?(this )?weekend\s/i, () => plus(base.getDay() === 0 || base.getDay() === 6 ? 0 : 6 - base.getDay()));
  take(/\s(?:by |on |for )?next week\s/i, () => plus(((8 - base.getDay()) % 7) || 7));
  take(/\s(?:by |on |for )?(next )?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|rsday|urday)?\s/i, m => {
    const idx = DAYS.findIndex(d => d.startsWith(m[2].toLowerCase().slice(0, 3)));
    let n = (idx - base.getDay() + 7) % 7 || 7;
    if (m[1]) n += 7;
    return plus(n);
  });
  take(/\s(?:by |on |for )?(\d{1,2})(?:st|nd|rd|th)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s/i, m => {
    const d = new Date(base.getFullYear(), MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)), Number(m[1]));
    if (d < base) d.setFullYear(d.getFullYear() + 1);
    return d.getDate() === Number(m[1]) ? d : null;
  });
  take(/\s(?:by |on |for )?(\d{1,2})\/(\d{1,2})\s/i, m => {
    const d = new Date(base.getFullYear(), Number(m[2]) - 1, Number(m[1]));
    if (d < base) d.setFullYear(d.getFullYear() + 1);
    return d.getMonth() === Number(m[2]) - 1 ? d : null;
  });

  const body = text.replace(/\s+/g, ' ').replace(/\s+(by|on|for)$/i, '').trim() || input.trim();
  return { body, due_on: key(due ?? base) };
}

const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}m` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n.toLocaleString('en-GB');

/** One campaign's result in plain English. Every number comes from the record. */
export function resultLine(r: { brand: string; title?: string | null; views?: number | null; forecastLow?: number | null; forecastHigh?: number | null; engagements?: number | null; earned?: number | null; currency?: string }): string {
  const name = r.title ? `${r.brand} — ${r.title}` : r.brand;
  if (!r.views) return t('{name}: no figures recorded yet.', { name });
  let s = t('{name} reached {views} views', { name, views: fmt(r.views) });
  if (r.forecastLow != null && r.forecastHigh != null) {
    const range = { low: fmt(r.forecastLow), high: fmt(r.forecastHigh) };
    s += r.views > r.forecastHigh ? t(', above your forecast of {low}–{high}', range)
      : r.views < r.forecastLow ? t(', below your forecast of {low}–{high}', range)
      : t(', inside your forecast of {low}–{high}', range);
  }
  if (r.engagements) s += t(', with {n} engagements ({rate}%)', { n: fmt(r.engagements), rate: ((r.engagements / r.views) * 100).toFixed(1) });
  return `${s}.`;
}

export interface PayoutLike { status: string; net_pence: number; currency?: string; due_on?: string | null; sent_at?: string | null; campaign?: string | null }

/** "When do I get paid?" — from the payout records, never guessed. */
export function whenPaid(payouts: PayoutLike[], now = new Date()): string[] {
  const money = (p: PayoutLike) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: p.currency || 'GBP' }).format(p.net_pence / 100);
  const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const today = key(now);
  const lines: string[] = [];
  for (const p of payouts) {
    const what = p.campaign ? t('{amount} for {campaign}', { amount: money(p), campaign: p.campaign }) : money(p);
    if (p.status === 'sent') { if (p.sent_at) lines.push(t('{what} was sent on {day}.', { what, day: day(p.sent_at) })); continue; }
    if (p.status === 'cancelled') continue;
    if (p.status === 'failed') { lines.push(t('{what} didn’t go through — Signal is on it. Message your manager if you’d like an update.', { what })); continue; }
    if (p.due_on) lines.push(p.due_on < today ? t('{what} was due on {day} — ask your manager in Support.', { what, day: day(p.due_on) }) : t('{what} is due by {day}.', { what, day: day(p.due_on) }));
    else lines.push(t('{what} is owed. Signal pays once the brand has paid; the date comes from your agreement.', { what }));
  }
  return lines.length ? lines : [t('Nothing is owed to you right now.')];
}
