/**
 * Today — what needs doing, for creators and staff alike.
 *
 * Most of it is DERIVED (lib/calendar buildToday): content due today or
 * overdue, go-live days, booked posts, deal deadlines, payouts due; for a
 * creator also changes a brand asked for, deals waiting on their reply, and
 * posts ready to measure. Those tick themselves off when the work is done.
 * Below them, a few lines of your own — saved to your account, so the phone
 * and the laptop show the same list.
 */
import { haptic } from '../../lib/haptics';
import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import SwipeRow from './SwipeRow';
import { CalendarCheck, Check, Plus, X } from 'lucide-react';
import {
  addDays, addTodo, buildToday, dayKey, deleteTodo, getCalendar, listTodos, setTodoDone,
  type TodayItem, type Todo,
} from '../../lib/calendar';
import { parseTodo } from '../../lib/creatorAi';
import { getCreatorCampaigns, flattenDeliverables } from '../../lib/db';
import { listDealCards } from '../../lib/dealCards';
import { listMySlots, measurableFrom } from '../../lib/slots';
import AliveIcon from './AliveIcon';
import { t, tk } from '../../lib/i18n';
import { toast, deferCommit } from './Toaster';

const tr = t;   // `t` is shadowed by the to-do parameter in the handlers below

const TONE: Record<TodayItem['when'], { label: string; color: string }> = {
  overdue: { label: tk('Overdue'), color: 'var(--danger)' },
  today: { label: tk('Today'), color: 'var(--accent-text)' },
  soon: { label: tk('Tomorrow'), color: 'var(--text-faint)' },
};

