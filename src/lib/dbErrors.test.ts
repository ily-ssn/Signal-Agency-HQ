import { describe, it, expect } from 'vitest';
import { needsDbUpdate, friendlyDbError } from './dbErrors';

describe('database errors people can act on', () => {
  it('spots a feature whose SQL has not been run yet', () => {
    expect(needsDbUpdate('Could not find the function public.set_creator_check(p_creator, p_item, p_note, p_result) in the schema cache')).toBe(true);
    expect(needsDbUpdate('relation "public.campaign_files" does not exist')).toBe(true);
    expect(friendlyDbError('Could not find the function public.x in the schema cache', 'x')).toMatch(/RUN_NEXT\.sql/);
  });
  it('passes on messages written for people, hides technical ones', () => {
    expect(friendlyDbError('P0001: Say what you found.', 'fallback')).toBe('Say what you found.');
    expect(friendlyDbError('new row violates row-level security policy', 'fallback')).toBe('fallback');
  });
});
