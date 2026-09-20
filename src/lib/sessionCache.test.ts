import { describe, it, expect, beforeEach } from 'vitest';
import { writeSessionHint, shouldPrepaintShell, clearSessionHint } from './sessionCache';
import type { Profile } from '../types';

/**
 * A minimal localStorage, because this suite runs in node with no DOM.
 *
 * Stubbed rather than pulling in jsdom: sessionCache touches exactly these
 * four methods, and a whole DOM implementation is a large dependency to add
 * for one module that reads and writes strings.
 */
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => { store.clear(); },
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
} as Storage;
(globalThis as unknown as { window: unknown }).window = globalThis;

const AUTH_KEY = 'signal-auth-token';

function creator(status?: Profile['approval_status']): Profile {
  return {
    id: 'u1', username: 'amara', full_name: 'Amara', email: 'a@t',
    role: 'creator', approval_status: status,
  } as Profile;
}

beforeEach(() => {
  localStorage.clear();
  // shouldPrepaintShell requires a stored Supabase session to consider
  // pre-painting at all.
  localStorage.setItem(AUTH_KEY, JSON.stringify({ access_token: 'x' }));
});

describe('pre-paint shell and approval', () => {
  it('pre-paints for an approved creator', () => {
    writeSessionHint(creator('approved'));
    expect(shouldPrepaintShell()?.role).toBe('creator');
  });

  it('pre-paints for staff, who have no approval_status', () => {
    writeSessionHint({ id: 's', username: 's', full_name: 'S', email: 's@t', role: 'owner' } as Profile);
    expect(shouldPrepaintShell()?.role).toBe('owner');
  });

  it('NEVER pre-paints for a rejected creator', () => {
    // The bug: the hint recorded only the role, so the skeleton drew the full
    // creator sidebar before the "Not approved" screen replaced it.
    writeSessionHint(creator('rejected'));
    expect(shouldPrepaintShell()).toBeNull();
  });

  it('NEVER pre-paints for a pending creator', () => {
    writeSessionHint(creator('pending'));
    expect(shouldPrepaintShell()).toBeNull();
  });

  it('fails closed on a hint written before approval was recorded', () => {
    // An existing user's stored hint has no `approved` field. Treating that
    // as approved would keep the leak alive for everyone already signed in.
    localStorage.setItem('signal_session_hint',
      JSON.stringify({ role: 'creator', full_name: 'Amara' }));
    expect(shouldPrepaintShell()).toBeNull();
  });

  it('does not pre-paint once the hint is cleared', () => {
    writeSessionHint(creator('approved'));
    clearSessionHint();
    expect(shouldPrepaintShell()).toBeNull();
  });

  it('does not pre-paint without a stored session at all', () => {
    writeSessionHint(creator('approved'));
    localStorage.removeItem(AUTH_KEY);
    expect(shouldPrepaintShell()).toBeNull();
  });
});
