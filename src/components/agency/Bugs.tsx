/**
 * Signal — bugs and errors.
 *
 * Everything the product has broken on, with the whole stack, filed
 * automatically the moment it happened rather than whenever somebody got
 * round to mentioning it.
 *
 * WHY THIS EXISTS. A creator used to see the exception text on screen — a
 * database refusal, a column name, a stack frame — and Signal saw nothing.
 * Both halves were the wrong way round. Now the creator sees a sentence and
 * a way to reach a person, and everything else lands here.
 *
 * THE NOTE IS THE IMPORTANT PART. A stack says what failed; a person saying
 * "I pressed Continue and it went white" says what they were doing, which is
 * usually the faster route to the cause.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bug, RefreshCw, Check, X, ChevronDown, ChevronRight, MessageSquare, Clock,
  Sparkles, Loader2,
} from 'lucide-react';
import type { Profile } from '../../types';
import { getBugReports, setBugStatus, explainCrash, type BugReport } from '../../lib/db';
import { F, S, R, Picker } from '../shared/formKit';
import { useStoredState } from '../../lib/useStoredState';
import { BulkBar, bulkButton } from './adminKit';
import { queuesChanged } from '../../lib/admin';
import { toast } from '../shared/Toaster';
import AliveIcon from '../shared/AliveIcon';
import { t, tk } from '../../lib/i18n';

interface Props { user: Profile }

const KIND_LABEL: Record<BugReport['kind'], string> = {
  crash: tk('Crash'),
  error: tk('Error'),
  feedback: tk('Feedback'),
};

const KIND_TONE: Record<BugReport['kind'], string> = {
  crash: 'var(--danger)',
  error: 'var(--warning)',
  feedback: 'var(--success)',
};

function when(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return t('just now');
  if (m < 60) return t('{n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.floor(h / 24) });
}

/**
 * What this crash means, in English.
 *
 * A STACK TRACE IS NOT AN EXPLANATION. Twelve identical reports of "Failed
 * to fetch dynamically imported module" sat in this list saying nothing
 * about what to do, and the answer — the app was redeployed while a tab was
 * open, and it is not a code fault — is not something a stack can tell you.
 *
 * ON DEMAND, NOT AUTOMATIC. A paragraph generated for every report the
 * moment the page loads costs a request each and would mostly go unread.
 * This is a button on the one you are actually looking at.
 *
 * IT IS NEVER PRESENTED AS FACT. The model is told to say when a stack is
 * not enough to tell, and the panel says underneath that it is a reading of
 * the report rather than a diagnosis — because a confident wrong
 * explanation sends somebody to rewrite the wrong file.
 */
