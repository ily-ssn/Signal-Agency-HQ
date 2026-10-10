/**
 * Signal Management — one creator, in full.
 *
 * EDITS GO STRAIGHT TO AIRTABLE, through Signal's server. Not optimistic:
 * the save completes and the record is re-read before the screen changes.
 * An optimistic CRM shows a manager a rate that never landed, and they quote
 * it to a brand — the couple of hundred milliseconds are worth it.
 *
 * WHAT IS INTERNAL STAYS INTERNAL. Notes, commission, next actions and
 * statuses are Signal's. The media kit link opens the page a BRAND sees, and
 * nothing on this screen is passed to it.
 */

import { BackCircle } from '../../shared/ui';
import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft, Save, Loader2, Check, ExternalLink, Copy, Mail, Lock,
} from 'lucide-react';
import { F, S, R } from '../../shared/formKit';
import {
  getCrmRecord, updateCrmRecord, str, num,
  CREATOR_FIELDS as C, CREATOR_STATUSES, creatorStatusTone,
  type CrmRecord,
} from '../../../lib/crm';
import { Chip } from './CrmTable';
import { findSignalAccount, type LinkedAccount } from '../../../lib/db';
import { getCrmInvite, inviteCrmCreator, type AirtableInvite } from '../../../lib/crm';
import { toast } from '../../shared/Toaster';
import { t, tk } from '../../../lib/i18n';

// Airtable creator statuses (lib/crm/fields.ts), shown through t().
void [
  tk('Lead'), tk('Contacted'), tk('Interested'), tk('Application Submitted'), tk('Call Booked'),
  tk('Qualified'), tk('Agreement Sent'), tk('Onboarded'), tk('Campaign Ready'),
  tk('Active Campaign'), tk('Inactive'), tk('Rejected'),
];

interface Props {
  id: string; onBack: () => void; onChanged?: () => void;
  /** The row the list already has: open on it at once, then refresh. */
  preview?: CrmRecord | null;
}

/** Fields a manager may change from here. Everything else is read-only. */
const EDITABLE = [
  C.status, C.representation, C.manager, C.nextAction, C.nextActionDate,
  C.lastContact, C.notes, C.typicalRate, C.minimumRate, C.commissionPct,
] as const;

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

function Read({ label, value, internal }: {
  key?: React.Key; label: string; value: React.ReactNode; internal?: boolean;
}) {
  return (
    <div>
      <Label internal={internal}>{label}</Label>
      <div style={{ fontSize: 14, color: F.text, lineHeight: 1.6, wordBreak: 'break-word' }}>
        {value || <span style={{ color: F.faint }}>—</span>}
      </div>
    </div>
  );
}

