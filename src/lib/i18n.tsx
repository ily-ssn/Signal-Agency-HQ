/**
 * The interface in twelve languages.
 *
 * HOW IT WORKS. Every piece of interface text goes through `t('English text')`.
 * The English is the key: src/locales/<code>.json maps it to the translation,
 * and anything missing falls back to the English, so a gap is never a blank.
 * Placeholders are `{name}`: `t('Hi {name}', { name })`.
 *
 * Only DISPLAY goes through t(). What is stored (a niche, a status, a country
 * name) stays English, so switching language never changes anyone's data.
 *
 * The chosen language is remembered on the device (so the sign-in screen is
 * already right) and on the account (profiles.ui_prefs.lang, 058), so every
 * device matches. Arabic switches the page to right-to-left.
 *
 * Changing language re-renders the whole app (App keys its tree on the
 * language), so every t() call picks the new text — including ones in
 * components that don't subscribe themselves.
 */
import { useSyncExternalStore } from 'react';

export type LangCode = 'en' | 'es' | 'pt' | 'fr' | 'de' | 'ar' | 'hi' | 'id' | 'zh' | 'ja' | 'ko' | 'nl';

export interface UiLang { code: LangCode; name: string; native: string; flag: string; locale: string; rtl?: boolean }

export const UI_LANGS: readonly UiLang[] = [
  { code: 'en', name: 'English', native: 'English', flag: 'gb', locale: 'en-GB' },
  { code: 'es', name: 'Spanish', native: 'Español', flag: 'es', locale: 'es' },
  { code: 'pt', name: 'Portuguese', native: 'Português', flag: 'br', locale: 'pt-BR' },
  { code: 'fr', name: 'French', native: 'Français', flag: 'fr', locale: 'fr' },
  { code: 'de', name: 'German', native: 'Deutsch', flag: 'de', locale: 'de' },
  { code: 'ar', name: 'Arabic', native: 'العربية', flag: 'sa', locale: 'ar-u-nu-latn', rtl: true },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', flag: 'in', locale: 'hi' },
  { code: 'id', name: 'Indonesian', native: 'Bahasa Indonesia', flag: 'id', locale: 'id' },
  { code: 'zh', name: 'Chinese (Simplified)', native: '简体中文', flag: 'cn', locale: 'zh-CN' },
  { code: 'ja', name: 'Japanese', native: '日本語', flag: 'jp', locale: 'ja' },
  { code: 'ko', name: 'Korean', native: '한국어', flag: 'kr', locale: 'ko' },
  { code: 'nl', name: 'Dutch', native: 'Nederlands', flag: 'nl', locale: 'nl' },
];

const CODES = new Set<string>(UI_LANGS.map(l => l.code));
export const isLangCode = (v: unknown): v is LangCode => typeof v === 'string' && CODES.has(v);

// Each language is its own chunk, fetched only when chosen.
const LOADERS = import.meta.glob<{ default: Record<string, string> }>('../locales/*.json');

const STORE = 'signal_lang';
let lang: LangCode = 'en';
let dict: Record<string, string> = {};
let version = 0;
const listeners = new Set<() => void>();

function emit() { version++; for (const l of listeners) l(); }

/** Translate. Unknown text comes back as the English, with placeholders filled. */
export function t(text: string, vars?: Record<string, string | number | null | undefined>): string {
  const s = (lang !== 'en' && dict[text]) || text;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] == null ? m : String(vars[k])));
}

/**
 * Marks English text that is translated LATER, at display time — for labels
 * kept in module-level constants (which run once, before any language is
 * chosen): `const TABS = [{ label: tk('Overview') }]` … `{t(tab.label)}`.
 * It returns the text unchanged; it exists so the extractor finds the key.
 */
export const tk = (text: string): string => text;

export function currentLang(): LangCode { return lang; }
export function currentLangInfo(): UiLang { return UI_LANGS.find(l => l.code === lang)!; }
/** The BCP-47 locale for dates and numbers in the chosen language. */
export function currentLocale(): string { return currentLangInfo().locale; }

function applyDocument() {
  if (typeof document === 'undefined') return;
  const info = currentLangInfo();
  document.documentElement.lang = info.code;
  document.documentElement.dir = info.rtl ? 'rtl' : 'ltr';
}

/** Switch language. Resolves once the words are loaded and the app has re-rendered. */
export async function setLanguage(code: string | null | undefined, remember = true): Promise<void> {
  const next: LangCode = isLangCode(code) ? code : 'en';
  let words: Record<string, string> = {};
  if (next !== 'en') {
    const load = LOADERS[`../locales/${next}.json`];
    try { words = load ? (await load()).default : {}; } catch { words = {}; }
  }
  if (remember) { try { localStorage.setItem(STORE, next); } catch { /* private mode */ } }
  if (next === lang && words === dict) return;
  lang = next; dict = words;
  applyDocument();
  emit();
}

/** Device language first time round: the one they picked here before, else the browser's. */
export function initialLanguage(): LangCode {
  try { const s = localStorage.getItem(STORE); if (isLangCode(s)) return s; } catch { /* ignore */ }
  const nav = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  for (const n of nav) { const c = (n || '').slice(0, 2).toLowerCase(); if (isLangCode(c)) return c; }
  return 'en';
}

/** Whether the person has ever chosen (vs. the browser's guess). */
export function hasChosenLanguage(): boolean {
  try { return isLangCode(localStorage.getItem(STORE)); } catch { return false; }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Re-render on language change. Returns the current code (App keys on it). */
export function useLanguage(): LangCode {
  useSyncExternalStore(subscribe, () => version, () => version);
  return lang;
}

/** For components that want to be sure they re-render: `const t = useT()`. */
export function useT(): typeof t {
  useSyncExternalStore(subscribe, () => version, () => version);
  return t;
}

/** Test hook: load a dictionary directly. */
export function __setDictForTest(code: LangCode, words: Record<string, string>): void {
  lang = code; dict = words; emit();
}
