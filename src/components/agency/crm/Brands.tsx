import { motion, useReducedMotion } from 'motion/react';
/**
 * Signal Management — Brands.
 *
 * The other half of the agency: the companies who pay. Same interaction as
 * Creators on purpose — a manager moving between the two should not have to
 * relearn where search lives.
 *
 * Lost sits behind a view rather than in the list. A pipeline that opens on
 * the deals you did not win is a pipeline nobody reads.
 */

import React from 'react';
import type { AgencyPage } from '../../../lib/permissions';
import {
  listRecords, str, BRAND_FIELDS as B, BRAND_STATUSES,
  brandStatusTone, type CrmRecord,
} from '../../../lib/crm';
import CrmTable, { Chip, DueCell, Muted, type Column } from './CrmTable';
import BrandDetail from './BrandDetail';
import { useStoredState } from '../../../lib/useStoredState';
import { t, tk } from '../../../lib/i18n';

interface Props { onNavigate: (p: AgencyPage, id?: string | null) => void; openId?: string | null }

const VIEWS = [
  { id: 'all',        label: tk('All') },
  { id: 'pipeline',   label: tk('Pipeline') },
  { id: 'research',   label: tk('Research') },
  { id: 'contacted',  label: tk('Contacted') },
  { id: 'replied',    label: tk('Replied') },
  { id: 'opportunity',label: tk('Opportunity') },
  { id: 'won',        label: tk('Won') },
  { id: 'lost',       label: tk('Lost') },
];

const VIEW_STATUS: Record<string, string | undefined> = {
  research: 'Research',
  contacted: 'Contacted',
  replied: 'Replied',
  opportunity: 'Opportunity',
  won: 'Won',
  lost: 'Lost',
};

/** The statuses that mean a live conversation, for the Pipeline view. */
const PIPELINE = ['Contacted', 'Follow-Up', 'Replied', 'Interested', 'Call Booked',
                  'Opportunity', 'Proposal', 'Negotiation'];

const PRIORITIES = ['High', 'Medium', 'Low'] as const;

