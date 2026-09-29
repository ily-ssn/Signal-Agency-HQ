/**
 * Signal Management — Calendar.
 *
 * A month of the operational dates Signal already holds: creator and brand
 * next actions. Nothing is invented and nothing is stored — the calendar is
 * a view of the CRM, so a date changed on a record moves here on refresh.
 *
 * NO LIBRARY. A month grid is six rows of seven cells and about forty lines
 * of date arithmetic; the smallest calendar package is larger than this file
 * and brings its own styling to fight with. Month view only, for now.
 *
 * NO GOOGLE CALENDAR. Deliberately out of scope — but events are built by a
 * single function from a list of records, so a second source slots in
 * without touching the grid.
 */

import React from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, RefreshCw, Users, Building2 } from 'lucide-react';
import { F, S, R } from '../../shared/formKit';
import type { AgencyPage } from '../../../lib/permissions';
import {
  listAllRecords, str,
  CREATOR_FIELDS as C, BRAND_FIELDS as B, CREATOR_ARCHIVED,
  type CrmRecord,
} from '../../../lib/crm';
import { t, tk } from '../../../lib/i18n';

interface Props { onNavigate: (p: AgencyPage, id?: string | null) => void }

export interface Event {
  id: string;
  kind: 'creator' | 'brand';
  who: string;
  what: string;
  /** yyyy-mm-dd, the key the grid buckets on. */
  day: string;
}

const DAY_NAMES = [tk('Mon'), tk('Tue'), tk('Wed'), tk('Thu'), tk('Fri'), tk('Sat'), tk('Sun')];

/** yyyy-mm-dd in LOCAL time. toISOString() would shift the day west of UTC. */
function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function toEvents(creators: CrmRecord[], brands: CrmRecord[]): Event[] {
  const out: Event[] = [];

  for (const r of creators) {
    if (CREATOR_ARCHIVED.includes(str(r, C.status))) continue;
    const raw = str(r, C.nextActionDate);
    if (!raw) continue;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) continue;
    out.push({
      id: r.id, kind: 'creator',
      who: str(r, C.name) || str(r, C.handle) || t('Creator'),
      what: str(r, C.nextAction) || t('Follow up'),
      day: dayKey(d),
    });
  }

  for (const r of brands) {
    if (str(r, B.status) === 'Lost') continue;
    const raw = str(r, B.nextActionDate);
    if (!raw) continue;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) continue;
    out.push({
      id: r.id, kind: 'brand',
      who: str(r, B.company) || t('Brand'),
      what: str(r, B.nextAction) || t('Follow up'),
      day: dayKey(d),
    });
  }

  return out;
}

