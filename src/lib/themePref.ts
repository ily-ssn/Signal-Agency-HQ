/**
 * Which theme to show: light by default, dark only if the person chose it.
 *
 * The layouts used to save the theme on every visit, so "dark" was stored
 * for everyone who had ever opened the app — whether or not they picked it.
 * A separate flag now records an actual choice (pressing the theme switch);
 * without it, the default applies.
 */
export type ThemeName = 'light' | 'dark';
export const DEFAULT_THEME: ThemeName = 'light';
const KEY = 'signal_theme';
const CHOSEN = 'signal_theme_chosen';

export function storedTheme(): ThemeName {
  try {
    if (localStorage.getItem(CHOSEN) !== '1') return DEFAULT_THEME;
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'light' ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Called only from the theme switch: this is the person's choice. */
export function chooseTheme(theme: ThemeName): void {
  try {
    localStorage.setItem(KEY, theme);
    localStorage.setItem(CHOSEN, '1');
  } catch { /* storage blocked: the choice lasts this visit only */ }
}
