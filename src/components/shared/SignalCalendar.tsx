/**
 * The calendar — every day a creator is booked, in one place.
 *
 * For staff it answers "when can't we book them?": pick a creator and every
 * day they are on a campaign, have content due, go live or have a booked
 * Slot is shaded as booked; the plain days are free. With everyone shown,
 * each day says how many creators are booked. The CRM's follow-ups can be
 * laid over it, so the old CRM calendar's dates are here too.
 *
 * For a creator it is their own month: what's due, what goes live, their
 * booked and open Slots, and deal deadlines still being agreed.
 *
 * No calendar library: six rows of seven cells (lib/calendar monthGrid).
 */
import { fmtTime } from '../../lib/clock';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
  byDay, dayKey, getCalendar, monthGrid, KIND_COLOR, KIND_LABEL, type CalEvent, type CalKind,
} from '../../lib/calendar';
import { Picker } from './formKit';
import { t, tk } from '../../lib/i18n';

const DAY_NAMES = [tk('Mon'), tk('Tue'), tk('Wed'), tk('Thu'), tk('Fri'), tk('Sat'), tk('Sun')];

const CSS = `
.scal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
.scal-cell { min-height: 108px; padding: 6px; border-top: 1px solid var(--border); border-left: 1px solid var(--border); text-align: left;
  background: transparent; cursor: pointer; font-family: inherit; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.scal-cell:nth-child(7n+1) { border-left: none; }
.scal-cell:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.scal-chip { font-size: 11px; line-height: 1.3; padding: 2px 6px; border-radius: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.scal-dots { display: none; gap: 3px; flex-wrap: wrap; }
@media (max-width: 640px) {
  .scal-cell { min-height: 56px; padding: 4px; }
  .scal-chip, .scal-more { display: none; }
  .scal-dots { display: flex; }
}
`;