export default function Brands({ onNavigate, openId }: Props) {
  const [records, setRecords] = React.useState<CrmRecord[]>([]);
  const reduce = useReducedMotion();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [search, setSearch] = React.useState('');
  const [debounced, setDebounced] = React.useState('');
  const [view, setView] = useStoredState('crm.brands.view', 'all');
  const [filters, setFilters] = useStoredState<Record<string, string | undefined>>('crm.brands.filters', {});
  const [sortField, setSortField] = React.useState<string | undefined>(B.nextActionDate);
  const [sortDir, setSortDir] = useStoredState<'asc' | 'desc'>('crm.brands.dir', 'asc', ['asc', 'desc']);
  const [offsets, setOffsets] = React.useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = React.useState(0);
  const [nextOffset, setNextOffset] = React.useState<string | null>(null);
  const [nonce, setNonce] = React.useState(0);

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 320);
    return () => clearTimeout(t);
  }, [search]);

  React.useEffect(() => { setOffsets([null]); setPageIndex(0); },
    [debounced, view, filters.status, filters.priority, sortField, sortDir]);

  React.useEffect(() => {
    let live = true;
    setLoading(true);
    setError(undefined);

    const status = filters.status ?? VIEW_STATUS[view];

    listRecords({
      table: 'brands',
      search: debounced || undefined,
      filters: { [B.status]: status, [B.priority]: filters.priority },
      sortField, sortDir,
      pageSize: 50,
      offset: offsets[pageIndex],
    }).then(page => {
      if (!live) return;
      let rows = page.records;
      if (view === 'pipeline') rows = rows.filter(r => PIPELINE.includes(str(r, B.status)));
      else if (view !== 'lost' && !status) rows = rows.filter(r => str(r, B.status) !== 'Lost');

      setRecords(rows);
      setNextOffset(page.offset);
      setError(page.error);
      setLoading(false);
    });

    return () => { live = false; };
  }, [debounced, view, filters.status, filters.priority, sortField, sortDir,
      pageIndex, offsets, nonce]);

  const columns: Column[] = [
    {
      key: 'company', label: t('Brand'), width: '22%', sortField: B.company,
      render: r => (
        <span>
          <motion.span layoutId={reduce ? undefined : `crm-name-${r.id}`} layout="position"
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            style={{ fontWeight: 600, display: 'inline-block' }}>{str(r, B.company) || t('Unnamed')}</motion.span>
          {str(r, B.industry) && (
            <span style={{ display: 'block', fontSize: 12, opacity: 0.6 }}>
              {str(r, B.industry)}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'status', label: t('Status'), width: '13%',
      render: r => {
        const s = str(r, B.status);
        return s ? <Chip tone={brandStatusTone(s)}>{t(s)}</Chip> : <Muted>{''}</Muted>;
      },
    },
    {
      key: 'priority', label: t('Priority'), width: '9%', hideBelow: 1180,
      render: r => {
        const p = str(r, B.priority);
        if (!p) return <Muted>{''}</Muted>;
        return <Chip tone={p === 'High' ? 'late' : p === 'Medium' ? 'waiting' : 'quiet'}>{t(p)}</Chip>;
      },
    },
    { key: 'contact', label: t('Contact'), width: '16%', hideBelow: 1060,
      render: r => <Muted>{str(r, B.contactName)}</Muted> },
    { key: 'country', label: t('Country'), width: '10%', hideBelow: 1320,
      render: r => <Muted>{str(r, B.country)}</Muted> },
    { key: 'action', label: t('Next action'), width: '18%', hideBelow: 900,
      render: r => <Muted>{str(r, B.nextAction)}</Muted> },
    { key: 'due', label: t('Due'), width: '10%', sortField: B.nextActionDate,
      render: r => <DueCell iso={str(r, B.nextActionDate)} /> },
  ];

  if (openId) {
    return (
      <BrandDetail
        id={openId}
        preview={records.find(r => r.id === openId) ?? null}
        onBack={() => onNavigate('crm-brands')}
        onChanged={() => setNonce(n => n + 1)}
      />
    );
  }

  return (
    <CrmTable
      title={t('Brands')}
      lede={t('Every company Signal is working on, from first research to a signed campaign.')}
      columns={columns}
      records={records}
      loading={loading}
      error={error}
      search={search}
      onSearch={setSearch}
      searchPlaceholder={t('Company, contact, email or industry…')}
      views={VIEWS.map(v => ({ ...v, label: t(v.label) }))}
      view={view}
      onView={setView}
      filters={[
        { id: 'status', label: t('Any status'), options: BRAND_STATUSES },
        { id: 'priority', label: t('Any priority'), options: PRIORITIES },
      ]}
      filterValues={filters}
      onFilter={(id, v) => setFilters(f => ({ ...f, [id]: v }))}
      sortField={sortField}
      sortDir={sortDir}
      onSort={f => {
        if (f === sortField) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
        else { setSortField(f); setSortDir('asc'); }
      }}
      onOpen={r => onNavigate('crm-brands', r.id)}
      onRefresh={() => setNonce(n => n + 1)}
      hasNext={Boolean(nextOffset)}
      hasPrev={pageIndex > 0}
      onNext={() => {
        setOffsets(o => (o.length > pageIndex + 1 ? o : [...o, nextOffset]));
        setPageIndex(i => i + 1);
      }}
      onPrev={() => setPageIndex(i => Math.max(0, i - 1))}
      note={!loading && !error && records.length > 0 ? t('{n} shown', { n: records.length }) : undefined}
      emptyTitle={debounced ? t('No brand matches that') : t('No brands in this view')}
      emptyBody={debounced
        ? t('Try a shorter search, or clear the filters.')
        : t('Brands appear here as they are added to the CRM.')}
    />
  );
}
