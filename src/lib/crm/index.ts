/**
 * Signal Management — reading and writing the CRM, from the browser.
 *
 * Every call goes to Signal's own authenticated API, which holds the
 * Airtable token. Nothing here knows the token exists, and nothing here
 * could reach Airtable directly if it tried.
 */

import { supabase } from '../supabaseClient';
import {
  CREATOR_FIELDS, BRAND_FIELDS, CREATOR_ARCHIVED,
} from './fields';
import { t, tk } from '../i18n';

export * from './fields';

/**
 * The CRM's status values (fields.ts) are Airtable data and stay English;
 * they are translated only where shown: `t(status)`. Listed here so the
 * extractor finds the keys.
 */
export const CRM_STATUS_KEYS: readonly string[] = [
  tk('Lead'), tk('Contacted'), tk('Interested'), tk('Application Submitted'), tk('Call Booked'),
  tk('Qualified'), tk('Agreement Sent'), tk('Onboarded'), tk('Campaign Ready'),
  tk('Active Campaign'), tk('Inactive'), tk('Rejected'),
  tk('Research'), tk('Contact Ready'), tk('Follow-Up'), tk('Replied'), tk('Opportunity'), tk('Proposal'),
  tk('Negotiation'), tk('Won'), tk('Lost'), tk('Repeat'), tk('Active'), tk('Prospect'),
  tk('High'), tk('Medium'), tk('Low'),
];

export type CrmTable =
  | 'creators' | 'brands' | 'deals' | 'campaigns'
  | 'finance' | 'applications' | 'candidates';

export interface CrmRecord {
  id: string;
  createdTime?: string;
  fields: Record<string, unknown>;
}

export interface CrmPage {
  records: CrmRecord[];
  offset: string | null;
  /** A sentence, when something went wrong. Never a status code alone. */
  error?: string;
}

/**
 * One authenticated call to the management API.
 *
 * Reads the body as TEXT first: a crash on the server is answered by the
 * platform with an HTML page, and parsing that as JSON gives an empty object
 * — which reaches the manager as a status code and no reason.
 */
async function crm<T>(path: string, init?: RequestInit): Promise<T | { error: string }> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { error: t('Sign in again — your session has expired.') };

    const res = await fetch(path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        ...(init?.headers ?? {}),
      },
    });

    const raw = await res.text();
    let json: Record<string, unknown> = {};
    try { json = raw ? JSON.parse(raw) : {}; } catch { /* not JSON — handled below */ }

    if (!res.ok) {
      // The server's own sentence, when it managed to send one.
      if (typeof json.error === 'string') return { error: json.error };

      if (res.status === 404) {
        return { error: t('This version of Signal does not have that yet — the site needs redeploying.') };
      }
      if (res.status === 403) return { error: t('Only Signal staff can see the CRM.') };

      // NO JSON BODY AT ALL. That is the platform answering, not the API —
      // the function crashed, timed out, or was never deployed. This used to
      // say the same sentence as the server's own catch-all, so the two
      // could not be told apart from a screenshot, and diagnosing it meant
      // guessing. The status code is the one fact that separates them.
      return {
        error: t('The CRM did not answer ({status}). The API may need redeploying — open /api/health to check.', { status: res.status }),
      };
    }
    return json as T;
  } catch {
    return { error: t('Could not reach the server. Check your connection and try again.') };
  }
}

export interface ListArgs {
  table: CrmTable;
  /** Free text. Only Creators and Brands support it server-side. */
  search?: string;
  /** Exact matches, as field id -> value. */
  filters?: Record<string, string | undefined>;
  sortField?: string;
  sortDir?: 'asc' | 'desc';
  pageSize?: number;
  offset?: string | null;
}

