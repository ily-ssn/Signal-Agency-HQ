/**
 * Signal Management — one brand.
 *
 * Same shape as CreatorDetail: read the record, edit the fields Signal owns,
 * save to Airtable through the server, re-read. Not optimistic — a CRM that
 * shows a status that never saved is worse than one that takes a moment.
 */

import { BackCircle } from '../../shared/ui';
import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Save, Loader2, Check, ExternalLink, Copy, Mail, Lock } from 'lucide-react';
import { F, S, R } from '../../shared/formKit';
import {
  getCrmRecord, updateCrmRecord, str,
  BRAND_FIELDS as B, BRAND_STATUSES, brandStatusTone,
  type CrmRecord,
} from '../../../lib/crm';
import { Chip } from './CrmTable';
import { t, tk } from '../../../lib/i18n';

// Airtable brand statuses (lib/crm/fields.ts), shown through t().
void [
  tk('Research'), tk('Qualified'), tk('Contact Ready'), tk('Contacted'), tk('Follow-Up'),
  tk('Replied'), tk('Interested'), tk('Call Booked'), tk('Opportunity'), tk('Proposal'),
  tk('Negotiation'), tk('Won'), tk('Lost'), tk('Repeat'), tk('Active'), tk('Prospect'),
];

interface Props {
  id: string; onBack: () => void; onChanged?: () => void;
  /** The row the list already has: open on it at once, then refresh. */
  preview?: CrmRecord | null;
}

const EDITABLE = [
  B.status, B.priority, B.contactName, B.contactEmail,
  B.nextAction, B.nextActionDate, B.lastContact, B.notes,
] as const;

const PRIORITIES = [tk('High'), tk('Medium'), tk('Low')];

function Label({ children, internal }: { children: React.ReactNode; internal?: boolean }) {
  return (
    <span style={{
      display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700,
      letterSpacing: '0.05em', textTransform: 'uppercase', color: F.faint, marginBottom: 6,
    }}>
      {children}
      {internal && <Lock size={9} strokeWidth={2.6} aria-label={t('Internal only')} />}
    </span>
  );
}

const field: React.CSSProperties = {
  width: '100%', background: F.raised, border: `1px solid ${F.line}`,
  borderRadius: R.card, padding: '10px 12px', color: F.text,
  fontSize: 14, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
};

function Read({ label, value }: { key?: React.Key; label: string; value: React.ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      <div style={{ fontSize: 14, color: F.text, lineHeight: 1.6, wordBreak: 'break-word' }}>
        {value || <span style={{ color: F.faint }}>—</span>}
      </div>
    </div>
  );
}

function Card({ title, children, cols = 2 }: { title: string; children: React.ReactNode; cols?: number }) {
  return (
    <section style={{
      background: F.surface, border: `1px solid ${F.line}`, borderRadius: R.card, padding: S[5],
    }}>
      <h2 style={{
        fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
        color: F.dim, margin: `0 0 ${S[4]}px`,
      }}>
        {title}
      </h2>
      <div style={{
        display: 'grid', gap: S[4],
        gridTemplateColumns: `repeat(auto-fit, minmax(min(${cols === 1 ? 260 : 190}px, 100%), 1fr))`,
      }}>
        {children}
      </div>
    </section>
  );
}

