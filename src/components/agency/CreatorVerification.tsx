/**
 * Signal Management — a creator's analytics, and the evidence behind them.
 *
 * Lives inside the roster's creator panel: one place, no extra page. The
 * work is (1) look at what was sent, (2) confirm or correct the figures it
 * shows, (3) verify — or say what is wrong. Everything else (who checked,
 * when, with what) is recorded by the database, not typed by staff.
 *
 * Evidence files are PRIVATE. They are shown here through signed URLs that
 * expire after five minutes; nothing on this screen creates a public link.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { FileText, Loader2, ShieldCheck, ExternalLink } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { F, S, R } from '../shared/formKit';
import { CheckFigure, VerificationChecklist, type Handles } from './VerificationChecklist';
import { MetricState } from '../shared/MetricState';
import { toast, withUndo } from '../shared/Toaster';
import { relTime, waitingLabel } from '../../lib/relTime';
import {
  PLATFORMS, platformDef, metricDef, formatValue, formatDay, toInput, fromInput, isStale,
  getCreatorMetrics, evidenceUrl, reviewMetric, reviewEvidence,
  type CreatorMetric, type CreatorEvidence,
} from '../../lib/metrics';
import { t } from '../../lib/i18n';

const btn = (primary = false): React.CSSProperties => ({
  minHeight: 36, padding: '0 14px', borderRadius: R.pill, cursor: 'pointer', fontFamily: 'inherit',
  fontSize: 13, fontWeight: 700, border: primary ? 'none' : `1px solid ${F.line}`,
  background: primary ? F.primary : 'transparent', color: primary ? F.onPrimary : F.text,
  display: 'inline-flex', alignItems: 'center', gap: 6,
});
const box: React.CSSProperties = {
  background: F.raised, border: `1px solid ${F.line}`, borderRadius: 'var(--r-inner)', padding: '8px 10px',
  color: F.text, fontSize: 13.5, fontFamily: 'inherit', outline: 'none', width: '100%', boxSizing: 'border-box',
};

export default function CreatorVerification({ creatorId, handles = {} }: { creatorId: string; handles?: Handles }) {
  const [metrics, setMetrics] = useState<CreatorMetric[]>([]);
  const [evidence, setEvidence] = useState<CreatorEvidence[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    try {
      const r = await getCreatorMetrics(creatorId);
      setMetrics(r.metrics); setEvidence(r.evidence); setState('ready');
      const ids = [...new Set([...r.metrics.map(m => m.verified_by), ...r.evidence.map(e => e.reviewed_by)].filter(Boolean))] as string[];
      if (ids.length) {
        const { data } = await supabase.from('profiles').select('id, full_name').in('id', ids);
        setNames(Object.fromEntries((data ?? []).map(p => [p.id, p.full_name])));
      }
    } catch { setState('error'); }
  }, [creatorId]);
  useEffect(() => { void load(); }, [load]);

  const open = evidence.filter(e => e.status === 'submitted');
  const past = evidence.filter(e => e.status !== 'submitted');
  const counts = useMemo(() => ({
    verified: metrics.filter(m => m.status === 'verified').length,
    stale: metrics.filter(m => isStale(m)).length,
    needs: metrics.filter(m => m.status === 'needs_update').length,
    unverified: metrics.filter(m => m.status === 'unverified' || m.status === 'pending').length,
    last: metrics.map(m => m.verified_at).filter(Boolean).sort().at(-1) ?? null,
  }), [metrics]);

  return (
    <section aria-labelledby="verify-title" style={{ marginTop: S[5], paddingTop: S[5], borderTop: `1px solid ${F.line}` }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: S[3], flexWrap: 'wrap', marginBottom: S[3] }}>
        <h3 id="verify-title" style={{ fontSize: 15, fontWeight: 800, color: F.text, margin: 0 }}>{t('Analytics & verification')}</h3>
        {state === 'ready' && (
          <span style={{ fontSize: 12.5, color: F.faint }}>
            {t('{verified} verified · {unchecked} unchecked · {needs} need updating', { verified: counts.verified, unchecked: counts.unverified, needs: counts.needs })}
            {counts.last && <> · {t('last checked {date}', { date: formatDay(counts.last) })}</>}
            {counts.stale > 0 && <span style={{ color: 'var(--warning)' }}> · {t('{n} due a refresh', { n: counts.stale })}</span>}
          </span>
        )}
      </div>

      {state === 'loading' && <p style={{ fontSize: 13, color: F.faint }}>{t('Loading…')}</p>}
      {state === 'error' && (
        <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>
          {t('Could not load analytics.')} <button onClick={() => { setState('loading'); void load(); }} style={{ ...btn(), minHeight: 28 }}>{t('Try again')}</button>
        </p>
      )}

      {state === 'ready' && (
        <div style={{ display: 'grid', gap: S[4] }}>
          <VerificationChecklist creatorId={creatorId} names={names} />
          <CheckFigure creatorId={creatorId} handles={handles} evidence={evidence} onDone={load} />
          {open.length > 0 && (
            <div style={{ display: 'grid', gap: S[3] }}>
              <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--warning)', margin: 0 }}>
                {t('Waiting for review · {n}', { n: open.length })}
              </p>
              {open.map(e => (
                <EvidenceReview key={e.id} ev={e} metrics={metrics.filter(m => m.platform === e.platform && e.metric_keys.includes(m.metric))} onDone={load} />
              ))}
            </div>
          )}

          {metrics.length === 0 ? (
            <p style={{ fontSize: 13.5, color: F.faint, margin: 0 }}>{t('No figures yet. Record what you checked above, or the creator can add them under Profile → Your analytics.')}</p>
          ) : (
            PLATFORMS.filter(p => metrics.some(m => m.platform === p.id)).map(p => (
              <div key={p.id}>
                <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: F.faint, margin: '0 0 6px' }}>{t(p.label)}</p>
                {p.metrics.map(d => {
                  const m = metrics.find(x => x.platform === p.id && x.metric === d.key);
                  if (!m) return null;
                  return <FigureRow key={m.id} m={m} name={m.verified_by ? names[m.verified_by] : undefined} onDone={load} />;
                })}
              </div>
            ))
          )}

          {past.length > 0 && (
            <details>
              <summary style={{ fontSize: 13, color: F.dim, cursor: 'pointer' }}>{t('Earlier evidence ({n})', { n: past.length })}</summary>
              <ul style={{ listStyle: 'none', margin: `${S[2]}px 0 0`, padding: 0, display: 'grid', gap: 6 }}>
                {past.map(e => (
                  <li key={e.id} style={{ fontSize: 12.5, color: F.dim, display: 'flex', gap: S[2], flexWrap: 'wrap', alignItems: 'center' }}>
                    <span title={formatDay(e.created_at)}>{platformDef(e.platform).label} · {relTime(e.created_at)}</span>
                    <span style={{ color: e.status === 'accepted' ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
                      {e.status === 'accepted' ? t('Accepted') : e.status === 'rejected' ? t('Rejected') : t('More requested')}
                    </span>
                    {e.reviewed_by && names[e.reviewed_by] && <span style={{ color: F.faint }}>{t('by {name}', { name: names[e.reviewed_by] })}</span>}
                    {e.review_note && <span style={{ color: F.faint }}>“{e.review_note}”</span>}
                    <OpenFile path={e.file_path} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function OpenFile({ path, label }: { path: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button disabled={busy} onClick={async () => {
      setBusy(true);
      const url = await evidenceUrl(path);
      setBusy(false);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    }} style={{ background: 'none', border: 'none', padding: 0, color: F.accentText, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
      {label ?? t('Open file')} <ExternalLink size={12} aria-hidden />
    </button>
  );
}

function EvidenceReview({ ev, metrics, onDone }: { key?: React.Key; ev: CreatorEvidence; metrics: CreatorMetric[]; onDone: () => Promise<void> }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<null | 'reject' | 'request_info'>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isImage = ev.mime_type?.startsWith('image/') && ev.mime_type !== 'image/heic';

  useEffect(() => { if (isImage) void evidenceUrl(ev.file_path).then(setPreview); }, [ev.file_path, isImage]);

  async function verifyAll() {
    setBusy(true); setError('');
    for (const m of metrics) {
      const def = metricDef(m.platform, m.metric);
      const raw = values[m.id];
      const v = def && raw !== undefined ? fromInput(def, raw) : { value_num: null, value_text: null };
      const r = await reviewMetric(m.id, 'verify', { ...v, evidenceId: ev.id });
      if (!r.ok) { setBusy(false); setError(r.error ?? t('Could not verify.')); return; }
    }
    const r = await reviewEvidence(ev.id, 'accept');
    setBusy(false);
    if (!r.ok) { setError(r.error ?? t('Could not accept.')); return; }
    toast(metrics.length === 1 ? t('Figure verified') : t('{n} figures verified', { n: metrics.length }));
    await onDone();
  }

  const [scheduled, setScheduled] = useState(false);
  function decline() {
    if (!mode) return;
    if (!note.trim()) { setError(t('Tell the creator why, so they can fix it.')); return; }
    setError('');
    const action = mode, text = note.trim();
    setScheduled(true);
    withUndo(action === 'reject' ? t('Rejecting — the creator will be told why') : t('Sending your request to the creator'), async () => {
      const r = await reviewEvidence(ev.id, action, text);
      if (!r.ok) { setScheduled(false); setError(r.error ?? t('Could not save.')); toast(t('That didn’t save — try again'), 'error'); return; }
      await onDone();
    }, () => setScheduled(false));
  }

  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: scheduled ? 0.45 : 1, y: 0 }}
      aria-busy={scheduled}
      style={{ border: `1px solid rgba(245,165,36,0.3)`, borderRadius: 'var(--r-card)', padding: S[4], display: 'grid', gap: S[3], background: F.raised,
               pointerEvents: scheduled ? 'none' : undefined }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 150px) minmax(0, 1fr)', gap: S[4] }}>
        <div style={{ borderRadius: 'var(--r-inner)', overflow: 'hidden', border: `1px solid ${F.line}`, background: F.surface, aspectRatio: '9 / 16', display: 'grid', placeItems: 'center' }}>
          {isImage && preview
            ? <a href={preview} target="_blank" rel="noopener noreferrer" aria-label={t('Open the screenshot full size')}>
                <img src={preview} alt={t('{platform} analytics screenshot', { platform: platformDef(ev.platform).label })} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </a>
            : <div style={{ textAlign: 'center', padding: S[2] }}><FileText size={22} aria-hidden style={{ color: F.faint }} /><div style={{ marginTop: 6 }}><OpenFile path={ev.file_path} /></div></div>}
        </div>
        <div style={{ display: 'grid', gap: S[2], alignContent: 'start', minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13.5, color: F.text, fontWeight: 700 }}>
            {platformDef(ev.platform).label} <span style={{ color: F.faint, fontWeight: 500 }} title={formatDay(ev.created_at)}>· {t('sent {when}', { when: relTime(ev.created_at) })}</span>
          </p>
          {(() => { const w = waitingLabel(ev.created_at); return w.late
            ? <span style={{ justifySelf: 'start', fontSize: 11.5, fontWeight: 700, color: 'var(--warning)', background: 'rgba(245,165,36,0.12)', border: '1px solid rgba(245,165,36,0.25)', padding: '2px 8px', borderRadius: 'var(--r-pill)' }}>{w.text}</span>
            : null; })()}
          {ev.note && <p style={{ margin: 0, fontSize: 12.5, color: F.dim }}>“{ev.note}”</p>}
          <p style={{ margin: '4px 0 0', fontSize: 12, color: F.faint }}>{t('Confirm each figure matches the screenshot — correct it if not.')}</p>
          {metrics.map(m => {
            const def = metricDef(m.platform, m.metric);
            if (!def) return null;
            return (
              <label key={m.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.1fr)', gap: S[2], alignItems: 'center', fontSize: 13, color: F.dim }}>
                {t(def.label)}
                {def.kind === 'gender' || def.kind === 'countries'
                  ? <span style={{ color: F.text }}>{formatValue(def, m) || '—'}</span>
                  : <input style={box} value={values[m.id] ?? toInput(def, m)} onChange={e => setValues(v => ({ ...v, [m.id]: e.target.value }))} />}
              </label>
            );
          })}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {mode && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
            <textarea style={{ ...box, minHeight: 70 }} autoFocus value={note} onChange={e => setNote(e.target.value)}
              placeholder={mode === 'reject' ? t('Why this can’t be used — the creator sees this.') : t('What else is needed — the creator sees this.')} />
          </motion.div>
        )}
      </AnimatePresence>
      {error && <p role="alert" style={{ margin: 0, fontSize: 12.5, color: 'var(--danger)' }}>{error}</p>}

      <div style={{ display: 'flex', gap: S[2], flexWrap: 'wrap' }}>
        {mode ? (
          <>
            <button style={btn(true)} disabled={busy} onClick={decline}>
              {busy && <Loader2 size={13} className="animate-spin" aria-hidden />}
              {mode === 'reject' ? t('Reject evidence') : t('Send request')}
            </button>
            <button style={btn()} onClick={() => { setMode(null); setNote(''); setError(''); }}>{t('Cancel')}</button>
          </>
        ) : (
          <>
            <button style={btn(true)} disabled={busy || !metrics.length} onClick={verifyAll}>
              {busy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <ShieldCheck size={14} aria-hidden />}
              {metrics.length === 1 ? t('Verify figure') : t('Verify {n} figures', { n: metrics.length })}
            </button>
            <button style={btn()} onClick={() => setMode('request_info')}>{t('Request more')}</button>
            <button style={btn()} onClick={() => setMode('reject')}>{t('Reject')}</button>
          </>
        )}
      </div>
    </motion.div>
  );
}

function FigureRow({ m, name, onDone }: { key?: React.Key; m: CreatorMetric; name?: string; onDone: () => Promise<void> }) {
  const def = metricDef(m.platform, m.metric);
  const [flagging, setFlagging] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!def) return null;
  function flag() {
    if (!note.trim()) return;
    const text = note.trim();
    setBusy(true); setFlagging(false); setNote('');
    withUndo(t('Asking the creator to update this figure'), async () => {
      const r = await reviewMetric(m.id, 'needs_update', { note: text });
      setBusy(false);
      if (!r.ok) { toast(t('That didn’t save — try again'), 'error'); return; }
      await onDone();
    }, () => setBusy(false));
  }
  return (
    <div style={{ padding: '8px 0', borderBottom: `1px solid ${F.line}`, display: 'grid', gap: 6 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: S[3], alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: F.dim, minWidth: 0 }}>
          {t(def.label)} <b style={{ color: F.text, fontWeight: 700, marginLeft: 6 }}>{formatValue(def, m) || '—'}</b>
        </span>
        <span title={m.status === 'verified' && name ? t('Verified by {name}', { name }) : undefined}><MetricState m={m} compact /></span>
      </div>
      {m.status === 'verified' && (name || m.verified_evidence_id) && (
        <span style={{ fontSize: 11.5, color: F.faint }}>
          {name ? t('by {name}', { name }) : ''}{m.verified_evidence_id ? ` · ${t('from submitted evidence')}` : ` · ${t('checked without evidence')}`}
        </span>
      )}
      {m.status === 'needs_update' && m.review_note && <span style={{ fontSize: 12, color: 'var(--danger)' }}>{m.review_note}</span>}
      {flagging ? (
        <div style={{ display: 'flex', gap: S[2] }}>
          <input style={box} autoFocus value={note} onChange={e => setNote(e.target.value)} placeholder={t('What needs updating?')} />
          <button style={btn(true)} disabled={busy || !note.trim()} onClick={flag}>{t('Send')}</button>
          <button style={btn()} onClick={() => setFlagging(false)}>{t('Cancel')}</button>
        </div>
      ) : m.status !== 'needs_update' && (
        <button onClick={() => setFlagging(true)} style={{ justifySelf: 'start', background: 'none', border: 'none', padding: 0, color: F.faint, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12 }}>
          {t('Ask for an update')}
        </button>
      )}
    </div>
  );
}