export default function SignalCalendar({ staff, onNavigate, creators, crmLayer }: {
  staff: boolean;
  onNavigate: (page: string, id?: string | null) => void;
  /** Staff: who can be picked. */
  creators?: { id: string; name: string }[];
  /** Staff: CRM follow-ups to lay over the month (loaded by the caller). */
  crmLayer?: () => Promise<CalEvent[]>;
}) {
  const now = new Date();
  const todayKey = dayKey(now);
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [creator, setCreator] = useState('');
  const [showCrm, setShowCrm] = useState(false);
  const [events, setEvents] = useState<CalEvent[] | null>(null);
  const [crm, setCrm] = useState<CalEvent[]>([]);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string>(todayKey);

  const grid = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const from = dayKey(grid[0]);
  const to = dayKey(grid[41]);

  const load = useCallback(async () => {
    setError(''); setEvents(null);
    try { setEvents(await getCalendar(from, to, staff ? (creator || null) : null)); }
    catch (e) { setError((e as Error).message); setEvents([]); }
  }, [from, to, creator, staff]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!showCrm || !crmLayer) { setCrm([]); return; }
    let live = true;
    void crmLayer().then(x => { if (live) setCrm(x); }).catch(() => { if (live) setCrm([]); });
    return () => { live = false; };
  }, [showCrm, crmLayer]);

  const all = useMemo(() => [...(events ?? []), ...(creator ? [] : crm)], [events, crm, creator]);
  const days = useMemo(() => byDay(all, from, to), [all, from, to]);
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const kinds = useMemo(() => Array.from(new Set(all.map(e => e.kind))) as CalKind[], [all]);
  const pickedEvents = days.get(picked) ?? [];

  const navBtn = { width: 38, height: 38, borderRadius: 'var(--r-pill)', cursor: 'pointer', background: 'transparent', border: '1px solid var(--border)',
                   color: 'var(--text-secondary)', display: 'grid', placeItems: 'center' } as const;

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1240, paddingBottom: 96 }}>
      <style>{CSS}</style>
      <header style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <h1 className="syne" style={{ fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0 }}>{monthLabel}</h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 0', lineHeight: 1.6 }}>
            {staff
              ? creator ? t('Shaded days are booked. The plain days are free to book.') : t('Every creator’s campaigns, deadlines, go-live days and Slots. Pick a creator to see when they’re free.')
              : t('Everything you’re booked for: content due, go-live days, and your Slots.')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" aria-label={t('Previous month')} style={navBtn} onClick={() => setCursor(c => new Date(c.getFullYear(), c.getMonth() - 1, 1))}><ChevronLeft size={16} /></button>
          <button type="button" style={{ ...navBtn, width: 'auto', padding: '0 14px', fontSize: 13, fontWeight: 700, fontFamily: 'inherit' }}
            onClick={() => { setCursor(new Date(now.getFullYear(), now.getMonth(), 1)); setPicked(todayKey); }}>{t('Today')}</button>
          <button type="button" aria-label={t('Next month')} style={navBtn} onClick={() => setCursor(c => new Date(c.getFullYear(), c.getMonth() + 1, 1))}><ChevronRight size={16} /></button>
          <button type="button" aria-label={t('Refresh')} style={navBtn} onClick={() => void load()}><RefreshCw size={15} /></button>
        </div>
      </header>

      {staff && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ minWidth: 240, flex: '0 1 320px' }}>
            <Picker value={creator} onChange={setCreator} placeholder={t('Everyone')}
              options={[{ value: '', label: t('Everyone') }, ...(creators ?? []).map(c => ({ value: c.id, label: c.name }))]} />
          </div>
          {crmLayer && !creator && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={showCrm} onChange={e => setShowCrm(e.target.checked)} /> {t('Show CRM follow-ups')}
            </label>
          )}
        </div>
      )}

      {error && <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: '0 0 12px' }}>{error}</p>}

      <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-card)', overflow: 'hidden', background: 'var(--surface-card)' }}>
        <div className="scal-grid">
          {DAY_NAMES.map((d, i) => {
            // Today's weekday stands out as a solid pill while this month is on screen.
            const todayCol = month === now.getMonth() && cursor.getFullYear() === now.getFullYear() && i === (now.getDay() + 6) % 7;
            return (
              <div key={d} style={{ padding: '8px 6px', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: todayCol ? 'var(--bg-base)' : 'var(--text-faint)' }}>
                <span style={todayCol ? { background: 'var(--text-primary)', borderRadius: 'var(--r-pill)', padding: '3px 9px' } : undefined}>{t(d)}</span>
              </div>
            );
          })}
        </div>
        <div className="scal-grid" aria-busy={events === null}>
          {grid.map(d => {
            const k = dayKey(d);
            const list = days.get(k) ?? [];
            const booked = list.filter(e => e.booked);
            const bookedPeople = new Set(booked.map(e => e.creator_id)).size;
            const inMonth = d.getMonth() === month;
            const isToday = k === todayKey;
            const shade = staff && creator && booked.length > 0;
            return (
              <button key={k} type="button" className="scal-cell" onClick={() => setPicked(k)}
                aria-label={`${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${list.length ? (list.length === 1 ? t('{n} item', { n: list.length }) : t('{n} items', { n: list.length })) : t('nothing booked')}${shade ? `, ${t('booked')}` : ''}`}
                aria-pressed={picked === k}
                style={{
                  opacity: inMonth ? 1 : 0.45,
                  background: shade ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : picked === k ? 'var(--bg-elevated)' : 'transparent',
                }}>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                  <span style={{
                    fontSize: 12.5, fontWeight: 700, width: 24, height: 24, borderRadius: 'var(--r-pill)', display: 'grid', placeItems: 'center',
                    background: isToday ? 'var(--primary)' : 'transparent', color: isToday ? 'var(--on-primary)' : 'var(--text-primary)',
                  }}>{d.getDate()}</span>
                  {isToday && (
                    <span className="scal-more" aria-label={t('Now')} style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent-text)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span aria-hidden style={{ width: 14, borderTop: '1.5px dashed currentColor' }} />{fmtTime(now)}
                    </span>
                  )}
                  {staff && !creator && bookedPeople > 0 && (
                    <span className="scal-more" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-secondary)' }}>{t('{n} booked', { n: bookedPeople })}</span>
                  )}
                  {shade && <span className="scal-more" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent-text)' }}>{t('Booked')}</span>}
                </span>
                {list.slice(0, 3).map((e, n) => (
                  <span key={n} className="scal-chip" style={{
                    background: `color-mix(in srgb, ${KIND_COLOR[e.kind]} 16%, transparent)`, color: 'var(--text-primary)',
                    borderLeft: `3px ${e.booked ? 'solid' : 'dashed'} ${KIND_COLOR[e.kind]}`,
                  }}>
                    {staff && !creator && e.creator_name ? `${e.creator_name.split(' ')[0]} · ` : ''}{e.kind === 'campaign' ? e.title : e.detail}
                  </span>
                ))}
                {list.length > 3 && <span className="scal-more" style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('+{n} more', { n: list.length - 3 })}</span>}
                <span className="scal-dots" aria-hidden>
                  {list.slice(0, 4).map((e, n) => <span key={n} style={{ width: 6, height: 6, borderRadius: 'var(--r-pill)', background: KIND_COLOR[e.kind] }} />)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {kinds.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, margin: '12px 2px 0', fontSize: 12, color: 'var(--text-secondary)' }}>
          {kinds.map(k => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: KIND_COLOR[k] }} /> {t(KIND_LABEL[k])}
            </span>
          ))}
        </div>
      )}

      {/* The picked day, in full */}
      <section aria-label={t('The selected day')} style={{ marginTop: 18, borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 18 }}>
        <h2 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
          {new Date(`${picked}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </h2>
        {pickedEvents.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-faint)' }}>{staff && creator ? t('Free — nothing booked.') : t('Nothing on this day.')}</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
            {pickedEvents.map((e, n) => (
              <li key={n}>
                <button type="button" onClick={() => e.page && onNavigate(e.page, e.ref_id)}
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '8px 10px', borderRadius: 'var(--r-inner)',
                           border: '1px solid var(--border)', background: 'var(--bg-surface)', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <span aria-hidden style={{ width: 4, alignSelf: 'stretch', borderRadius: 4, background: KIND_COLOR[e.kind] }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{e.title}</span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)' }}>
                      {e.detail}{staff && e.creator_name ? ` · ${e.creator_name}` : ''}{e.kind === 'campaign' ? ` · ${t('until {date}', { date: new Date(`${e.ends_on}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) })}` : ''}
                    </span>
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: e.booked ? 'var(--accent-text)' : 'var(--text-faint)' }}>
                    {e.booked ? t('Booked') : t('Tentative')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
