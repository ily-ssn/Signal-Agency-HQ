import { describe, it, expect } from 'vitest';
import { accentVars, contrast, parseHex, readableOn } from './appearance';

const rgb = (h: string) => parseHex(h)!;

const ACCENTS = ['#2dd4bf', '#ff7a59', '#9b7bff', '#38bdf8', '#34d399', '#fbbf24', '#2563eb', '#e7c9a0'].map(hex => ({ hex, label: hex }));

describe('any accent stays readable', () => {
  for (const theme of ['light', 'dark'] as const) {
    const page = theme === 'light' ? '#eef2f1' : '#0a0a0a';
    it(`every preset in ${theme} mode: accent text ≥ 4.5:1, button text ≥ 4.5:1`, () => {
      for (const a of ACCENTS) {
        const v = accentVars(a.hex, theme);
        expect(contrast(rgb(v['--accent-text']), rgb(page)), `${a.label} text`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(rgb(v['--on-accent']), rgb(a.hex)), `${a.label} button`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`even awkward custom colours in ${theme} mode`, () => {
      for (const hex of ['#ffff00', '#000000', '#ffffff', '#777777', '#0000ff']) {
        const v = accentVars(hex, theme);
        expect(contrast(rgb(v['--accent-text']), rgb(page))).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
  it('rejects anything that is not a colour', () => {
    expect(accentVars('red; background: url(x)', 'dark')).toEqual({});
    expect(parseHex('#12345')).toBeNull();
  });
  it('leaves an already-readable colour alone', () => {
    expect(readableOn('#000000', '#ffffff')).toBe('#000000');
  });
});
