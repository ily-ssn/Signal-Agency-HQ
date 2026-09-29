import { describe, it, expect } from 'vitest';
import { readdirSync } from 'fs';

/**
 * Vercel turns EVERY file in api/ (except _-prefixed ones) into a serverless
 * function, and the Hobby plan refuses a deployment with more than 12.
 * Adding api/push.ts and its test tipped it to 13, and every deployment was
 * silently rejected for a day. Signal needs exactly one: api/server.ts.
 * Helpers live in api/_lib, tests in tests/.
 */
describe('Vercel functions', () => {
  it('api/ holds only the server (helpers in api/_lib, tests elsewhere)', () => {
    const fns = readdirSync('api').filter(f => /\.(ts|js|mjs)$/.test(f) && !f.startsWith('_') && !f.startsWith('.'));
    expect(fns).toEqual(['server.ts']);
  });
});
