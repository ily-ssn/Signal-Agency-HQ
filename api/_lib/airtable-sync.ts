/**
 * Airtable write-back: the server half of migration 047's queue.
 *
 * Signal decisions (approved, declined, on a campaign…) are queued in
 * Supabase in the same transaction as the decision. This drains the queue
 * into the linked Airtable Creator record. Airtable failing never undoes a
 * Signal decision; the row is retried with back-off and, after five tries,
 * shown to staff with a Retry button.
 *
 * WHAT IT WILL AND WILL NOT WRITE
 *   - Creator Status, forward only along the CRM's own pipeline. A creator
 *     a manager has already moved to "Campaign Ready" is not dragged back to
 *     "Onboarded" by a late event. Rejected/Inactive can be left (a declined
 *     creator re-applying is real), and "Rejected" never demotes somebody
 *     who is already Onboarded or further.
 *   - Next Action, only when it is empty — never over a manager's own note.
 *   - The owner-named AIRTABLE_SIGNAL_STATUS_FIELD, when it is configured.
 *   typecast stays off (see updateRecord): an option that does not exist in
 *   Airtable fails loudly instead of being invented.
 */
import { getRecord, updateRecord, AirtableError, hasAirtable } from './airtable.js';

/** Mirrors src/lib/crm/fields.ts — a test keeps the two identical. */
export const SYNC_FIELDS = { status: 'fldntN8RXrdptOK92', nextAction: 'fldBzrV9vPkiL3XGC' } as const;
export const PIPELINE = [
  'Lead', 'Contacted', 'Interested', 'Application Submitted', 'Call Booked',
  'Qualified', 'Agreement Sent', 'Onboarded', 'Campaign Ready',
  'Active Campaign', 'Inactive', 'Rejected',
] as const;
const OFF_PIPELINE = new Set(['Inactive', 'Rejected']);
const rank = (s: string) => PIPELINE.indexOf(s as typeof PIPELINE[number]);

export type Plan = { write: boolean; why?: string };

export function planStatus(current: string | undefined | null, target: string): Plan {
  if (rank(target) < 0) return { write: false, why: `"${target}" is not a Creator status in the CRM` };
  const cur = (current ?? '').trim();
  if (!cur) return { write: true };
  if (cur === target) return { write: false, why: `already ${cur}` };
  if (rank(cur) < 0) return { write: false, why: `current status "${cur}" is not one Signal knows; left for a person` };
  if (target === 'Rejected') {
    return rank(cur) < rank('Onboarded') || OFF_PIPELINE.has(cur)
      ? { write: true } : { write: false, why: `already ${cur}; a declined re-application does not demote them` };
  }
  if (OFF_PIPELINE.has(cur)) return { write: true };
  return rank(target) > rank(cur) ? { write: true } : { write: false, why: `already further along (${cur})` };
}

export interface SyncRow { id: string; kind: 'creator_status' | 'creator_next_action' | 'signal_status'; record_id: string; payload: Record<string, string> }
export type Outcome = { outcome: 'done' | 'skipped' | 'failed'; note: string };

export async function applySync(row: SyncRow, env: { signalStatusField?: string } = {}): Promise<Outcome> {
  if (!hasAirtable) return { outcome: 'failed', note: 'AIRTABLE_TOKEN is not set' };
  try {
    if (row.kind === 'signal_status') {
      if (!env.signalStatusField) return { outcome: 'skipped', note: 'AIRTABLE_SIGNAL_STATUS_FIELD is not set' };
      await updateRecord('creators', row.record_id, { [env.signalStatusField]: row.payload.value });
      return { outcome: 'done', note: `${env.signalStatusField} → ${row.payload.value}` };
    }
    const rec = await getRecord('creators', row.record_id);
    const fields = (rec.fields ?? {}) as Record<string, unknown>;
    if (row.kind === 'creator_status') {
      const current = typeof fields[SYNC_FIELDS.status] === 'string' ? fields[SYNC_FIELDS.status] as string : '';
      const plan = planStatus(current, row.payload.status);
      if (!plan.write) return { outcome: 'skipped', note: plan.why ?? 'no change needed' };
      await updateRecord('creators', row.record_id, { [SYNC_FIELDS.status]: row.payload.status });
      return { outcome: 'done', note: `Status ${current || '(empty)'} → ${row.payload.status}` };
    }
    const existing = fields[SYNC_FIELDS.nextAction];
    if (typeof existing === 'string' && existing.trim()) return { outcome: 'skipped', note: 'Next Action already set by a person' };
    await updateRecord('creators', row.record_id, { [SYNC_FIELDS.nextAction]: row.payload.text });
    return { outcome: 'done', note: 'Next Action filled' };
  } catch (e) {
    const status = e instanceof AirtableError ? e.status : 0;
    // Never Airtable's body (it can echo request context) — the class of failure only.
    const note = status === 404 ? 'the linked Airtable record no longer exists'
      : status === 422 ? 'Airtable refused the value (is the option in the list?)'
      : status === 429 ? 'rate limited by Airtable'
      : status ? `Airtable answered ${status}` : 'Airtable not reachable';
    return { outcome: 'failed', note };
  }
}
