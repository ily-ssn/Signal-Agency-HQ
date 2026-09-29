/**
 * Signal Management — the CRM table.
 *
 * ONE TABLE, CONFIGURED PER PAGE. Creators, Brands, Campaigns, Deals and
 * Finance are the same interaction: search, narrow, sort, page, open a row.
 * Five bespoke tables would drift apart within a month — different empty
 * states, different loading behaviour, one of them forgetting to handle an
 * error — and a manager would feel the difference without being able to name
 * it.
 *
 * DESKTOP FIRST, because the team works from laptops, but the table
 * collapses to cards on a phone rather than becoming a horizontally scrolling
 * strip nobody can read.
 *
 * EVERY STATE IS DRAWN: loading, empty, error, and the ordinary case. An
 * error here is a sentence and a retry, never a status code — Airtable being
 * rate limited is a normal Tuesday and should read like one.
 */

import React from 'react';
import { motion } from 'motion/react';
import { Search, X, RefreshCw, ChevronLeft, ChevronRight, Inbox, AlertCircle } from 'lucide-react';
import { F, S, R } from '../../shared/formKit';
import { diagnoseCrm, explainDiagnosis, type CrmRecord } from '../../../lib/crm';
import { t } from '../../../lib/i18n';

/**
 * "Why?" on a CRM failure.
 *
 * The diagnosis endpoint is staff-only, so it cannot be opened in a browser
 * tab — a plain navigation carries no session header. Without this the only
 * way to run it was pasting a fetch into the console, which is not a thing
 * to ask of somebody whose dashboard is broken.
 */
