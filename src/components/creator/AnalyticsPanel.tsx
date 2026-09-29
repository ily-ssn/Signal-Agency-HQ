/**
 * Signal Creator — "Your analytics".
 *
 * Replaces the flat "Your audience" fields on the profile with figures that
 * know which platform they belong to and whether Signal has checked them.
 * The tone is deliberately not an audit: say why once, show where each
 * figure stands, and make adding a screenshot a two-click job.
 *
 * Screenshots go to a PRIVATE bucket (migration 041). Brands never see
 * them — the kit only ever says a figure was verified, and when.
 */
import { withCommas } from '../../lib/numberInput';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Upload, Loader2, Check, FileText, AlertCircle, ImageUp } from 'lucide-react';
import { D, S, R, Card, rise } from '../shared/dashKit';
import { MetricState } from '../shared/MetricState';
import { GenderInput, CountriesInput } from '../shared/AudienceInputs';
import { toast } from '../shared/Toaster';
import { relTime } from '../../lib/relTime';
import { track } from '../../lib/observability';
import {
  PLATFORMS, platformDef, toInput, fromInput, formatDay, getCreatorMetrics, saveMyMetrics, submitEvidence,
  EVIDENCE_TYPES, parseGender, parseCountries, validateGender, validateCountries, type CreatorMetric, type CreatorEvidence, type MetricKey, type Platform,
} from '../../lib/metrics';
import type { Profile } from '../../types';
import { AiBadge } from '../shared/AiPanel';
import { readScreenshot, type ScreenshotFigures } from '../../lib/creatorAi';
import { COUNTRIES, findCountryByName } from '../../lib/countries';
import { t, tk } from '../../lib/i18n';

/** Names a screenshot tends to use that are not the list's own. */
const COUNTRY_ALIAS: Record<string, string> = {
  uk: 'GB', 'u.k.': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'great britain': 'GB', britain: 'GB',
  us: 'US', usa: 'US', 'u.s.': 'US', 'u.s.a.': 'US', 'united states of america': 'US', america: 'US', uae: 'AE',
};
function countryCode(name: string): string | null {
  const t = name.trim();
  const l = t.toLowerCase();
  if (COUNTRY_ALIAS[l]) return COUNTRY_ALIAS[l];
  if (/^[a-z]{2}$/i.test(t) && COUNTRIES.some(c => c.code === t.toUpperCase())) return t.toUpperCase();
  return findCountryByName(t)?.code ?? null;
}

/**
 * What a read screenshot puts in each box, in the form the box already
 * takes: plain numbers for counts and percentages, the same JSON the gender
 * and countries inputs write. Only figures the screenshot showed, and only
 * boxes this platform has. Countries that cannot be matched are named back.
 */
function screenshotToDraft(f: ScreenshotFigures, keys: MetricKey[]): { fill: Partial<Record<MetricKey, string>>; unmatched: string[] } {
  const fill: Partial<Record<MetricKey, string>> = {};
  const unmatched: string[] = [];
  const has = (k: MetricKey) => keys.includes(k);
  if (f.followers != null && has('followers')) fill.followers = String(f.followers);
  if (f.avg_views != null && has('avg_views')) fill.avg_views = String(f.avg_views);
  if (f.avg_reach != null && has('avg_reach')) fill.avg_reach = String(f.avg_reach);
  if (f.engagement_rate != null && has('engagement_rate')) fill.engagement_rate = String(f.engagement_rate);
  if (f.audience_gender && has('audience_gender')) {
    fill.audience_gender = JSON.stringify({ women: f.audience_gender.female, men: f.audience_gender.male, other: f.audience_gender.other });
  }
  if (f.audience_age && has('audience_age')) fill.audience_age = f.audience_age;
  if (f.audience_countries.length && has('audience_countries')) {
    const list: { c: string; p: number | null }[] = [];
    for (const x of f.audience_countries) {
      const c = countryCode(x.country);
      if (c && !list.some(y => y.c === c)) list.push({ c, p: x.pct });
      else if (!c) unmatched.push(x.country);
    }
    if (list.length) fill.audience_countries = JSON.stringify(list.slice(0, 5));
  }
  return { fill, unmatched };
}

const EVIDENCE_LABEL: Record<CreatorEvidence['status'], { text: string; colour: string }> = {
  submitted: { text: tk('Waiting for review'), colour: D.warn },
  accepted: { text: tk('Checked'), colour: D.ok },
  rejected: { text: tk('Not accepted'), colour: D.bad },
  info_requested: { text: tk('More needed'), colour: D.bad },
};

