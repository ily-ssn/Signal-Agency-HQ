/**
 * Verifying a creator without waiting for them (061).
 *
 * Not every creator will send us their analytics, and they shouldn't have to
 * before we can vouch for anything. Two tools for staff:
 *
 *   CheckFigure        — record a figure you checked yourself, and HOW:
 *                        on their public page (followers; views on TikTok /
 *                        YouTube — nothing else is visible there), from their
 *                        analytics (pick the evidence it came from), or on a
 *                        live call. The database refuses a method that can't
 *                        prove that figure. Brands see the method.
 *   VerificationChecklist — the new-creator checklist: identity, followers,
 *                        activity, engagement, bots, growth spikes, views,
 *                        audience location, brand safety, ad disclosure, past
 *                        work. Each item: pass / concern / fail / n/a, a note
 *                        when something's off, and who checked it when.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { Check, ExternalLink, Loader2 } from 'lucide-react';
import {
  CHECKLIST, PLATFORMS, METHOD_LABEL, engagementRate, getCreatorChecks, publiclyVisible, setCreatorCheck, staffRecordMetric,
  type CheckItem, type CheckResult, type CreatorCheck, type CreatorEvidence, type MetricKey, type Platform, type VerifyMethod,
} from '../../lib/metrics';
import { fmtDateTime } from '../../lib/clock';
import { t } from '../../lib/i18n';
import { F, S, R } from '../shared/formKit';
import { toast } from '../shared/Toaster';

export interface Handles { instagram?: string | null; tiktok?: string | null; youtube?: string | null }

const PROFILE_URL: Record<Exclude<Platform, 'all'>, (h: string) => string> = {
  instagram: h => `https://instagram.com/${h}`,
  tiktok: h => `https://www.tiktok.com/@${h}`,
  youtube: h => `https://www.youtube.com/@${h}`,
};
const clean = (h?: string | null) => (h ?? '').trim().replace(/^@+/, '').replace(/^https?:\/\/[^/]+\/@?/, '').split(/[/?#]/)[0];

const btn = (on = false, tone: 'ok' | 'warn' | 'bad' | 'plain' = 'plain'): React.CSSProperties => {
  const colour = tone === 'ok' ? 'var(--success, #1f9d55)' : tone === 'warn' ? 'var(--warning)' : tone === 'bad' ? 'var(--danger)' : F.text;
  return {
    minHeight: 30, padding: '0 10px', borderRadius: R.pill, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700,
    border: `1px solid ${on ? colour : F.line}`, background: on ? `color-mix(in srgb, ${colour} 14%, transparent)` : 'transparent', color: on ? colour : F.dim,
  };
};
const box: React.CSSProperties = {
  background: F.raised, border: `1px solid ${F.line}`, borderRadius: 'var(--r-inner)', padding: '7px 10px', color: F.text,
  fontSize: 13.5, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
};

/** Record a figure staff checked themselves. */
export function CheckFigure({ creatorId, handles, evidence, onDone }: { creatorId: string; handles: Handles; evidence: CreatorEvidence[]; onDone: () => void }) {
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [metric, setMetric] = useState<MetricKey>('followers');
  const [value, setValue] = useState('');
  const [method, setMethod] = useState<Exclude<VerifyMethod, 'connected_account'>>('public_profile');
  const [evidenceId, setEvidenceId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Gender and country splits have their own structured editor; this form
  // takes counts, percentages and plain text.
  const simple = (k: string) => k === 'count' || k === 'percent' || k === 'text';
  const def = { ...PLATFORMS.find(p => p.id === platform)!, metrics: PLATFORMS.find(p => p.id === platform)!.metrics.filter(m => simple(m.kind)) };
  const metricDef = def.metrics.find(m => m.key === metric) ?? def.metrics[0];
  const numeric = metricDef?.kind !== 'text';
  const canPublic = publiclyVisible(platform, metric);
  useEffect(() => { if (!canPublic && method === 'public_profile') setMethod('live_check'); }, [canPublic, method]);
  const handle = platform !== 'all' ? clean(handles[platform]) : '';
  const theirs = evidence.filter(e => e.platform === platform || e.platform === 'all');

  async function save() {
    const num = numeric ? Number(value.replace(/[,\s%]/g, '')) : null;
    if (numeric && !Number.isFinite(num)) { toast(t('Enter the figure as a number.'), 'error'); return; }
    setBusy(true);
    const r = await staffRecordMetric({
      creatorId, platform, metric, method, note,
      value_num: numeric ? num : null, value_text: numeric ? null : value,
      evidenceId: method === 'insights_evidence' ? evidenceId || null : null,
    });
    setBusy(false);
    if (!r.ok) { toast(r.error ?? t('That didn’t save.'), 'error'); return; }
    toast(t('Recorded and verified'), 'ok');
    setValue(''); setNote(''); onDone();
  }

  return (
    <div style={{ display: 'grid', gap: S[2], padding: S[3], borderRadius: 'var(--r-inner)', border: `1px solid ${F.line}`, background: F.raised }}>
      <p style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: F.text }}>{t('Record a figure you checked')}</p>
      <p style={{ margin: 0, fontSize: 12.5, color: F.dim, lineHeight: 1.5 }}>{t('No submission needed. Brands see how it was checked.')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: S[2], alignItems: 'center' }}>
        <select aria-label={t('Platform')} value={platform} style={box}
          onChange={e => { const p = e.target.value as Platform; setPlatform(p); setMetric(PLATFORMS.find(x => x.id === p)!.metrics.filter(m => simple(m.kind))[0].key); }}>
          {PLATFORMS.map(p => <option key={p.id} value={p.id}>{t(p.label)}</option>)}
        </select>
        <select aria-label={t('Figure')} value={metric} style={box} onChange={e => setMetric(e.target.value as MetricKey)}>
          {def.metrics.map(m => <option key={m.key} value={m.key}>{t(m.label)}</option>)}
        </select>
        <input aria-label={t('Value')} value={value} onChange={e => setValue(e.target.value)} style={{ ...box, width: 140 }}
          inputMode={numeric ? 'decimal' : 'text'} placeholder={numeric ? '12,400' : t('As shown')} />
        {handle && platform !== 'all' && (
          <a href={PROFILE_URL[platform](handle)} target="_blank" rel="noopener noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 700, color: 'var(--accent-text)' }}>
            {t('Open @{handle}', { handle })} <ExternalLink size={12} aria-hidden />
          </a>
        )}
      </div>
      <div role="radiogroup" aria-label={t('How you checked it')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {(['public_profile', 'insights_evidence', 'live_check'] as const).map(m => {
          const disabled = m === 'public_profile' && !canPublic;
          return (
            <button key={m} type="button" role="radio" aria-checked={method === m} disabled={disabled}
              title={disabled ? t('A public profile doesn’t show this figure.') : undefined}
              onClick={() => setMethod(m)} style={{ ...btn(method === m, 'ok'), opacity: disabled ? 0.4 : 1 }}>
              {t(METHOD_LABEL[m])}
            </button>
          );
        })}
      </div>
      {method === 'insights_evidence' && (
        <select aria-label={t('Evidence')} value={evidenceId} onChange={e => setEvidenceId(e.target.value)} style={box}>
          <option value="">{theirs.length ? t('Which screenshot or recording?') : t('They haven’t sent any evidence for this platform')}</option>
          {theirs.map(e => <option key={e.id} value={e.id}>{fmtDateTime(e.created_at)} · {e.metric_keys.length} {t('figures')}</option>)}
        </select>
      )}
      <input aria-label={t('Note')} value={note} onChange={e => setNote(e.target.value)} style={box} maxLength={300}
        placeholder={t('Optional note, e.g. “matches profile, checked on phone”')} />
      <div>
        <button type="button" onClick={() => void save()} disabled={busy || !value.trim() || (method === 'insights_evidence' && !evidenceId)}
          style={{ ...btn(true, 'ok'), minHeight: 36, padding: '0 16px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} {t('Record as verified')}
        </button>
      </div>
    </div>
  );
}

/** A tiny calculator for the engagement check. */
function EngagementCalc() {
  const [total, setTotal] = useState(''); const [posts, setPosts] = useState('9'); const [followers, setFollowers] = useState('');
  const n = (v: string) => Number(v.replace(/[,\s]/g, ''));
  const er = engagementRate(n(total), n(posts), n(followers));
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 12.5, color: F.dim }}>
      <input aria-label={t('Likes + comments, added up')} placeholder={t('Likes + comments')} value={total} onChange={e => setTotal(e.target.value)} style={{ ...box, width: 130 }} inputMode="numeric" />
      ÷ <input aria-label={t('Posts')} value={posts} onChange={e => setPosts(e.target.value)} style={{ ...box, width: 50 }} inputMode="numeric" /> {t('posts')}
      ÷ <input aria-label={t('Followers')} placeholder={t('Followers')} value={followers} onChange={e => setFollowers(e.target.value)} style={{ ...box, width: 110 }} inputMode="numeric" />
      = <strong style={{ color: er == null ? F.faint : er < 0.5 || er > 15 ? 'var(--warning)' : F.text }}>{er == null ? '—' : `${er}%`}</strong>
    </div>
  );
}

