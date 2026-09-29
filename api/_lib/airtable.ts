/**
 * Signal — the Airtable client. SERVER SIDE ONLY.
 *
 * WHY THIS FILE EXISTS AT ALL. Airtable's Personal Access Token is a bearer
 * credential for the whole base: anyone holding it can read every creator's
 * email and rate, and rewrite the CRM. It must never reach a browser. This
 * project is Vite, which inlines only `VITE_`-prefixed variables into the
 * bundle, so `AIRTABLE_TOKEN` is server-only by construction — but that is a
 * property worth stating rather than relying on quietly, which is why the
 * name is checked below.
 *
 * SO THE SHAPE IS: browser → Signal's authenticated API → Airtable. Never
 * browser → Airtable. Every route that uses this sits behind verifyAuth and
 * staffOnly in server.ts.
 *
 * WHAT THIS IS NOT. It is not a sync engine. Airtable is the source of
 * truth; Signal reads it on demand and writes back. There are no webhooks
 * and no mirrored copy to drift out of date.
 */

const API = 'https://api.airtable.com/v0';

/** The base is fixed: Signal Agency Operations CRM. */
export const BASE_ID = process.env.AIRTABLE_BASE_ID || 'appTuHGZ1IVuAOZy6';

/**
 * The tables, by id rather than name.
 *
 * Ids because a table renamed in the Airtable UI keeps its id, and a rename
 * is exactly the sort of thing that happens on a Tuesday without anybody
 * telling the engineer.
 */
export const TABLES = {
  creators:     'tblL4jdvqWC1YvtX0',
  brands:       'tblave8Mp8FUB7a8t',
  deals:        'tblXtuNgDFdMYfRT0',
  campaigns:    'tbl7LPsMuenaam9Ae',
  finance:      'tblJsnwqQXf2uBXII',
  applications: 'tblUuJlnEsNvDJZsC',
  candidates:   'tblpiBztOcNmUgWy6',
} as const;

export type TableKey = keyof typeof TABLES;

export function isTableKey(v: unknown): v is TableKey {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(TABLES, v);
}

export const hasAirtable = Boolean(process.env.AIRTABLE_TOKEN);

export interface AirtableRecord {
  id: string;
  createdTime?: string;
  fields: Record<string, unknown>;
}

/** Raised for anything the caller should see a sentence about. */
export class AirtableError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
    this.name = 'AirtableError';
  }
}

/**
 * One request, with the two failure modes Airtable actually has.
 *
 * RATE LIMITING is 5 requests/second/base and comes back as 429. Airtable
 * asks for a 30 second wait; that is far too long to hold a dashboard
 * request open, so this backs off briefly and retries a few times, then
 * says so plainly rather than hanging.
 *
 * THE ERROR BODY IS NOT PASSED THROUGH. Airtable echoes request context in
 * its errors, and this module's requests carry the token in a header — so
 * the safe thing is to report the status and a sentence of our own, never
 * whatever came back.
 */