export default function BrandDetail({ id, onBack, onChanged, preview = null }: Props) {
  const reduce = useReducedMotion();
  const [rec, setRec] = React.useState<CrmRecord | null>(preview);
  // Fields the manager has typed into since opening: the full record
  // arriving must not overwrite them.
  const touched = React.useRef(new Set<string>());
  const [loading, setLoading] = React.useState(!preview);
  const [error, setError] = React.useState('');
  const [draft, setDraft] = React.useState<Record<string, string>>(() =>
    preview ? Object.fromEntries(EDITABLE.map(f => [f, str(preview, f)])) : {});
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    setLoading(true);
    getCrmRecord('brands', id).then(r => {
      if (!live) return;
      if ('error' in r) { setError(r.error); setLoading(false); return; }
      setRec(r);
      setDraft(d => Object.fromEntries(EDITABLE.map(f => [f, touched.current.has(f) ? d[f] : str(r, f)])));
      setError('');
      setLoading(false);
    });
    return () => { live = false; };
  }, [id]);

  const set = (f: string, v: string) => { touched.current.add(f); setDraft(d => ({ ...d, [f]: v })); setSaved(false); };
  const dirty = rec != null && EDITABLE.some(f => (draft[f] ?? '') !== str(rec, f));

  async function save() {
    if (!rec || saving) return;
    setSaving(true);
    setError('');

    // Only what changed, so a colleague's edit between load and Save survives.
    const fields: Record<string, unknown> = {};
    for (const f of EDITABLE) {
      const next = (draft[f] ?? '').trim();
      if (next !== str(rec, f)) fields[f] = next === '' ? null : next;
    }

    const r = await updateCrmRecord('brands', rec.id, fields);
    setSaving(false);
    if ('error' in r) { setError(r.error); return; }
    setRec(r);
    setDraft(Object.fromEntries(EDITABLE.map(f => [f, str(r, f)])));
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
    onChanged?.();
  }

  const email = str(rec, B.contactEmail);
  const site = str(rec, B.website);

  if (loading && !rec) {
    return (
      <div className="page-pad mx-auto" style={{ maxWidth: 1100, paddingBottom: 96 }}>
        <div className="skeleton" style={{ height: 120, borderRadius: R.card, marginBottom: S[4] }} />
        <div className="skeleton" style={{ height: 280, borderRadius: R.card }} />
      </div>
    );
  }

  if (!rec) {
    return (
      <div className="page-pad mx-auto" style={{ maxWidth: 800, paddingTop: 60, textAlign: 'center' }}>
        <p style={{ fontSize: 15, color: F.text }}>{error || t('That brand could not be found.')}</p>
        <button onClick={onBack} style={{
          marginTop: S[4], height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill,
          background: F.primary, border: 'none', color: F.onPrimary,
          fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>
          {t('Back to brands')}
        </button>
      </div>
    );
  }

  return (
    <motion.div
      className="page-pad mobile-nav-pad mx-auto detail-after"
      // No fade on the page itself: the name glides in from the table row
      // (crm-name-*), and everything else arrives just behind (.detail-after).
      style={{ maxWidth: 1100, paddingBottom: 96, display: 'grid', gap: S[4] }}
    >
      <button onClick={onBack} style={{
        justifySelf: 'start', background: 'none', border: 'none', cursor: 'pointer',
        color: F.dim, fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit',
        display: 'inline-flex', alignItems: 'center', gap: 6, padding: 0,
      }}>
        <BackCircle /> {t('Brands')}
      </button>

      <header data-morph style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: S[4], flexWrap: 'wrap',
      }}>
        <div style={{ minWidth: 0 }}>
          <motion.h1 layoutId={reduce ? undefined : `crm-name-${id}`} layout="position"
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            className="syne" style={{
            fontSize: 'clamp(22px, 2.6vw, 30px)', fontWeight: 800,
            letterSpacing: '-0.03em', color: F.text, margin: 0, width: 'fit-content',
          }}>
            {str(rec, B.company) || t('Unnamed brand')}
          </motion.h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: S[2],
                        flexWrap: 'wrap', marginTop: S[2] }}>
            {str(rec, B.status) && (
              <Chip tone={brandStatusTone(str(rec, B.status))}>{t(str(rec, B.status))}</Chip>
            )}
            {str(rec, B.industry) && (
              <span style={{ fontSize: 13.5, color: F.dim }}>{str(rec, B.industry)}</span>
            )}
            {str(rec, B.country) && (
              <span style={{ fontSize: 13.5, color: F.faint }}>{str(rec, B.country)}</span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: S[2], flexWrap: 'wrap' }}>
          {email && (
            <>
              <a href={`mailto:${email}`} style={{
                height: 38, padding: `0 ${S[3]}px`, borderRadius: R.pill,
                border: `1px solid ${F.line}`, color: F.dim, textDecoration: 'none',
                fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6,
              }}>
                <Mail size={14} strokeWidth={2} aria-hidden /> {t('Email')}
              </a>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(email);
                    setCopied(true); setTimeout(() => setCopied(false), 1800);
                  } catch { setError(t('Copy it by hand: {email}', { email })); }
                }}
                style={{
                  height: 38, padding: `0 ${S[3]}px`, borderRadius: R.pill, cursor: 'pointer',
                  background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
                  fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                }}
              >
                {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                {copied ? t('Copied') : t('Copy email')}
              </button>
            </>
          )}
          {site && (
            <a href={site.startsWith('http') ? site : `https://${site}`}
               target="_blank" rel="noreferrer" style={{
              height: 38, padding: `0 ${S[3]}px`, borderRadius: R.pill,
              border: `1px solid ${F.line}`, color: F.dim, textDecoration: 'none',
              fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6,
            }}>
              <ExternalLink size={14} strokeWidth={2} aria-hidden /> {t('Website')}
            </a>
          )}
          <button
            onClick={save} disabled={!dirty || saving}
            style={{
              height: 38, padding: `0 ${S[4]}px`, borderRadius: R.pill, border: 'none',
              background: saved ? 'rgba(62,207,142,0.18)' : dirty ? F.primary : F.raised,
              color: saved ? 'var(--success)' : dirty ? F.onPrimary : F.faint,
              fontSize: 13.5, fontWeight: 700, fontFamily: 'inherit',
              cursor: dirty && !saving ? 'pointer' : 'default',
              display: 'inline-flex', alignItems: 'center', gap: 6,
            }}
          >
            {saving ? <Loader2 size={14} className="animate-spin" aria-hidden />
              : saved ? <Check size={15} strokeWidth={2.6} aria-hidden />
              : <Save size={14} strokeWidth={2} aria-hidden />}
            {saved ? t('Saved to CRM') : saving ? t('Saving') : t('Save')}
          </button>
        </div>
      </header>

      {error && <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: 0 }}>{error}</p>}

      <Card title={t('Where this stands')}>
        <div>
          <Label internal>{t('Brand status')}</Label>
          <select value={draft[B.status] ?? ''} onChange={e => set(B.status, e.target.value)}
                  style={{ ...field, cursor: 'pointer' }}>
            <option value="">{t('Not set')}</option>
            {BRAND_STATUSES.map(s => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </div>
        <div>
          <Label internal>{t('Priority')}</Label>
          <select value={draft[B.priority] ?? ''} onChange={e => set(B.priority, e.target.value)}
                  style={{ ...field, cursor: 'pointer' }}>
            <option value="">{t('Not set')}</option>
            {PRIORITIES.map(s => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </div>
        <div>
          <Label internal>{t('Last contact')}</Label>
          <input type="date" value={(draft[B.lastContact] ?? '').slice(0, 10)}
                 onChange={e => set(B.lastContact, e.target.value)} style={field} />
        </div>
        <div>
          <Label internal>{t('Next action')}</Label>
          <input value={draft[B.nextAction] ?? ''} placeholder={t('Chase the proposal')}
                 onChange={e => set(B.nextAction, e.target.value)} style={field} />
        </div>
        <div>
          <Label internal>{t('Next action date')}</Label>
          <input type="date" value={(draft[B.nextActionDate] ?? '').slice(0, 10)}
                 onChange={e => set(B.nextActionDate, e.target.value)} style={field} />
        </div>
      </Card>

      <Card title={t('Who to talk to')}>
        <div>
          <Label>{t('Contact name')}</Label>
          <input value={draft[B.contactName] ?? ''}
                 onChange={e => set(B.contactName, e.target.value)} style={field} />
        </div>
        <div>
          <Label>{t('Contact email')}</Label>
          <input value={draft[B.contactEmail] ?? ''} inputMode="email"
                 onChange={e => set(B.contactEmail, e.target.value)} style={field} />
        </div>
        <Read label={t('Website')} value={site && (
          <a href={site.startsWith('http') ? site : `https://${site}`} target="_blank" rel="noreferrer"
             style={{ color: F.accentText, textDecoration: 'none' }}>
            {site.replace(/^https?:\/\//, '')}
          </a>
        )} />
        <Read label={t('Worked with creators before')} value={str(rec, B.previousInfluencer)} />
      </Card>

      <section style={{
        background: F.surface, border: `1px solid ${F.line}`, borderRadius: R.card, padding: S[5],
      }}>
        <Label internal>{t('Internal notes')}</Label>
        <textarea
          value={draft[B.notes] ?? ''}
          onChange={e => set(B.notes, e.target.value)}
          rows={6}
          placeholder={t('What Signal knows about this brand. Never leaves the team.')}
          style={{ ...field, resize: 'vertical', lineHeight: 1.65 }}
        />
      </section>
    </motion.div>
  );
}
