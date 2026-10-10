/**
 * "Your Signal journey" — every recorded moment on one fine time axis.
 *
 * A hairline tick per day (per week on long journeys), taller at each month.
 * Each moment is a pin: milestones (the first of each kind, every payment)
 * stand as solid chips, routine ones as quiet labels. Labels are stacked into
 * rows so they never collide. Stems grow up from the axis in time order; the
 * pin under the pointer comes forward and the rest step back.
 *
 * The pins are drawn for the eye; a plain list carries the same facts for
 * screen readers.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { JourneyEvent } from '../../lib/journey';
import { stackRows } from '../../lib/journey';
import { t } from '../../lib/i18n';

const ROW_H = 30, AXIS = 22, PAD = 0.03;
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(undefined, o);

export default function JourneyTimeline({ events, now = new Date() }: { events: JourneyEvent[]; now?: Date }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hot, setHot] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(320, e.contentRect.width)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const start = useMemo(() => {
    const first = events.length ? new Date(events[0].at).getTime() : now.getTime();
    // At least six weeks of axis, so a brand-new creator's two pins aren't jammed together.
    return Math.min(first, now.getTime() - 42 * 86_400_000) - 3 * 86_400_000;
  }, [events, now]);
  const end = now.getTime();
  const xOf = (ms: number) => PAD + ((ms - start) / (end - start)) * (1 - 2 * PAD);

  const placed = useMemo(() => {
    const items = events.map(e => ({ x: xOf(new Date(e.at).getTime()), w: (e.label.length * 6.4 + (e.major ? 28 : 18)) / width }));
    const rows = stackRows(items);
    return events.map((e, i) => ({ ...e, x: items[i].x, row: rows[i] }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, width, start, end]);
  const chipX = (p: { x: number; label: string; major: boolean }) => {
    const w = p.label.length * 6.4 + (p.major ? 28 : 18);
    const left = p.x * width;
    return Math.max(0, Math.min(width - w, left - w / 2)) - left;
  };
  const rowsUsed = Math.max(1, ...placed.map(p => p.row + 1));
  const height = rowsUsed * ROW_H + 18 + AXIS;
  const axisY = height - AXIS;

  // Ticks: daily up to ~half a year, weekly beyond; months marked taller.
  const ticks = useMemo(() => {
    const days = (end - start) / 86_400_000;
    const step = days > 190 ? 7 : 1;
    const out: { x: number; month: boolean; label?: string }[] = [];
    const d = new Date(start); d.setHours(12, 0, 0, 0);
    for (; d.getTime() <= end; d.setDate(d.getDate() + step)) {
      const month = step === 1 ? d.getDate() === 1 : d.getDate() <= 7;
      out.push({ x: xOf(d.getTime()), month, label: month ? fmt(d.toISOString(), { month: 'short' }) : undefined });
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end]);

  return (
    <div>
      <div ref={ref} aria-hidden style={{ position: 'relative', height, userSelect: 'none' }} onMouseLeave={() => setHot(null)}>
        {/* The axis */}
        {ticks.map((tk, i) => (
          <span key={i} style={{
            position: 'absolute', left: `${tk.x * 100}%`, top: axisY - (tk.month ? 10 : 5), width: 1, height: tk.month ? 10 : 5,
            background: 'var(--text-faint)', opacity: tk.month ? 0.7 : 0.3,
          }} />
        ))}
        {ticks.filter(tk => tk.label).map((tk, i) => (
          <span key={`l${i}`} style={{ position: 'absolute', left: `${tk.x * 100}%`, top: axisY + 4, transform: 'translateX(-50%)', fontSize: 10.5, color: 'var(--text-faint)' }}>{tk.label}</span>
        ))}
        {/* Today */}
        <span style={{ position: 'absolute', left: `${xOf(end) * 100}%`, top: axisY - 16, width: 2, height: 16, marginLeft: -1, borderRadius: 2, background: 'var(--accent)' }} />
        <span style={{ position: 'absolute', left: `${xOf(end) * 100}%`, top: axisY + 4, transform: 'translateX(-50%)', fontSize: 10.5, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Today')}</span>

        {/* The pins */}
        {placed.map((p, i) => {
          const top = 4 + (rowsUsed - 1 - p.row) * ROW_H; // row 0 sits nearest the axis
          const dim = hot != null && hot !== i;
          const on = hot === i;
          return (
            <div key={`${p.at}-${i}`} onMouseEnter={() => setHot(i)}
              style={{ position: 'absolute', left: `${p.x * 100}%`, top, bottom: AXIS, width: 0, opacity: dim ? 0.32 : 1, transition: 'opacity 200ms ease', zIndex: on ? 2 : p.major ? 1 : 0 }}>
              <motion.span
                initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 160, damping: 20, delay: 0.1 + i * 0.05 }}
                style={{ position: 'absolute', left: -0.75, top: 22, bottom: 0, width: 1.5, transformOrigin: 'bottom',
                  background: p.major || on ? 'var(--text-primary)' : 'var(--text-faint)', opacity: p.major || on ? 0.9 : 0.55 }} />
              <motion.span
                initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 22, delay: 0.1 + i * 0.05 }}
                style={{ position: 'absolute', left: -4, bottom: -4, width: 8, height: 8, borderRadius: 99,
                  background: p.kind === 'paid' ? 'var(--accent)' : p.major ? 'var(--text-primary)' : 'var(--surface-card)',
                  boxShadow: `0 0 0 1.5px ${p.kind === 'paid' ? 'var(--accent)' : 'var(--text-faint)'}` }} />
              <motion.span
                initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: on ? -2 : 0, scale: on ? 1.05 : 1 }}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 24, delay: hot == null ? 0.25 + i * 0.05 : 0 }}
                style={{
                  // Centred on its stem, but slid inward near either end so a
                  // label never runs past the axis; the stem stays on the date.
                  position: 'absolute', top: 0, left: 0, x: chipX(p),
                  whiteSpace: 'nowrap', fontSize: 11, fontWeight: p.major ? 700 : 600, lineHeight: '20px', height: 20,
                  padding: p.major ? '0 9px' : '0 7px', borderRadius: 99,
                  background: p.major ? (p.kind === 'paid' ? 'var(--accent)' : 'var(--text-primary)') : 'var(--surface-card)',
                  color: p.major ? (p.kind === 'paid' ? 'var(--on-accent)' : 'var(--bg-base)') : 'var(--text-secondary)',
                  boxShadow: p.major ? undefined : 'inset 0 0 0 1px var(--line)',
                }}>
                {p.label}
              </motion.span>
            </div>
          );
        })}
      </div>

      <div aria-hidden style={{ minHeight: 18, marginTop: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
        {hot != null && placed[hot] && `${placed[hot].label} · ${fmt(placed[hot].at, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}`}
      </div>

      <ol className="sr-only">
        {events.map((e, i) => <li key={i}>{fmt(e.at, { day: 'numeric', month: 'long', year: 'numeric' })}: {e.label}</li>)}
      </ol>
    </div>
  );
}