export async function listRecords(args: ListArgs): Promise<CrmPage> {
  const p = new URLSearchParams();
  if (args.search) p.set('q', args.search);
  for (const [field, value] of Object.entries(args.filters ?? {})) {
    if (value) p.append('filter', `${field}:${value}`);
  }
  if (args.sortField) { p.set('sort', args.sortField); p.set('dir', args.sortDir ?? 'asc'); }
  if (args.pageSize) p.set('pageSize', String(args.pageSize));
  if (args.offset) p.set('offset', args.offset);

  const r = await crm<{ records: CrmRecord[]; offset: string | null }>(
    `/api/crm/${args.table}?${p}`);
  if ('error' in r) return { records: [], offset: null, error: r.error };
  return { records: r.records ?? [], offset: r.offset ?? null };
}

/** The whole table. For the views that genuinely need every row. */
export async function listAllRecords(table: CrmTable): Promise<CrmPage & { truncated?: boolean }> {
  const r = await crm<{ records: CrmRecord[]; truncated: boolean }>(`/api/crm/${table}/all`);
  if ('error' in r) return { records: [], offset: null, error: r.error };
  return { records: r.records ?? [], offset: null, truncated: r.truncated };
}

export async function getCrmRecord(table: CrmTable, id: string): Promise<CrmRecord | { error: string }> {
  const r = await crm<{ record: CrmRecord }>(`/api/crm/${table}/record/${id}`);
  return 'error' in r ? r : r.record;
}

/** Change a record. Keys must be Airtable field ids; the server enforces it. */
export async function updateCrmRecord(
  table: CrmTable, id: string, fields: Record<string, unknown>,
): Promise<CrmRecord | { error: string }> {
  const r = await crm<{ record: CrmRecord }>(`/api/crm/${table}/record/${id}`, {
    method: 'POST', body: JSON.stringify({ fields }),
  });
  return 'error' in r ? r : r.record;
}

export interface CrmDiagnosis {
  tokenPresent: boolean;
  tokenLooksRight: boolean;
  tokenPrefix: string;
  baseId: string;
  tables: { table: string; id: string; status: number | string; ok: boolean; airtableError?: string }[];
}

/**
 * Ask the CRM what is actually wrong.
 *
 * The endpoint is staff-only, so it cannot be opened in a browser tab —
 * there is no session header on a plain navigation. Which is why this is a
 * button rather than a URL to paste.
 */
export async function diagnoseCrm(): Promise<CrmDiagnosis | { error: string }> {
  return crm<CrmDiagnosis>('/api/crm-diagnose');
}

/** What each answer means, in words rather than a status code. */
export function explainDiagnosis(d: CrmDiagnosis): string[] {
  const notes: string[] = [];

  if (!d.tokenPresent) {
    notes.push(t('There is no Airtable token on this deployment. Add AIRTABLE_TOKEN in Vercel and redeploy.'));
    return notes;
  }
  if (!d.tokenLooksRight) {
    // Airtable retired API keys in 2024 and they fail in a way no message
    // explains — this is the only place that would catch it.
    notes.push(t('The token starts "{prefix}" rather than "pat". Personal Access Tokens start with pat; an older API key will never work.', { prefix: d.tokenPrefix }));
  }

  const bad = d.tables.filter(t => !t.ok);
  if (bad.length === 0) {
    notes.push(t('Every table answered. The CRM connection is healthy — if a page is still failing, the fault is in Signal, not Airtable.'));
    return notes;
  }

  if (bad.every(t => t.status === 403 || t.airtableError === 'INVALID_PERMISSIONS')) {
    notes.push(t('The token is valid but does not have access to this base. In Airtable, open the token and add "Signal Agency Operations CRM" under Access — scopes and base access are set separately, and a token can have the right scopes with no bases attached.'));
    return notes;
  }
  if (bad.some(t => t.status === 401)) {
    notes.push(t('Airtable rejected the token outright. It may have been revoked or regenerated.'));
  }
  if (bad.some(t => t.status === 404 || t.airtableError === 'TABLE_NOT_FOUND')) {
    notes.push(t('These tables were not found: {tables}. A table id has changed in Airtable.', { tables: bad.filter(x => x.status === 404).map(x => x.table).join(', ') }));
  }
  if (bad.some(t => t.status === 429)) {
    notes.push(t('Airtable is rate limiting. Harmless — wait a few seconds and try again.'));
  }
  if (bad.some(t => t.status === 'timeout' || t.status === 'unreachable')) {
    notes.push(t('Airtable could not be reached from the server. That is a network problem rather than a permissions one.'));
  }
  if (notes.length === 0) {
    notes.push(t('Airtable answered with {list}.', { list: bad.map(x => `${x.table}: ${x.status}`).join(', ') }));
  }
  return notes;
}

