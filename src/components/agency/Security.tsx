/**
 * Signal — security (staff).
 *
 * WHY THIS EXISTS. Two-factor authentication was only ever offered in CREATOR
 * settings. The agency portal has no settings surface at all, so the accounts
 * that approve applications, remove team members, issue invoices and read
 * every creator's record were the only ones that could not turn it on. The
 * protection was available exactly where the least was at stake.
 *
 * It is one card, not a settings page. Theme, notifications and the rest
 * belong to the creator app; inventing an agency mirror of all of it to house
 * a single control would be the wrong trade.
 */

import { TwoFactorExplainer } from '../shared/TwoFactorNudge';
import React, { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import type { Profile } from '../../types';
import { Page, PageHeader, Card } from '../shared/ui';
import TwoFactorCard from '../shared/TwoFactorCard';
import { t } from '../../lib/i18n';

interface Props { user: Profile }

export default function Security({ user }: Props) {
  const [enabled, setEnabled] = useState<boolean | null>(null);

  return (
    <Page>
      <PageHeader
        title={t('Security')}
        subtitle={t('Sign-in protection for {email}. This covers your own staff account, not the creators\'.', { email: user.email })}
      />

      <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
        <TwoFactorCard onChange={setEnabled} />
        <TwoFactorExplainer />

        {/* Stated only once the real state is known — telling someone to turn
            on something they already have on is worse than saying nothing. */}
        {enabled === false && (
          <Card style={{ padding: 'var(--s-5)' }}>
            <h3 style={{
              display: 'flex', alignItems: 'center', gap: 8,
              fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px',
            }}>
              <ShieldCheck size={15} strokeWidth={2} aria-hidden style={{ color: 'var(--warning)' }} />
              {t('Worth doing on a staff account')}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.65 }}>
              {t('A staff sign-in reaches every creator record, the approval queue and the invoice studio. A password on its own is one leak away from all of it.')}
            </p>
          </Card>
        )}

        <Card style={{ padding: 'var(--s-5)' }}>
          <h3 style={{
            display: 'flex', alignItems: 'center', gap: 8,
            fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px',
          }}>
            <KeyRound size={15} strokeWidth={2} aria-hidden />
            {t('Your password')}
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.65 }}>
            {t('Staff accounts sign in with Google, so there is no Signal password to change here — it is your Google account password, and it is managed by Google.')}
          </p>
        </Card>
      </div>
    </Page>
  );
}