function WhyPanel() {
  const [notes, setNotes] = React.useState<string[] | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function run() {
    setBusy(true);
    const d = await diagnoseCrm();
    setBusy(false);
    setNotes('error' in d ? [d.error] : explainDiagnosis(d));
  }

  return (
    <div style={{ marginTop: S[3] }}>
      {notes === null ? (
        <button
          onClick={run}
          disabled={busy}
          style={{
            height: 34, padding: `0 ${S[3]}px`, borderRadius: R.pill, cursor: 'pointer',
            background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
            fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
          }}
        >
          {busy ? t('Checking\u2026') : t('Why?')}
        </button>
      ) : (
        <div style={{
          textAlign: 'left', background: F.raised, border: `1px solid ${F.line}`,
          borderRadius: R.card, padding: S[4], display: 'grid', gap: S[2],
        }}>
          {notes.map((n, i) => (
            <p key={i} style={{ fontSize: 13.5, color: F.text, margin: 0, lineHeight: 1.65 }}>
              {n}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export interface Column {
  key: string;
  label: string;
  /** What to draw. Returns a node so a cell can be a chip or a link. */
  render: (rec: CrmRecord) => React.ReactNode;
  /** Airtable field id — only sortable columns need one. */
  sortField?: string;
  width?: string;
  /** Hidden below this width, so the table stays readable on a laptop. */
  hideBelow?: number;
  align?: 'left' | 'right';
}

export interface FilterDef {
  id: string;
  label: string;
  options: readonly string[];
}

interface Props {
  title: string;
  lede: string;
  columns: Column[];
  records: CrmRecord[];
  loading: boolean;
  error?: string;

  search: string;
  onSearch: (v: string) => void;
  searchPlaceholder?: string;

  filters?: FilterDef[];
  filterValues?: Record<string, string | undefined>;
  onFilter?: (id: string, value: string | undefined) => void;

  views?: { id: string; label: string }[];
  view?: string;
  onView?: (id: string) => void;

  sortField?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (field: string) => void;

  onOpen: (rec: CrmRecord) => void;
  onRefresh: () => void;

  /** Airtable's cursor. Present when there is another page. */
  hasNext: boolean;
  hasPrev: boolean;
  onNext: () => void;
  onPrev: () => void;

  /** Shown above the table — counts, a note about truncation, anything. */
  note?: React.ReactNode;
  emptyTitle?: string;
  emptyBody?: string;
}

function Control({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      display: 'flex', gap: S[2], flexWrap: 'wrap', alignItems: 'center',
    }}>
      {children}
    </div>
  );
}

const selectStyle: React.CSSProperties = {
  height: 38, borderRadius: R.pill, background: F.raised,
  border: `1px solid ${F.line}`, color: F.text, fontSize: 13,
  fontFamily: 'inherit', padding: '0 30px 0 12px', cursor: 'pointer',
  appearance: 'none',
  backgroundImage:
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='3'><path d='M6 9l6 6 6-6'/></svg>\")",
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 10px center',
};

export default function CrmTable(p: Props) {
  const [width, setWidth] = React.useState(
    typeof window === 'undefined' ? 1440 : window.innerWidth);

  React.useEffect(() => {
    const on = () => setWidth(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const cols = p.columns.filter(c => !c.hideBelow || width >= c.hideBelow);
  const stacked = width < 760;
  const activeFilters = Object.values(p.filterValues ?? {}).filter(Boolean).length;

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1400, paddingBottom: 96 }}>
      {/* ── Head ── */}
      <header style={{ marginBottom: S[5] }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
                      gap: S[4], flexWrap: 'wrap' }}>
          <div>
            <h1 className="syne" style={{
              fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800,
              letterSpacing: '-0.03em', color: F.text, margin: 0,
            }}>
              {p.title}
            </h1>
            <p style={{ fontSize: 14, color: F.dim, margin: `${S[2]}px 0 0`,
                        lineHeight: 1.6, maxWidth: '62ch' }}>
              {p.lede}
            </p>
          </div>
          <button
            onClick={p.onRefresh}
            style={{
              height: 38, padding: `0 ${S[4]}px`, borderRadius: R.pill, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
              display: 'inline-flex', alignItems: 'center', gap: 7,
            }}
          >
            <RefreshCw size={14} strokeWidth={2} aria-hidden /> {t('Refresh')}
          </button>
        </div>
      </header>

      {/* ── Views ── */}
      {p.views && p.views.length > 0 && (
        <div style={{
          display: 'flex', gap: 2, overflowX: 'auto', marginBottom: S[4],
          borderBottom: `1px solid ${F.line}`, paddingBottom: 2,
        }}>
          {p.views.map(v => {
            const on = v.id === p.view;
            return (
              <button
                key={v.id}
                onClick={() => p.onView?.(v.id)}
                style={{
                  border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 13.5, fontWeight: on ? 700 : 600,
                  color: on ? F.text : F.dim, padding: `9px ${S[3]}px`,
                  borderBottom: `2px solid ${on ? F.accent : 'transparent'}`,
                  whiteSpace: 'nowrap',
                }}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      )}

      {/* ── Controls ── */}
      <Control>
        <div style={{ position: 'relative', flex: '1 1 260px', minWidth: 200, maxWidth: 420 }}>
          <Search size={15} strokeWidth={2} aria-hidden style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: F.faint,
          }} />
          <input
            value={p.search}
            onChange={e => p.onSearch(e.target.value)}
            placeholder={p.searchPlaceholder ?? t('Search…')}
            style={{
              width: '100%', height: 38, borderRadius: R.pill, background: F.raised,
              border: `1px solid ${F.line}`, color: F.text, fontSize: 13.5,
              fontFamily: 'inherit', padding: '0 34px 0 34px', outline: 'none',
              boxSizing: 'border-box',
            }}
            onFocus={e => (e.currentTarget.style.borderColor = F.accent)}
            onBlur={e => (e.currentTarget.style.borderColor = F.line)}
          />
          {p.search && (
            <button
              onClick={() => p.onSearch('')}
              aria-label={t('Clear search')}
              style={{
                position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', cursor: 'pointer', color: F.faint,
                display: 'flex', padding: 4,
              }}
            >
              <X size={13} strokeWidth={2.4} aria-hidden />
            </button>
          )}
        </div>

        {p.filters?.map(f => (
          <select
            key={f.id}
            value={p.filterValues?.[f.id] ?? ''}
            onChange={e => p.onFilter?.(f.id, e.target.value || undefined)}
            aria-label={f.label}
            style={{
              ...selectStyle,
              color: p.filterValues?.[f.id] ? F.text : F.dim,
              borderColor: p.filterValues?.[f.id] ? F.accent : F.line,
            }}
          >
            <option value="">{f.label}</option>
            {f.options.map(o => <option key={o} value={o}>{t(o)}</option>)}
          </select>
        ))}

        {activeFilters > 0 && (
          <button
            onClick={() => p.filters?.forEach(f => p.onFilter?.(f.id, undefined))}
            style={{
              height: 38, padding: `0 ${S[3]}px`, borderRadius: R.pill, cursor: 'pointer',
              background: 'none', border: 'none', color: F.faint,
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
            }}
          >
            {t('Clear {n}', { n: activeFilters })}
          </button>
        )}
      </Control>

      {p.note && (
        <p style={{ fontSize: 12.5, color: F.faint, margin: `${S[3]}px 0 0` }}>{p.note}</p>
      )}

      {/* ── Body ── */}
      <div style={{ marginTop: S[4] }}>
        {p.error ? (
          <div style={{
            border: `1px solid rgba(240,104,94,0.28)`, borderRadius: R.card,
            background: 'rgba(240,104,94,0.06)', padding: S[5], textAlign: 'center',
          }}>
            <AlertCircle size={20} strokeWidth={1.8} aria-hidden style={{ color: 'var(--danger)' }} />
            <p style={{ fontSize: 14.5, fontWeight: 600, color: F.text, margin: `${S[2]}px 0 0` }}>
              {p.error}
            </p>
            <button
              onClick={p.onRefresh}
              style={{
                marginTop: S[4], height: 38, padding: `0 ${S[4]}px`, borderRadius: R.pill,
                background: F.primary, border: 'none', color: F.onPrimary,
                fontSize: 13.5, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
              }}
            >
              {t('Try again')}
            </button>
            {/* Trying again does not help when the cause is a token scope. */}
            <WhyPanel />
          </div>
        ) : p.loading ? (
          <div style={{ display: 'grid', gap: S[2] }}>
            {Array.from({ length: 8 }, (_, i) =>
              <div key={i} className="skeleton" style={{ height: 52, borderRadius: R.card }} />)}
          </div>
        ) : p.records.length === 0 ? (
          <div style={{
            border: `1px solid ${F.line}`, borderRadius: R.card, background: F.surface,
            padding: `${S[6]}px ${S[4]}px`, textAlign: 'center',
          }}>
            <Inbox size={22} strokeWidth={1.6} aria-hidden style={{ color: F.faint }} />
            <p style={{ fontSize: 14.5, fontWeight: 600, color: F.dim, margin: `${S[2]}px 0 0` }}>
              {p.emptyTitle ?? t('Nothing here')}
            </p>
            <p style={{ fontSize: 13, color: F.faint, margin: `${S[1]}px 0 0`,
                        lineHeight: 1.6, maxWidth: '44ch', marginInline: 'auto' }}>
              {p.emptyBody ?? t('Nothing matches what you have asked for.')}
            </p>
          </div>
        ) : stacked ? (
          // ── Phone: cards, not a table nobody can read sideways ──
          <div style={{ display: 'grid', gap: S[2] }}>
            {p.records.map(rec => (
              <button
                key={rec.id}
                onClick={() => p.onOpen(rec)}
                style={{
                  textAlign: 'left', width: '100%', cursor: 'pointer', fontFamily: 'inherit',
                  background: F.surface, border: `1px solid ${F.line}`,
                  borderRadius: R.card, padding: S[4], display: 'grid', gap: 6,
                }}
              >
                {cols.slice(0, 4).map(c => (
                  <div key={c.key} style={{ display: 'flex', justifyContent: 'space-between',
                                            gap: S[3], alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, color: F.faint, textTransform: 'uppercase',
                                   letterSpacing: '0.04em', fontWeight: 700 }}>
                      {c.label}
                    </span>
                    <span style={{ fontSize: 13.5, color: F.text, minWidth: 0, textAlign: 'right' }}>
                      {c.render(rec)}
                    </span>
                  </div>
                ))}
              </button>
            ))}
          </div>
        ) : (
          <div style={{
            border: `1px solid ${F.line}`, borderRadius: R.card,
            overflow: 'hidden', background: F.surface,
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <thead>
                <tr>
                  {cols.map(c => {
                    const sorted = p.sortField && c.sortField === p.sortField;
                    return (
                      <th
                        key={c.key}
                        style={{
                          position: 'sticky', top: 0, zIndex: 1,
                          background: F.raised, textAlign: c.align ?? 'left',
                          padding: `11px ${S[4]}px`, width: c.width,
                          fontSize: 11.5, fontWeight: 700, letterSpacing: '0.05em',
                          textTransform: 'uppercase', color: sorted ? F.text : F.faint,
                          borderBottom: `1px solid ${F.line}`,
                          cursor: c.sortField ? 'pointer' : 'default',
                          whiteSpace: 'nowrap',
                        }}
                        onClick={() => c.sortField && p.onSort?.(c.sortField)}
                        aria-sort={sorted ? (p.sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
                      >
                        {c.label}
                        {sorted && <span aria-hidden> {p.sortDir === 'desc' ? '↓' : '↑'}</span>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {p.records.map((rec, i) => (
                  <motion.tr
                    key={rec.id}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: Math.min(i, 10) * 0.012 }}
                    onClick={() => p.onOpen(rec)}
                    tabIndex={0}
                    onKeyDown={e => { if (e.key === 'Enter') p.onOpen(rec); }}
                    style={{ cursor: 'pointer', borderBottom: `1px solid ${F.line}` }}
                    onMouseEnter={e => (e.currentTarget.style.background = F.raised)}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    {cols.map(c => (
                      <td
                        key={c.key}
                        style={{
                          padding: `12px ${S[4]}px`, fontSize: 13.5, color: F.text,
                          textAlign: c.align ?? 'left',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}
                      >
                        {c.render(rec)}
                      </td>
                    ))}
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Pages ── */}
      {(p.hasNext || p.hasPrev) && !p.loading && !p.error && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center',
                      gap: S[2], marginTop: S[4] }}>
          <button
            onClick={p.onPrev} disabled={!p.hasPrev}
            style={{
              height: 36, padding: `0 ${S[3]}px`, borderRadius: R.pill,
              background: 'transparent', border: `1px solid ${F.line}`,
              color: p.hasPrev ? F.dim : F.faint, cursor: p.hasPrev ? 'pointer' : 'default',
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
              display: 'inline-flex', alignItems: 'center', gap: 5,
            }}
          >
            <ChevronLeft size={14} aria-hidden /> {t('Previous')}
          </button>
          <button
            onClick={p.onNext} disabled={!p.hasNext}
            style={{
              height: 36, padding: `0 ${S[3]}px`, borderRadius: R.pill,
              background: 'transparent', border: `1px solid ${F.line}`,
              color: p.hasNext ? F.dim : F.faint, cursor: p.hasNext ? 'pointer' : 'default',
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
              display: 'inline-flex', alignItems: 'center', gap: 5,
            }}
          >
            {t('Next')} <ChevronRight size={14} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

// ── Cell helpers, shared by every CRM page ───────────────────────────────────

export function Chip({ children, tone = 'quiet' }: {
  children: React.ReactNode;
  tone?: 'quiet' | 'waiting' | 'live' | 'late';
}) {
  const c = {
    quiet:   { fg: F.faint, bg: 'transparent',            br: F.line },
    waiting: { fg: 'var(--warning)', bg: 'rgba(245,165,36,0.10)', br: 'rgba(245,165,36,0.24)' },
    live:    { fg: 'var(--success)', bg: 'rgba(62,207,142,0.10)', br: 'rgba(62,207,142,0.24)' },
    late:    { fg: 'var(--danger)', bg: 'rgba(240,104,94,0.10)', br: 'rgba(240,104,94,0.26)' },
  }[tone];
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, letterSpacing: '0.03em', color: c.fg,
      background: c.bg, border: `1px solid ${c.br}`, padding: '3px 9px',
      borderRadius: R.pill, whiteSpace: 'nowrap', display: 'inline-block',
    }}>
      {children}
    </span>
  );
}

/** A date, and how it reads: overdue is the thing a manager must see. */
export function DueCell({ iso }: { iso: string }) {
  if (!iso) return <span style={{ color: F.faint }}>—</span>;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return <span style={{ color: F.faint }}>—</span>;

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(d); due.setHours(0, 0, 0, 0);
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  const label = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  if (days < 0) return <Chip tone="late">{t('{n}d overdue', { n: Math.abs(days) })}</Chip>;
  if (days === 0) return <Chip tone="late">{t('Today')}</Chip>;
  if (days <= 3) return <Chip tone="waiting">{label}</Chip>;
  return <span style={{ color: F.dim }}>{label}</span>;
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <span style={{ color: children ? F.dim : F.faint }}>{children || '—'}</span>;
}
