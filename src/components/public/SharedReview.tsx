/**
 * Signal — content review, as a brand sees it.
 *
 * The other half of the managed middle: work comes back, and the brand says
 * yes or asks for a change. Without this, a staff member relayed both
 * directions by hand and the verdict lived in somebody's inbox.
 *
 * TWO GATES WORTH KNOWING ABOUT, both enforced in the database (021):
 *
 *   1. Only work Signal has ALREADY approved appears here. A brand never sees
 *      a draft Signal would itself have sent back, so Signal's review stays
 *      worth something.
 *   2. A verdict here writes `brand_status`, never `status`. The brand's
 *      opinion and Signal's are separate fields on purpose — a brand asking
 *      for a change does not retract Signal's approval, it starts a round.
 *
 * The decision is recorded optimistically and reverted if the write is
 * refused, because a token can expire between loading this page and pressing
 * the button, and silently showing "approved" for something that did not save
 * is the exact failure this codebase keeps finding.
 */

import React, { useEffect, useState } from 'react';
import { Check, ExternalLink, RotateCcw } from 'lucide-react';
import {
  decideSharedReview, getSharedReview,
  type SharedSubmission, type SharedReview as Review,
} from '../../lib/db';
import { BrandPage, BrandLinkDead, BrandLoading, initialsOf } from './BrandPageShell';
import { t } from '../../lib/i18n';

const BTN: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 44,
  padding: '0 16px', borderRadius: 'var(--r-md)', fontSize: 13.5, fontWeight: 700,
  fontFamily: 'inherit', cursor: 'pointer', border: '1px solid transparent',
};

function verdictLabel(s: SharedSubmission['brand_status']): string | null {
  if (s === 'approved') return t('You approved this');
  if (s === 'revision_requested') return t('You asked for a change');
  return null;
}

function SubmissionCard({
  item, token, onChanged,
}: {
  item: SharedSubmission;
  token: string;
  onChanged: (id: string, status: SharedSubmission['brand_status']) => void;
  key?: React.Key;
}) {
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const decided = verdictLabel(item.brand_status);

  async function decide(decision: 'approved' | 'revision_requested') {
    if (decision === 'revision_requested' && !note.trim()) {
      setError(t('Say what needs to change — the creator only sees this note.'));
      return;
    }
    setBusy(true); setError('');
    const previous = item.brand_status;
    onChanged(item.id, decision);            // optimistic
    const ok = await decideSharedReview(token, item.id, decision, note.trim() || undefined);
    setBusy(false);
    if (!ok) {
      onChanged(item.id, previous);          // and back again
      setError(t('That did not save. The link may have expired — ask Signal for a new one.'));
      return;
    }
    setOpen(false);
  }

  return (
    <article style={{
      padding: 'var(--s-4)', background: 'var(--bg-surface)',
      border: '1px solid var(--border)', borderRadius: 'var(--r-lg)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-3)' }}>
        <div aria-hidden style={{
          width: 36, height: 36, flexShrink: 0, borderRadius: 'var(--r-md)', overflow: 'hidden',
          background: 'var(--bg-elevated)', border: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)',
        }}>
          {item.avatar_url
            ? <img src={item.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : initialsOf(item.creator)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            {item.creator}
          </h2>
          {item.version != null && item.version > 1 && (
            <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: '2px 0 0' }}>
              {t('Version {n}', { n: item.version })}
            </p>
          )}
        </div>
      </div>

      {item.caption && (
        <p style={{
          fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-secondary)',
          margin: '12px 0 0', whiteSpace: 'pre-wrap',
        }}>
          {item.caption}
        </p>
      )}

      {item.content_url && (
        <a
          href={item.content_url}
          target="_blank"
          // The URL is creator-supplied and this page is public, so neither
          // the opener reference nor the referrer travels with it.
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44,
            fontSize: 13.5, fontWeight: 700, color: 'var(--accent-text)', marginTop: 4,
          }}
        >
          {t('View the content')}
          <ExternalLink size={13} strokeWidth={2} aria-hidden />
        </a>
      )}

      {error && (
        <p role="alert" style={{ fontSize: 12.5, color: 'var(--danger)', margin: '8px 0 0', lineHeight: 1.5 }}>
          {error}
        </p>
      )}

      {decided ? (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, marginTop: 'var(--s-3)',
          paddingTop: 'var(--s-3)', borderTop: '1px solid var(--border)',
        }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{decided}</span>
          <button
            type="button"
            onClick={() => { onChanged(item.id, null); setOpen(true); }}
            style={{ ...BTN, minHeight: 32, padding: '0 10px', background: 'transparent', color: 'var(--text-faint)', fontWeight: 600 }}
          >
            {t('Change')}
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 'var(--s-3)', paddingTop: 'var(--s-3)', borderTop: '1px solid var(--border)' }}>
          {open && (
            <>
              <label
                htmlFor={`note-${item.id}`}
                style={{
                  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
                  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
                }}
              >
                {t('What needs to change')}
              </label>
              <textarea
                id={`note-${item.id}`}
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t('Be specific — this goes straight to the creator.')}
                style={{
                  width: '100%', minHeight: 80, boxSizing: 'border-box', resize: 'vertical',
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  borderRadius: 'var(--r-md)', padding: '10px 12px', marginBottom: 'var(--s-3)',
                  fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-primary)',
                  outline: 'none', fontFamily: 'inherit',
                }}
              />
            </>
          )}

          <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide('approved')}
              style={{ ...BTN, background: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <Check size={15} strokeWidth={2.4} aria-hidden />
              {busy ? t('Saving…') : t('Approve')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => (open ? void decide('revision_requested') : setOpen(true))}
              style={{
                ...BTN, background: 'var(--bg-elevated)',
                borderColor: 'var(--border)', color: 'var(--text-primary)',
              }}
            >
              <RotateCcw size={14} strokeWidth={2} aria-hidden />
              {open ? t('Send this back') : t('Ask for a change')}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export default function SharedReviewPage() {
  const token = window.location.pathname.split('/review/')[1]?.split('/')[0] ?? '';
  const [data, setData] = useState<Review | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'dead'>('loading');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await getSharedReview(token);
      if (cancelled) return;
      if (!res) { setState('dead'); return; }
      setData(res);
      setState('ok');
    })();
    return () => { cancelled = true; };
  }, [token]);

  function applyVerdict(id: string, status: SharedSubmission['brand_status']) {
    setData(d => (d ? {
      ...d,
      submissions: d.submissions.map(s => (s.id === id ? { ...s, brand_status: status } : s)),
    } : d));
  }

  if (state === 'loading') return <BrandLoading />;
  if (state === 'dead' || !data) return <BrandLinkDead />;

  const submissions = data.submissions ?? [];
  const outstanding = submissions.filter(s => !s.brand_status).length;

  return (
    <BrandPage title={data.campaign.title} subtitle={data.campaign.description}>
      <p style={{
        fontSize: 12.5, color: 'var(--text-faint)', margin: '0 0 var(--s-4)',
        letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 700,
      }}>
        {submissions.length === 0
          ? t('Nothing to review yet')
          : outstanding === 0
            ? t('All reviewed')
            : t('{n} awaiting your review', { n: outstanding })}
      </p>

      {submissions.length === 0 ? (
        <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--text-secondary)', margin: 0 }}>
          {t('Nothing has come through for approval yet. Work appears here once Signal has checked it against the brief — the link stays the same, so it is worth keeping.')}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
          {submissions.map(s => (
            <SubmissionCard key={s.id} item={s} token={token} onChanged={applyVerdict} />
          ))}
        </div>
      )}
    </BrandPage>
  );
}
