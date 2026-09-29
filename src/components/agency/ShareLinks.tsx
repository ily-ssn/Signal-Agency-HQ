/**
 * Signal — share links for a campaign (staff).
 *
 * The staff half of migration 021. Mints the two links a brand gets sent, and
 * shows whether they have been opened.
 *
 * WHY THE VIEW COUNT IS ON SCREEN. It is the only signal staff get that a
 * brand has actually looked. "Sent on Tuesday, opened 4 times" and "sent on
 * Tuesday, never opened" lead to completely different follow-ups, and before
 * this the answer was unknowable.
 *
 * Revoking does not delete. The row is the record that this campaign was
 * shared on this date and opened this often; a revoked link is already dead
 * because the database ignores it.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Eye, Link2, Link2Off } from 'lucide-react';
import {
  createShareLink, getShareLinks, revokeShareLink, shareUrl,
  type ShareKind, type ShareLink,
} from '../../lib/db';
import { Card, Button } from '../shared/ui';
import { t, tk } from '../../lib/i18n';
import { confirmAction } from '../shared/Confirm';

interface Props { opportunityId: string }

const KIND_LABEL: Record<ShareKind, string> = {
  lineup: tk('Creator lineup'),
  review: tk('Content review'),
};

const KIND_BLURB: Record<ShareKind, string> = {
  lineup: tk('Who you are proposing. No fees, no commission, nobody who declined.'),
  review: tk('Work Signal has already approved, and a yes / ask-for-a-change on each.'),
};

function expiryNote(l: ShareLink): string {
  if (l.revoked_at) return t('Revoked');
  const days = Math.ceil((new Date(l.expires_at).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return t('Expired');
  return days === 1 ? t('Expires in {n} day', { n: days }) : t('Expires in {n} days', { n: days });
}

export default function ShareLinks({ opportunityId }: Props) {
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [busy, setBusy] = useState<ShareKind | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLinks(await getShareLinks(opportunityId));
  }, [opportunityId]);

  useEffect(() => { void load(); }, [load]);

  async function mint(kind: ShareKind) {
    setBusy(kind); setError('');
    const res = await createShareLink(opportunityId, kind);
    setBusy(null);
    if (!res.ok) { setError(res.error ?? t('That did not work.')); return; }
    await load();
    // Straight onto the clipboard: the only reason to mint one is to send it.
    if (res.token) void copy(shareUrl(kind, res.token), res.token);
  }

  async function copy(url: string, id: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
      setTimeout(() => setCopied(c => (c === id ? null : c)), 2000);
    } catch {
      // Clipboard access can be refused outright, and a silent no-op would
      // look like the button is broken.
      setError(t('Could not copy. Select the link and copy it by hand.'));
    }
  }

  async function revoke(l: ShareLink) {
    if (!await confirmAction({ title: t('Turn off this link?'), body: t('Anyone holding it loses access immediately.'), confirmLabel: t('Turn off'), danger: true })) return;
    if (await revokeShareLink(l.id)) await load();
    else setError(t('That did not save.'));
  }

  const live = links.filter(l => !l.revoked_at && new Date(l.expires_at) > new Date());

  return (
    <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
        {t('Share with the brand')}
      </h3>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 var(--s-4)', lineHeight: 1.6 }}>
        {t('A link the brand can open without an account. It shows only what is listed below — the database will not serve anything else through it.')}
      </p>

      {error && (
        <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: '0 0 var(--s-3)' }}>
          {error}
        </p>
      )}

      <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap', marginBottom: live.length ? 'var(--s-4)' : 0 }}>
        {(['lineup', 'review'] as ShareKind[]).map(kind => (
          <Button key={kind} tone="secondary" onClick={() => void mint(kind)} disabled={busy !== null}>
            <Link2 size={14} strokeWidth={2} aria-hidden />
            {busy === kind ? t('Creating…') : kind === 'lineup' ? t('New creator lineup link') : t('New content review link')}
          </Button>
        ))}
      </div>

      {live.length > 0 && (
        <div style={{ display: 'grid', gap: 'var(--s-2)' }}>
          {live.map(l => {
            const url = shareUrl(l.kind, l.token);
            return (
              <div
                key={l.id}
                style={{
                  padding: 'var(--s-3)', background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {t(KIND_LABEL[l.kind])}
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>{expiryNote(l)}</span>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    fontSize: 11.5, color: l.view_count > 0 ? 'var(--accent-text)' : 'var(--text-faint)',
                  }}>
                    <Eye size={12} strokeWidth={2} aria-hidden />
                    {l.view_count === 0 ? t('Not opened yet') : t('Opened {n}×', { n: l.view_count })}
                  </span>
                </div>

                <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: '4px 0 8px', lineHeight: 1.5 }}>
                  {t(KIND_BLURB[l.kind])}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
                  <code style={{
                    flex: '1 1 220px', minWidth: 0, fontSize: 11.5, padding: '7px 9px',
                    background: 'var(--bg-surface)', border: '1px solid var(--border)',
                    borderRadius: 'var(--r-sm)', color: 'var(--text-secondary)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {url}
                  </code>
                  <Button tone="ghost" onClick={() => void copy(url, l.id)}>
                    {copied === l.id
                      ? <><Check size={14} strokeWidth={2.4} aria-hidden />{t('Copied')}</>
                      : <><Copy size={14} strokeWidth={2} aria-hidden />{t('Copy')}</>}
                  </Button>
                  <Button tone="ghost" onClick={() => void revoke(l)}>
                    <Link2Off size={14} strokeWidth={2} aria-hidden />
                    {t('Turn off')}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