async function request(
  path: string,
  init: { method?: string; body?: unknown; query?: URLSearchParams; rawPath?: boolean } = {},
  attempt = 0,
): Promise<unknown> {
  const token = process.env.AIRTABLE_TOKEN;
  if (!token) {
    throw new AirtableError(
      'This server has no AIRTABLE_TOKEN, so Signal Management cannot reach the CRM. '
      + 'Add it to the deployment environment and redeploy — /api/health reports whether it is set.',
      503,
    );
  }

  const qs = init.query && [...init.query.keys()].length ? `?${init.query}` : '';
  // Record endpoints live at /v0/{baseId}/{table}; the metadata API lives at
  // /v0/meta/bases/{baseId}/tables — a different shape, not a table under the
  // base. rawPath skips the automatic BASE_ID prefix for callers that already
  // have the full path after /v0/.
  const url = init.rawPath ? `${API}/${path}${qs}` : `${API}/${BASE_ID}/${path}${qs}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      // EIGHT SECONDS, NOT TWENTY. A Vercel function is killed at 10s by
      // default, so a 20s timeout can never fire: the platform gets there
      // first and answers with its own 502 HTML page, which carries no JSON
      // for the client to read. The dashboard then showed "the CRM did not
      // answer" with no reason, for a request that was still in flight.
      //
      // Ours has to expire INSIDE the platform's budget, or it is not a
      // timeout at all.
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    const why = (e as Error)?.name === 'TimeoutError' ? 'timed out' : 'could not be reached';
    throw new AirtableError(`The CRM ${why}. Try again in a moment.`);
  }

  if (res.status === 429) {
    if (attempt < 3) {
      // 250ms, 750ms, 2.25s — inside the base's 5/second budget and well
      // under any sensible request timeout.
      await new Promise(r => setTimeout(r, 250 * 3 ** attempt));
      return request(path, init, attempt + 1);
    }
    throw new AirtableError('The CRM is rate limiting us. Wait a few seconds and refresh.', 429);
  }

  if (!res.ok) {
    // Logged server-side for diagnosis; never returned to the browser.
    const detail = await res.text().catch(() => '');
    console.error('[airtable]', res.status, path, detail.slice(0, 300));

    if (res.status === 401 || res.status === 403) {
      // 403, NOT 502. A permissions problem is not a broken gateway, and
      // saying 502 made this failure indistinguishable from the function
      // itself dying — which is exactly the confusion that cost an evening:
      // the browser logged "responded with a status of 502" for what was
      // actually a token without access to the base.
      throw new AirtableError(
        'Signal is not authorised to read the CRM. In Airtable, open the token and check '
        + '"Signal Agency Operations CRM" is listed under Access — scopes and base access are separate.',
        403,
      );
    }
    if (res.status === 404) {
      throw new AirtableError('That CRM table or record no longer exists.', 404);
    }
    if (res.status === 422) {
      throw new AirtableError('The CRM refused that change — a field or value did not match its schema.', 422);
    }
    throw new AirtableError('The CRM returned an error. Try again in a moment.', 502);
  }

  return res.json();
}

export interface ListOptions {
  /** Airtable formula. Built server-side only — never taken from the client raw. */
  filterByFormula?: string;
  sort?: { field: string; direction?: 'asc' | 'desc' }[];
  fields?: string[];
  view?: string;
  /** Stop after this many records. Airtable pages at 100. */
  maxRecords?: number;
  pageSize?: number;
  offset?: string;
}

/**
 * ONE page of records, with Airtable's own cursor.
 *
 * Exposed as well as `listAll` because a CRM of a few thousand creators
 * should not be pulled in full to draw the first twenty rows.
 */
export async function listPage(
  table: TableKey,
  opts: ListOptions = {},
): Promise<{ records: AirtableRecord[]; offset?: string }> {
  const q = new URLSearchParams();
  if (opts.filterByFormula) q.set('filterByFormula', opts.filterByFormula);
  if (opts.view) q.set('view', opts.view);
  if (opts.offset) q.set('offset', opts.offset);
  q.set('pageSize', String(Math.min(Math.max(opts.pageSize ?? 100, 1), 100)));
  // Return field NAMES keyed by id would be ideal, but Airtable returns names
  // by default and ids only with returnFieldsByFieldId. Ids are stable across
  // renames, which is the whole reason the mappings use them.
  q.set('returnFieldsByFieldId', 'true');
  for (const s of opts.sort ?? []) {
    const i = (opts.sort ?? []).indexOf(s);
    q.append(`sort[${i}][field]`, s.field);
    q.append(`sort[${i}][direction]`, s.direction ?? 'asc');
  }
  for (const f of opts.fields ?? []) q.append('fields[]', f);

  const json = await request(TABLES[table], { query: q }) as
    { records?: AirtableRecord[]; offset?: string };
  return { records: json.records ?? [], offset: json.offset };
}

/**
 * Every record, following the cursor.
 *
 * CAPPED ON PURPOSE. An unbounded walk of a table somebody has been pasting
 * into for a year is how a dashboard request turns into forty Airtable calls
 * and a rate limit. The cap is generous and the caller is told when it bit.
 */
export async function listAll(
  table: TableKey,
  opts: ListOptions = {},
  cap = 2000,
): Promise<{ records: AirtableRecord[]; truncated: boolean }> {
  const out: AirtableRecord[] = [];
  let offset: string | undefined;
  let pages = 0;

  // A WALL-CLOCK BUDGET, not just a page count. Twenty-five pages at eight
  // seconds each is over three minutes, and the function is killed at ten —
  // so a table large enough to need several pages would always die as a 502
  // rather than returning the rows it already had.
  //
  // Six seconds leaves room to serialise the response inside the platform's
  // budget. Whatever has been fetched by then is returned and flagged as
  // truncated, which is a partial answer the caller can say something honest
  // about. A dead function is not.
  const started = Date.now();
  const BUDGET_MS = 6000;

  do {
    const page = await listPage(table, { ...opts, offset });
    out.push(...page.records);
    offset = page.offset;
    pages++;

    const outOfTime = Date.now() - started > BUDGET_MS;
    if (out.length >= cap || pages > 25 || outOfTime) {
      return { records: out.slice(0, cap), truncated: Boolean(offset) };
    }
  } while (offset);

  return { records: out, truncated: false };
}

export async function getRecord(table: TableKey, id: string): Promise<AirtableRecord> {
  if (!/^rec[A-Za-z0-9]{14,}$/.test(id)) throw new AirtableError('That is not a CRM record id.', 400);
  const q = new URLSearchParams({ returnFieldsByFieldId: 'true' });
  return await request(`${TABLES[table]}/${id}`, { query: q }) as AirtableRecord;
}

/**
 * Change a record.
 *
 * PATCH, not PUT: PUT clears every field the caller did not send, so a
 * detail page that posted only the three fields somebody edited would wipe
 * the rest of the CRM row. `typecast` is deliberately OFF — it invents
 * select options from typos, and a status of "Intersted" silently joining
 * the list is a data-quality problem nobody would notice for months.
 */
export async function updateRecord(
  table: TableKey,
  id: string,
  fields: Record<string, unknown>,
): Promise<AirtableRecord> {
  if (!/^rec[A-Za-z0-9]{14,}$/.test(id)) throw new AirtableError('That is not a CRM record id.', 400);
  if (!fields || Object.keys(fields).length === 0) {
    throw new AirtableError('Nothing to change.', 400);
  }
  return await request(`${TABLES[table]}/${id}`, {
    method: 'PATCH',
    body: { fields, returnFieldsByFieldId: true },
  }) as AirtableRecord;
}

export async function createRecord(
  table: TableKey,
  fields: Record<string, unknown>,
): Promise<AirtableRecord> {
  return await request(TABLES[table], {
    method: 'POST',
    body: { fields, returnFieldsByFieldId: true },
  }) as AirtableRecord;
}

export interface FieldMeta { name: string; type: string }
export interface TableSchema { name: string; fields: Record<string, FieldMeta> }

/**
 * The real field names, from Airtable itself — not guessed, not hand-typed.
 *
 * WHY THIS EXISTS. Campaigns, Deals, Finance, Applications and Campaign
 * Candidates had no documented field ids, so their pages rendered raw
 * fragments of the field id as column headers (`fldXtuNgDFdM...` shortened
 * to `9UQGGK7W`) — legible to nobody. Typing out five more hand-built field
 * maps, the way Creators and Brands have, means re-typing them every time a
 * column is renamed in Airtable and getting a silently wrong label when
 * somebody forgets.
 *
 * Airtable's Metadata API already knows every field's real name — this asks
 * it, once, and the six tables Signal maps by hand can eventually retire in
 * favour of it too.
 *
 * REQUIRES ITS OWN SCOPE. `schema.bases:read`, which is NOT implied by
 * `schema.bases:write` — Airtable's scopes are independent, read is not a
 * subset of write. A token without it gets a 403 here specifically, while
 * every other route keeps working: this degrades to the old id-based labels
 * rather than taking the page down over a missing scope nobody may have
 * meant to grant.
 *
 * CACHED for five minutes, module-level. A base's field names change on the
 * order of "someone renamed a column this afternoon", not every request —
 * calling this on every page load would spend the rate-limit budget on
 * information that is true.
 */
let schemaCache: { at: number; value: Record<TableKey, TableSchema> } | null = null;
const SCHEMA_TTL_MS = 5 * 60_000;

export async function getSchema(): Promise<Record<TableKey, TableSchema>> {
  if (schemaCache && Date.now() - schemaCache.at < SCHEMA_TTL_MS) return schemaCache.value;

  const json = await request(`meta/bases/${BASE_ID}/tables`, { rawPath: true }) as {
    tables?: { id: string; name: string; fields?: { id: string; name: string; type: string }[] }[];
  };

  const byId = new Map((json.tables ?? []).map(t => [t.id, t]));
  const out = {} as Record<TableKey, TableSchema>;

  for (const [key, tableId] of Object.entries(TABLES) as [TableKey, string][]) {
    const t = byId.get(tableId);
    out[key] = {
      name: t?.name ?? key,
      fields: Object.fromEntries((t?.fields ?? []).map(f => [f.id, { name: f.name, type: f.type }])),
    };
  }

  schemaCache = { at: Date.now(), value: out };
  return out;
}

/**
 * One minimal call per table, reporting what came back.
 *
 * WHY THIS EXISTS. "Signal could not reach the CRM" covers a dozen different
 * causes — a token without this base in its scope, a table id that has moved,
 * a rate limit, a field parameter Airtable rejected — and from the outside
 * they look identical. Guessing which one it is, from a screenshot, across a
 * deploy cycle, is not debugging.
 *
 * SAFE TO EXPOSE (to staff). It returns the HTTP status and Airtable's own
 * error TYPE, never the response body — Airtable echoes request context in
 * its errors and this module's requests carry the token in a header. The
 * token itself is reported only as present/absent and its first four
 * characters, which is enough to spot a value that is not a PAT at all.
 */
export async function diagnose(): Promise<{
  tokenPresent: boolean;
  tokenLooksRight: boolean;
  tokenPrefix: string;
  baseId: string;
  tables: { table: string; id: string; status: number | string; ok: boolean; airtableError?: string }[];
}> {
  const token = process.env.AIRTABLE_TOKEN ?? '';
  const out: { table: string; id: string; status: number | string; ok: boolean; airtableError?: string }[] = [];

  for (const [name, id] of Object.entries(TABLES)) {
    if (!token) { out.push({ table: name, id, status: 'no token', ok: false }); continue; }
    try {
      const res = await fetch(`${API}/${BASE_ID}/${id}?maxRecords=1`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      let airtableError: string | undefined;
      if (!res.ok) {
        // The TYPE only — a short machine string like INVALID_PERMISSIONS or
        // TABLE_NOT_FOUND. Never the message, which can quote the request.
        try {
          const body = await res.json() as { error?: { type?: string } | string };
          airtableError = typeof body.error === 'string' ? body.error : body.error?.type;
        } catch { /* not JSON */ }
      }
      out.push({ table: name, id, status: res.status, ok: res.ok, airtableError });
    } catch (e) {
      out.push({
        table: name, id,
        status: (e as Error)?.name === 'TimeoutError' ? 'timeout' : 'unreachable',
        ok: false,
      });
    }
  }

  return {
    tokenPresent: Boolean(token),
    // A PAT starts with `pat`. An old API key starts with `key` and was
    // switched off by Airtable in 2024, which fails in a way nothing says.
    tokenLooksRight: token.startsWith('pat'),
    tokenPrefix: token ? token.slice(0, 3) : '',
    baseId: BASE_ID,
    tables: out,
  };
}

// ── Formula helpers ──────────────────────────────────────────────────────────
/**
 * Quote a value for an Airtable formula.
 *
 * Airtable formulas are a string language, so a search for  O'Brien  ends the
 * literal early and the rest is parsed as syntax. Escaped here, once, rather
 * than at each call site.
 */
export function q(value: string): string {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Case-insensitive contains, across several fields. */
export function searchFormula(fieldIds: string[], term: string): string {
  const needle = q(term.toLowerCase());
  const parts = fieldIds.map(f => `FIND(${needle}, LOWER({${f}} & ""))`);
  return `OR(${parts.join(',')})`;
}

export function andFormula(parts: (string | null | undefined)[]): string | undefined {
  const real = parts.filter(Boolean) as string[];
  if (real.length === 0) return undefined;
  return real.length === 1 ? real[0] : `AND(${real.join(',')})`;
}
