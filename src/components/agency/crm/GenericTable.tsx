/**
 * Signal Management — the tables whose schema Signal does not know yet.
 *
 * CAMPAIGNS, DEALS, FINANCE, APPLICATIONS and CAMPAIGN CANDIDATES have table
 * ids but no documented field ids, and the Airtable base could not be
 * introspected from the build environment. Two honest options existed:
 *
 *   1. guess field names, and ship five pages of blank columns that would
 *      look broken and stay broken until somebody noticed why;
 *   2. read what each record actually carries, and draw that.
 *
 * This is the second. The first three fields of the first record become the
 * columns — records in a table share a shape, so that is a reasonable guess
 * at what matters — and opening a row shows everything it holds. It is not
 * as good as a designed page, and it says so, but it is genuinely usable on
 * day one and it cannot be wrong about a schema it never assumed.
 *
 * Send the field ids and these become first-class pages like Creators.
 */

import { BackCircle } from '../../shared/ui';
import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Info } from 'lucide-react';
import { F, S, R } from '../../shared/formKit';
import {
  listRecords, describeRecord, getCrmSchema, fieldLabel,
  type CrmRecord, type CrmTable as TableKey, type TableSchema,
} from '../../../lib/crm';
import CrmTable, { Muted, type Column } from './CrmTable';
import { t, tk } from '../../../lib/i18n';

const META: Record<string, { title: string; lede: string }> = {
  campaigns: {
    title: tk('Campaigns'),
    lede: tk('Live from the CRM. Every field each campaign record carries — open one to see it in full.'),
  },
  deals: {
    title: tk('Deals'),
    lede: tk('Commercial opportunities between Signal, brands and creators, straight from the CRM.'),
  },
  finance: {
    title: tk('Finance'),
    lede: tk('Creator compensation and Signal commission, as recorded in the CRM.'),
  },
  applications: {
    title: tk('Applications (CRM)'),
    lede: tk('The Airtable applications table. Signal’s own application queue, with approve and decline, lives under Creator Management → Applications.'),
  },
  candidates: {
    title: tk('Campaign Candidates'),
    lede: tk('Who has been shortlisted for what, and how far each one got.'),
  },
};

/**
 * Field ids are unreadable on their own — the last resort when the schema
 * could not be fetched at all (a token missing schema.bases:read).
 */
function humanise(fieldId: string): string {
  return fieldId.startsWith('fld') ? fieldId.slice(3, 11) : fieldId;
}

