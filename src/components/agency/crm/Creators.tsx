import { motion, useReducedMotion } from 'motion/react';
/**
 * Signal Management — Creators.
 *
 * The operational roster, from Airtable. Distinct from Signal Roster, which
 * reads Supabase: that one is people with a Signal ACCOUNT, this one is
 * everybody the agency is working on, most of whom have never signed in.
 *
 * REJECTED AND INACTIVE ARE NOT IN THE DEFAULT LIST. They stay in the CRM —
 * deleting somebody's history because they said no once is how you
 * cold-approach them again next year — but a roster that opens on people you
 * are not working with is a roster nobody trusts. They live behind a view.
 */

import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { AgencyPage } from '../../../lib/permissions';
import {
  listRecords, str, num, CREATOR_FIELDS as C, CREATOR_STATUSES,
  CREATOR_ARCHIVED, creatorStatusTone, type CrmRecord,
} from '../../../lib/crm';
import CrmTable, { Chip, DueCell, Muted, type Column } from './CrmTable';
import CreatorDetail from './CreatorDetail';
import { useStoredState } from '../../../lib/useStoredState';
import { t, tk } from '../../../lib/i18n';

interface Props { onNavigate: (p: AgencyPage, id?: string | null) => void; openId?: string | null }

/** Tabs, in pipeline order. `all` deliberately hides the archived statuses. */
const VIEWS = [
  { id: 'all',       label: tk('All') },
  { id: 'leads',     label: tk('Leads') },
  { id: 'contacted', label: tk('Contacted') },
  { id: 'interested',label: tk('Interested') },
  { id: 'apps',      label: tk('Applications') },
  { id: 'qualified', label: tk('Qualified') },
  { id: 'onboarded', label: tk('Onboarded') },
  { id: 'ready',     label: tk('Campaign Ready') },
  { id: 'active',    label: tk('Active Campaign') },
  { id: 'archive',   label: tk('Archive') },
];

const VIEW_STATUS: Record<string, string | undefined> = {
  leads: 'Lead',
  contacted: 'Contacted',
  interested: 'Interested',
  apps: 'Application Submitted',
  qualified: 'Qualified',
  onboarded: 'Onboarded',
  ready: 'Campaign Ready',
  active: 'Active Campaign',
};

