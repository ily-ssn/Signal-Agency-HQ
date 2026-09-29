/**
 * Removing somebody — one panel, used from the applications list and from
 * the roster, so "delete an old application" and "take someone off the
 * roster" behave the same way and say the same thing.
 *
 *   · No account behind the row (an old application from before sign-up was
 *     required): the row is deleted.
 *   · An account, on no campaign: the account is deleted — sign-in, profile
 *     and application. They can apply again from scratch.
 *   · On a campaign: NOT deleted. Their fees, payouts and content hang off
 *     that account. They can be marked inactive instead, which keeps the
 *     history and takes them out of the active roster.
 *
 * One person at a time, typed confirmation. No bulk version, by design.
 */
import { useState } from 'react';
import { Trash2, UserMinus } from 'lucide-react';
import { removeCreatorAccount, staffDeleteOrphanApplication, setSignalStage } from '../../lib/db';
import { Button } from '../shared/ui';
import { TypeToConfirm, confirmMatches } from './adminKit';
import { queuesChanged } from '../../lib/admin';
import { toast } from '../shared/Toaster';
import WhyTip from './WhyTip';
import { t } from '../../lib/i18n';

export default function RemoveCreator({ name, userId, applicationId, campaigns, staffId, onRemoved, onCancel }: {
  name: string;
  userId: string | null;
  /** Needed only when there is no account: the application row to delete. */
  applicationId?: string | null;
  /** How many campaigns they are on. Unknown (undefined) lets the server decide. */
  campaigns?: number;
  staffId: string;
  onRemoved: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const phrase = name.trim() || 'delete';
  const onCampaigns = (campaigns ?? 0) > 0;

  async function remove() {
    setBusy(true); setError('');
    const res = userId
      ? await removeCreatorAccount(userId)
      : applicationId ? await staffDeleteOrphanApplication(applicationId) : { ok: false, reason: t('Nothing to delete.') };
    setBusy(false);
    if (!res.ok) { setError(res.reason ?? t('That was not deleted.')); return; }
    queuesChanged();
    toast(t('{name} removed', { name: name || t('Application') }));
    onRemoved();
  }

  async function inactive() {
    if (!userId) return;
    setBusy(true); setError('');
    const res = await setSignalStage(userId, 'inactive', staffId);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return; }
    toast(t('{name} marked inactive', { name }));
    onRemoved();
  }

  const p = { fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 var(--s-3)', lineHeight: 1.6 } as const;

  return (
    <div role="group" aria-label={t('Remove {name}', { name })} style={{
      padding: 'var(--s-4)', borderRadius: 'var(--r-inner)', border: '1px solid color-mix(in srgb, var(--danger) 30%, transparent)',
      background: 'color-mix(in srgb, var(--danger) 6%, var(--bg-surface))',
    }}>
      {onCampaigns ? (
        <>
          <p style={p}>
            {campaigns === 1
              ? t('{name} is on {n} campaign, so their account can’t be deleted — their fees, payouts and content belong to it. Mark them inactive instead: their history stays, and they drop out of the active roster.', { name, n: campaigns })
              : t('{name} is on {n} campaigns, so their account can’t be deleted — their fees, payouts and content belong to it. Mark them inactive instead: their history stays, and they drop out of the active roster.', { name, n: campaigns })} <WhyTip topic="cant_delete" />
          </p>
          <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
            <Button onClick={() => void inactive()} disabled={busy}>
              <UserMinus size={14} strokeWidth={2} aria-hidden /> {busy ? t('Saving…') : t('Mark inactive')}
            </Button>
            <Button tone="ghost" onClick={onCancel} disabled={busy}>{t('Cancel')}</Button>
          </div>
        </>
      ) : (
        <>
          <p style={p}>
            {userId
              ? <>{t('Deletes {name}’s sign-in, profile and application. They won’t be able to log in; they can apply again from scratch.', { name })}</>
              : <>{t('Deletes this application. There is no account behind it.')}</>}
            <strong style={{ color: 'var(--text-primary)' }}> {t('This can’t be undone.')}</strong>
          </p>
          <TypeToConfirm phrase={phrase} value={typed} onChange={setTyped} />
          <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
            <Button onClick={() => void remove()} disabled={busy || !confirmMatches(typed, phrase)}>
              <Trash2 size={14} strokeWidth={2} aria-hidden /> {busy ? t('Deleting…') : t('Delete {name}', { name: name || t('application') })}
            </Button>
            <Button tone="ghost" onClick={onCancel} disabled={busy}>{t('Cancel')}</Button>
          </div>
        </>
      )}
      {error && <p role="alert" style={{ margin: 'var(--s-3) 0 0', fontSize: 13, color: 'var(--danger)' }}>{error}</p>}
    </div>
  );
}