export async function globalSearch(term: string): Promise<{ table: CrmTable; records: CrmRecord[] }[]> {
  if (term.trim().length < 2) return [];
  const r = await crm<{ results: { table: CrmTable; records: CrmRecord[] }[] }>(
    `/api/crm-search?q=${encodeURIComponent(term.trim())}`);
  return 'error' in r ? [] : (r.results ?? []);
}

// ── Schema ────────────────────────────────────────────────────────────────────
export interface FieldMeta { name: string; type: string }
export interface TableSchema { name: string; fields: Record<string, FieldMeta> }

/**
 * The real field names, fetched once per page session.
 *
 * A module-level promise rather than a value: several tables can mount at
 * once (a manager with two CRM tabs open) and each would otherwise fire its
 * own request before the first had a chance to resolve and be reused.
 * Caching the PROMISE means the second caller awaits the first call's
 * result instead of starting a second one.
 *
 * NEVER THROWS. A token without schema.bases:read — a real, separate grant
 * from the write scope, which a token built before this feature existed
 * will not have — gets a 403 here specifically. That must not take the
 * whole page down over a scope nobody may have meant to grant; every caller
 * gets `null` back and falls to the id-based label it already had.
 */
let schemaPromise: Promise<Record<CrmTable, TableSchema> | null> | null = null;

export function getCrmSchema(): Promise<Record<CrmTable, TableSchema> | null> {
  if (!schemaPromise) {
    schemaPromise = crm<Record<CrmTable, TableSchema>>('/api/crm-schema').then(r => {
      if ('error' in r) {
        console.warn('[crm] schema unavailable, falling back to field ids:', r.error);
        // Do not cache the failure: a scope added later in the same session
        // (staff fixes the token, hits Refresh) should be tried again rather
        // than staying broken until a full reload.
        schemaPromise = null;
        return null;
      }
      return r;
    });
  }
  return schemaPromise;
}

/** A field's real name, or the id itself when the schema could not be read. */
export function fieldLabel(schema: TableSchema | null | undefined, fieldId: string): string {
  return schema?.fields?.[fieldId]?.name ?? fieldId;
}

// ── Reading a record ─────────────────────────────────────────────────────────
/** A field as text, whatever Airtable actually stored in it. */
export function str(rec: CrmRecord | null | undefined, field: string): string {
  const v = rec?.fields?.[field];
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(x => (typeof x === 'object' && x ? JSON.stringify(x) : String(x))).join(', ');
  if (typeof v === 'object') return '';
  return String(v);
}

export function num(rec: CrmRecord | null | undefined, field: string): number | null {
  const v = rec?.fields?.[field];
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/**
 * Every field a record actually carries, for the tables whose ids are not
 * documented. This is how Campaigns, Deals and Finance get usable pages
 * without inventing a schema — the record itself says what it has.
 */
export function describeRecord(rec: CrmRecord): { field: string; value: string }[] {
  return Object.entries(rec.fields ?? {})
    .map(([field, v]) => ({
      field,
      value: Array.isArray(v)
        ? v.map(x => (typeof x === 'object' && x !== null ? ((x as Record<string, unknown>).name ?? (x as Record<string, unknown>).url ?? '') : x)).filter(Boolean).join(', ')
        : v == null ? '' : typeof v === 'object' ? '' : String(v),
    }))
    .filter(r => r.value !== '');
}

// ── Follow-ups ───────────────────────────────────────────────────────────────
export type FollowUpWhen = 'overdue' | 'today' | 'upcoming' | 'none';

/** Where a next-action date sits relative to now. */
export function followUpWhen(iso: string): FollowUpWhen {
  if (!iso) return 'none';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'none';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(d); due.setHours(0, 0, 0, 0);
  if (due.getTime() < today.getTime()) return 'overdue';
  if (due.getTime() === today.getTime()) return 'today';
  return 'upcoming';
}

export function daysSince(iso: string): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86_400_000);
}