function compact(n: number | null): string {
  if (n == null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

export default function Creators({ onNavigate, openId }: Props) {
  const [records, setRecords] = React.useState<CrmRecord[]>([]);
  const reduce = useReducedMotion();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [search, setSearch] = React.useState('');
  const [debounced, setDebounced] = React.useState('');
  const [view, setView] = useStoredState('crm.creators.view', 'all');
  const [filters, setFilters] = useStoredState<Record<string, string | undefined>>('crm.creators.filters', {});
  const [sortField, setSortField] = React.useState<string | undefined>(C.nextActionDate);
  const [sortDir, setSortDir] = useStoredState<'asc' | 'desc'>('crm.creators.dir', 'asc', ['asc', 'desc']);
  const [offsets, setOffsets] = React.useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = React.useState(0);
  const [nextOffset, setNextOffset] = React.useState<string | null>(null);
  const [nonce, setNonce] = React.useState(0);

  // Airtable is rate limited at five requests a second. Firing on every
  // keystroke would spend that budget on prefixes nobody searched for.
  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 320);
    return () => clearTimeout(t);
  }, [search]);

  // Any change to what is being asked for starts again at page one.
  React.useEffect(() => { setOffsets([null]); setPageIndex(0); },
    [debounced, view, filters.status, filters.niche, filters.country, sortField, sortDir]);

  React.useEffect(() => {
    let live = true;
    setLoading(true);
    setError(undefined);

    const viewStatus = VIEW_STATUS[view];
    const status = filters.status ?? viewStatus;

    listRecords({
      table: 'creators',
      search: debounced || undefined,
      filters: {
        [C.status]: status,
        [C.niche]: filters.niche,
        [C.country]: filters.country,
      },
      sortField, sortDir,
      pageSize: 50,
      offset: offsets[pageIndex],
    }).then(page => {
      if (!live) return;
      let rows = page.records;

      // Airtable cannot express "not one of these" cheaply in a formula the
      // client can safely build, so the archive split happens here. The cost
      // is a slightly short page, which is better than a wrong one.
      if (view === 'archive') {
        rows = rows.filter(r => CREATOR_ARCHIVED.includes(str(r, C.status)));
      } else if (!status) {
        rows = rows.filter(r => !CREATOR_ARCHIVED.includes(str(r, C.status)));
      }

      setRecords(rows);
      setNextOffset(page.offset);
      setError(page.error);
      setLoading(false);
    });

    return () => { live = false; };
  }, [debounced, view, filters.status, filters.niche, filters.country,
      sortField, sortDir, pageIndex, offsets, nonce]);

  const columns: Column[] = [
    {
      key: 'name', label: t('Creator'), width: '22%', sortField: C.name,
      render: r => (
        <span>
          <motion.span layoutId={reduce ? undefined : `crm-name-${r.id}`} layout="position"
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            style={{ fontWeight: 600, display: 'inline-block' }}>{str(r, C.name) || t('Unnamed')}</motion.span>
          {str(r, C.handle) && (
            <span style={{ display: 'block', fontSize: 12, opacity: 0.6 }}>
              @{str(r, C.handle).replace(/^@/, '')}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'status', label: t('Status'), width: '13%',
      render: r => {
        const s = str(r, C.status);
        return s ? <Chip tone={creatorStatusTone(s)}>{t(s)}</Chip> : <Muted>{''}</Muted>;
      },
    },
    { key: 'niche', label: t('Niche'), width: '12%', hideBelow: 1180,
      render: r => <Muted>{str(r, C.niche)}</Muted> },
    { key: 'country', label: t('Country'), width: '10%', hideBelow: 1320,
      render: r => <Muted>{str(r, C.country)}</Muted> },
    { key: 'followers', label: t('Followers'), width: '9%', align: 'right', sortField: C.followers,
      render: r => <Muted>{compact(num(r, C.followers))}</Muted> },
    { key: 'manager', label: t('Manager'), width: '11%', hideBelow: 1060,
      render: r => <Muted>{str(r, C.manager)}</Muted> },
    { key: 'action', label: t('Next action'), width: '15%', hideBelow: 900,
      render: r => <Muted>{str(r, C.nextAction)}</Muted> },
    { key: 'due', label: t('Due'), width: '10%', sortField: C.nextActionDate,
      render: r => <DueCell iso={str(r, C.nextActionDate)} /> },
  ];

  if (openId) {
    return (
      <CreatorDetail
        id={openId}
        preview={records.find(r => r.id === openId) ?? null}
        onBack={() => onNavigate('crm-creators')}
        onChanged={() => setNonce(n => n + 1)}
      />
    );
  }

  const overdue = records.filter(r => {
    const d = str(r, C.nextActionDate);
    return d && new Date(d).getTime() < new Date().setHours(0, 0, 0, 0);
  }).length;

  return (
    <CrmTable
      title={t('Creators')}
      lede={t('The operational roster, live from the CRM. The Roster, under Signal, is the separate list of creators who have a Signal account.')}
      columns={columns}
      records={records}
      loading={loading}
      error={error}
      search={search}
      onSearch={setSearch}
      searchPlaceholder={t('Name, handle, email or niche…')}
      views={VIEWS.map(v => ({ ...v, label: t(v.label) }))}
      view={view}
      onView={setView}
      filters={[
        { id: 'status', label: t('Any status'), options: CREATOR_STATUSES },
      ]}
      filterValues={filters}
      onFilter={(id, v) => setFilters(f => ({ ...f, [id]: v }))}
      sortField={sortField}
      sortDir={sortDir}
      onSort={f => {
        if (f === sortField) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
        else { setSortField(f); setSortDir('asc'); }
      }}
      onOpen={r => onNavigate('crm-creators', r.id)}
      onRefresh={() => setNonce(n => n + 1)}
      hasNext={Boolean(nextOffset)}
      hasPrev={pageIndex > 0}
      onNext={() => {
        setOffsets(o => (o.length > pageIndex + 1 ? o : [...o, nextOffset]));
        setPageIndex(i => i + 1);
      }}
      onPrev={() => setPageIndex(i => Math.max(0, i - 1))}
      note={!loading && !error && records.length > 0
        ? `${t('{n} shown', { n: records.length })}${overdue > 0 ? ` · ${overdue === 1 ? t('{n} overdue follow-up', { n: overdue }) : t('{n} overdue follow-ups', { n: overdue })}` : ''}`
        : undefined}
      emptyTitle={debounced ? t('Nobody matches that') : t('No creators in this view')}
      emptyBody={debounced
        ? t('Try a shorter search, or clear the filters.')
        : t('Creators appear here as they are added to the CRM.')}
    />
  );
}