export default function TodayList({ userId, staff, onNavigate, onCount }: {
  userId: string;
  staff: boolean;
  onNavigate: (page: string, id?: string | null) => void;
  /** How many things are open — so a headline above can agree with the list. */
  onCount?: (n: number, doneToday: number) => void;
}) {
  const reduce = useReducedMotion();
  const today = dayKey(new Date());
  const [items, setItems] = useState<TodayItem[] | null>(null);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [events, mine] = await Promise.all([
        getCalendar(addDays(today, -45), addDays(today, 1)),
        listTodos(),
      ]);
      let revisions: { id: string; campaign: string }[] = [];
      let dealsWaiting: { id: string; title: string }[] = [];
      let toMeasure: { id: string; concept: string }[] = [];
      if (!staff) {
        const [campaigns, cards, slots] = await Promise.all([
          getCreatorCampaigns(userId).catch(() => []),
          listDealCards().catch(() => []),
          listMySlots(userId).catch(() => []),
        ]);
        revisions = flattenDeliverables(campaigns).filter(d => d.state === 'changes_requested')
          .map(d => ({ id: d.campaignCreatorId, campaign: `${d.brand} — ${d.campaignTitle}` }));
        dealsWaiting = cards.filter(c => c.turn === 'creator' && (c.status === 'proposed' || c.status === 'countered'))
          .map(c => ({ id: c.id, title: c.title }));
        toMeasure = slots.filter(s => s.status === 'posted' && !s.measured_at && measurableFrom(s.goes_live_on) <= today)
          .map(s => ({ id: s.id, concept: s.concept }));
      }
      setItems(buildToday({ today, staff, events, revisions, dealsWaiting, toMeasure }));
      setTodos(mine);
    } catch {
      setFailed(true);
      setItems([]);
    }
  }, [today, staff, userId]);

  useEffect(() => { void load(); }, [load]);

  async function add() {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    // "Film the reel thursday" → dated Thursday. A rule, not a model: it is
    // instant and never guesses wrong silently — unknown words stay in the text.
    const parsed = parseTodo(body);
    const t = await addTodo(parsed.body, parsed.due_on);
    if (t) setTodos(x => [...x, t]); else setDraft(body);
  }
  async function toggle(t: Todo) {
    const done = !t.done_at;
    if (done) haptic('light');
    setTodos(x => x.map(y => y.id === t.id ? { ...y, done_at: done ? new Date().toISOString() : null } : y));
    if (!(await setTodoDone(t.id, done))) {
      // Roll back to exactly what it was, and say so.
      setTodos(x => x.map(y => y.id === t.id ? { ...y, done_at: t.done_at } : y));
      toast(tr("Couldn't save that. Try again."), 'error');
    }
  }
  function remove(t: Todo) {
    // Gone at once; deleted after the undo window, so Undo really undoes.
    setTodos(x => x.filter(y => y.id !== t.id));
    const cancel = deferCommit(async () => {
      if (!(await deleteTodo(t.id))) {
        toast(tr("Couldn't remove that to-do."), 'error');
        void load();
      }
    });
    toast(tr('To-do removed'), 'info', {
      label: tr('Undo'),
      run: () => { cancel(); setTodos(x => (x.some(y => y.id === t.id) ? x : [...x, t])); },
    });
  }

  // Yours: anything not done, plus what you ticked off today (so it can be undone).
  const mine = todos.filter(t => !t.done_at || dayKey(new Date(t.done_at)) === today)
    // Soonest first; undated (legacy) rows count as today.
    .sort((a, b) => (a.due_on ?? today).localeCompare(b.due_on ?? today));
  // Only what is due by today counts — a to-do for Thursday is not "on today".
  const open = (items?.filter(i => i.when !== 'soon').length ?? 0) + mine.filter(t => !t.done_at && (t.due_on ?? today) <= today).length;
  const doneToday = mine.filter(t => t.done_at).length;
  useEffect(() => { if (items !== null) onCount?.(open, doneToday); }, [items, open, doneToday, onCount]);
  const dateText = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section aria-label={t('Today')} style={{ borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 18 }}>
      <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Today')}</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-faint)', marginTop: 2 }}>{dateText}</div>
        </div>
        {items !== null && open > 0 && (
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)' }}>{t('{n} to do', { n: open })}</span>
        )}
      </header>

      {items === null ? (
        <div style={{ display: 'grid', gap: 8 }}>{[0, 1].map(k => <div key={k} className="skeleton" style={{ height: 40, borderRadius: 'var(--r-inner)' }} />)}</div>
      ) : (
        <>
          {failed && <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-faint)' }}>{t('Dates didn’t load — your own list is below.')} <button type="button" onClick={() => void load()} style={{ background: 'none', border: 'none', color: 'var(--accent-text)', fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: 'inherit', fontSize: 13 }}>{t('Retry')}</button></p>}

          {items.length === 0 && mine.length === 0 && !failed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 2px 12px', color: 'var(--text-faint)' }}>
              <AliveIcon icon={CalendarCheck} size={22} />
              <span style={{ fontSize: 13.5 }}>{t('Nothing due today. Add something below if you like.')}</span>
            </div>
          )}

          {/* One surface, divided rows — not a box of boxes. */}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {items.map((it, i) => (
              <li key={it.key} style={{ borderTop: i ? '1px solid var(--border)' : undefined }}>
                <button type="button" onClick={() => onNavigate(it.page, it.id)} className="row-hover"
                  style={{ width: '100%', textAlign: 'start', display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, padding: '8px 4px',
                           border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <span aria-hidden style={{ width: 8, height: 8, borderRadius: 'var(--r-pill)', flexShrink: 0, background: TONE[it.when].color }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13.5, color: 'var(--text-primary)', fontWeight: 600, lineHeight: 1.4 }}>{it.text}</span>
                    {it.who && <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)' }}>{it.who}</span>}
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: TONE[it.when].color, flexShrink: 0 }}>
                    {t(TONE[it.when].label)}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {/* Your own */}
          <ul style={{ listStyle: 'none', margin: items.length ? '8px 0 0' : 0, padding: items.length ? '8px 0 0' : 0, borderTop: items.length && mine.length ? '1px solid var(--border)' : undefined, display: 'grid', gap: 4 }}>
            <AnimatePresence initial={false}>
              {mine.map(td => (
                <motion.li key={td.id} layout={!reduce}
                  initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, height: 0 }}>
                  {/* Touch: swipe right to tick off (or back), left to remove — the checkbox and × do the same. */}
                  <SwipeRow
                    right={{ label: td.done_at ? t('Not done') : t('Done'), icon: <Check size={14} strokeWidth={3} />, onCommit: () => void toggle(td) }}
                    left={{ label: t('Remove'), icon: <X size={14} />, tone: 'var(--danger-dim, rgba(240,68,56,0.16))', removes: true, onCommit: () => void remove(td) }}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40 }}>
                  <button type="button" role="checkbox" aria-checked={!!td.done_at} aria-label={td.done_at ? t('Not done: {task}', { task: td.body }) : t('Done: {task}', { task: td.body })}
                    onClick={() => void toggle(td)}
                    style={{ width: 22, height: 22, borderRadius: 'var(--r-pill)', flexShrink: 0, cursor: 'pointer', display: 'grid', placeItems: 'center', padding: 0,
                             border: `1.5px solid ${td.done_at ? 'var(--primary)' : 'var(--border-hi)'}`,
                             background: td.done_at ? 'var(--primary)' : 'transparent', color: 'var(--on-primary)' }}>
                    {td.done_at && <Check size={14} strokeWidth={3} />}
                  </button>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: td.done_at ? 'var(--text-faint)' : 'var(--text-primary)',
                                 textDecoration: td.done_at ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>
                    {td.body}
                    {td.due_on && td.due_on !== today && !td.done_at && (
                      <span style={{ color: td.due_on < today ? 'var(--warning)' : 'var(--text-faint)', fontSize: 12 }}>
                        {' · '}{td.due_on < today ? `${t('from')} ` : ''}{new Date(`${td.due_on}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                      </span>
                    )}
                  </span>
                  <button type="button" aria-label={t('Remove: {task}', { task: td.body })} onClick={() => void remove(td)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 8, display: 'grid', placeItems: 'center' }}>
                    <X size={14} />
                  </button>
                  </SwipeRow>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <form onSubmit={e => { e.preventDefault(); void add(); }} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <label htmlFor={`todo-${userId}`} className="sr-only">{t('Add a to-do')}</label>
            <input id={`todo-${userId}`} value={draft} onChange={e => setDraft(e.target.value)} maxLength={200} placeholder={t('Add a to-do — e.g. “film the reel thursday”')}
              style={{ flex: 1, minWidth: 0, minHeight: 40, padding: '0 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14, fontFamily: 'inherit' }} />
            <button type="submit" aria-label={t('Add to-do')} disabled={!draft.trim()}
              style={{ width: 40, minHeight: 40, borderRadius: 'var(--r-inner)', border: 'none', cursor: draft.trim() ? 'pointer' : 'default', display: 'grid', placeItems: 'center',
                       background: draft.trim() ? 'var(--primary)' : 'var(--bg-elevated)', color: draft.trim() ? 'var(--on-primary)' : 'var(--text-faint)' }}>
              <Plus size={16} />
            </button>
          </form>
        </>
      )}
    </section>
  );
}
