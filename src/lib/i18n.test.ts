import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { t, tk, setLanguage, currentLang, isLangCode, UI_LANGS, __setDictForTest } from './i18n';

afterEach(() => __setDictForTest('en', {}));

describe('t()', () => {
  it('is the English itself in English, placeholders filled', () => {
    expect(t('Save')).toBe('Save');
    expect(t('Hi {name}, you have {n} new', { name: 'Ada', n: 3 })).toBe('Hi Ada, you have 3 new');
  });
  it('uses the translation when there is one, and falls back when there is not', () => {
    __setDictForTest('fr', { 'Save': 'Enregistrer', 'Hi {name}': 'Bonjour {name}' });
    expect(t('Save')).toBe('Enregistrer');
    expect(t('Hi {name}', { name: 'Ada' })).toBe('Bonjour Ada');
    expect(t('Not translated yet')).toBe('Not translated yet');
  });
  it('leaves an unfilled placeholder visible rather than printing "undefined"', () => {
    expect(t('Hi {name}', {})).toBe('Hi {name}');
  });
  it('tk() marks without translating', () => {
    __setDictForTest('fr', { 'Overview': 'Aperçu' });
    expect(tk('Overview')).toBe('Overview');
    expect(t(tk('Overview'))).toBe('Aperçu');
  });
});

describe('switching language', () => {
  it('only accepts the twelve codes; anything else is English', async () => {
    expect(UI_LANGS).toHaveLength(12);
    expect(isLangCode('ar')).toBe(true);
    expect(isLangCode('xx')).toBe(false);
    await setLanguage('xx', false);
    expect(currentLang()).toBe('en');
  });
  it('Arabic turns the page right-to-left, and back', async () => {
    const root = { dir: '', lang: '' };
    (globalThis as { document?: unknown }).document = { documentElement: root };
    await setLanguage('ar', false);
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    await setLanguage('en', false);
    expect(document.documentElement.dir).toBe('ltr');
    delete (globalThis as { document?: unknown }).document;
  });
});

describe('the translation files', () => {
  const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
  const files = readdirSync('src/locales').filter(f => /^[a-z]{2}\.json$/.test(f));
  it('exist for all eleven other languages', () => {
    expect(files.map(f => f.slice(0, 2)).sort()).toEqual(UI_LANGS.filter(l => l.code !== 'en').map(l => l.code).sort());
  });
  for (const f of files) {
    it(`${f}: every translation keeps the English placeholders, and none is empty`, () => {
      const d = JSON.parse(readFileSync(`src/locales/${f}`, 'utf8')) as Record<string, string>;
      const bad = Object.entries(d).filter(([k, v]) => typeof v !== 'string' || !v.trim() || vars(k) !== vars(v)).map(([k]) => k);
      expect(bad).toEqual([]);
    });
  }
});
