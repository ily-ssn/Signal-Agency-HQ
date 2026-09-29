/**
 * Small staff-only pieces shared across the management pages:
 *
 *   SavedReplyPicker  insert a team reply into a message box, or save one
 *   TypeToConfirm     the name must be typed before something permanent runs
 *   LastChanged       "Last changed by Eirine, 2 hours ago"
 *   CreatorTimeline   one creator's history across every table
 *   EmailDelivery     emails that failed, with a resend
 *   BulkBar           the bar that appears when rows are selected
 */
import { fmtDateTime } from '../../lib/clock';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BookmarkPlus, MessageSquareText, Trash2, RotateCw, History, Mail } from 'lucide-react';
import {
  getSavedReplies, saveReply, deleteReply, fillReply, getLastChange, getCreatorTimeline, describeTimeline,
  getEmailDelivery, resendEmail, templateName, queuesChanged,
  getAirtableSync, retryAirtableSync, describeSync,
  type SavedReply, type LastChange, type TimelineEntry, type EmailRow, type AirtableSyncRow,
} from '../../lib/admin';
import { relTime } from '../../lib/relTime';
import { toast } from '../shared/Toaster';
import { t, tk } from '../../lib/i18n';

const chip: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 12px', borderRadius: 'var(--r-pill)',
  border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text-secondary)',
  fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
};

// ── Saved replies ────────────────────────────────────────────────────────────
export function SavedReplyPicker({ current, name, onInsert }: { current: string; name?: string | null; onInsert: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [replies, setReplies] = useState<SavedReply[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (replies === null) void getSavedReplies().then(setReplies);
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open, replies]);

  async function save() {
    try {
      const r = await saveReply(title, current);
      setReplies(prev => [...(prev ?? []), r].sort((a, b) => a.title.localeCompare(b.title)));
      setSaving(false); setTitle('');
      toast(t('Saved for the whole team'));
    } catch (e) { toast((e as Error).message, 'error'); }
  }

  async function remove(r: SavedReply) {
    setReplies(prev => (prev ?? []).filter(x => x.id !== r.id));
    try { await deleteReply(r.id); toast(t('Removed “{title}”', { title: r.title })); }
    catch (e) { setReplies(prev => [...(prev ?? []), r]); toast((e as Error).message, 'error'); }
  }

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
      <button type="button" style={chip} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="listbox">
        <MessageSquareText size={13} aria-hidden /> {t('Saved replies')}
      </button>
      {current.trim().length > 0 && !saving && (
        <button type="button" style={chip} onClick={() => setSaving(true)}>
          <BookmarkPlus size={13} aria-hidden /> {t('Save this reply')}
        </button>
      )}
      {saving && (
        <form onSubmit={e => { e.preventDefault(); if (title.trim()) void save(); }} style={{ display: 'inline-flex', gap: 6 }}>
          <input autoFocus value={title} onChange={e => setTitle(e.target.value)} maxLength={80} placeholder={t('Name it, e.g. Missing rate card')}
            aria-label={t('Name for this saved reply')}
            style={{ minHeight: 32, padding: '0 10px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border-hi)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'inherit', width: 220 }} />
          <button type="submit" style={{ ...chip, color: 'var(--accent-text)' }} disabled={!title.trim()}>{t('Save')}</button>
          <button type="button" style={chip} onClick={() => { setSaving(false); setTitle(''); }}>{t('Cancel')}</button>
        </form>
      )}
      {open && (
        <div role="listbox" aria-label={t('Saved replies')} style={{
          position: 'absolute', top: 38, left: 0, zIndex: 'var(--z-popover)', width: 'min(360px, 85vw)', maxHeight: 320, overflowY: 'auto',
          borderRadius: 'var(--r-inner)', background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)', boxShadow: 'var(--lt-shadow-pop, 0 16px 40px rgba(0,0,0,0.35))', padding: 6,
        }}>
          {replies === null && <p style={{ margin: 0, padding: 12, fontSize: 13, color: 'var(--text-faint)' }}>{t('Loading…')}</p>}
          {replies?.length === 0 && (
            <p style={{ margin: 0, padding: 12, fontSize: 13, color: 'var(--text-faint)', lineHeight: 1.5 }}>
              {t('No saved replies yet. Write one in the box, then “Save this reply”. Use {token} and it fills in for each creator.', { token: '{first_name}' })}
            </p>
          )}
          {replies?.map(r => (
            <div key={r.id} role="option" aria-selected={false} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, borderRadius: 'var(--r-inner)' }}>
              <button type="button" onClick={() => { onInsert(fillReply(r.body, name)); setOpen(false); }}
                style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: '8px 10px', borderRadius: 'var(--r-inner)', fontFamily: 'inherit' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-surface)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'none')}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{r.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 280 }}>{r.body}</div>
              </button>
              <button type="button" onClick={() => void remove(r)} aria-label={t('Remove saved reply {title}', { title: r.title })}
                style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 10 }}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Type to confirm ──────────────────────────────────────────────────────────