export default function GenericTable({ table }: { table: TableKey }) {
  const meta = META[table] ?? { title: table, lede: tk('Live from the CRM.') };

  const [records, setRecords] = React.useState<CrmRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [offsets, setOffsets] = React.useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = React.useState(0);
  const [nextOffset, setNextOffset] = React.useState<string | null>(null);
  const [nonce, setNonce] = React.useState(0);
  const [open, setOpen] = React.useState<CrmRecord | null>(null);

  /**
   * The real field names for this table, from Airtable's own metadata —
   * see lib/crm/getCrmSchema. `undefined` means "still loading", `null`
   * means "asked and could not get it" (missing scope, or offline); both
   * fall back to the id-based label below rather than blocking the table.
   */
  const [schema, setSchema] = React.useState<TableSchema | null | undefined>(undefined);

  React.useEffect(() => {
    let live = true;
    getCrmSchema().then(all => { if (live) setSchema(all?.[table] ?? null); });
    return () => { live = false; };
  }, [table]);

  const label = React.useCallback(
    (fieldId: string) => (schema ? fieldLabel(schema, fieldId) : humanise(fieldId)),
    [schema],
  );

  React.useEffect(() => {
    let live = true;
    setLoading(true);
    setError(undefined);
    listRecords({ table, pageSize: 50, offset: offsets[pageIndex] }).then(page => {
      if (!live) return;
      setRecords(page.records);
      setNextOffset(page.offset);
      setError(page.error);
      setLoading(false);
    });
    return () => { live = false; };
  }, [table, pageIndex, offsets, nonce]);

  /**
   * Columns, from the records themselves.
   *
   * Taken across the first few records rather than just the first: a record
   * with a couple of empty fields would otherwise decide the whole table's
   * shape.
   */
  const columns: Column[] = React.useMemo(() => {
    const seen: string[] = [];
    for (const r of records.slice(0, 5)) {
      for (const { field } of describeRecord(r)) {
        if (!seen.includes(field)) seen.push(field);
      }
    }
    return seen.slice(0, 5).map((f, i) => ({
      key: f,
      label: label(f),
      width: i === 0 ? '24%' : undefined,
      hideBelow: i >= 3 ? 1100 : undefined,
      render: (rec: CrmRecord) => {
        const hit = describeRecord(rec).find(d => d.field === f);
        return <Muted>{hit?.value ?? ''}</Muted>;
      },
    }));
    // `label` depends on `schema`, and columns must relabel themselves the
    // moment the schema arrives — it usually resolves a moment after the
    // records do, and without this dependency the table would be stuck
    // showing id fragments until the next unrelated re-render.
  }, [records, label]);

  if (open) {
    const rows = describeRecord(open);
    return (
      <motion.div
        className="page-pad mobile-nav-pad mx-auto"
        initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        style={{ maxWidth: 900, paddingBottom: 96, display: 'grid', gap: S[4] }}
      >
        <button onClick={() => setOpen(null)} style={{
          justifySelf: 'start', background: 'none', border: 'none', cursor: 'pointer',
          color: F.dim, fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', gap: 6, padding: 0,
        }}>
          <BackCircle /> {t(meta.title)}
        </button>

        <h1 className="syne" style={{
          fontSize: 'clamp(20px, 2.4vw, 26px)', fontWeight: 800,
          letterSpacing: '-0.03em', color: F.text, margin: 0,
        }}>
          {rows[0]?.value || t('Record')}
        </h1>

        <section style={{
          background: F.surface, border: `1px solid ${F.line}`,
          borderRadius: R.card, padding: S[5], display: 'grid', gap: S[4],
        }}>
          {rows.map(({ field, value }) => (
            <div key={field}>
              <span style={{
                display: 'block', fontSize: 11.5, fontWeight: 700, letterSpacing: '0.05em',
                textTransform: 'uppercase', color: F.faint, marginBottom: 5,
              }}>
                {label(field)}
              </span>
              <span style={{ fontSize: 14, color: F.text, lineHeight: 1.6, wordBreak: 'break-word' }}>
                {value}
              </span>
            </div>
          ))}
        </section>
      </motion.div>
    );
  }

  return (
    <>
      <CrmTable
        title={t(meta.title)}
        lede={t(meta.lede)}
        columns={columns.length > 0 ? columns : [{
          key: 'id', label: t('Record'), render: r => <Muted>{r.id}</Muted>,
        }]}
        records={records}
        loading={loading}
        error={error}
        search=""
        onSearch={() => undefined}
        onOpen={setOpen}
        onRefresh={() => setNonce(n => n + 1)}
        hasNext={Boolean(nextOffset)}
        hasPrev={pageIndex > 0}
        onNext={() => {
          setOffsets(o => (o.length > pageIndex + 1 ? o : [...o, nextOffset]));
          setPageIndex(i => i + 1);
        }}
        onPrev={() => setPageIndex(i => Math.max(0, i - 1))}
        note={
          // schema === null means it was asked for and refused — almost
          // always a token missing schema.bases:read, which is a real,
          // separate grant from schema.bases:write. Said plainly rather than
          // left as unexplained id fragments in every header.
          schema === null ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Info size={12} strokeWidth={2} aria-hidden />
              {t('Column names are Airtable field ids — add schema.bases:read to the CRM token to show real names instead. Open a row for everything it holds.')}
            </span>
          ) : undefined
        }
        emptyTitle={t('Nothing in this table')}
        emptyBody={t('Records appear here as they are added in Airtable.')}
      />
    </>
  );
}
