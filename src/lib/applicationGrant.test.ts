/**
 * The application allowlist must match the database grant. Exactly.
 *
 * WHY THIS TEST EXISTS. Postgres refuses an UPDATE that NAMES any column
 * outside the grant, whatever the value. So the client and the database do
 * not merely need to agree in spirit — one extra name in the payload fails
 * the whole save, and the applicant sees a form that will not save with an
 * error about something else entirely. That shipped, and it stopped every
 * returning applicant.
 *
 * Reading the grant out of the migration text rather than out of a live
 * database keeps this runnable in CI with no database at all. The migration
 * IS the source of truth for what production will allow.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { WRITABLE_APPLICATION_FIELDS } from './db';

const MIGRATIONS = join(__dirname, '..', '..', 'supabase', 'migrations');

/** Every column any migration grants UPDATE on, for pending_registrations. */
function grantedColumns(): Set<string> {
  const granted = new Set<string>();
  for (const file of ['023_creator_application.sql', '030_applicant_can_save.sql', '040_adult_confirmation.sql', '055_creator_needs.sql', '068_youtube_application_fields.sql']) {
    const sql = readFileSync(join(MIGRATIONS, file), 'utf8');
    // GRANT UPDATE ( a, b, c ) ON pending_registrations TO authenticated;
    const re = /GRANT\s+UPDATE\s*\(([^)]*)\)\s*ON\s+pending_registrations/gis;
    for (const m of sql.matchAll(re)) {
      for (const raw of m[1].split(',')) {
        const col = raw.replace(/--.*$/gm, '').trim();
        if (col) granted.add(col);
      }
    }
  }
  return granted;
}

describe('the application allowlist and the database grant', () => {
  const granted = grantedColumns();

  it('the migrations actually grant something (guards the parser itself)', () => {
    expect(granted.size).toBeGreaterThan(20);
  });

  it('every field the client sends is one the database accepts', () => {
    const notGranted = WRITABLE_APPLICATION_FIELDS.filter(f => !granted.has(f));
    // A name in this list is a save that fails for EVERY applicant, on every
    // step, whatever they typed.
    expect(notGranted).toEqual([]);
  });

  it('never sends user_id — the column that caused this', () => {
    expect(WRITABLE_APPLICATION_FIELDS).not.toContain('user_id');
  });

  it('never sends a decision field', () => {
    for (const f of ['internal_notes', 'review_notes', 'info_requested',
                     'info_requested_at', 'reviewed_at', 'reviewed_by',
                     'activated_at', 'reapply_count', 'id', 'created_at']) {
      expect(WRITABLE_APPLICATION_FIELDS).not.toContain(f);
    }
  });

  it('covers what the database allows, so no field is silently undroppable', () => {
    // The other direction: a granted column the client never sends is a form
    // field that will quietly never save. `status` and `submitted_at` are set
    // by saveApplication itself, so they are expected on both sides.
    const unused = [...granted].filter(g => !WRITABLE_APPLICATION_FIELDS.includes(g as never));
    expect(unused).toEqual([]);
  });
});
