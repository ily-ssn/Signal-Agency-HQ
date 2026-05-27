import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, CalendarDays, XCircle, Repeat } from 'lucide-react';
import type { Profile } from '../../types';
import { DEMO_DEALS } from '../../data/demoSeed';

interface Props { user: Profile }

// ── Helpers ───────────────────────────────────────────────────

function toDateStr(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function todayStr(): string {
  const now = new Date();
  return toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
}

function fmtMonthYear(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

function fmtDayLabel(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ── Initial demo blocked dates ────────────────────────────────

const TODAY = todayStr();
const INIT_BLOCKED = new Set<string>([
  addDays(TODAY, 3),
  addDays(TODAY, 4),
  addDays(TODAY, 5),
  addDays(TODAY, 12),
  addDays(TODAY, 13),
]);

// ── Calendar grid builder ─────────────────────────────────────

function buildCalendarDays(year: number, month: number): (number | null)[] {
  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  // Convert Sunday=0 to ISO Monday=0 offset
  const offset = (firstDay + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  return cells;
}

// ── Blocked range label helper ────────────────────────────────

interface BlockedRange { start: string; end: string }

function getBlockedRanges(blocked: Set<string>): BlockedRange[] {
  const sorted = Array.from(blocked).sort();
  if (!sorted.length) return [];
  const ranges: BlockedRange[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const expected = addDays(prev, 1);
    if (sorted[i] === expected) {
      prev = sorted[i];
    } else {
      ranges.push({ start, end: prev });
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push({ start, end: prev });
  return ranges;
}

// ── Summary stat ──────────────────────────────────────────────

function SummaryStat({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <div className="syne num text-xl font-black" style={{ color: color ?? 'var(--text-primary)' }}>
        {value}
      </div>
      <div className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>{label}</div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────

type RecurrenceType = 'weekly' | 'biweekly' | 'monthly';

export default function AvailabilityCalendar({ user: _user }: Props) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [blocked, setBlocked] = useState<Set<string>>(INIT_BLOCKED);
  const [recurringEnabled, setRecurringEnabled] = useState(false);

  // Recurring form state
  const [recurDays, setRecurDays] = useState<number[]>([]);        // 0=Mon … 6=Sun
  const [recurType, setRecurType] = useState<RecurrenceType>('weekly');
  const [recurUntil, setRecurUntil] = useState('');
  const [recurSuccess, setRecurSuccess] = useState<string | null>(null);

  // Auto-clear success message
  useEffect(() => {
    if (!recurSuccess) return;
    const t = setTimeout(() => setRecurSuccess(null), 2000);
    return () => clearTimeout(t);
  }, [recurSuccess]);

  function toggleRecurDay(d: number) {
    setRecurDays(prev =>
      prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d]
    );
  }

  function applyRecurring() {
    if (!recurUntil || recurDays.length === 0) return;
    const untilDate = new Date(recurUntil);
    const newBlocked = new Set(blocked);
    const current = new Date();
    current.setHours(0, 0, 0, 0);

    while (current <= untilDate) {
      const dayOfWeek = current.getDay(); // 0=Sun, 1=Mon…
      const jsDay = recurDays.map(d => (d + 1) % 7);
      if (jsDay.includes(dayOfWeek)) {
        newBlocked.add(current.toISOString().slice(0, 10));
      }
      if (recurType === 'monthly') {
        current.setMonth(current.getMonth() + 1);
      } else if (recurType === 'biweekly') {
        current.setDate(current.getDate() + 14);
      } else {
        current.setDate(current.getDate() + 1);
      }
    }

    const added = newBlocked.size - blocked.size;
    setBlocked(newBlocked);
    setRecurSuccess(`${added} date${added === 1 ? '' : 's'} blocked`);
  }

  // Deal deadlines for this creator (show all as reference)
  const dealDeadlines = useMemo(() => {
    const set = new Set<string>();
    DEMO_DEALS.forEach(d => {
      if (d.deadline) set.add(d.deadline);
    });
    return set;
  }, []);

  const cells = useMemo(() => buildCalendarDays(viewYear, viewMonth), [viewYear, viewMonth]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const blockedThisMonth = (Array.from(blocked) as string[]).filter(s => {
    const [y, m] = s.split('-').map(Number);
    return y === viewYear && (m - 1) === viewMonth;
  });
  const dealsThisMonth = (Array.from(dealDeadlines) as string[]).filter(s => {
    const [y, m] = s.split('-').map(Number);
    return y === viewYear && (m - 1) === viewMonth;
  });
  const availableThisMonth = daysInMonth - blockedThisMonth.length;

  const blockedRanges = useMemo(() => getBlockedRanges(blocked), [blocked]);

  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  }

  function toggleDay(dateStr: string) {
    setBlocked(prev => {
      const next = new Set(prev);
      if (next.has(dateStr)) next.delete(dateStr);
      else next.add(dateStr);
      return next;
    });
  }

  function blockRange(startOffset: number, length: number) {
    const dates: string[] = [];
    for (let i = 0; i < length; i++) {
      dates.push(addDays(TODAY, startOffset + i));
    }
    setBlocked(prev => {
      const next = new Set(prev);
      dates.forEach(d => next.add(d));
      return next;
    });
  }

  // Next Monday offset from today
  const todayDow = new Date(TODAY).getDay(); // 0=Sun
  const daysToNextMon = todayDow === 0 ? 1 : 8 - todayDow;

  return (
    <div className="page-pad max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div>
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          Availability
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Let your manager know when you're free
        </p>
      </div>

      {/* Calendar card */}
      <div
        className="glass-card rounded-2xl overflow-hidden"
        style={{ border: '1px solid var(--border)' }}
      >
        {/* Month navigation */}
        <div
          className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <button
            onClick={prevMonth}
            className="pressable w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
          >
            <ChevronLeft size={16} strokeWidth={2.5} />
          </button>
          <span className="syne text-base font-black" style={{ color: 'var(--text-primary)' }}>
            {fmtMonthYear(viewYear, viewMonth)}
          </span>
          <button
            onClick={nextMonth}
            className="pressable w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
          >
            <ChevronRight size={16} strokeWidth={2.5} />
          </button>
        </div>

        {/* Weekday headers */}
        <div
          className="grid px-4 pt-3 pb-1"
          style={{ gridTemplateColumns: 'repeat(7,1fr)', gap: '2px' }}
        >
          {WEEKDAY_LABELS.map(d => (
            <div
              key={d}
              className="text-center text-[10px] font-bold uppercase tracking-wide py-1"
              style={{ color: 'var(--text-faint)' }}
            >
              {d}
            </div>
          ))}
        </div>

        {/* Day grid */}
        <div
          className="grid px-4 pb-4"
          style={{ gridTemplateColumns: 'repeat(7,1fr)', gap: '3px' }}
        >
          {cells.map((day, idx) => {
            if (day === null) {
              return <div key={`empty-${idx}`} />;
            }

            const dateStr = toDateStr(viewYear, viewMonth, day);
            const isToday = dateStr === TODAY;
            const isBlocked = blocked.has(dateStr);
            const isDealDay = dealDeadlines.has(dateStr);

            let bg = 'transparent';
            let textColor = 'var(--text-primary)';
            let borderColor = 'transparent';

            if (isBlocked) {
              bg = 'rgba(239,68,68,0.15)';
              textColor = 'var(--danger)';
            } else if (isDealDay) {
              bg = 'var(--accent-dim)';
              textColor = 'var(--accent)';
            }

            if (isToday) {
              borderColor = 'var(--accent)';
            }

            return (
              <motion.button
                key={dateStr}
                onClick={() => toggleDay(dateStr)}
                whileTap={{ scale: 0.88 }}
                className="pressable relative rounded-lg flex flex-col items-center justify-center"
                style={{
                  minHeight: 40,
                  background: bg,
                  color: textColor,
                  border: `1.5px solid ${borderColor}`,
                  fontSize: 13,
                  fontWeight: isToday ? 800 : 500,
                }}
              >
                {day}
                {isDealDay && !isBlocked && (
                  <span
                    className="absolute bottom-0.5 w-1 h-1 rounded-full"
                    style={{ background: 'var(--accent)' }}
                  />
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Legend */}
        <div
          className="flex items-center gap-4 px-5 py-3 flex-wrap"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          {[
            { color: 'var(--text-faint)', label: 'Available', bg: 'var(--bg-elevated)' },
            { color: 'var(--danger)', label: 'Blocked', bg: 'rgba(239,68,68,0.15)' },
            { color: 'var(--accent)', label: 'Deal deadline', bg: 'var(--accent-dim)' },
          ].map(item => (
            <div key={item.label} className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm shrink-0"
                style={{ background: item.bg, border: `1px solid ${item.color}40` }}
              />
              <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{item.label}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ border: '1.5px solid var(--accent)' }}
            />
            <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Today</span>
          </div>
        </div>
      </div>

      {/* Availability summary */}
      <div className="glass-card rounded-2xl p-5">
        <div className="ios-section-header" style={{ marginBottom: 16 }}>This Month</div>
        <div className="grid grid-cols-3 gap-4">
          <SummaryStat label="Available" value={availableThisMonth} color="var(--success)" />
          <SummaryStat label="Blocked" value={blockedThisMonth.length} color="var(--danger)" />
          <SummaryStat label="Deals Due" value={dealsThisMonth.length} color="var(--accent)" />
        </div>
      </div>

      {/* Quick block section */}
      <div>
        <div className="ios-section-header">Quick Block</div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => blockRange(daysToNextMon, 7)}
            className="pressable pill text-sm font-semibold"
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            Block Next Week
          </button>
          <button
            onClick={() => blockRange(daysToNextMon, 14)}
            className="pressable pill text-sm font-semibold"
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            Block Next 2 Weeks
          </button>
        </div>

        {/* Recurring toggle row */}
        <div
          className="ios-row mt-3 flex items-center justify-between"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 14,
            padding: '14px 16px',
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <Repeat size={15} strokeWidth={2} style={{ color: 'var(--text-secondary)' }} />
            </div>
            <div>
              <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Set Recurring Unavailability
              </div>
              <div className="text-xs" style={{ color: 'var(--text-faint)' }}>
                Auto-block the same days each week
              </div>
            </div>
          </div>
          <button
            onClick={() => setRecurringEnabled(v => !v)}
            className="pressable relative shrink-0"
            style={{ width: 44, height: 26 }}
            aria-pressed={recurringEnabled}
            role="switch"
          >
            <div
              className="absolute inset-0 rounded-full transition-colors duration-200"
              style={{ background: recurringEnabled ? 'var(--accent)' : 'var(--bg-elevated)', border: '1px solid var(--border)' }}
            />
            <motion.div
              className="absolute top-0.5 rounded-full"
              animate={{ left: recurringEnabled ? 20 : 2 }}
              transition={{ type: 'spring', stiffness: 500, damping: 35 }}
              style={{ width: 22, height: 22, background: '#fff', boxShadow: '0 1px 4px rgba(0,0,0,0.4)' }}
            />
          </button>
        </div>

        {/* Recurring expanded panel */}
        <AnimatePresence>
          {recurringEnabled && (
            <motion.div
              key="recurring-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: 'easeInOut' }}
              style={{ overflow: 'hidden' }}
            >
              <div
                className="mt-2 rounded-2xl p-4 space-y-4"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
              >
                {/* Day of week selector */}
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                    Days of the week
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {WEEKDAY_LABELS.map((label, i) => {
                      const selected = recurDays.includes(i);
                      return (
                        <button
                          key={label}
                          onClick={() => toggleRecurDay(i)}
                          className="pressable pill text-xs font-semibold"
                          style={{
                            minWidth: 40,
                            background: selected ? 'rgba(239,68,68,0.18)' : 'var(--bg-elevated)',
                            color: selected ? 'var(--danger)' : 'var(--text-secondary)',
                            border: `1px solid ${selected ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`,
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Recurrence type */}
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                    Repeat
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {([
                      { value: 'weekly',   label: 'Every week'    },
                      { value: 'biweekly', label: 'Every 2 weeks' },
                      { value: 'monthly',  label: 'Monthly'       },
                    ] as { value: RecurrenceType; label: string }[]).map(opt => {
                      const active = recurType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          onClick={() => setRecurType(opt.value)}
                          className="pressable pill text-xs font-semibold"
                          style={{
                            background: active ? 'var(--accent)' : 'var(--bg-elevated)',
                            color: active ? '#fff' : 'var(--text-secondary)',
                            border: `1px solid ${active ? 'transparent' : 'var(--border)'}`,
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Until date */}
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                    Until
                  </div>
                  <input
                    type="date"
                    value={recurUntil}
                    onChange={e => setRecurUntil(e.target.value)}
                    min={TODAY}
                    className="w-full rounded-xl px-4 outline-none"
                    style={{
                      height: 44,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontSize: 16,
                    }}
                  />
                </div>

                {/* Apply button + success message */}
                <button
                  onClick={applyRecurring}
                  disabled={recurDays.length === 0 || !recurUntil}
                  className="pressable w-full flex items-center justify-center rounded-xl text-sm font-semibold transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    height: 44,
                    background: 'rgba(239,68,68,0.1)',
                    color: 'var(--danger)',
                    border: '1px solid rgba(239,68,68,0.3)',
                  }}
                >
                  Apply Recurring Block
                </button>

                <AnimatePresence>
                  {recurSuccess && (
                    <motion.div
                      key="recur-success"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="text-center text-sm font-semibold"
                      style={{ color: 'var(--success)' }}
                    >
                      {recurSuccess}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Upcoming blocked periods */}
      <div>
        <div className="ios-section-header">Blocked Periods</div>
        <AnimatePresence mode="popLayout">
          {blockedRanges.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="glass-card rounded-2xl p-6 flex flex-col items-center gap-2"
              style={{ border: '1px solid var(--border)' }}
            >
              <CalendarDays size={26} style={{ color: 'var(--text-faint)' }} />
              <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No blocked periods set</p>
            </motion.div>
          ) : (
            blockedRanges.map((range, i) => {
              const isSingleDay = range.start === range.end;
              return (
                <motion.div
                  key={range.start}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.18, delay: i * 0.04 }}
                  className="ios-row flex items-center gap-3 mb-2"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 14,
                    padding: '12px 16px',
                  }}
                >
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(239,68,68,0.12)' }}
                  >
                    <XCircle size={15} strokeWidth={2} style={{ color: 'var(--danger)' }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {isSingleDay
                        ? fmtDayLabel(range.start)
                        : `${fmtDayLabel(range.start)} – ${fmtDayLabel(range.end)}`}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-faint)' }}>
                      {isSingleDay ? '1 day blocked' : `${
                        Math.round((new Date(range.end).getTime() - new Date(range.start).getTime()) / 86400000) + 1
                      } days blocked`}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const start = new Date(range.start);
                      const end = new Date(range.end);
                      const toRemove: string[] = [];
                      const cur = new Date(start);
                      while (cur <= end) {
                        toRemove.push(toDateStr(cur.getFullYear(), cur.getMonth(), cur.getDate()));
                        cur.setDate(cur.getDate() + 1);
                      }
                      setBlocked(prev => {
                        const next = new Set(prev);
                        toRemove.forEach(d => next.delete(d));
                        return next;
                      });
                    }}
                    className="pressable text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0"
                    style={{
                      background: 'rgba(239,68,68,0.1)',
                      color: 'var(--danger)',
                      border: '1px solid rgba(239,68,68,0.2)',
                    }}
                  >
                    Remove
                  </button>
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </div>

      <div className="mobile-nav-pad" />
    </div>
  );
}