function Explain({ report }: { report: BugReport }) {
  const [text, setText] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  async function run() {
    setBusy(true);
    setFailed(false);
    const t = await explainCrash({
      message: report.message,
      stack: [report.stack, report.component_stack].filter(Boolean).join('\n\n') || null,
      url: report.url ?? null,
      note: report.note ?? null,
      kind: report.kind,
      role: report.user_role ?? null,
    });
    setBusy(false);
    if (t) setText(t); else setFailed(true);
  }

  if (text) {
    return (
      <div style={{
        background: 'var(--lt-accent-wash, rgba(255,255,255,0.04))', border: '1px solid var(--lt-accent-line, rgba(255,255,255,0.14))',
        borderRadius: 'var(--r-inner)', padding: S[4], marginBottom: S[3],
      }}>
        <p style={{
          display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700,
          letterSpacing: '0.07em', textTransform: 'uppercase',
          color: 'var(--accent-text)', margin: `0 0 ${S[2]}px`,
        }}>
          <Sparkles size={11} strokeWidth={2.6} aria-hidden /> {t('What this means')}
        </p>
        <div style={{ fontSize: 14, color: F.text, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
          {text}
        </div>
        <p style={{ fontSize: 11.5, color: F.faint, margin: `${S[3]}px 0 0`, lineHeight: 1.5 }}>
          {t('A reading of this report, not a diagnosis. Check it against the stack before acting on it.')}
        </p>
      </div>
    );
  }

  return (
    <div style={{ marginBottom: S[3] }}>
      <button
        onClick={run}
        disabled={busy}
        style={{
          height: 36, padding: `0 ${S[3]}px`, borderRadius: R.pill, cursor: busy ? 'default' : 'pointer',
          background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
          fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', gap: 6,
        }}
      >
        {busy ? <Loader2 size={13} className="animate-spin" aria-hidden />
              : <Sparkles size={13} strokeWidth={2.2} aria-hidden />}
        {busy ? t('Reading it\u2026') : t('What does this mean?')}
      </button>
      {failed && (
        <span style={{ fontSize: 12.5, color: F.faint, marginLeft: S[3] }}>
          {t('The assistant is unavailable right now — the report itself is unaffected.')}
        </span>
      )}
    </div>
  );
}

export default function Bugs({ user }: Props) {
  const [rows, setRows] = useState<BugReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useStoredState('bugs.filter', 'open');
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  async function load() {
    setLoading(true);
    setRows(await getBugReports());
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  const shown = useMemo(() => rows.filter(r => {
    if (filter === 'open') return r.status === 'new' || r.status === 'seen';
    if (filter === 'all') return true;
    return r.status === filter;
  }), [rows, filter]);

  const counts = useMemo(() => ({
    open: rows.filter(r => r.status === 'new' || r.status === 'seen').length,
    crashes: rows.filter(r => r.kind === 'crash' && (r.status === 'new' || r.status === 'seen')).length,
    withNote: rows.filter(r => r.note).length,
  }), [rows]);

  async function mark(id: string, status: BugReport['status']) {
    setBusy(id);
    const res = await setBugStatus(id, status);
    setBusy(null);
    if (res.ok) setRows(prev => prev.map(r => (r.id === id ? { ...r, status } : r)));
    queuesChanged();
  }

  /** The same status on every selected report, one request each, reporting what failed. */
  async function markMany(status: BugReport['status']) {
    const ids = [...picked];
    setBusy('bulk');
    const results = await Promise.all(ids.map(id => setBugStatus(id, status).then(r => ({ id, ok: r.ok }))));
    const done = new Set(results.filter(r => r.ok).map(r => r.id));
    setRows(prev => prev.map(r => (done.has(r.id) ? { ...r, status } : r)));
    setPicked(new Set(ids.filter(id => !done.has(id))));
    setBusy(null);
    queuesChanged();
    const failed = ids.length - done.size;
    toast(failed ? t('{done} updated, {failed} did not save — try those again', { done: done.size, failed }) : t('{n} updated', { n: done.size }), failed ? 'error' : 'ok');
  }
  const toggle = (id: string) => setPicked(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1000, paddingBottom: 96 }}>
      <motion.div
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
        style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: S[4], marginBottom: S[5] }}
      >
        <div>
          <h1 className="syne" style={{ fontSize: 22, fontWeight: 800, color: F.text, margin: 0, letterSpacing: '-0.02em' }}>
            {t('Bugs and errors')}
          </h1>
          <p style={{ fontSize: 13.5, color: F.faint, margin: `${S[1]}px 0 0`, lineHeight: 1.6 }}>
            {t('Filed automatically when something breaks. Creators never see any of this — they get a sentence and a way to reach you.')}
          </p>
        </div>
        <button
          onClick={() => void load()} disabled={loading} aria-label={t('Reload')}
          style={{
            background: F.raised, border: `1px solid ${F.line}`, borderRadius: 'var(--r-inner)',
            padding: '9px 11px', cursor: loading ? 'wait' : 'pointer', flexShrink: 0,
          }}
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} style={{ color: F.faint }} aria-hidden />
        </button>
      </motion.div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: S[3], marginBottom: S[5] }}>
        {[
          { label: t('Open'), value: counts.open },
          { label: t('Crashes'), value: counts.crashes },
          { label: t('With a note'), value: counts.withNote },
        ].map(s => (
          <div key={s.label} style={{ background: F.surface, border: `1px solid ${F.line}`, borderRadius: R.panel, padding: S[4] }}>
            <div className="syne" style={{ fontSize: 24, fontWeight: 800, color: F.text, fontVariantNumeric: 'tabular-nums' }}>
              {s.value}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: F.faint, marginTop: 2 }}>
              {s.label}
            </div>
          </div>
        ))}
      </div>

      <div style={{ maxWidth: 260, marginBottom: S[5] }}>
        <Picker
          value={filter}
          onChange={setFilter}
          searchable={false}
          options={[
            { value: 'open', label: t('Still open') },
            { value: 'resolved', label: t('Resolved') },
            { value: 'wont_fix', label: t('Not worth fixing') },
            { value: 'all', label: t('Everything') },
          ]}
        />
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: S[3] }}>
          {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 76, borderRadius: R.panel }} />)}
        </div>
      ) : shown.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: S[3], padding: `${S[8]}px ${S[4]}px`, textAlign: 'center' }}>
          <span style={{ display: 'inline-flex' }}><AliveIcon icon={<Bug size={34} strokeWidth={1.2} style={{ color: F.faint }} aria-hidden />} /></span>
          <p style={{ fontSize: 15, color: F.dim, margin: 0 }}>
            {rows.length === 0 ? t('Nothing has broken. Long may it last.') : filter === 'open' ? t('Every report has been dealt with.') : t('Nothing in that state.')}
          </p>
          {rows.length > 0 && filter !== 'all' && (
            <button onClick={() => setFilter('all')} style={{ ...bulkButton, color: F.accentText }}>{t('Show all {n} reports', { n: rows.length })}</button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: S[3] }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: F.faint, cursor: 'pointer', alignSelf: 'flex-start' }}>
            <input type="checkbox"
              checked={shown.length > 0 && shown.every(r => picked.has(r.id))}
              onChange={e => setPicked(e.target.checked ? new Set(shown.map(r => r.id)) : new Set())} />
            {t('Select all {n}', { n: shown.length })}
          </label>
          {shown.map(r => {
            const open = openId === r.id;
            return (
              <div key={r.id} style={{ position: 'relative', background: F.surface, border: `1px solid ${picked.has(r.id) ? F.accent : F.line}`, borderRadius: R.panel, overflow: 'hidden' }}>
                <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)}
                  aria-label={t('Select: {message}', { message: r.message.slice(0, 60) })}
                  style={{ position: 'absolute', top: S[4], right: S[4], width: 16, height: 16, cursor: 'pointer', zIndex: 1 }} />
                <button
                  onClick={() => {
                    setOpenId(open ? null : r.id);
                    if (!open && r.status === 'new') void mark(r.id, 'seen');
                  }}
                  aria-expanded={open}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'flex-start', gap: S[3],
                    padding: S[4], paddingRight: S[4] + 28, background: 'none', border: 'none', cursor: 'pointer',
                    textAlign: 'left', fontFamily: 'inherit',
                  }}
                >
                  {open
                    ? <ChevronDown size={16} style={{ color: F.faint, marginTop: 3, flexShrink: 0 }} aria-hidden />
                    : <ChevronRight size={16} style={{ color: F.faint, marginTop: 3, flexShrink: 0 }} aria-hidden />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: S[2], flexWrap: 'wrap', marginBottom: 3 }}>
                      <span style={{
                        fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
                        color: KIND_TONE[r.kind], border: `1px solid color-mix(in srgb, ${KIND_TONE[r.kind]} 20%, transparent)`,
                        background: `color-mix(in srgb, ${KIND_TONE[r.kind]} 8%, transparent)`, padding: '2px 7px', borderRadius: R.pill,
                      }}>
                        {t(KIND_LABEL[r.kind])}
                      </span>
                      {r.status === 'new' && (
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: F.accentText, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          {t('New')}
                        </span>
                      )}
                      {r.note && <MessageSquare size={13} style={{ color: F.ok }} aria-label={t('Has a note from the person')} />}
                      <span style={{ fontSize: 12, color: F.faint, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={11} aria-hidden /> {when(r.created_at)}
                      </span>
                    </div>
                    <div style={{
                      fontSize: 14.5, color: F.text, fontWeight: 600,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: open ? 'normal' : 'nowrap',
                    }}>
                      {r.message}
                    </div>
                    <div style={{ fontSize: 12.5, color: F.faint, marginTop: 2 }}>
                      {r.user_email ?? t('Signed out')}{r.user_role ? ` · ${r.user_role}` : ''}
                      {r.url ? ` · ${r.url.replace(/^https?:\/\/[^/]+/, '')}` : ''}
                    </div>
                  </div>
                </button>

                {open && (
                  <div style={{ padding: `0 ${S[4]}px ${S[4]}px ${S[4] + 28}px` }}>
                    <Explain report={r} />
                    {r.note && (
                      <div style={{
                        background: F.raised, border: `1px solid ${F.line}`, borderRadius: 'var(--r-inner)',
                        padding: S[3], marginBottom: S[3],
                      }}>
                        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: F.faint, margin: '0 0 6px' }}>
                          {t('What they said')}
                        </p>
                        <p style={{ fontSize: 14.5, color: F.text, margin: 0, lineHeight: 1.6 }}>{r.note}</p>
                      </div>
                    )}

                    {(r.stack || r.component_stack) && (
                      <pre style={{
                        background: F.raised, border: `1px solid ${F.line}`, borderRadius: 'var(--r-inner)',
                        padding: S[3], margin: `0 0 ${S[3]}px`, overflowX: 'auto',
                        fontSize: 11.5, lineHeight: 1.6, color: F.dim, whiteSpace: 'pre-wrap',
                        maxHeight: 320, overflowY: 'auto',
                      }}>
                        {[r.stack, r.component_stack].filter(Boolean).join('\n\n')}
                      </pre>
                    )}

                    <p style={{ fontSize: 12, color: F.faint, margin: `0 0 ${S[3]}px`, lineHeight: 1.6 }}>
                      {r.user_agent}
                    </p>

                    <div style={{ display: 'flex', gap: S[2], flexWrap: 'wrap' }}>
                      {r.status !== 'resolved' && (
                        <button
                          onClick={() => void mark(r.id, 'resolved')}
                          disabled={busy === r.id}
                          style={{
                            height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill, border: 'none',
                            background: F.primary, color: F.onPrimary, fontSize: 13.5, fontWeight: 700,
                            cursor: 'pointer', fontFamily: 'inherit',
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                          }}
                        >
                          <Check size={14} strokeWidth={2.6} aria-hidden /> {t('Fixed')}
                        </button>
                      )}
                      {r.status !== 'wont_fix' && (
                        <button
                          onClick={() => void mark(r.id, 'wont_fix')}
                          disabled={busy === r.id}
                          style={{
                            height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill,
                            background: 'transparent', color: F.dim, border: `1px solid ${F.line}`,
                            fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                          }}
                        >
                          <X size={14} strokeWidth={2.4} aria-hidden /> {t('Not worth fixing')}
                        </button>
                      )}
                      {r.user_email && (
                        <a
                          href={`mailto:${r.user_email}?subject=${encodeURIComponent('About the problem you hit on Signal')}`}
                          style={{
                            height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill,
                            background: 'transparent', color: F.dim, border: `1px solid ${F.line}`,
                            fontSize: 13.5, fontWeight: 600, textDecoration: 'none',
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                          }}
                        >
                          {t('Reply to them')}
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p style={{ fontSize: 12, color: F.faint, marginTop: S[6], lineHeight: 1.6 }}>
        {t('Signed in as {name}. Every report also arrives in your notifications.', { name: user.full_name })}
      </p>
      <BulkBar count={picked.size} onClear={() => setPicked(new Set())}>
        <button style={bulkButton} disabled={busy === 'bulk'} onClick={() => void markMany('resolved')}>{t('Mark resolved')}</button>
        <button style={bulkButton} disabled={busy === 'bulk'} onClick={() => void markMany('wont_fix')}>{t('Not worth fixing')}</button>
        <button style={bulkButton} disabled={busy === 'bulk'} onClick={() => void markMany('seen')}>{t('Mark seen')}</button>
      </BulkBar>
    </div>
  );
}
