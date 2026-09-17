import { describe, it, expect } from 'vitest';
import { COUNTRIES, flagEmoji, findCountryByName, flagForLocation } from './countries';

describe('flagEmoji', () => {
  it('builds the flag from the ISO code', () => {
    expect(flagEmoji('GB')).toBe('🇬🇧');
    expect(flagEmoji('US')).toBe('🇺🇸');
    expect(flagEmoji('NG')).toBe('🇳🇬');
  });

  it('accepts lowercase and surrounding space', () => {
    expect(flagEmoji(' gb ')).toBe('🇬🇧');
  });

  it('returns empty rather than mojibake for anything that is not a code', () => {
    expect(flagEmoji('')).toBe('');
    expect(flagEmoji('GBR')).toBe('');
    expect(flagEmoji('1A')).toBe('');
  });
});

describe('the list', () => {
  it('has no duplicate codes', () => {
    const codes = COUNTRIES.map(c => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('has no duplicate names', () => {
    const names = COUNTRIES.map(c => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('is entirely valid ISO alpha-2', () => {
    expect(COUNTRIES.every(c => /^[A-Z]{2}$/.test(c.code))).toBe(true);
  });

  it('leads with the United Kingdom, where Signal operates', () => {
    expect(COUNTRIES[0].code).toBe('GB');
  });
});

describe('findCountryByName', () => {
  it('matches the stored name, case-insensitively', () => {
    // profiles.location stores the NAME, so lookup goes that way round.
    expect(findCountryByName('United Kingdom')?.code).toBe('GB');
    expect(findCountryByName('  united kingdom ')?.code).toBe('GB');
  });

  it('returns undefined for a value that is not a country', () => {
    // Existing rows hold free text like "London, UK" — that must not crash
    // or be silently rewritten.
    expect(findCountryByName('London, UK')).toBeUndefined();
    expect(findCountryByName('')).toBeUndefined();
    expect(findCountryByName(null)).toBeUndefined();
  });
});

describe('flagForLocation', () => {
  it('gives the flag for a recognised country', () => {
    expect(flagForLocation('Ireland')).toBe('🇮🇪');
  });

  it('gives nothing for free text, rather than a wrong flag', () => {
    expect(flagForLocation('Manchester')).toBe('');
    expect(flagForLocation(undefined)).toBe('');
  });
});
