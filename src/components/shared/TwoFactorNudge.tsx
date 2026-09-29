/**
 * Two-step sign-in: a recommendation for anyone who hasn't turned it on, and
 * a plain explanation of how it works.
 *
 * HOW SIGNAL'S TWO-STEP SIGN-IN WORKS (Supabase Auth TOTP, RFC 6238):
 *   1. Turning it on shows a QR code. An authenticator app (Google
 *      Authenticator, Microsoft Authenticator, 1Password, Authy…) scans it
 *      and stores a shared secret on the phone.
 *   2. From then on the app shows a new 6-digit code every 30 seconds,
 *      worked out from that secret and the current time — offline, no SMS.
 *   3. Signing in needs the password AND the current code. A stolen or
 *      guessed password alone no longer opens the account.
 * Nothing about the code is sent by text or email, so SIM swaps and inbox
 * takeovers don't defeat it.
 */
import { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabaseClient';
import { t } from '../../lib/i18n';

const DISMISS = 'signal_2fa_nudge_dismissed_at';

/** The explanation, as a list anyone can follow. */
export function TwoFactorExplainer() {
  return (
    <details style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--text-primary)' }}>{t('How two-step sign-in works')}</summary>
      <ol style={{ margin: '10px 0 0', paddingInlineStart: 20, display: 'grid', gap: 6 }}>
        <li>{t('You scan a QR code once with an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, 1Password or Authy).')}</li>
        <li>{t('The app then shows a new 6-digit code every 30 seconds. It works offline — nothing is sent to you by text or email.')}</li>
        <li>{t('When you sign in, Signal asks for your password and then the current code. Someone who steals or guesses your password still can’t get in without your phone.')}</li>
        <li>{t('Changed phones? Move the codes across in your authenticator app, or ask Signal to reset two-step sign-in after we’ve confirmed it’s you.')}</li>
      </ol>
    </details>
  );
}

/** A dismissible recommendation, shown only while two-step sign-in is off. */
export default function TwoFactorNudge({ onSetUp, staff = false }: { onSetUp: () => void; staff?: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    try {
      const at = Number(localStorage.getItem(DISMISS) || 0);
      if (Date.now() - at < 14 * 86_400_000) return; // asked again after two weeks
    } catch { /* ignore */ }
    let live = true;
    void supabase.auth.mfa.listFactors().then(({ data }) => {
      if (live && !(data?.totp ?? []).some(f => f.status === 'verified')) setShow(true);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!show) return null;
  const dismiss = () => { try { localStorage.setItem(DISMISS, String(Date.now())); } catch { /* ignore */ } setShow(false); };
  return (
    <section aria-label={t('Recommended: two-step sign-in')} style={{ display: 'grid', gap: 10, padding: 16, borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--surface-card)', position: 'relative' }}>
      <button type="button" onClick={dismiss} aria-label={t('Not now')}
        style={{ position: 'absolute', top: 10, insetInlineEnd: 10, border: 'none', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', padding: 6 }}>
        <X size={15} />
      </button>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', paddingInlineEnd: 28 }}>
        <ShieldCheck size={22} aria-hidden style={{ color: 'var(--accent-text)', flexShrink: 0, marginTop: 2 }} />
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Protect your account with two-step sign-in')}</div>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {staff
              ? t('Staff accounts can see every creator’s details and money. We strongly recommend it — it takes about a minute.')
              : t('Your account holds your deals, payouts and personal details. We recommend it — it takes about a minute.')}
          </p>
        </div>
      </div>
      <TwoFactorExplainer />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={onSetUp}
          style={{ minHeight: 40, padding: '0 16px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>
          {t('Turn it on')}
        </button>
        <button type="button" onClick={dismiss}
          style={{ minHeight: 40, padding: '0 14px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>
          {t('Not now')}
        </button>
      </div>
    </section>
  );
}
