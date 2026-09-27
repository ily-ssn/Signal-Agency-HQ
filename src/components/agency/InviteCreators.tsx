/**
 * Signal — invite creators to a campaign.
 *
 * WHY THIS EXISTS. `inviteCreatorToOpportunity` was written, given RLS and a
 * notification, and then never called by anything. It was the last piece of
 * dead code in the matching flow: staff could see who had responded to a
 * campaign, but had no way to ask anybody in the first place.
 *
 * That made the whole demand-first model unreachable through the UI. Signal
 * sources creators backwards from a real brief — so the ability to go and
 * invite them IS the model, not a convenience on top of it.
 *
 * Anyone already on the campaign is filtered out, so the list only ever shows
 * people it is still useful to contact. Inviting the same creator twice is
 * harmless at the database level (the insert upserts), but showing them again
 * invites the mistake.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Search, Send, X } from 'lucide-react';
import type { Profile } from '../../types';
import { SIGNAL_STAGE_LABEL } from '../../types';
import { getInvitableCreators, inviteCreatorToOpportunity } from '../../lib/db';
import { Card, Button, Skeleton } from '../shared/ui';
import { t } from '../../lib/i18n';

interface Props {
  opportunityId: string;
  campaignTitle: string;
  user: Profile;
  /** Creator ids already invited, interested or shortlisted. */
  exclude: Set<string>;
  onDone: () => void;
  onCancel: () => void;
}

const FIELD: React.CSSProperties = {
  width: '100%', minHeight: 48, boxSizing: 'border-box',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', padding: '0 13px 0 38px', fontSize: 16,
  color: 'var(--text-primary)', fontFamily: 'inherit', outline: 'none',
  caretColor: 'var(--accent)',
};

function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

function reachOf(c: Profile): number {
  return Math.max(c.instagram_followers ?? 0, c.tiktok_followers ?? 0, c.youtube_subscribers ?? 0);
}

function compact(n: number): string {
  if (!n) return '—';
  return new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export default function InviteCreators({
  opportunityId, campaignTitle, user, exclude, onDone, onCancel,
}: Props) {
  const [search, setSearch] = useState('');
  const [all, setAll] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(0);

  const load = useCallback(async (term: string) => {
    setLoading(true);
    setAll(await getInvitableCreators(term));
    setLoading(false);
  }, []);

  useEffect(() => { void load(''); }, [load]);

  // Debounced: a query per keystroke would hammer the database and, worse,
  // land out of order so the list flickers back to an earlier term.
  useEffect(() => {
    const t = setTimeout(() => { void load(search); }, 300);
    return () => clearTimeout(t);
  }, [search, load]);

  const candidates = useMemo(
    () => all.filter(c => !exclude.has(c.id)),
    [all, exclude],
  );

  function toggle(id: string) {
    setPicked(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  async function send() {
    if (picked.size === 0) return;
    setBusy(true); setError('');

    // Sequential, not Promise.all: each invitation raises a notification and
    // an audit row, and a partial failure should say HOW MANY went out rather
    // than leaving it ambiguous.
    let ok = 0;
    let firstError = '';
    for (const id of picked) {
      const res = await inviteCreatorToOpportunity(opportunityId, id, user, message.trim() || undefined);
      if (res.ok) ok += 1;
      else if (!firstError) firstError = res.reason ?? t('That invitation was refused.');
    }
    setBusy(false);
    setSent(ok);

    if (ok === picked.size) { onDone(); return; }
    setError(
      ok === 0
        ? firstError
        : `${t('{ok} of {total} invitations sent.', { ok, total: picked.size })} ${firstError}`,
    );
  }

  return (
    <Card style={{ padding: 'var(--s-5)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--s-3)', marginBottom: 'var(--s-4)' }}>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            {t('Invite creators')}
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 0', lineHeight: 1.6 }}>
            {t('They get a notification and can register interest. An invitation is not a commitment on either side.')}
          </p>
        </div>
        <Button tone="ghost" onClick={onCancel} aria-label={t('Close')}>
          <X size={15} aria-hidden />
        </Button>
      </div>

      {error && (
        <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: '0 0 var(--s-3)', lineHeight: 1.5 }}>
          {error}
        </p>
      )}

      <div style={{ position: 'relative', marginBottom: 'var(--s-4)' }}>
        <Search
          size={15} strokeWidth={2} aria-hidden
          style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
        />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('Search by name, handle or niche')}
          aria-label={t('Search creators')}
          style={FIELD}
        />
      </div>

      {loading ? (
        <div style={{ display: 'grid', gap: 'var(--s-2)' }}>
          {[0, 1, 2].map(i => <Skeleton key={i} h={56} />)}
        </div>
      ) : candidates.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: 0, lineHeight: 1.6 }}>
          {search.trim()
            ? t('Nobody matches that.')
            : t('Everyone on the roster is already on this campaign. Approve more applications, or source someone new.')}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--s-2)', maxHeight: 340, overflowY: 'auto' }}>
          {candidates.map(c => {
            const on = picked.has(c.id);
            return (
              <button
                key={c.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(c.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 'var(--s-3)', textAlign: 'left',
                  width: '100%', minHeight: 56, padding: 'var(--s-3)',
                  borderRadius: 'var(--r-md)', cursor: 'pointer', fontFamily: 'inherit',
                  background: on ? 'var(--accent-dim)' : 'var(--bg-surface)',
                  border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                  transition: 'background-color 150ms, border-color 150ms',
                }}
              >
                <span aria-hidden style={{
                  width: 34, height: 34, flexShrink: 0, borderRadius: 'var(--r-md)',
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)', overflow: 'hidden',
                }}>
                  {c.avatar_url
                    ? <img src={c.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : initials(c.full_name)}
                </span>

                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {c.full_name}
                  </span>
                  <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {(c.niches?.length ? c.niches.join(', ') : c.niche) ?? t('No niche set')}
                    {' · '}{t('{n} reach', { n: compact(reachOf(c)) })}
                    {c.signal_stage && ` · ${t(SIGNAL_STAGE_LABEL[c.signal_stage])}`}
                  </span>
                </span>

                {on && <Check size={16} strokeWidth={2.4} aria-hidden style={{ color: 'var(--accent-text)', flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}

      {picked.size > 0 && (
        <div style={{ marginTop: 'var(--s-4)', paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)' }}>
          <label
            htmlFor="invite-message"
            style={{
              display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
              textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
            }}
          >
            {t('A note with the invitation')}
          </label>
          <textarea
            id="invite-message"
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder={t('Why you thought of them for {campaign}. Optional, but it is the difference between an invitation and a mailshot.', { campaign: campaignTitle })}
            style={{
              width: '100%', minHeight: 76, boxSizing: 'border-box', resize: 'vertical',
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)', padding: '10px 12px',
              fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-primary)',
              outline: 'none', fontFamily: 'inherit',
            }}
          />
          <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
            <Button onClick={() => void send()} disabled={busy}>
              <Send size={14} strokeWidth={2} aria-hidden />
              {busy
                ? (sent > 0 ? t('Sending ({sent}/{total})…', { sent, total: picked.size }) : t('Sending…'))
                : (picked.size === 1 ? t('Invite {n} creator', { n: picked.size }) : t('Invite {n} creators', { n: picked.size }))}
            </Button>
            <Button tone="ghost" onClick={() => setPicked(new Set())} disabled={busy}>
              {t('Clear')}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