/** Case-insensitive, whitespace-tolerant: this guards against a slip, not a typo. */
export function confirmMatches(typed: string, phrase: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  return norm(phrase).length > 0 && norm(typed) === norm(phrase);
}

export function TypeToConfirm({ phrase, value, onChange }: { phrase: string; value: string; onChange: (v: string) => void }) {
  return (
    <label style={{ display: 'grid', gap: 6, margin: '0 0 var(--s-3)', fontSize: 13, color: 'var(--text-secondary)' }}>
      <span>{t('Type')} <strong style={{ color: 'var(--text-primary)' }}>{phrase}</strong> {t('to confirm')}</span>
      <input value={value} onChange={e => onChange(e.target.value)} autoComplete="off" spellCheck={false}
        style={{ minHeight: 40, padding: '0 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border-hi)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14, fontFamily: 'inherit', maxWidth: 360 }} />
    </label>
  );
}

// ── Changed by ───────────────────────────────────────────────────────────────
export function LastChanged({ entityType, entityId, refreshKey }: { entityType: string; entityId?: string | null; refreshKey?: unknown }) {
  const [c, setC] = useState<LastChange | null>(null);
  useEffect(() => {
    let live = true;
    if (entityId) void getLastChange(entityType, entityId).then(x => { if (live) setC(x); });
    return () => { live = false; };
  }, [entityType, entityId, refreshKey]);
  if (!c) return null;
  return (
    <span title={fmtDateTime(c.at)} style={{ fontSize: 12, color: 'var(--text-faint)' }}>
      {t('{action} by {name}, {when}', { action: describeTimeline({ kind: c.action, detail: {} }), name: c.by ?? t('a former team member'), when: relTime(c.at) })}
    </span>
  );
}

// ── Timeline ─────────────────────────────────────────────────────────────────
export function CreatorTimeline({ creatorId, limit = 40 }: { creatorId: string; limit?: number }) {
  const [rows, setRows] = useState<TimelineEntry[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    void getCreatorTimeline(creatorId, all ? 500 : limit).then(r => { if (live) setRows(r); });
    return () => { live = false; };
  }, [creatorId, all, limit]);

  return (
    <section aria-label={t('History')}>
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)', margin: '0 0 var(--s-3)' }}>
        <History size={13} aria-hidden /> {t('History')}
      </h3>
      {rows === null && <div className="skeleton" style={{ height: 80, borderRadius: 'var(--r-inner)' }} />}
      {rows?.length === 0 && (
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-faint)' }}>
          {t('Nothing recorded yet. Decisions, emails, submissions and campaign moves appear here as they happen.')}
        </p>
      )}
      {rows && rows.length > 0 && (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 0 }}>
          {rows.map((r, i) => (
            <li key={i} style={{ display: 'grid', gridTemplateColumns: '12px 1fr auto', gap: 10, alignItems: 'baseline', padding: '7px 0', borderBottom: i < rows.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <span aria-hidden style={{ width: 7, height: 7, borderRadius: 'var(--r-pill)', background: r.actor ? 'var(--accent)' : 'var(--text-faint)', transform: 'translateY(-1px)' }} />
              <span style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>
                {describeTimeline(r)}
                {r.actor && <span style={{ color: 'var(--text-faint)' }}> · {r.actor}</span>}
              </span>
              <time dateTime={r.at} title={fmtDateTime(r.at)} style={{ fontSize: 12, color: 'var(--text-faint)', whiteSpace: 'nowrap' }}>{relTime(r.at)}</time>
            </li>
          ))}
        </ol>
      )}
      {rows && rows.length >= limit && !all && (
        <button type="button" style={{ ...chip, marginTop: 10 }} onClick={() => setAll(true)}>{t('Show everything')}</button>
      )}
    </section>
  );
}