const input: React.CSSProperties = {
  width: '100%', background: D.inset, border: `1px solid ${D.line}`, borderRadius: 'var(--r-inner)',
  padding: '10px 12px', color: D.text, fontSize: 14.5, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
};

export default function AnalyticsPanel({ user }: { user: Profile }) {
  const [metrics, setMetrics] = useState<CreatorMetric[]>([]);
  const [evidence, setEvidence] = useState<CreatorEvidence[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // Screenshot → figures. Fills the boxes only; saving is still the creator's.
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const shotRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await getCreatorMetrics(user.id);
      setMetrics(r.metrics); setEvidence(r.evidence); setLoadError(false);
    } catch { setLoadError(true); }
    finally { setLoading(false); }
  }, [user.id]);
  useEffect(() => { void load(); }, [load]);

  const byKey = useMemo(() => new Map(metrics.map(m => [`${m.platform}:${m.metric}`, m])), [metrics]);
  // "Across platforms" only appears if something older lives there.
  const tabs = PLATFORMS.filter(p => p.id !== 'all' || metrics.some(m => m.platform === 'all'));
  const def = platformDef(platform);

  const summary = useMemo(() => {
    const s = { verified: 0, pending: 0, needs_update: 0, missing: 0 };
    for (const p of PLATFORMS.filter(p => p.id !== 'all')) {
      for (const d of p.metrics) {
        const m = byKey.get(`${p.id}:${d.key}`);
        if (!m) s.missing++;
        else if (m.status === 'verified') s.verified++;
        else if (m.status === 'pending') s.pending++;
        else if (m.status === 'needs_update') s.needs_update++;
      }
    }
    return s;
  }, [byKey]);

  const val = (k: MetricKey) => draft[`${platform}:${k}`] ?? toInput(def.metrics.find(d => d.key === k)!, byKey.get(`${platform}:${k}`));
  const changed = def.metrics.filter(d => draft[`${platform}:${d.key}`] !== undefined
    && draft[`${platform}:${d.key}`] !== toInput(d, byKey.get(`${platform}:${d.key}`)));

  async function fillFromScreenshot(file: File) {
    const on = platform;
    const onDef = platformDef(on);
    setReading(true); setReadNote(null); setMessage(null);
    const r = await readScreenshot(file, on);
    setReading(false);
    if (!r.ok || !r.data) { setReadNote({ ok: false, lines: [r.error ?? t('That screenshot couldn’t be read.')] }); return; }
    const { fill, unmatched } = screenshotToDraft(r.data, onDef.metrics.map(d => d.key));
    const entries = Object.entries(fill);
    if (!entries.length) { setReadNote({ ok: false, lines: [t('No figures could be read from that screenshot. Try one that shows the numbers clearly.')] }); return; }
    setDraft(x => ({ ...x, ...Object.fromEntries(entries.map(([k, v]) => [`${on}:${k}`, v as string])) }));
    const lines = [t('Filled from your screenshot — check each figure, then save. Signal still verifies figures.')];
    if (r.data.platform && r.data.platform !== on) {
      lines.push(t('This looks like a {shot} screenshot, but these are your {platform} figures — check you’re on the right tab.', { shot: t(platformDef(r.data.platform).label), platform: t(onDef.label) }));
    }
    const unsure = [...r.data.unsure, ...unmatched.map(c => t('Couldn’t match the country “{country}” — add it yourself', { country: c }))];
    if (unsure.length) lines.push(t('Worth double-checking: {items}.', { items: unsure.join('; ') }));
    lines.push(t('You can also send the same screenshot as evidence below.'));
    setReadNote({ ok: true, lines });
  }

  async function save() {
    const bad = changed.map(d => {
      const raw = draft[`${platform}:${d.key}`];
      if (d.kind === 'gender') { const g = parseGender(raw); return g ? validateGender(g) : null; }
      if (d.kind === 'countries') { const c = parseCountries(raw); return c ? validateCountries(c) : null; }
      return null;
    }).find(Boolean);
    if (bad) { setMessage({ ok: false, text: t(bad) }); return; }
    setSaving(true); setMessage(null);
    const res = await saveMyMetrics(changed.map(d => ({ platform, metric: d.key, ...fromInput(d, draft[`${platform}:${d.key}`]) })));
    setSaving(false);
    if (!res.ok) { setMessage({ ok: false, text: res.error ?? t('That did not save.') }); return; }
    setDraft(d => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(`${platform}:`))));
    setMessage({ ok: true, text: t('Saved.') });
    toast(t('{platform} figures saved', { platform: t(def.label) }));
    await load();
  }

  return (
    <motion.div variants={rise}>
      <Card>
        <div style={{ display: 'grid', gap: S[4] }}>
          <div>
            <h3 style={{ fontSize: 17, fontWeight: 800, color: D.text, margin: 0, letterSpacing: '-0.01em' }}>{t('Your analytics')}</h3>
            <p style={{ fontSize: 14, color: D.dim, margin: '6px 0 0', lineHeight: 1.6, maxWidth: '62ch' }}>
              {t('Verify your analytics once and Signal can represent your audience accurately when matching you with brands — without asking for fresh screenshots every time an opportunity comes up.')}
            </p>
          </div>

          <p style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: 0, padding: '10px 12px', borderRadius: 'var(--r-inner)',
                      background: D.inset, border: `1px solid ${D.line}`, fontSize: 12.5, color: D.dim, lineHeight: 1.55 }}>
            <Lock size={13} aria-hidden style={{ marginTop: 2, flexShrink: 0, color: D.faint }} />
            {t('Screenshots are private to Signal’s team. Brands never see them — your media kit only shows that a figure was verified, and when.')}
          </p>

          {!loading && !loadError && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: S[4], fontSize: 12.5, color: D.faint }} aria-label={t('Where your figures stand')}>
              <span><b style={{ color: D.ok }}>{summary.verified}</b> {t('verified')}</span>
              <span><b style={{ color: D.warn }}>{summary.pending}</b> {t('waiting for review')}</span>
              <span><b style={{ color: summary.needs_update ? D.bad : D.faint }}>{summary.needs_update}</b> {t('need updating')}</span>
              <span><b style={{ color: D.dim }}>{summary.missing}</b> {t('not added yet')}</span>
            </div>
          )}

          {loadError ? (
            <p role="alert" style={{ fontSize: 13.5, color: D.bad, margin: 0 }}>
              {t('Your analytics could not be loaded.')} <button onClick={() => { setLoading(true); void load(); }}
                style={{ background: 'none', border: 'none', color: D.accentText, cursor: 'pointer', fontWeight: 700, padding: 0, fontFamily: 'inherit' }}>{t('Try again')}</button>
            </p>
          ) : (
            <>
              {/* Platform tabs */}
              <div role="tablist" aria-label={t('Platform')} style={{ display: 'flex', gap: 4, borderBottom: `1px solid ${D.line}`, overflowX: 'auto' }}>
                {tabs.map(tab => (
                  <button key={tab.id} role="tab" aria-selected={platform === tab.id} onClick={() => { setPlatform(tab.id); setMessage(null); setReadNote(null); }}
                    style={{ position: 'relative', background: 'none', border: 'none', padding: '10px 12px', cursor: 'pointer',
                             fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap',
                             color: platform === tab.id ? D.text : D.faint }}>
                    {t(tab.label)}
                    {platform === tab.id && (
                      <motion.span layoutId="analytics-tab" style={{ position: 'absolute', left: 8, right: 8, bottom: -1, height: 2, background: D.accent, borderRadius: 2 }} />
                    )}
                  </button>
                ))}
              </div>

              {platform !== 'all' && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: S[3], flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => shotRef.current?.click()} disabled={reading}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 38, padding: '0 14px', borderRadius: R.pill,
                               border: `1px solid ${D.lineHi}`, background: 'transparent', color: D.text, fontSize: 13, fontWeight: 700,
                               fontFamily: 'inherit', cursor: reading ? 'default' : 'pointer' }}>
                      {reading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ImageUp size={14} aria-hidden />}
                      {reading ? t('Reading your screenshot…') : t('Fill from a screenshot')}
                    </button>
                    <AiBadge />
                    <input ref={shotRef} type="file" accept="image/png,image/jpeg,image/webp" aria-label={t('Screenshot of your {platform} analytics', { platform: t(def.label) })}
                      style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void fillFromScreenshot(f); }} />
                  </div>
                  {readNote && (
                    <div role={readNote.ok ? 'status' : 'alert'}
                      style={{ fontSize: 12.5, lineHeight: 1.55, padding: '10px 12px', borderRadius: 'var(--r-inner)', background: D.inset,
                               border: `1px solid ${D.line}`, color: readNote.ok ? D.dim : D.bad, display: 'grid', gap: 4 }}>
                      {readNote.lines.map((l, i) => <p key={i} style={{ margin: 0 }}>{l}</p>)}
                      {readNote.ok && <p style={{ margin: 0, color: D.faint, fontSize: 11.5 }}>{t('AI can get things wrong — check it against the real thing.')}</p>}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'grid', gap: 2 }}>
                {def.metrics.map(d => {
                  const m = byKey.get(`${platform}:${d.key}`);
                  const k = `${platform}:${d.key}`;
                  const editingVerified = m?.status === 'verified' && draft[k] !== undefined && draft[k] !== toInput(d, m);
                  return (
                    <div key={k} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 6, padding: '12px 0', borderBottom: `1px solid ${D.line}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: S[3], flexWrap: 'wrap' }}>
                        <label htmlFor={`m-${k}`} style={{ fontSize: 13, fontWeight: 700, color: D.dim }}>{t(d.label)}</label>
                        <MetricState m={m} />
                      </div>
                      {d.kind === 'gender' ? (
                        <GenderInput idPrefix={`m-${k}`} value={val(d.key)} onChange={v => { setDraft(x => ({ ...x, [k]: v })); setMessage(null); }} />
                      ) : d.kind === 'countries' ? (
                        <CountriesInput idPrefix={`m-${k}`} value={val(d.key)} onChange={v => { setDraft(x => ({ ...x, [k]: v })); setMessage(null); }} />
                      ) : (
                        <input id={`m-${k}`} style={input} inputMode={d.kind === 'text' ? 'text' : 'decimal'}
                          value={d.kind === 'count' ? withCommas(val(d.key)) : val(d.key)} placeholder={d.kind === 'count' ? withCommas(d.placeholder) : d.placeholder}
                          onChange={e => { const v = d.kind === 'count' ? withCommas(e.target.value) : e.target.value; setDraft(x => ({ ...x, [k]: v })); setMessage(null); }} />
                      )}
                      {editingVerified && (
                        <p style={{ fontSize: 12, color: D.warn, margin: 0 }}>{t('Changing this removes Signal’s verification until it’s checked again.')}</p>
                      )}
                      {m?.status === 'needs_update' && m.review_note && (
                        <p style={{ fontSize: 12.5, color: D.bad, margin: 0, lineHeight: 1.5 }}>{t('Signal: {note}', { note: m.review_note })}</p>
                      )}
                      {!editingVerified && d.hint && !m && <p style={{ fontSize: 12, color: D.faint, margin: 0 }}>{t(d.hint)}</p>}
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: S[3], flexWrap: 'wrap' }}>
                <button onClick={save} disabled={!changed.length || saving}
                  style={{ height: 42, padding: `0 ${S[5]}px`, borderRadius: R.pill, border: 'none',
                           background: changed.length ? D.primary : D.inset, color: changed.length ? D.onPrimary : D.faint,
                           fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: changed.length && !saving ? 'pointer' : 'default',
                           display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {saving && <Loader2 size={14} className="animate-spin" aria-hidden />}
                  {t('Save {platform} figures', { platform: t(def.label) })}
                </button>
                <AnimatePresence>
                  {message && (
                    <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                      role={message.ok ? 'status' : 'alert'} style={{ fontSize: 13, color: message.ok ? D.ok : D.bad, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      {message.ok ? <Check size={14} aria-hidden /> : <AlertCircle size={14} aria-hidden />}{message.text}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <EvidenceBox
                creatorId={user.id}
                platform={platform}
                metrics={metrics.filter(m => m.platform === platform)}
                evidence={evidence.filter(e => e.platform === platform)}
                onDone={load}
              />
            </>
          )}
        </div>
      </Card>
    </motion.div>
  );
}

function EvidenceBox({ creatorId, platform, metrics, evidence, onDone }: {
  creatorId: string; platform: Platform; metrics: CreatorMetric[]; evidence: CreatorEvidence[]; onDone: () => Promise<void>;
}) {
  const def = platformDef(platform);
  const [file, setFile] = useState<File | null>(null);
  const [chosen, setChosen] = useState<MetricKey[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Start with the figures that still need checking picked — once they have
  // loaded, and again for each platform — until the creator changes it.
  const [touched, setTouched] = useState(false);
  const unchecked = metrics.filter(m => m.status !== 'verified').map(m => m.metric).join(',');
  useEffect(() => { setFile(null); setNote(''); setError(''); setTouched(false); }, [platform]);
  useEffect(() => {
    if (!touched) setChosen(unchecked ? (unchecked.split(',') as MetricKey[]) : []);
  }, [unchecked, touched]);

  async function send() {
    if (!file) return;
    setBusy(true); setError('');
    const res = await submitEvidence(creatorId, file, platform, chosen, note);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not go through.')); return; }
    setFile(null); setNote('');
    if (fileRef.current) fileRef.current.value = '';
    toast(t('Sent to Signal for review'));
    // Which platform and how many figures — never the figures themselves.
    track('verification_submitted', { platform, step: chosen.length });
    await onDone();
  }

  return (
    <div style={{ display: 'grid', gap: S[3], paddingTop: S[2] }}>
      <div>
        <p style={{ fontSize: 14, fontWeight: 800, color: D.text, margin: 0 }}>{t('Add evidence')}</p>
        <p style={{ fontSize: 12.5, color: D.faint, margin: '4px 0 0', lineHeight: 1.55 }}>{t(def.evidenceHint)}</p>
      </div>

      {metrics.length === 0 ? (
        <p style={{ fontSize: 13, color: D.faint, margin: 0 }}>{t('Save your {platform} figures above first, then add a screenshot that shows them.', { platform: t(def.label) })}</p>
      ) : (
        <>
          <label style={{ display: 'flex', alignItems: 'center', gap: S[3], padding: '14px 16px', borderRadius: 'var(--r-inner)', cursor: 'pointer',
                          border: `1px dashed ${file ? D.accent : D.lineHi}`, background: D.inset, transition: 'border-color 200ms' }}>
            {file ? <FileText size={18} aria-hidden style={{ color: D.accentText }} /> : <Upload size={18} aria-hidden style={{ color: D.faint }} />}
            <span style={{ fontSize: 13.5, color: file ? D.text : D.dim, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {file ? file.name : t('Choose a screenshot or PDF (up to 10 MB)')}
            </span>
            <input ref={fileRef} type="file" accept={EVIDENCE_TYPES.join(',')} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
              onChange={e => { setFile(e.target.files?.[0] ?? null); setError(''); }} />
          </label>

          <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
            <legend style={{ fontSize: 12, fontWeight: 700, color: D.faint, marginBottom: 8 }}>{t('It shows')}</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {metrics.map(m => {
                const on = chosen.includes(m.metric);
                const label = def.metrics.find(d => d.key === m.metric)?.label ?? m.metric;
                return (
                  <button key={m.metric} type="button" aria-pressed={on}
                    onClick={() => { setTouched(true); setChosen(c => on ? c.filter(x => x !== m.metric) : [...c, m.metric]); }}
                    style={{ minHeight: 34, padding: '0 12px', borderRadius: R.pill, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 600,
                             border: `1px solid ${on ? `var(--lt-focus, ${D.accent})` : D.line}`, background: on ? 'var(--accent-dim)' : 'transparent', color: on ? D.text : D.faint }}>
                    {t(label)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <input style={input} value={note} onChange={e => setNote(e.target.value)} maxLength={1000}
            placeholder={t('Anything we should know? (optional)')} aria-label={t('Note for Signal')} />

          {error && <p role="alert" style={{ fontSize: 13, color: D.bad, margin: 0 }}>{error}</p>}

          <div>
            <button onClick={send} disabled={!file || !chosen.length || busy}
              style={{ height: 40, padding: `0 ${S[5]}px`, borderRadius: R.pill, border: `1px solid ${D.lineHi}`,
                       background: 'transparent', color: file && chosen.length ? D.text : D.faint, fontSize: 13.5, fontWeight: 700,
                       fontFamily: 'inherit', cursor: file && chosen.length && !busy ? 'pointer' : 'default', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Upload size={14} aria-hidden />}
              {t('Send to Signal')}
            </button>
          </div>
        </>
      )}

      {evidence.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} aria-label={t('{platform} evidence you have sent', { platform: t(def.label) })}>
          {evidence.map(e => {
            const s = EVIDENCE_LABEL[e.status];
            return (
              <li key={e.id} style={{ padding: '10px 12px', borderRadius: 'var(--r-inner)', border: `1px solid ${D.line}`, display: 'grid', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: S[3], fontSize: 13 }}>
                  <span style={{ color: D.dim, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {e.file_name ?? t('Screenshot')} <span style={{ color: D.faint }} title={formatDay(e.created_at)}>· {relTime(e.created_at)}</span>
                  </span>
                  <span style={{ color: s.colour, fontWeight: 700, whiteSpace: 'nowrap' }}>{t(s.text)}</span>
                </div>
                {e.review_note && e.status !== 'accepted' && (
                  <p style={{ fontSize: 12.5, color: D.dim, margin: 0, lineHeight: 1.5 }}>{t('Signal: {note}', { note: e.review_note })}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
