import { describe, it, expect } from 'vitest';
import { slugifyHandle, checkHandle, suggestHandle, mediaKitUrl, RESERVED_HANDLES } from './handle';
import type { HandleProblem } from './handle';

describe('turning what somebody typed into a handle', () => {
  it('handles the case this was written for', () => {
    // luxenovastudios@gmail.com used to become luxenovastudios4821, and
    // /kit/luxenovastudios said "Creator not found" for an account that
    // plainly existed.
    expect(suggestHandle({ socialHandle: 'luxenovastudios' })).toBe('luxenovastudios');
  });

  it('takes the @ off, because people type it', () => {
    expect(slugifyHandle('@yomimakes')).toBe('yomimakes');
  });

  it('takes a pasted profile URL apart', () => {
    expect(slugifyHandle('https://instagram.com/yomimakes')).toBe('yomimakes');
  });

  it('folds accents rather than deleting the letter', () => {
    expect(slugifyHandle('Tariro Moyó')).toBe('tariro-moyo');
    expect(slugifyHandle('Côte Crème')).toBe('cote-creme');
  });

  it('collapses the mess into something a URL can carry', () => {
    expect(slugifyHandle('  Yomi   Adeyemi!! ')).toBe('yomi-adeyemi');
    expect(slugifyHandle('a___b---c')).toBe('a-b-c');
  });
});

describe('what a handle is allowed to be', () => {
  it('refuses the names the URL space already uses', () => {
    for (const word of ['admin', 'kit', 'settings', 'signal', 'api']) {
      const r = checkHandle(word);
      expect(r.ok, word).toBe(false);
    }
    expect(RESERVED_HANDLES.has('kit')).toBe(true);
  });

  it('refuses something too short to be anybody', () => {
    expect(checkHandle('ab').ok).toBe(false);
  });

  it('refuses a handle that is only digits', () => {
    // /kit/12345 reads as an id, and one day something will treat it as one.
    expect(checkHandle('12345').ok).toBe(false);
  });

  it('says why, in words somebody can act on', () => {
    // Cast rather than narrow: this tsconfig has no `strict`, so a
    // discriminated union does not narrow on `ok` and tsc loses the branch.
    const r = checkHandle('kit') as HandleProblem;
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/reserved/i);
  });

  it('accepts an ordinary one', () => {
    const r = checkHandle('Yomi Adeyemi');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.handle).toBe('yomi-adeyemi');
  });
});

describe('choosing one for somebody', () => {
  it('prefers the handle they already gave at registration', () => {
    expect(suggestHandle({
      socialHandle: '@yomimakes', fullName: 'Yomi Adeyemi', email: 'yomi@example.com',
    })).toBe('yomimakes');
  });

  it('falls back to their name, then their email', () => {
    expect(suggestHandle({ fullName: 'Yomi Adeyemi', email: 'x@example.com' })).toBe('yomi-adeyemi');
    expect(suggestHandle({ email: 'luxenovastudios@gmail.com' })).toBe('luxenovastudios');
  });

  it('resolves a collision readably, not with noise', () => {
    expect(suggestHandle({ socialHandle: 'yomi' }, ['yomi'])).toBe('yomi-2');
    expect(suggestHandle({ socialHandle: 'yomi' }, ['yomi', 'yomi-2'])).toBe('yomi-3');
  });

  it('treats Yomi and yomi as the same handle', () => {
    // Two media kits differing only in case is an ambiguity nobody wants to
    // debug at the moment a brand opens the wrong one.
    expect(suggestHandle({ socialHandle: 'Yomi' }, ['yomi'])).toBe('yomi-2');
  });

  it('never suggests a reserved word', () => {
    const h = suggestHandle({ socialHandle: 'admin' });
    expect(RESERVED_HANDLES.has(h)).toBe(false);
  });

  it('always returns something usable, however little it is given', () => {
    const h = suggestHandle({});
    expect(h.length).toBeGreaterThanOrEqual(3);
    expect(h).toMatch(/^[a-z0-9-]+$/);
  });

  it('never returns one that is already taken', () => {
    const taken = ['yomi', 'yomi-2', 'yomi-3', 'yomi-4'];
    const h = suggestHandle({ socialHandle: 'yomi' }, taken);
    expect(taken).not.toContain(h);
  });
});

describe('the address it makes', () => {
  it('is the one a creator can say out loud', () => {
    expect(mediaKitUrl('luxenovastudios', 'https://withsignal.agency'))
      .toBe('https://withsignal.agency/kit/luxenovastudios');
  });
});

import { looksLikeEmailHandle } from './handle';
describe('spotting a handle made from an email', () => {
  it('flags the email name, with or without the old digits or a -2', () => {
    expect(looksLikeEmailHandle('luxenovastudios4821', 'luxenovastudios@gmail.com')).toBe(true);
    expect(looksLikeEmailHandle('luxenovastudios', 'luxenovastudios@gmail.com')).toBe(true);
    expect(looksLikeEmailHandle('john-smith-2', 'john.smith@x.com')).toBe(true);
  });
  it('leaves a chosen handle alone', () => {
    expect(looksLikeEmailHandle('luxenova', 'luxenovastudios@gmail.com')).toBe(false);
    expect(looksLikeEmailHandle('amara-okafor', 'a.okafor99@gmail.com')).toBe(false);
    expect(looksLikeEmailHandle(null, 'x@y.com')).toBe(false);
  });
});