export function VerificationChecklist({ creatorId, names: known }: { creatorId: string; names: Record<string, string> }) {
  const [checks, setChecks] = useState<CreatorCheck[] | null>(null);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const names = { ...extra, ...known };
  // Who ticked each item: load any names the panel doesn't already have.
  useEffect(() => {
    const ids = [...new Set((checks ?? []).map(c => c.checked_by).filter((x): x is string => !!x && !known[x] && !extra[x]))];
    if (!ids.length) return;
    void supabase.from('profiles').select('id, full_name').in('id', ids)
      .then(({ data }) => setExtra(e => ({ ...e, ...Object.fromEntries((data ?? []).map(p => [p.id, p.full_name])) })));
  }, [checks]); // eslint-disable-line react-hooks/exhaustive-deps
  const [drafts, setDrafts] = useState<Partial<Record<CheckItem, string>>>({});
  const load = useCallback(() => { void getCreatorChecks(creatorId).then(setChecks); }, [creatorId]);
  useEffect(load, [load]);
  const byItem = useMemo(() => Object.fromEntries((checks ?? []).map(c => [c.item, c])) as Partial<Record<CheckItem, CreatorCheck>>, [checks]);
  const done = checks?.length ?? 0;
  const flagged = (checks ?? []).filter(c => c.result === 'concern' || c.result === 'fail').length;

  async function mark(item: CheckItem, result: CheckResult) {
    const current = byItem[item];
    const next = current?.result === result ? null : result; // tap again to clear
    const note = drafts[item] ?? current?.note ?? '';
    if ((next === 'concern' || next === 'fail') && !note.trim()) {
      setDrafts(d => ({ ...d, [item]: d[item] ?? '' }));
      toast(t('Add a note saying what you found, then choose again.'), 'error');
      return;
    }
    const r = await setCreatorCheck(creatorId, item, next, note);
    if (!r.ok) { toast(r.error ?? t('That didn’t save.'), 'error'); return; }
    load();
  }

  if (!checks) return <p style={{ fontSize: 13, color: F.faint }}>{t('Loading…')}</p>;
  return (
    <div style={{ display: 'grid', gap: S[2] }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: S[2], flexWrap: 'wrap' }}>
        <p style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: F.text }}>{t('Verification checklist')}</p>
        <span style={{ fontSize: 12.5, color: flagged ? 'var(--warning)' : F.faint }}>
          {t('{done} of {total} checked', { done, total: CHECKLIST.length })}{flagged ? ` · ${t('{n} flagged', { n: flagged })}` : ''}
        </span>
      </div>
      <div aria-hidden style={{ height: 4, borderRadius: 'var(--r-pill)', background: F.line, overflow: 'hidden' }}>
        <div style={{ width: `${(done / CHECKLIST.length) * 100}%`, height: '100%', background: flagged ? 'var(--warning)' : 'var(--accent)', transition: 'width 320ms' }} />
      </div>
      {CHECKLIST.map(c => {
        const cur = byItem[c.item];
        const showNote = drafts[c.item] !== undefined || cur?.result === 'concern' || cur?.result === 'fail';
        return (
          <div key={c.item} style={{ padding: '10px 12px', borderRadius: 'var(--r-inner)', border: `1px solid ${F.line}`, display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: S[2], flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: F.text }}>{t(c.label)}</span>
              <span role="group" aria-label={t(c.label)} style={{ display: 'flex', gap: 4 }}>
                <button type="button" aria-pressed={cur?.result === 'pass'} onClick={() => void mark(c.item, 'pass')} style={btn(cur?.result === 'pass', 'ok')}>{t('Pass')}</button>
                <button type="button" aria-pressed={cur?.result === 'concern'} onClick={() => void mark(c.item, 'concern')} style={btn(cur?.result === 'concern', 'warn')}>{t('Concern')}</button>
                <button type="button" aria-pressed={cur?.result === 'fail'} onClick={() => void mark(c.item, 'fail')} style={btn(cur?.result === 'fail', 'bad')}>{t('Fail')}</button>
                <button type="button" aria-pressed={cur?.result === 'na'} onClick={() => void mark(c.item, 'na')} style={btn(cur?.result === 'na')}>{t('N/A')}</button>
              </span>
            </div>
            <span style={{ fontSize: 12.5, color: F.dim, lineHeight: 1.5 }}>{t(c.how)}</span>
            {c.item === 'engagement_plausible' && <EngagementCalc />}
            {showNote && (
              <input aria-label={t('What did you find?')} value={drafts[c.item] ?? cur?.note ?? ''} maxLength={1000}
                onChange={e => setDrafts(d => ({ ...d, [c.item]: e.target.value }))} style={box}
                placeholder={t('What did you find?')} />
            )}
            {cur && (
              <span style={{ fontSize: 11.5, color: F.faint }}>
                {t('{who} · {when}', { who: (cur.checked_by && names[cur.checked_by]) || t('Signal'), when: fmtDateTime(cur.checked_at) })}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
