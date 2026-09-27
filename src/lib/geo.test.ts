import { describe, it, expect } from 'vitest';
import { COUNTRIES } from './countries';
import {
  DIAL_CODES, CITIES, dialCode, flagUrl, citiesForCountryName,
  isoForCountryName, splitPhone, joinPhone,
} from './geo';

describe('dialling codes', () => {
  it('covers every country offered, or the picker has holes in it', () => {
    const missing = COUNTRIES.filter(c => !DIAL_CODES[c.code]).map(c => c.code);
    expect(missing).toEqual([]);
  });

  it('knows the ones this roster actually uses', () => {
    expect(dialCode('ZW')).toBe('+263');
    expect(dialCode('ZA')).toBe('+27');
    expect(dialCode('GB')).toBe('+44');
    expect(dialCode('NG')).toBe('+234');
  });

  it('says nothing rather than guessing for an unknown code', () => {
    expect(dialCode('XX')).toBe('');
  });
});

describe('cities', () => {
  it('only lists cities under countries they are in', () => {
    // The whole point: no Joburg in England.
    expect(CITIES.GB).not.toContain('Johannesburg');
    expect(CITIES.ZA).toContain('Johannesburg');
    expect(CITIES.ZW).toContain('Harare');
    expect(CITIES.GB).toContain('London');
  });

  it('finds them by the country NAME, which is what the tables store', () => {
    expect(citiesForCountryName('South Africa')).toContain('Cape Town');
    expect(citiesForCountryName('Zimbabwe')).toContain('Bulawayo');
  });

  it('returns nothing for a name that is not a country, rather than throwing', () => {
    expect(citiesForCountryName('Atlantis')).toEqual([]);
    expect(citiesForCountryName(null)).toEqual([]);
  });

  it('every city list belongs to a country that exists', () => {
    const codes = new Set(COUNTRIES.map(c => c.code));
    expect(Object.keys(CITIES).filter(k => !codes.has(k))).toEqual([]);
  });

  it('has no duplicates inside a country', () => {
    for (const [iso, list] of Object.entries(CITIES)) {
      expect(new Set(list).size, iso).toBe(list.length);
    }
  });
});

describe('flags', () => {
  it('is an image, because Windows renders emoji flags as two letters', () => {
    expect(flagUrl('GB')).toBe('/flags/gb.svg');
    expect(flagUrl('ZW')).toBe('/flags/zw.svg');
  });

  it('every country offered has a flag file on disk', async () => {
    // A picker row with a broken image is worse than no flag at all.
    const { readdirSync } = await import('fs');
    const have = new Set(readdirSync('public/flags').map(f => f.replace('.svg', '')));
    const missing = COUNTRIES.filter(c => !have.has(c.code.toLowerCase())).map(c => c.code);
    expect(missing).toEqual([]);
  });
});

describe('phone numbers', () => {
  it('splits a stored number back into the two halves the form shows', () => {
    expect(splitPhone('+263 77 353 7511')).toEqual({ iso: 'ZW', rest: '77353751 1'.replace(' ', '') });
  });

  it('prefers the LONGEST matching code', () => {
    // +1 is a prefix of nothing here, but this is the shape of the trap:
    // matching shortest-first would turn +263 into +2 and then guess.
    expect(splitPhone('+2637735375').iso).toBe('ZW');
    expect(splitPhone('+447700900123').iso).toBe('GB');
    expect(splitPhone('+27821234567').iso).toBe('ZA');
  });

  it('leaves a number with no code alone rather than inventing one', () => {
    expect(splitPhone('07700 900123')).toEqual({ iso: '', rest: '07700 900123' });
    expect(splitPhone('')).toEqual({ iso: '', rest: '' });
    expect(splitPhone(null)).toEqual({ iso: '', rest: '' });
  });

  it('rejoins the halves into something someone could dial', () => {
    expect(joinPhone('ZW', '77 353 7511')).toBe('+263 773537511');
    expect(joinPhone('GB', '7700900123')).toBe('+44 7700900123');
  });

  it('is empty when there is no number, not a bare dialling code', () => {
    // "+44" on its own is not a phone number and must not be stored as one.
    expect(joinPhone('GB', '')).toBe('');
    expect(joinPhone('GB', '   ')).toBe('');
  });

  it('survives a round trip', () => {
    for (const [iso, rest] of [['ZW', '773537511'], ['GB', '7700900123'], ['ZA', '821234567']]) {
      expect(splitPhone(joinPhone(iso, rest))).toEqual({ iso, rest });
    }
  });
});

describe('country names', () => {
  it('maps a stored name back to its ISO code', () => {
    expect(isoForCountryName('United Kingdom')).toBe('GB');
    expect(isoForCountryName('Zimbabwe')).toBe('ZW');
    expect(isoForCountryName('Nowhere')).toBe('');
  });
});

describe('every country is covered', () => {
  it('has cities for every country, capital first — Algeria included', async () => {
    const { COUNTRIES, CITIES, DIAL_CODES } = await import('./geo');
    for (const c of COUNTRIES) {
      expect(CITIES[c.code]?.length, c.name).toBeGreaterThan(0);
      expect(DIAL_CODES[c.code], c.name).toBeTruthy();
    }
    expect(citiesForCountryName('Algeria')[0]).toBe('Algiers');
  });
});