// ── Email delivery ───────────────────────────────────────────────────────────
const STATUS_LABEL: Record<EmailRow['status'], string> = { queued: tk('Queued'), sending: tk('Sending'), sent: tk('Sent'), failed: tk('Retrying'), dead: tk('Not delivered') };

export function EmailDelivery() {
  const [filter, setFilter] = useState<'problems' | 'all'>('problems');
  const [rows, setRows] = useState<EmailRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => { void getEmailDelivery(filter).then(setRows); };
  useEffect(load, [filter]);

  async function resend(r: EmailRow) {
    setBusy(r.id);
    try {
      const ok = await resendEmail(r.id);
      toast(ok ? t('Queued again for {name}', { name: r.to_name ?? t('the recipient') }) : t('That email had already gone'), ok ? 'ok' : 'info');
      queuesChanged(); load();
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(null);
  }

  return (
    <section aria-label={t('Email delivery')} style={{ borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--bg-surface)', padding: 'var(--s-5)', marginBottom: 'var(--s-5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 'var(--s-3)' }}>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
          <Mail size={15} aria-hidden /> {t('Email delivery')}
        </h2>
        <div role="tablist" style={{ display: 'inline-flex', gap: 4 }}>
          {(['problems', 'all'] as const).map(f => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              style={{ ...chip, background: filter === f ? 'var(--accent-dim)' : chip.background, color: filter === f ? 'var(--text-primary)' : chip.color }}>
              {f === 'problems' ? t('Problems') : t('Recent')}
            </button>
          ))}
        </div>
      </div>
      {rows === null && <div className="skeleton" style={{ height: 60, borderRadius: 'var(--r-inner)' }} />}
      {rows?.length === 0 && (
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-faint)' }}>
          {filter === 'problems' ? t('Every email has been delivered. Failures appear here with a button to send them again.') : t('No emails sent yet.')}
        </p>
      )}
      {rows && rows.length > 0 && (
        <div style={{ display: 'grid' }}>
          {rows.map((r, i) => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1px solid var(--border)' : 'none', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {templateName(r.template)} <span style={{ fontWeight: 500, color: 'var(--text-faint)' }}>{t('to {name}', { name: r.to_name ?? t('a brand or former account') })}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                  {relTime(r.sent_at ?? r.created_at)}{r.attempts > 1 ? ` · ${t('{n} attempts', { n: r.attempts })}` : ''}{r.last_error ? ` · ${r.last_error.slice(0, 120)}` : ''}
                </div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: r.status === 'dead' ? 'var(--danger)' : r.status === 'failed' ? 'var(--warning)' : r.status === 'sent' ? 'var(--success)' : 'var(--text-faint)' }}>
                {t(STATUS_LABEL[r.status])}
              </span>
              {(r.status === 'dead' || r.status === 'failed') && (
                <button type="button" style={chip} onClick={() => void resend(r)} disabled={busy === r.id}>
                  <RotateCw size={13} aria-hidden /> {busy === r.id ? t('Queuing…') : t('Send again')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ── Airtable write-back ──────────────────────────────────────────────────────
/**
 * Signal decisions written back to the linked Airtable Creator record. Shown
 * only when something needs a person: updates that failed five times.
 * "Recent" shows everything, including what was skipped and why.
 */
export function AirtableSyncPanel() {
  const [filter, setFilter] = useState<'problems' | 'all'>('problems');
  const [rows, setRows] = useState<AirtableSyncRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => { void getAirtableSync(filter).then(setRows); };
  useEffect(load, [filter]);
  if (filter === 'problems' && rows && rows.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-faint)' }}>
        {t('Airtable write-back: nothing failed.')}{' '}
        <button type="button" onClick={() => setFilter('all')} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent-text)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5 }}>{t('See recent updates')}</button>
      </p>
    );
  }
  async function retry(r: AirtableSyncRow) {
    setBusy(r.id);
    try { await retryAirtableSync(r.id); toast(t('Queued again for {name}', { name: r.creator_name ?? t('the creator') })); queuesChanged(); load(); }
    catch (e) { toast((e as Error).message, 'error'); }
    setBusy(null);
  }
  const label: Record<AirtableSyncRow['status'], string> = { queued: t('Queued'), sending: t('Writing'), done: t('Written'), skipped: t('Not needed'), failed: t('Retrying'), dead: t('Failed') };
  return (
    <section aria-label={t('Airtable write-back')} style={{ borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--bg-surface)', padding: 'var(--s-5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 'var(--s-3)' }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Airtable write-back')}</h2>
        <div role="tablist" style={{ display: 'inline-flex', gap: 4 }}>
          {(['problems', 'all'] as const).map(f => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              style={{ ...chip, background: filter === f ? 'var(--accent-dim)' : chip.background, color: filter === f ? 'var(--text-primary)' : chip.color }}>
              {f === 'problems' ? t('Problems') : t('Recent')}
            </button>
          ))}
        </div>
      </div>
      {rows === null && <div className="skeleton" style={{ height: 48, borderRadius: 'var(--r-inner)' }} />}
      {rows?.length === 0 && <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-faint)' }}>{t('Nothing written back yet. Only creators linked to an Airtable record are synced.')}</p>}
      {rows?.map((r, i) => (
        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1px solid var(--border)' : 'none', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
              {r.creator_name ?? t('A creator')} <span style={{ fontWeight: 500, color: 'var(--text-faint)' }}>· {describeSync(r)}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>
              {r.reason} · {relTime(r.done_at ?? r.created_at)}{r.last_error ? ` · ${r.last_error}` : r.result ? ` · ${r.result}` : ''}
            </div>
          </div>
          <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: r.status === 'dead' ? 'var(--danger)' : r.status === 'failed' ? 'var(--warning)' : r.status === 'done' ? 'var(--success)' : 'var(--text-faint)' }}>
            {label[r.status]}
          </span>
          {(r.status === 'dead' || r.status === 'failed') && (
            <button type="button" style={chip} onClick={() => void retry(r)} disabled={busy === r.id}>
              <RotateCw size={13} aria-hidden /> {busy === r.id ? t('Queuing…') : t('Retry')}
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

// ── Bulk selection bar ───────────────────────────────────────────────────────
export function BulkBar({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <div role="region" aria-label={t('Bulk actions')} style={{
      position: 'sticky', bottom: 16, zIndex: 'var(--z-sticky)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
      margin: 'var(--s-3) 0', padding: '10px 14px', borderRadius: 'var(--r-inner)', background: 'var(--bg-elevated)',
      border: '1px solid var(--border-hi)', boxShadow: 'var(--lt-shadow-pop, 0 12px 32px rgba(0,0,0,0.35))',
    }}>
      <strong style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>{t('{count} selected', { count })}</strong>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flex: 1 }}>{children}</div>
      <button type="button" style={chip} onClick={onClear}>{t('Clear')}</button>
    </div>
  );
}

export const bulkButton = chip;