export interface FollowUp {
  kind: 'creator' | 'brand';
  id: string;
  who: string;
  sub: string;
  action: string;
  dueDate: string;
  when: FollowUpWhen;
  status: string;
  lastContact: string;
}

/**
 * Turn CRM rows into one list of work.
 *
 * Built from Last Contact, Next Action, Next Action Date and Status, which
 * the CRM already carries — rather than a separate task table that would
 * immediately disagree with them.
 */
export function toFollowUps(creators: CrmRecord[], brands: CrmRecord[]): FollowUp[] {
  const out: FollowUp[] = [];

  for (const r of creators) {
    const status = str(r, CREATOR_FIELDS.status);
    // A rejected creator with a stale next-action date is not work.
    if (CREATOR_ARCHIVED.includes(status)) continue;
    const dueDate = str(r, CREATOR_FIELDS.nextActionDate);
    const action = str(r, CREATOR_FIELDS.nextAction);
    if (!dueDate && !action) continue;
    out.push({
      kind: 'creator', id: r.id,
      who: str(r, CREATOR_FIELDS.name) || str(r, CREATOR_FIELDS.handle) || t('Creator'),
      sub: str(r, CREATOR_FIELDS.handle),
      action, dueDate, when: followUpWhen(dueDate), status,
      lastContact: str(r, CREATOR_FIELDS.lastContact),
    });
  }

  for (const r of brands) {
    const status = str(r, BRAND_FIELDS.status);
    if (status === 'Lost') continue;
    const dueDate = str(r, BRAND_FIELDS.nextActionDate);
    const action = str(r, BRAND_FIELDS.nextAction);
    if (!dueDate && !action) continue;
    out.push({
      kind: 'brand', id: r.id,
      who: str(r, BRAND_FIELDS.company) || t('Brand'),
      sub: str(r, BRAND_FIELDS.contactName),
      action, dueDate, when: followUpWhen(dueDate), status,
      lastContact: str(r, BRAND_FIELDS.lastContact),
    });
  }

  // Soonest first; undated last, because a missing date must not read as
  // the most urgent thing on the list.
  const rank = { overdue: 0, today: 1, upcoming: 2, none: 3 };
  return out.sort((a, b) =>
    rank[a.when] - rank[b.when] || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
}

// ── Inviting a CRM creator into Signal ──────────────────────────────────────

export interface AirtableInvite {
  airtable_record_id: string;
  email: string;
  user_id: string | null;
  status: 'inviting' | 'invited' | 'linked' | 'joined' | 'failed';
  invited_at: string | null;
  joined_at: string | null;
  last_error: string | null;
}

/** Where this record's invitation stands, if there is one. Staff only (RLS). */
export async function getCrmInvite(recordId: string): Promise<AirtableInvite | null> {
  const { data } = await supabase.from('airtable_invites').select('*').eq('airtable_record_id', recordId).maybeSingle();
  return (data as AirtableInvite) ?? null;
}

/**
 * Invite this CRM creator into Signal. Deliberate and once-only: the server
 * refuses to send a second invitation for the same record.
 */
export async function inviteCrmCreator(recordId: string): Promise<{ invite: AirtableInvite; already?: boolean; invited?: boolean } | { error: string }> {
  return crm(`/api/crm/creators/${recordId}/invite`, { method: 'POST', body: JSON.stringify({ origin: window.location.origin }) });
}