function Card({ title, children, cols = 2 }: {
  title: string; children: React.ReactNode; cols?: number;
}) {
  return (
    <section style={{
      background: F.surface, border: `1px solid ${F.line}`,
      borderRadius: R.card, padding: S[5],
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

export default function CreatorDetail({ id, onBack, onChanged, preview = null }: Props) {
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
  /**
   * The Signal ACCOUNT behind this CRM record, when there is one.
   *
   * Most creators in the CRM are leads and have none — that is the ordinary
   * case, not a failure. It matters here because the media kit lives at
   * /kit/<signal username>, which is NOT the Airtable handle: the handle is
   * what they are called on Instagram. Guessing one from the other hands a
   * manager a link that 404s for the brand they send it to.
   */
  const [account, setAccount] = React.useState<LinkedAccount | null>(null);
  const [accountChecked, setAccountChecked] = React.useState(false);
  const [invite, setInvite] = React.useState<AirtableInvite | null>(null);
  const [confirmInvite, setConfirmInvite] = React.useState(false);
  const [inviting, setInviting] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    const r = await getCrmRecord('creators', id);
    if ('error' in r) { setError(r.error); setLoading(false); return; }
    setRec(r);
    setDraft(d => Object.fromEntries(EDITABLE.map(f => [f, touched.current.has(f) ? d[f] : str(r, f)])));
    setError('');
    setLoading(false);
  }, [id]);

  React.useEffect(() => { void load(); }, [load]);

  React.useEffect(() => {
    if (!rec) return;
    let live = true;
    findSignalAccount({ airtableId: rec.id, email: str(rec, C.email) })
      .then(a => { if (live) { setAccount(a); setAccountChecked(true); } })
      .catch(() => { if (live) setAccountChecked(true); });
    getCrmInvite(rec.id).then(i => { if (live) setInvite(i); }).catch(() => {});
    return () => { live = false; };
  }, [rec]);

  const set = (f: string, v: string) => { touched.current.add(f); setDraft(d => ({ ...d, [f]: v })); setSaved(false); };

  const dirty = rec != null && EDITABLE.some(f => (draft[f] ?? '') !== str(rec, f));

  async function save() {
    if (!rec || saving) return;
    setSaving(true);
    setError('');

    // Only what actually changed. Sending the whole set would overwrite a
    // field a colleague edited between this page loading and Save.
    const fields: Record<string, unknown> = {};
    for (const f of EDITABLE) {
      const next = (draft[f] ?? '').trim();
      if (next === str(rec, f)) continue;
      // Numbers must go as numbers: Airtable refuses "1200" into a currency
      // column, and the whole PATCH fails rather than that one field.
      fields[f] = ([C.typicalRate, C.minimumRate, C.commissionPct] as string[]).includes(f)
        ? (next === '' ? null : Number(next.replace(/[^\d.]/g, '')))
        : (next === '' ? null : next);
    }

    const r = await updateCrmRecord('creators', rec.id, fields);
    setSaving(false);
    if ('error' in r) { setError(r.error); return; }

    // Re-read rather than trusting the draft: Airtable may have reformatted a
    // date or rounded a currency, and the screen must show what is stored.
    setRec(r);
    setDraft(Object.fromEntries(EDITABLE.map(f => [f, str(r, f)])));
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
    onChanged?.();
  }

  const handle = str(rec, C.handle).replace(/^@/, '');
  const email = str(rec, C.email);

  if (loading && !rec) {
    return (
      <div className="page-pad mx-auto" style={{ maxWidth: 1100, paddingBottom: 96 }}>
        <div className="skeleton" style={{ height: 120, borderRadius: R.card, marginBottom: S[4] }} />
        <div className="skeleton" style={{ height: 300, borderRadius: R.card }} />
      </div>
    );
  }

  if (!rec) {
    return (
      <div className="page-pad mx-auto" style={{ maxWidth: 800, paddingTop: 60, textAlign: 'center' }}>
        <p style={{ fontSize: 15, color: F.text }}>{error || t('That creator could not be found.')}</p>
        <button onClick={onBack} style={{
          marginTop: S[4], height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill,
          background: F.primary, border: 'none', color: F.onPrimary,
          fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>
          {t('Back to creators')}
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
      <button
        onClick={onBack}
        style={{
          justifySelf: 'start', background: 'none', border: 'none', cursor: 'pointer',
          color: F.dim, fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', gap: 6, padding: 0,
        }}
      >
        <BackCircle /> {t('Creators')}
      </button>

      {/* ── Head ── */}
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
            {str(rec, C.name) || t('Unnamed creator')}
          </motion.h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: S[2],
                        flexWrap: 'wrap', marginTop: S[2] }}>
            {str(rec, C.status) && (
              <Chip tone={creatorStatusTone(str(rec, C.status))}>{t(str(rec, C.status))}</Chip>
            )}
            {handle && <span style={{ fontSize: 13.5, color: F.dim }}>@{handle}</span>}
            {str(rec, C.country) && (
              <span style={{ fontSize: 13.5, color: F.faint }}>{str(rec, C.country)}</span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: S[2], flexWrap: 'wrap' }}>
          {email && (
            <>
              <a
                href={`mailto:${email}`}
                style={{
                  height: 38, padding: `0 ${S[3]}px`, borderRadius: R.pill,
                  border: `1px solid ${F.line}`, color: F.dim, textDecoration: 'none',
                  fontSize: 13, fontWeight: 600, display: 'inline-flex',
                  alignItems: 'center', gap: 6,
                }}
              >
                <Mail size={14} strokeWidth={2} aria-hidden /> {t('Email')}
              </a>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(email);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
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
          {/* The page a BRAND sees. Nothing on this screen reaches it, and
              the address comes from the Signal account rather than the
              Airtable handle — see the note on `account` above. */}
          {account?.username && (
            <a
              href={`/kit/${account.username}`}
              target="_blank" rel="noreferrer"
              style={{
                height: 38, padding: `0 ${S[3]}px`, borderRadius: R.pill,
                border: `1px solid ${F.line}`, color: F.dim, textDecoration: 'none',
                fontSize: 13, fontWeight: 600, display: 'inline-flex',
                alignItems: 'center', gap: 6,
              }}
            >
              <ExternalLink size={14} strokeWidth={2} aria-hidden /> {t('Media kit')}
            </a>
          )}
          <button
            onClick={save}
            disabled={!dirty || saving}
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

      {error && (
        <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: 0 }}>{error}</p>
      )}

      {/* Whether this person actually has a Signal account. Said plainly,
          because "no media kit button" is otherwise indistinguishable from
          "the button is broken". */}
      {accountChecked && (
        <p style={{ fontSize: 12.5, color: F.faint, margin: 0 }}>
          {account
            ? <>{t('Signal account:')} <strong style={{ color: F.dim }}>@{account.username}</strong>
                {account.approval_status && account.approval_status !== 'approved'
                  && ` · ${t(account.approval_status)}`}</>
            : t('No Signal account yet — this creator is in the CRM only, so there is no media kit to open.')}
          {invite?.invited_at && (
            <> · {invite.status === 'joined' ? t('joined {date}', { date: new Date(invite.joined_at ?? invite.invited_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) })
                  : t('invited {date} — waiting for them to join', { date: new Date(invite.invited_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) })}</>
          )}
        </p>
      )}

      {/* Invite: a deliberate act, confirmed, and once-only (the server
          refuses a second invitation for this record). Being in the CRM
          never creates an account by itself. */}
      {accountChecked && !account && (!invite || invite.status === 'failed') && (
        <div style={{ display: 'flex', alignItems: 'center', gap: S[2], flexWrap: 'wrap' }}>
          {!confirmInvite ? (
            <button onClick={() => setConfirmInvite(true)} disabled={!email}
              title={email ? undefined : t('Add an email address to invite them')}
              style={{ minHeight: 38, padding: '0 16px', borderRadius: R.pill, border: `1px solid ${F.lineHi}`, background: 'transparent',
                       color: email ? F.text : F.faint, fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, cursor: email ? 'pointer' : 'default' }}>
              {invite?.status === 'failed' ? t('Try the invitation again') : t('Invite to Signal')}
            </button>
          ) : (
            <>
              <span style={{ fontSize: 13, color: F.dim }}>{t('Send a Signal invitation to')} <strong style={{ color: F.text }}>{email}</strong>?</span>
              <button disabled={inviting} onClick={async () => {
                if (!rec) return;
                setInviting(true);
                const r = await inviteCrmCreator(rec.id);
                setInviting(false); setConfirmInvite(false);
                if ('error' in r) { setError(r.error); toast(r.error, 'error'); return; }
                setInvite(r.invite);
                toast(r.already ? t('Already invited — nothing was sent twice') : r.invited ? t('Invitation sent to {email}', { email }) : t('Linked to their existing Signal account'));
                const a = await findSignalAccount({ airtableId: rec.id, email }).catch(() => null);
                if (a) setAccount(a);
              }}
                style={{ minHeight: 36, padding: '0 14px', borderRadius: R.pill, border: 'none', background: F.primary, color: F.onPrimary,
                         fontFamily: 'inherit', fontSize: 13, fontWeight: 700, cursor: inviting ? 'default' : 'pointer' }}>
                {inviting ? t('Sending…') : t('Send invitation')}
              </button>
              <button onClick={() => setConfirmInvite(false)} disabled={inviting}
                style={{ minHeight: 36, padding: '0 12px', borderRadius: R.pill, border: `1px solid ${F.line}`, background: 'transparent', color: F.dim, fontFamily: 'inherit', fontSize: 13, cursor: 'pointer' }}>
                {t('Cancel')}
              </button>
            </>
          )}
          {invite?.status === 'failed' && invite.last_error && <span style={{ fontSize: 12, color: 'var(--danger)' }}>{t('Last attempt: {error}', { error: invite.last_error })}</span>}
        </div>
      )}

      {/* ── Signal's working relationship — the editable half ── */}
      <Card title={t('Signal relationship')}>
        <div>
          <Label internal>{t('Creator status')}</Label>
          <select value={draft[C.status] ?? ''} onChange={e => set(C.status, e.target.value)}
                  style={{ ...field, cursor: 'pointer' }}>
            <option value="">{t('Not set')}</option>
            {CREATOR_STATUSES.map(s => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </div>
        <div>
          <Label internal>{t('Representation')}</Label>
          <input value={draft[C.representation] ?? ''}
                 onChange={e => set(C.representation, e.target.value)} style={field} />
        </div>
        <div>
          <Label internal>{t('Assigned manager')}</Label>
          <input value={draft[C.manager] ?? ''}
                 onChange={e => set(C.manager, e.target.value)} style={field} />
        </div>
        <div>
          <Label internal>{t('Last contact')}</Label>
          <input type="date" value={(draft[C.lastContact] ?? '').slice(0, 10)}
                 onChange={e => set(C.lastContact, e.target.value)} style={field} />
        </div>
        <div>
          <Label internal>{t('Next action')}</Label>
          <input value={draft[C.nextAction] ?? ''} placeholder={t('Send the agreement')}
                 onChange={e => set(C.nextAction, e.target.value)} style={field} />
        </div>
        <div>
          <Label internal>{t('Next action date')}</Label>
          <input type="date" value={(draft[C.nextActionDate] ?? '').slice(0, 10)}
                 onChange={e => set(C.nextActionDate, e.target.value)} style={field} />
        </div>
      </Card>

      <Card title={t('Commercial')}>
        <div>
          <Label>{t('Typical rate')}</Label>
          <input value={draft[C.typicalRate] ?? ''} inputMode="decimal"
                 onChange={e => set(C.typicalRate, e.target.value)} style={field} />
        </div>
        <div>
          <Label internal>{t('Minimum rate')}</Label>
          <input value={draft[C.minimumRate] ?? ''} inputMode="decimal"
                 onChange={e => set(C.minimumRate, e.target.value)} style={field} />
        </div>
        <div>
          {/* The record's own percentage is authoritative. Signal's banded
              rates (15 / 12.5 / 10) are guidance, not something this screen
              applies for you — a rate agreed at a different number must not
              be silently corrected. */}
          <Label internal>{t('Signal commission %')}</Label>
          <input value={draft[C.commissionPct] ?? ''} inputMode="decimal"
                 onChange={e => set(C.commissionPct, e.target.value)} style={field} />
        </div>
        <Read label={t('Previous brand deals')} value={str(rec, C.previousDeals)} />
      </Card>

      {/* ── Read-only: the creator's own information ── */}
      <Card title={t('Identity')}>
        <Read label={t('Email')} value={email} />
        <Read label={t('Handle')} value={handle && `@${handle}`} />
        <Read label={t('Country')} value={str(rec, C.country)} />
        <Read label={t('Niche')} value={str(rec, C.niche)} />
        <Read label={t('Profile URLs')} value={
          str(rec, C.profileUrls).split(/[\s,]+/).filter(Boolean).map((u, i) => (
            <a key={i} href={u.startsWith('http') ? u : `https://${u}`}
               target="_blank" rel="noreferrer"
               style={{ display: 'block', color: F.accentText, textDecoration: 'none', fontSize: 13.5 }}>
              {u.replace(/^https?:\/\//, '')}
            </a>
          ))
        } />
      </Card>

      <Card title={t('Audience')}>
        <Read label={t('Followers')} value={num(rec, C.followers)?.toLocaleString('en-GB')} />
        <Read label={t('Typical views')} value={num(rec, C.typicalViews)?.toLocaleString('en-GB')} />
        <Read label={t('Engagement')} value={str(rec, C.engagement)} />
        <Read label={t('Audience countries')} value={str(rec, C.audienceCountries)} />
      </Card>

      <Card title={t('What the creator wants')} cols={1}>
        <Read label={t('Dream brands')} value={str(rec, C.dreamBrands)} internal />
        <Read label={t('Brand exclusions')} value={str(rec, C.exclusions)} internal />
        <Read label={t('12-month goal')} value={str(rec, C.goal)} internal />
      </Card>

      <section style={{
        background: F.surface, border: `1px solid ${F.line}`,
        borderRadius: R.card, padding: S[5],
      }}>
        <Label internal>{t('Internal notes')}</Label>
        <textarea
          value={draft[C.notes] ?? ''}
          onChange={e => set(C.notes, e.target.value)}
          rows={6}
          placeholder={t('What Signal knows. Never shown to the creator or a brand.')}
          style={{ ...field, resize: 'vertical', lineHeight: 1.65 }}
        />
      </section>
    </motion.div>
  );
}
