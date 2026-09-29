/**
 * "Your day" — a dark pill across the top of Home: today's deadlines,
 * go-lives and bookings as chips, each with the creator's initials, in the
 * order they're due. Tap a chip to go to it. Quiet (hidden) on an empty day.
 * For staff it spans everyone; for a creator, just their own.
 */
import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { getCalendar, dayKey, KIND_LABEL, type CalEvent } from '../../lib/calendar';
import { t } from '../../lib/i18n';

const initials = (n: string | null) => (n ?? '').trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();

export default function DayStrip({ creatorId, onOpen }: { creatorId?: string | null; onOpen: (page: string, id: string | null) => void }) {
  const [events, setEvents] = useState<CalEvent[] | null>(null);
  const today = dayKey(new Date());
  useEffect(() => {
    let live = true;
    // Things that happen today (not campaigns merely running through it).
    void getCalendar(today, today, creatorId ?? null)
      .then(e => { if (live) setEvents(e.filter(x => x.kind !== 'campaign' && x.starts_on === today)); })
      .catch(() => { if (live) setEvents([]); });
    return () => { live = false; };
  }, [today, creatorId]);
  if (!events || events.length === 0) return null;
  const date = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <nav aria-label={t('Your day')} style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: 6, paddingInlineStart: 16, borderRadius: 'var(--r-pill)',
      background: '#0d0d10', color: '#f4f4f5', overflowX: 'auto', scrollbarWidth: 'none', border: '1px solid rgba(255,255,255,0.08)',
    }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}>
        <CalendarDays size={15} aria-hidden /> {t('Your day')}
        <span style={{ fontWeight: 600, opacity: 0.6 }}>{date}</span>
      </span>
      {events.map((e, i) => (
        <button key={`${e.kind}-${e.ref_id ?? i}-${e.creator_id ?? ''}`} type="button" onClick={() => onOpen(e.page, e.ref_id)}
          title={`${t(KIND_LABEL[e.kind])}: ${e.title}${e.creator_name ? ` — ${e.creator_name}` : ''}`}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, padding: '5px 12px 5px 5px', borderRadius: 'var(--r-pill)', border: 'none', cursor: 'pointer',
            background: i === 0 ? 'var(--accent)' : 'rgba(255,255,255,0.08)', color: i === 0 ? 'var(--on-accent)' : '#f4f4f5',
            fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0,
          }}>
          <span aria-hidden style={{ width: 24, height: 24, borderRadius: 'var(--r-pill)', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 800,
            background: i === 0 ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.14)' }}>
            {initials(e.creator_name) || '•'}
          </span>
          {t(KIND_LABEL[e.kind])} · {e.title.length > 34 ? `${e.title.slice(0, 32)}…` : e.title}
        </button>
      ))}
    </nav>
  );
}
