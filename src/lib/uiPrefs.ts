/**
 * Save part of profiles.ui_prefs ({ font, lang }) without losing the rest.
 *
 * Before migration 058 the database only accepts accent/font, so a save
 * that includes the language is retried without it: the device still
 * remembers the language, it just won't follow the person to a new device
 * until 058 is run.
 */
import { supabase } from './supabaseClient';

export type UiPrefs = { font?: string | null; lang?: string | null; accent?: string | null };

export async function saveUiPrefs(userId: string, patch: UiPrefs): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('ui_prefs').eq('id', userId).maybeSingle();
  const prev = ((data as { ui_prefs?: UiPrefs } | null)?.ui_prefs ?? {}) as UiPrefs;
  const next: UiPrefs = { ...prev, ...patch };
  delete next.accent; // the dashboard no longer takes personal colours
  const { error } = await supabase.from('profiles').update({ ui_prefs: next }).eq('id', userId);
  if (!error) return true;
  if ('lang' in next) {
    const { lang: _drop, ...older } = next;
    const retry = await supabase.from('profiles').update({ ui_prefs: older }).eq('id', userId);
    return !retry.error && !('lang' in patch);
  }
  return false;
}
