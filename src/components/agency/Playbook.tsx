/**
 * The Signal Playbook — how Signal does things, in Signal's own words.
 *
 * Written once by the people who know (owner and admins edit; everyone on the
 * team reads). Every staff AI feature reads it, so a new team member's drafts
 * and answers follow the owner's judgement rather than a generic assistant's.
 *
 * It starts as headings and questions only: nothing here is a rule until
 * someone at Signal writes it. Questions the team asked that it couldn't
 * answer are listed at the top, so the gaps get filled.
 */
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Loader2, Plus, HelpCircle, X } from 'lucide-react';
import type { Profile } from '../../types';
import {
  listPlaybook, savePlaybookEntry, addPlaybookEntry, listPlaybookQuestions, resolvePlaybookQuestion,
  type PlaybookEntry, type PlaybookQuestion,
} from '../../lib/staffAi';
import { toast } from '../shared/Toaster';
import { relTime } from '../../lib/relTime';
import AliveIcon from '../shared/AliveIcon';
import { t } from '../../lib/i18n';

const card = { borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 18 } as const;

export default function Playbook({ user }: { user: Profile }) {
  const canEdit = user.role === 'owner' || user.role === 'admin';
  const [entries, setEntries] = useState<PlaybookEntry[] | null>(null);
  const [questions, setQuestions] = useState<PlaybookQuestion[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');

  async function load() {
    setError('');
    try {
      const [e, q] = await Promise.all([listPlaybook(), listPlaybookQuestions()]);
      setEntries(e); setQuestions(q);
    } catch (err) { setError((err as Error).message); setEntries([]); }
  }
  useEffect(() => { void load(); }, []);

  const written = useMemo(() => (entries ?? []).filter(e => e.body.trim()).length, [entries]);

  async function save(e: PlaybookEntry) {
    const body = drafts[e.id] ?? e.body;
    setSaving(e.id);
    const ok = await savePlaybookEntry(e.id, body.trim());
    setSaving(null);
    if (!ok) { toast(t('That didn’t save. Try again.'), 'error'); return; }
    setEntries(list => (list ?? []).map(x => x.id === e.id ? { ...x, body: body.trim(), updated_at: new Date().toISOString() } : x));
    setDrafts(d => { const n = { ...d }; delete n[e.id]; return n; });
    toast(t('Saved — the team’s assistant uses it from now on'));
  }

  async function add() {
    if (newTitle.trim().length < 2) return;
    const e = await addPlaybookEntry(newTitle.trim(), '');
    if (!e) { toast(t('That section didn’t save.'), 'error'); return; }
    setEntries(list => [...(list ?? []), e]); setNewTitle(''); setAdding(false);
  }

  async function resolve(q: PlaybookQuestion) {
    setQuestions(list => list.filter(x => x.id !== q.id));
    if (!(await resolvePlaybookQuestion(q.id))) void load();
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 900, paddingBottom: 96, display: 'grid', gap: 18 }}>
      <header>
        <h1 className="syne" style={{ fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0 }}>{t('Playbook')}</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 0', lineHeight: 1.6, maxWidth: '62ch' }}>
          {t('How Signal does things, in our own words. The team reads it, and every AI draft and answer on the staff side follows it.')}
          {entries && ` ${t('{written} of {total} sections written.', { written, total: entries.length })}`}
        </p>
      </header>

      {error && <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 14 }}>{error}</p>}

      {canEdit && questions.length > 0 && (
        <section aria-label={t('Questions the Playbook couldn’t answer')} style={{ ...card, borderColor: 'color-mix(in srgb, var(--warning) 40%, var(--border))' }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <HelpCircle size={16} aria-hidden /> {t('The team asked, and it isn’t written down yet')}
          </h2>
          <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 6 }}>
            {questions.map(q => (
              <li key={q.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--r-inner)', background: 'var(--bg-surface)' }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: 'var(--text-primary)' }}>“{q.question}”</span>
                <span style={{ fontSize: 12, color: 'var(--text-faint)', flexShrink: 0 }}>{relTime(q.created_at)}</span>
                <button type="button" onClick={() => void resolve(q)} aria-label={t('Mark answered: {question}', { question: q.question })} title={t('Answered — remove from this list')}
                  style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 6, display: 'grid', placeItems: 'center' }}><X size={14} /></button>
              </li>
            ))}
          </ul>
          <p style={{ margin: '10px 0 0', fontSize: 12.5, color: 'var(--text-faint)' }}>{t('Answer them in a section below, then clear them here.')}</p>
        </section>
      )}

      {entries === null ? (
        <div style={{ display: 'grid', gap: 12 }}>{[0, 1, 2].map(k => <div key={k} className="skeleton" style={{ height: 120, borderRadius: 'var(--r-card)' }} />)}</div>
      ) : entries.length === 0 ? (
        <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 12, color: 'var(--text-faint)' }}><AliveIcon icon={BookOpen} size={22} /> {t('The Playbook isn’t set up yet.')}</div>
      ) : entries.map(e => {
        const value = drafts[e.id] ?? e.body;
        const dirty = drafts[e.id] !== undefined && drafts[e.id] !== e.body;
        return (
          <section key={e.id} aria-label={e.title} style={card}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>{e.title}</h2>
              {e.body.trim()
                ? <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('Updated {time}', { time: relTime(e.updated_at) })}</span>
                : <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--warning)' }}>{t('Not written yet')}</span>}
            </div>
            {e.prompt && <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>{e.prompt}</p>}
            {canEdit ? (
              <>
                <textarea value={value} onChange={ev => setDrafts(d => ({ ...d, [e.id]: ev.target.value }))} rows={value ? Math.min(14, Math.max(4, value.split('\n').length + 1)) : 4}
                  aria-label={t('{title} — Signal\'s answer', { title: e.title })} placeholder={t('Write it the way you\'d explain it to someone on their first week.')}
                  style={{ width: '100%', boxSizing: 'border-box', marginTop: 12, padding: 12, borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14.5, lineHeight: 1.6, fontFamily: 'inherit', resize: 'vertical' }} />
                {dirty && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button type="button" onClick={() => void save(e)} disabled={saving === e.id}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 40, padding: '0 16px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
                      {saving === e.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {t('Save')}
                    </button>
                    <button type="button" onClick={() => setDrafts(d => { const n = { ...d }; delete n[e.id]; return n; })}
                      style={{ minHeight: 40, padding: '0 14px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>{t('Cancel')}</button>
                  </div>
                )}
              </>
            ) : (
              <p style={{ margin: '12px 0 0', fontSize: 14.5, color: e.body ? 'var(--text-primary)' : 'var(--text-faint)', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
                {e.body || t('Not written yet — ask Shayne.')}
              </p>
            )}
          </section>
        );
      })}

      {canEdit && entries && (adding ? (
        <form onSubmit={ev => { ev.preventDefault(); void add(); }} style={{ ...card, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input autoFocus value={newTitle} onChange={e => setNewTitle(e.target.value)} maxLength={120} placeholder={t('Section title, e.g. “Working with TikTok Shop”')} aria-label={t('New section title')}
            style={{ flex: '1 1 260px', minHeight: 42, padding: '0 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14.5, fontFamily: 'inherit' }} />
          <button type="submit" style={{ minHeight: 42, padding: '0 16px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>{t('Add')}</button>
          <button type="button" onClick={() => setAdding(false)} style={{ minHeight: 42, padding: '0 14px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{t('Cancel')}</button>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)}
          style={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 40, padding: '0 16px', borderRadius: 'var(--r-pill)', border: '1px dashed var(--border-hi)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
          <Plus size={14} /> {t('Add a section')}
        </button>
      ))}
    </div>
  );
}
