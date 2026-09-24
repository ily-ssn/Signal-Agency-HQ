/**
 * A token outlives the account it belongs to.
 *
 * Deleting a creator removes the auth user and, by cascade, their profile.
 * Their browser keeps the JWT until it expires, so they go on looking signed
 * in — and the app, finding no profile, sent them to the registration form.
 * Submitting it produced:
 *
 *   insert or update on table "profiles" violates foreign key constraint
 *   "profiles_id_fkey"
 *
 * which is the database correctly refusing a profile for a user that is not
 * there, and is meaningless to the person reading it.
 */

import { describe, it, expect } from 'vitest';
import { isDeletedAccount } from './db';

describe('recognising a deleted account', () => {
  it('recognises the foreign key violation the form actually showed', () => {
    expect(isDeletedAccount(
      'insert or update on table "profiles" violates foreign key constraint "profiles_id_fkey"',
    )).toBe(true);
  });

  it('recognises what the auth server says about a deleted user', () => {
    expect(isDeletedAccount('User from sub claim in JWT does not exist')).toBe(true);
    expect(isDeletedAccount('user_not_found')).toBe(true);
  });

  it('does NOT mistake ordinary failures for a deleted account', () => {
    // Signing somebody out on one of these would be the "logs me in then
    // kicks me out" loop, which is worse than the bug being fixed.
    for (const other of [
      'permission denied for table pending_registrations',
      'new row violates row-level security policy for table "profiles"',
      'duplicate key value violates unique constraint "profiles_username_key"',
      'insert or update on table "campaign_creators" violates foreign key constraint "campaign_creators_opportunity_id_fkey"',
      'Failed to fetch',
      'JWT expired',
    ]) {
      expect(isDeletedAccount(other), other).toBe(false);
    }
  });
});
