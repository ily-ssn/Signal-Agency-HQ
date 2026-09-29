/**
 * Why a creator came to Signal, and what we're doing about it.
 *
 * Top: their own words (the priority need) and the support they're interested
 * in — from the application, then their profile. Below: the team's working
 * summary (creator_support, staff only): what we're helping them achieve,
 * their biggest pain point, and what we focus on first. The AI can draft
 * those three from their words and their figures; a person edits and saves.
 *
 * So nobody opens a creator and wonders why they joined.
 */
import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { interestLabels, getCreatorSupport, saveCreatorSupport, type CreatorSupport } from '../../lib/creatorNeeds';
import { staffAi } from '../../lib/staffAi';
import { AiBadge } from '../shared/AiPanel';
import { relTime } from '../../lib/relTime';
import { toast } from '../shared/Toaster';
import { t } from '../../lib/i18n';

const LABEL = { fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' } as const;
const AREA = { width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '9px 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14, lineHeight: 1.5, fontFamily: 'inherit', resize: 'vertical' } as const;

export default function CreatorNeedsCard({ creatorId, name, need, interests, other, updatedAt, context }: {
  creatorId: string | null;
  name: string;
  need: string | null | undefined;
  interests: string[] | null | undefined;
  other?: string | null;
  updatedAt?: string | null;
  /** Evidence for the AI draft: figures, category, campaigns. Their words never override it. */
  context?: Record<string, unknown>;
}) {
  const [support, setSupport] = useState<CreatorSupport | null>(null);
  const [f, setF] = useState({ goal: '', pain_point: '', focus: '' });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'load' | 'save' | 'draft' | null>('load');
  const [note, setNote] = useState('');
  const labels = interestLabels(interests, other);

  useEffect(() => {
    let live = true;
    if (!creatorId) { setBusy(null); return; }
    void getCreatorSupport(creatorId).then(s => {
      if (!live) return;
      setSupport(s);
      setF({ goal: s?.goal ?? '', pain_point: s?.pain_point ?? '', focus: s?.focus ?? '' });
      setBusy(null);
    });
    return () => { live = false; };
  }, [creatorId]);

  function edit(k: keyof typeof f, v: string) { setF(x => ({ ...x, [k]: v.slice(0, 600) })); setDirty(true); }

  async function save() {
    if (!creatorId) return;
    setBusy('save');
    const ok = await saveCreatorSupport(creatorId, f);
    setBusy(null);
    if (!ok) { toast(t('That didn’t save. Try again.'), 'error'); return; }
    setDirty(false); setSupport(s => ({ ...(s ?? { creator_id: creatorId, updated_by: null }), ...f, updated_at: new Date().toISOString() } as CreatorSupport));
    toast(t('Saved for the team'));
  }

  async function draft() {
    setBusy('draft'); setNote('');
    const r = await staffAi<{ goal: string; pain_point: string; focus: string }>('support_summary', {
      need: need ?? '', interests: labels, context: context ?? {},
    });
    setBusy(null);
    if (!r.ok || !r.data) { setNote(r.error ?? t('No draft this time.')); return; }
    setF({ goal: r.data.goal, pain_point: r.data.pain_point, focus: r.data.focus });
    setDirty(true);
    setNote(t('Drafted from their words and their figures — edit, then save.'));
  }

  const empty = !need && labels.length === 0;

  return (
    <section aria-label={t('Working relationship')} style={{ borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 16, display: 'grid', gap: 12 }}>
      <div>
        <div style={LABEL}>{t('Creator priority need')}</div>
        {need
          ? <p style={{ margin: '6px 0 0', fontSize: 15, color: 'var(--text-primary)', lineHeight: 1.55 }}>“{need}”</p>
          : <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-faint)' }}>{t('{name} haven’t said yet — they joined before we asked. Worth asking in Support.', { name: name.split(' ')[0] || t('They') })}</p>}
        {need && updatedAt && <div style={{ fontSize: 11.5, color: 'var(--text-faint)', marginTop: 4 }}>{t('Updated {time}', { time: relTime(updatedAt) })}</div>}
      </div>
      {labels.length > 0 && (
        <div>
          <div style={LABEL}>{t('Support interests')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {labels.map(l => (
              <span key={l} style={{ fontSize: 12.5, fontWeight: 600, padding: '4px 10px', borderRadius: 'var(--r-pill)', background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>{l.startsWith('Other: ') ? t('Other: {text}', { text: l.slice(7) }) : t(l)}</span>
            ))}
          </div>
        </div>
      )}

      {creatorId && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text-primary)' }}>{t('How we’re supporting {name}', { name: name.split(' ')[0] || t('them') })} <span style={{ fontWeight: 600, color: 'var(--text-faint)', fontSize: 12 }}>{t('· team only')}</span></span>
            {!empty && (
              <button type="button" onClick={() => void draft()} disabled={busy !== null}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 34, padding: '0 12px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border-hi)', background: 'transparent', color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                {busy === 'draft' ? <Loader2 size={13} className="animate-spin" /> : <AiBadge />} {t('Draft summary')}
              </button>
            )}
          </div>
          {busy === 'load' ? <div className="skeleton" style={{ height: 120, borderRadius: 'var(--r-inner)' }} /> : (
            <>
              {([['goal', t('What we’re helping them achieve')], ['pain_point', t('Biggest current pain point')], ['focus', t('What we focus on first')]] as const).map(([k, l]) => (
                <label key={k} style={{ display: 'grid', gap: 4 }}>
                  <span style={LABEL}>{l}</span>
                  <textarea rows={2} value={f[k]} onChange={e => edit(k, e.target.value)} style={AREA} aria-label={l} />
                </label>
              ))}
              {note && <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-faint)' }}>{note}</p>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {dirty && (
                  <button type="button" onClick={() => void save()} disabled={busy !== null}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 38, padding: '0 16px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>
                    {busy === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {t('Save')}
                  </button>
                )}
                {support?.updated_at && !dirty && <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('Last updated {time}', { time: relTime(support.updated_at) })}</span>}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
