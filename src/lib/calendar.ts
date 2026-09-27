/**
 * Signal — one calendar, and the to-do list it feeds.
 *
 * The calendar is every DATED thing that books a creator (053:
 * signal_calendar): campaign windows, content deadlines, go-live days, booked
 * and planned Slots, Deal Card deadlines still being agreed, and — for staff —
 * payouts due. A creator sees their own; staff see everyone's, or one person's.
 *
 * The to-do list is DERIVED: today's and overdue dated work, changes a brand
 * asked for, deals waiting on you, posts to measure — plus a few lines people
 * add themselves (053: todos). Derived items disappear when the work is done,
 * so the list cannot drift from reality.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { t, tk } from './i18n';

export type CalKind = 'campaign' | 'content_due' | 'goes_live' | 'slot_booked' | 'slot_planned' | 'proposal' | 'payout_due' | 'crm';

export interface CalEvent {
  kind: CalKind;
  starts_on: string;
  ends_on: string;
  creator_id: string | null;
  creator_name: string | null;
  title: string;
  detail: string;
  booked: boolean;
  page: string;
  ref_id: string | null;
}

export const KIND_LABEL: Record<CalKind, string> = {
  campaign: tk('On campaign'), content_due: tk('Content due'), goes_live: tk('Goes live'),
  slot_booked: tk('Booked slot'), slot_planned: tk('Open slot'), proposal: tk('Proposed deadline'),
  payout_due: tk('Payout due'), crm: tk('CRM follow-up'),
};

/** One colour per kind, from the palette — so a glance at a month reads. */
export const KIND_COLOR: Record<CalKind, string> = {
  campaign: 'var(--lt-accent-mark, var(--accent))', content_due: 'var(--warning)', goes_live: 'var(--success)',
  slot_booked: 'var(--lt-accent-mark, var(--accent))', slot_planned: 'var(--text-faint)', proposal: 'var(--text-secondary)',
  payout_due: 'var(--text-secondary)', crm: 'var(--text-faint)',
};

/** yyyy-mm-dd in LOCAL time. toISOString() would shift the day west of UTC. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A yyyy-mm-dd as a local Date (not UTC midnight, which is yesterday in the west). */
export function fromKey(k: string): Date {
  const [y, m, d] = k.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(k: string, n: number): string {
  const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d);
}

/** The six-week grid that contains a month, starting on Monday. */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - lead + i));
}

/** Events by day. A campaign window lands on every day it covers. */
export function byDay(events: CalEvent[], from: string, to: string): Map<string, CalEvent[]> {
  const out = new Map<string, CalEvent[]>();
  for (const e of events) {
    let k = e.starts_on < from ? from : e.starts_on;
    const end = e.ends_on > to ? to : e.ends_on;
    for (let guard = 0; k <= end && guard < 400; guard++, k = addDays(k, 1)) {
      const list = out.get(k) ?? [];
      list.push(e);
      out.set(k, list);
    }
  }
  return out;
}

export async function getCalendar(from: string, to: string, creatorId?: string | null): Promise<CalEvent[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('signal_calendar', { p_from: from, p_to: to, p_creator: creatorId ?? null });
  if (error) { console.error('[calendar] signal_calendar:', error.message); throw new Error(t('The calendar did not load.')); }
  return (data ?? []) as CalEvent[];
}

// ── Personal to-dos ──────────────────────────────────────────────────────────
export interface Todo { id: string; body: string; due_on: string | null; done_at: string | null; created_at: string }

export async function listTodos(): Promise<Todo[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('todos').select('id, body, due_on, done_at, created_at')
    .order('created_at', { ascending: true });
  if (error) { console.error('[calendar] todos:', error.message); return []; }
  return (data ?? []) as Todo[];
}
export async function addTodo(body: string, due_on: string | null): Promise<Todo | null> {
  const { data, error } = await supabase.from('todos').insert({ body: body.trim(), due_on })
    .select('id, body, due_on, done_at, created_at').single();
  if (error) { console.error('[calendar] addTodo:', error.message); return null; }
  return data as Todo;
}
export async function setTodoDone(id: string, done: boolean): Promise<boolean> {
  const { error } = await supabase.from('todos').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id);
  if (error) { console.error('[calendar] setTodoDone:', error.message); return false; }
  return true;
}
export async function deleteTodo(id: string): Promise<boolean> {
  const { error } = await supabase.from('todos').delete().eq('id', id);
  return !error;
}

