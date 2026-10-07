import { describe, expect, it } from 'vitest';
import { canonicalFor } from './seo';

describe('canonicalFor', () => {
  it('names each public page as itself, not the homepage', () => {
    expect(canonicalFor('/')).toBe('https://withsignal.agency/');
    expect(canonicalFor('/brands')).toBe('https://withsignal.agency/brands');
    expect(canonicalFor('/creators/')).toBe('https://withsignal.agency/creators');
    expect(canonicalFor('/privacy')).toBe('https://withsignal.agency/privacy');
  });
  it('gives private and shared pages no canonical at all', () => {
    for (const p of ['/dashboard', '/dashboard/money', '/login', '/apply', '/kit/someone', '/nope']) {
      expect(canonicalFor(p)).toBeNull();
    }
  });
});
