import { beforeEach, describe, expect, it } from 'vitest';
import { chooseTheme, storedTheme } from './themePref';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
});

describe('theme preference', () => {
  it('is light for someone who never chose', () => { expect(storedTheme()).toBe('light'); });
  it('ignores a dark that was only saved by the old automatic write', () => {
    store.set('signal_theme', 'dark');
    expect(storedTheme()).toBe('light');
  });
  it('keeps an explicit choice of dark', () => {
    chooseTheme('dark');
    expect(storedTheme()).toBe('dark');
  });
});