/** The six-week grid that contains a month, starting on Monday. */
function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  // getDay() is Sunday-first; Signal's week starts on Monday.
  const lead = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - lead);
  return Array.from({ length: 42 }, (_, i) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

export default function Calendar({ onNavigate }: Props) {
  const today = new Date();
  const [cursor, setCursor] = React.useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [creators, setCreators] = React.useState<CrmRecord[]>([]);
  const [brands, setBrands] = React.useState<CrmRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    const [c, b] = await Promise.all([listAllRecords('creators'), listAllRecords('brands')]);
    setCreators(c.records);
    setBrands(b.records);
    setError(c.error || b.error || '');
    setLoading(false);
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  const events = React.useMemo(() => toEvents(creators, brands), [creators, brands]);
  const byDay = React.useMemo(() => {
    const m = new Map<string, Event[]>();
    for (const e of events) {
      if (!m.has(e.day)) m.set(e.day, []);
      m.get(e.day)!.push(e);
    }
    return m;
  }, [events]);

  const grid = monthGrid(cursor.getFullYear(), cursor.getMonth());
  const todayKey = dayKey(today);
  const monthLabel = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1240, paddingBottom: 96 }}>
      <header style={{
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
        gap: S[4], flexWrap: 'wrap', marginBottom: S[5],
      }}>
        <div>
          <h1 className="syne" style={{
            fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800,
            letterSpacing: '-0.03em', color: F.text, margin: 0,
          }}>
            {monthLabel}
          </h1>
          <p style={{ fontSize: 14, color: F.dim, margin: `${S[2]}px 0 0`, lineHeight: 1.6 }}>
            {t('Every next action on the CRM, by the day it is due.')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: S[2], alignItems: 'center' }}>
          <button
            onClick={() => setCursor(c => new Date(c.getFullYear(), c.getMonth() - 1, 1))}
            aria-label={t('Previous month')}
            style={{
              width: 38, height: 38, borderRadius: R.pill, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <button
            onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}
            style={{
              height: 38, padding: `0 ${S[4]}px`, borderRadius: R.pill, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
            }}
          >
            {t('Today')}
          </button>
          <button
            onClick={() => setCursor(c => new Date(c.getFullYear(), c.getMonth() + 1, 1))}
            aria-label={t('Next month')}
            style={{
              width: 38, height: 38, borderRadius: R.pill, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <ChevronRight size={16} aria-hidden />
          </button>
          <button
            onClick={() => void load()}
            aria-label={t('Refresh')}
            style={{
              width: 38, height: 38, borderRadius: R.pill, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <RefreshCw size={15} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: `0 0 ${S[4]}px` }}>{error}</p>
      )}

      {loading ? (
        <div className="skeleton" style={{ height: 560, borderRadius: R.card }} />
      ) : (
        <div style={{
          border: `1px solid ${F.line}`, borderRadius: R.card,
          overflow: 'hidden', background: F.surface,
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {DAY_NAMES.map(d => (
              <div key={d} style={{
                padding: `10px ${S[3]}px`, background: F.raised,
                borderBottom: `1px solid ${F.line}`,
                fontSize: 11.5, fontWeight: 700, letterSpacing: '0.05em',
                textTransform: 'uppercase', color: F.faint,
              }}>
                {t(d)}
              </div>
            ))}

            {grid.map((d, i) => {
              const key = dayKey(d);
              const inMonth = d.getMonth() === cursor.getMonth();
              const isToday = key === todayKey;
              const items = byDay.get(key) ?? [];
              return (
                <div
                  key={key + i}
                  style={{
                    minHeight: 104, padding: S[2],
                    borderRight: (i + 1) % 7 === 0 ? 'none' : `1px solid ${F.line}`,
                    borderBottom: i < 35 ? `1px solid ${F.line}` : 'none',
                    background: inMonth ? 'transparent' : 'var(--lt-wash, rgba(0,0,0,0.16))',
                    display: 'flex', flexDirection: 'column', gap: 3,
                  }}
                >
                  <span style={{
                    fontSize: 12, fontWeight: isToday ? 800 : 600,
                    color: isToday ? F.onPrimary : inMonth ? F.dim : F.faint,
                    background: isToday ? F.primary : 'transparent',
                    borderRadius: R.pill, padding: isToday ? '1px 7px' : 0,
                    alignSelf: 'flex-start',
                  }}>
                    {d.getDate()}
                  </span>

                  {items.slice(0, 3).map(e => (
                    <button
                      key={`${e.kind}-${e.id}`}
                      onClick={() => onNavigate(
                        e.kind === 'creator' ? 'crm-creators' : 'crm-brands', e.id)}
                      title={`${e.who} — ${e.what}`}
                      style={{
                        textAlign: 'left', border: 'none', cursor: 'pointer',
                        fontFamily: 'inherit', borderRadius: 5, padding: '3px 5px',
                        background: e.kind === 'creator'
                          ? 'var(--accent-dim)' : 'rgba(57,135,229,0.14)',
                        color: F.text, fontSize: 11.5, fontWeight: 600,
                        display: 'flex', alignItems: 'center', gap: 4,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}
                    >
                      {e.kind === 'creator'
                        ? <Users size={9} strokeWidth={2.6} aria-hidden style={{ flexShrink: 0 }} />
                        : <Building2 size={9} strokeWidth={2.6} aria-hidden style={{ flexShrink: 0 }} />}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.who}</span>
                    </button>
                  ))}

                  {items.length > 3 && (
                    <span style={{ fontSize: 11, color: F.faint, paddingLeft: 5 }}>
                      {t('+{n} more', { n: items.length - 3 })}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p style={{ fontSize: 12.5, color: F.faint, margin: `${S[4]}px 0 0`, lineHeight: 1.6 }}>
        {t('Built from Next Action Date on creators and brands. Change a date on the record and it moves here. External calendars are not connected yet.')}
      </p>
    </div>
  );
}
