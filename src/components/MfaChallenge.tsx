/**
 * Signal — second factor at sign-in.
 *
 * WHY THIS HAS TO EXIST. Settings could enrol a TOTP factor and showed
 * "2FA Enabled" afterwards, and that was the whole feature. Supabase does
 * not block anything on its own: enrolling raises the session's POSSIBLE
 * assurance level to aal2, but every later sign-in still lands at aal1 and
 * is fully usable. Nothing in the app ever read the assurance level, so a
 * password alone opened an account that had been told it was protected.
 * The badge was the only thing 2FA did.
 *
 * So the gate belongs here, in front of the app, not in Settings. It shows
 * only when Supabase reports the account CAN reach aal2 but this session has
 * not — an account with no factor never sees it.
 *
 * Sign out is the only way past. That is deliberate: an escape hatch that
 * skips the factor is the same as not having one.
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { EASE_OUT } from './shared/ui';
import { t } from '../lib/i18n';

interface Props {
  onVerified: () => void;
  onSignOut: () => void;
}

export default function MfaChallenge({ onVerified, onSignOut }: Props) {
  const reduce = useReducedMotion();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // The code currently being verified, so the same one is never sent twice.
  const inFlight = useRef('');

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, []);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) { setError(t('Enter the six digits from your authenticator app.')); return; }
    // setBusy does not take effect synchronously, so it cannot stop a second
    // call in the same tick — and a TOTP code is single-use, so the second
    // verify would fail and report a perfectly good code as wrong.
    if (inFlight.current === digits) return;
    inFlight.current = digits;

    setBusy(true);
    setError('');

    const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
    // Only a factor the user finished enrolling can be challenged; an
    // abandoned enrolment leaves an unverified row that would fail here.
    const factor = factors?.totp?.find(f => f.status === 'verified') ?? factors?.totp?.[0];
    if (listErr || !factor) {
      setBusy(false);
      inFlight.current = '';
      setError(t('We could not find your authenticator. Sign out and try again.'));
      return;
    }

    const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
    if (challenge.error || !challenge.data) {
      setBusy(false);
      inFlight.current = '';
      setError(challenge.error?.message ?? t('That did not work. Try again.'));
      return;
    }

    const { error: verifyErr } = await supabase.auth.mfa.verify({
      factorId: factor.id,
      challengeId: challenge.data.id,
      code: digits,
    });
    setBusy(false);

    if (verifyErr) {
      inFlight.current = '';
      setCode('');
      // The codes rotate every 30s, so a stale one is the common case and
      // worth naming rather than repeating Supabase's wording.
      setError(
        /invalid|incorrect/i.test(verifyErr.message)
          ? t('That code is not right, or it has already rotated. Try the current one.')
          : verifyErr.message,
      );
      inputRef.current?.focus();
      return;
    }
    onVerified();
  }

  // Six digits, submitted the moment they are all there — nobody wants to
  // reach for a button after typing a code they read off a phone.
  function onChange(next: string) {
    const digits = next.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (error) setError('');
  }

  useEffect(() => {
    if (code.length === 6 && !busy) void submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.32, ease: EASE_OUT }}
      role="dialog"
      aria-modal="true"
      aria-label={t('Two-factor authentication')}
      style={{
        position: 'fixed', inset: 0, zIndex: 'var(--z-auth)', isolation: 'isolate',
        background: 'var(--bg-base)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'var(--s-6)',
      }}
    >
      <div style={{ width: '100%', maxWidth: 360 }}>
        <span aria-hidden style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 44, height: 44, borderRadius: 'var(--r-md)', marginBottom: 'var(--s-4)',
          background: 'var(--primary)', color: 'var(--on-primary)',
        }}>
          <ShieldCheck size={19} strokeWidth={2.2} />
        </span>

        <h1 className="syne" style={{
          fontSize: 24, fontWeight: 900, letterSpacing: '-0.02em',
          color: 'var(--text-primary)', margin: '0 0 8px',
        }}>
          {t('Confirm it is you')}
        </h1>
        <p style={{
          fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6,
          margin: '0 0 var(--s-6)',
        }}>
          {t('Open your authenticator app and enter the current six-digit code for Signal.')}
        </p>

        <form onSubmit={submit} style={{ display: 'grid', gap: 'var(--s-4)' }}>
          <input
            ref={inputRef}
            value={code}
            onChange={e => onChange(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label={t('Six-digit authentication code')}
            placeholder="000000"
            disabled={busy}
            style={{
              width: '100%', height: 56, textAlign: 'center',
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)', outline: 'none',
              fontSize: 26, fontWeight: 700, letterSpacing: '0.34em',
              textIndent: '0.34em', // centres the tracked text, which otherwise sits left
              color: 'var(--text-primary)', fontFamily: 'inherit',
              caretColor: 'var(--accent)',
            }}
          />

          {error && (
            <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: 0, lineHeight: 1.5 }}>
              {error}
            </p>
          )}

          {busy && (
            <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: 0 }}>{t('Checking…')}</p>
          )}
        </form>

        <div style={{ textAlign: 'center', marginTop: 'var(--s-5)' }}>
          <button
            onClick={onSignOut}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              minHeight: 44, padding: '0 8px',
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: 600, color: 'var(--text-faint)',
            }}
          >
            {t('Sign out instead')}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