// ── The derived list ─────────────────────────────────────────────────────────
export interface TodayItem {
  key: string;
  text: string;
  /** Who it concerns, for staff ("Ada Creator"). */
  who?: string | null;
  when: 'overdue' | 'today' | 'soon';
  /** yyyy-mm-dd the item is dated to, when it has one. */
  date?: string | null;
  page: string;
  id?: string | null;
}

export interface TodayInput {
  today: string;
  staff: boolean;
  events: CalEvent[];
  /** Creator only: things the dates do not show. */
  revisions?: { id: string; campaign: string }[];
  dealsWaiting?: { id: string; title: string }[];
  toMeasure?: { id: string; concept: string }[];
}

/**
 * What needs doing today, most urgent first. Pure, so it is tested without a
 * database: overdue before today before tomorrow, and nothing already done.
 */
export function buildToday(i: TodayInput): TodayItem[] {
  const tomorrow = addDays(i.today, 1);
  const out: TodayItem[] = [];
  const whenOf = (d: string): TodayItem['when'] | null =>
    d < i.today ? 'overdue' : d === i.today ? 'today' : d === tomorrow ? 'soon' : null;

  for (const e of i.events) {
    const who = i.staff ? e.creator_name : null;
    if (e.kind === 'content_due' && e.detail === 'Content due') {
      const w = whenOf(e.starts_on); if (!w) continue;
      out.push({ key: `due:${e.ref_id}`, text: w === 'soon' ? t('Content due tomorrow: {title}', { title: e.title }) : w === 'today' ? t('Content due today: {title}', { title: e.title }) : t('Content overdue: {title}', { title: e.title }), who, when: w, date: e.starts_on, page: e.page, id: e.ref_id });
    } else if (e.kind === 'goes_live') {
      const w = whenOf(e.starts_on); if (!w || w === 'overdue') continue;
      out.push({ key: `live:${e.ref_id}`, text: w === 'today' ? t('Goes live today: {title}', { title: e.title }) : t('Goes live tomorrow: {title}', { title: e.title }), who, when: w, date: e.starts_on, page: e.page, id: e.ref_id });
    } else if (e.kind === 'slot_booked') {
      const w = whenOf(e.starts_on); if (!w || w === 'overdue') continue;
      out.push({ key: `slot:${e.ref_id}`, text: w === 'today' ? t('Post today: {title}', { title: e.title }) : t('Post tomorrow: {title}', { title: e.title }), who, when: w, date: e.starts_on, page: e.page, id: e.ref_id });
    } else if (e.kind === 'proposal') {
      const w = whenOf(e.starts_on); if (!w || w === 'overdue') continue;
      out.push({ key: `prop:${e.ref_id}`, text: w === 'today' ? t('Deal deadline today, not agreed yet: {title}', { title: e.title }) : t('Deal deadline tomorrow, not agreed yet: {title}', { title: e.title }), who, when: w, date: e.starts_on, page: e.page, id: e.ref_id });
    } else if (e.kind === 'payout_due' && i.staff) {
      const w = whenOf(e.starts_on); if (!w) continue;
      out.push({ key: `pay:${e.ref_id}`, text: w === 'overdue' ? t('Payout overdue') : w === 'today' ? t('Payout due today') : t('Payout due tomorrow'), who, when: w, date: e.starts_on, page: e.page, id: e.ref_id });
    }
  }
  for (const r of i.revisions ?? []) out.push({ key: `rev:${r.id}`, text: t('Changes requested: {campaign}', { campaign: r.campaign }), when: 'today', page: 'content', id: r.id });
  for (const d of i.dealsWaiting ?? []) out.push({ key: `deal:${d.id}`, text: t('A brand is waiting on your reply: {title}', { title: d.title }), when: 'today', page: 'proposals', id: d.id });
  for (const s of i.toMeasure ?? []) out.push({ key: `measure:${s.id}`, text: t('Add the views for “{concept}”', { concept: s.concept }), when: 'today', page: 'slots', id: s.id });

  const rank = { overdue: 0, today: 1, soon: 2 } as const;
  const seen = new Set<string>();
  return out
    .filter(x => (seen.has(x.key) ? false : (seen.add(x.key), true)))
    .sort((a, b) => rank[a.when] - rank[b.when] || (a.date ?? '').localeCompare(b.date ?? ''));
}
