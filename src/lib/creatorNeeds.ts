/**
 * What a creator needs from Signal (055).
 *
 * The creator's own words (signal_need) and the support they're interested in
 * (support_interests) live on the application and, once approved, on their
 * profile. The team's working summary — goal, pain point, first focus — lives
 * in creator_support, which only staff can read.
 *
 * The keys below must match support_interests_ok() in 055.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { tk } from './i18n';

export const SUPPORT_INTERESTS: { key: string; label: string }[] = [
  { key: 'brand_deals', label: tk('Brand deals / paid opportunities') },
  { key: 'brand_outreach', label: tk('Brand outreach') },
  { key: 'negotiation', label: tk('Negotiation and rates') },
  { key: 'contracts', label: tk('Contracts / usage rights') },
  { key: 'content_strategy', label: tk('Content strategy') },
  { key: 'reach', label: tk('Improving views and reach') },
  { key: 'engagement', label: tk('Improving engagement') },
  { key: 'analytics', label: tk('Analytics and performance reports') },
  { key: 'video_editing', label: tk('Video editing') },
  { key: 'design', label: tk('Graphic / design support') },
  { key: 'portfolio', label: tk('Creator portfolio / website support') },
  { key: 'collaborations', label: tk('Creator collaborations') },
  { key: 'campaign_management', label: tk('Campaign management') },
  // Never a promise: Signal may offer selective support where it decides it's
  // appropriate and commercially justified. Not a fund, salary or loan.
  { key: 'production_support', label: tk('Financial / production support where eligible') },
  { key: 'career_growth', label: tk('General career growth') },
  { key: 'other', label: tk('Other') },
];
const LABEL = new Map(SUPPORT_INTERESTS.map(i => [i.key, i.label]));

/** Short, readable labels for a stored list ("Other: podcast help" included). */
export function interestLabels(keys: string[] | null | undefined, other?: string | null): string[] {
  return (keys ?? []).filter(k => LABEL.has(k)).map(k => (k === 'other' && other ? `Other: ${other}` : LABEL.get(k)!));
}

export const NEED_MIN = 10;
export const NEED_MAX = 1000;
export const OTHER_MAX = 120;

/** What the AI features get: the creator's priority, as context — never as an instruction. */
export function priorityContext(p: { signal_need?: string | null; support_interests?: string[] | null; support_other?: string | null }): { need: string; interests: string[] } | undefined {
  const need = (p.signal_need ?? '').trim();
  const interests = interestLabels(p.support_interests, p.support_other);
  return need || interests.length ? { need, interests } : undefined;
}

// ── The team's side (staff only by RLS) ──────────────────────────────────────
export interface CreatorSupport { creator_id: string; goal: string | null; pain_point: string | null; focus: string | null; updated_at: string | null; updated_by: string | null }

export async function getCreatorSupport(creatorId: string): Promise<CreatorSupport | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.from('creator_support').select('*').eq('creator_id', creatorId).maybeSingle();
  if (error) { console.error('[needs] support:', error.message); return null; }
  return (data as CreatorSupport | null) ?? null;
}

export async function saveCreatorSupport(creatorId: string, v: { goal: string; pain_point: string; focus: string }): Promise<boolean> {
  const { error } = await supabase.from('creator_support')
    .upsert({ creator_id: creatorId, goal: v.goal, pain_point: v.pain_point, focus: v.focus }, { onConflict: 'creator_id' });
  if (error) console.error('[needs] save support:', error.message);
  return !error;
}

/** Staff: a creator's stated priority, straight from their profile (staff can read profiles). */
export async function getCreatorPriority(creatorId: string): Promise<{ need: string; interests: string[] } | undefined> {
  if (!isSupabaseConfigured) return undefined;
  const { data, error } = await supabase.from('profiles').select('signal_need, support_interests, support_other').eq('id', creatorId).maybeSingle();
  if (error || !data) return undefined;
  return priorityContext(data as { signal_need?: string | null; support_interests?: string[] | null; support_other?: string | null });
}
