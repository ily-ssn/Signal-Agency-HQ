/**
 * Signal — staff AI, client side, and the Playbook.
 *
 * The server owns every instruction (api/staff-ai.ts) and reads the Playbook
 * itself; this file sends data and reads back checked results. The Playbook
 * is Signal's own words on how it works — seeded with headings and questions
 * only, written by the owner and admins.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { post, type AiResult } from './creatorAi';
import { t } from './i18n';

export type StaffTask = 'ask_staff' | 'application_readout' | 'draft_decision' | 'suggest_reply' | 'catch_up' | 'brief_check'
  | 'content_review' | 'roster_search' | 'explain_deal_staff' | 'chase_draft' | 'report_writeup' | 'briefing' | 'support_summary';

export function staffAi<T>(task: StaffTask, input: Record<string, unknown>): Promise<AiResult<T>> {
  return post<T>('/api/ai/staff', { task, input });
}

/** Staff's "why this creator fits" — the server task that already existed (ai-tasks.ts). */
export async function matchRationale(input: Record<string, unknown>): Promise<AiResult<{ rationale: string }>> {
  const r = await post<unknown>('/api/ai/task', { task: 'match_rationale', input });
  const d = (r as { data?: unknown }).data as Record<string, unknown> | string | undefined;
  const text = typeof d === 'string' ? d : typeof d?.rationale === 'string' ? d.rationale : typeof d?.text === 'string' ? d.text : '';
  return r.ok && text ? { ok: true, data: { rationale: text } } : { ok: false, error: r.error ?? t('No suggestion this time.') };
}

// ── Result shapes ─────────────────────────────────────────────────────────────
export interface Readout { summary: string; strengths: string[]; flags: string[]; playbook: string[] }
export interface RosterFilters { niches: string[]; countries: string[]; platforms: string[]; min_followers: number | null; max_followers: number | null; free_from: string | null; free_to: string | null; text: string | null }

// ── The Playbook ─────────────────────────────────────────────────────────────
export interface PlaybookEntry { id: string; slug: string; title: string; prompt: string; body: string; position: number; updated_at: string; updated_by: string | null }
export interface PlaybookQuestion { id: string; question: string; asked_by: string | null; answered: boolean; created_at: string }

export async function listPlaybook(): Promise<PlaybookEntry[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('playbook_entries').select('*').order('position');
  if (error) { console.error('[playbook]', error.message); throw new Error(t('The Playbook didn’t load.')); }
  return (data ?? []) as PlaybookEntry[];
}
export async function savePlaybookEntry(id: string, body: string): Promise<boolean> {
  const { error } = await supabase.from('playbook_entries').update({ body }).eq('id', id);
  if (error) console.error('[playbook] save:', error.message);
  return !error;
}
export async function addPlaybookEntry(title: string, prompt: string): Promise<PlaybookEntry | null> {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || `section-${Date.now()}`;
  const { data, error } = await supabase.from('playbook_entries').insert({ slug: `${slug}-${Math.random().toString(36).slice(2, 6)}`, title, prompt, position: 500 }).select('*').single();
  if (error) { console.error('[playbook] add:', error.message); return null; }
  return data as PlaybookEntry;
}
export async function listPlaybookQuestions(): Promise<PlaybookQuestion[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('playbook_questions').select('*').eq('answered', false).order('created_at', { ascending: false }).limit(50);
  if (error) return [];
  return (data ?? []) as PlaybookQuestion[];
}
export async function resolvePlaybookQuestion(id: string): Promise<boolean> {
  const { error } = await supabase.from('playbook_questions').update({ answered: true }).eq('id', id);
  return !error;
}
/** One section, for a "Why?" tip that wants to show what Signal wrote. */
export async function playbookSection(slug: string): Promise<PlaybookEntry | null> {
  if (!isSupabaseConfigured) return null;
  const { data } = await supabase.from('playbook_entries').select('*').eq('slug', slug).maybeSingle();
  return (data as PlaybookEntry | null) ?? null;
}
