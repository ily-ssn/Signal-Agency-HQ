/**
 * Signal — enrol and remove a TOTP second factor.
 *
 * The gate that MAKES this matter lives in App.tsx (MfaChallenge): enrolling
 * here raises what the account can reach to aal2, and the app refuses to open
 * a session that has not got there. Before that gate existed, this card could
 * only turn a badge on.
 *
 * Removing a factor asks first. Enrolling is deliberate and reversible in one
 * tap, which is exactly the asymmetry to avoid: the tap that takes protection
 * off should cost more than the one that put it on.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Check, ShieldCheck, ShieldOff, X } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { Card, Skeleton, Button } from './ui';
import { t } from '../../lib/i18n';

interface Factor { id: string; status?: string; friendly_name?: string }

export default function TwoFactorCard({ onChange }: { onChange?: (enabled: boolean) => void }) {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    const list = (data?.totp ?? []) as Factor[];
    setFactors(list);
    setLoading(false);
    onChange?.(list.length > 0);
  }, [onChange]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function startEnroll() {
    setEnrolling(true);
    setError('');
    const { data, error: err } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      // Unique per attempt: Supabase rejects a duplicate friendly name, so a
      // single abandoned enrolment used to block every later one.
      friendlyName: `Signal HQ ${new Date().toISOString().slice(0, 19)}`,
    });
    if (err || !data?.totp) {
      setEnrolling(false);
      setError(err?.message ?? t('Could not start setup.'));
      return;
    }
    setQrCode(data.totp.qr_code);
    setSecret(data.totp.secret);
  }

  function cancelEnroll() {
    setEnrolling(false);
    setQrCode(''); setSecret(''); setCode(''); setError('');
    // Clear the half-finished factor rather than leaving an unverified row
    // behind; an abandoned one would otherwise sit on the account forever.
    void supabase.auth.mfa.listFactors().then(({ data }) => {
      const stale = (data?.totp ?? []).find(f => f.status !== 'verified');
      if (stale) void supabase.auth.mfa.unenroll({ factorId: stale.id }).then(refresh);
    });
  }

  async function verifyEnroll() {
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6 || busy) return;
    setBusy(true);
    setError('');

    const pending = factors.find(f => f.status !== 'verified')
      ?? (await supabase.auth.mfa.listFactors()).data?.totp?.find(f => f.status !== 'verified');
    if (!pending) { setBusy(false); setError(t('Setup expired. Start again.')); return; }

    const challenge = await supabase.auth.mfa.challenge({ factorId: pending.id });
    if (challenge.error || !challenge.data) {
      setBusy(false);
      setError(challenge.error?.message ?? t('Could not verify that code.'));
      return;
    }
    const { error: err } = await supabase.auth.mfa.verify({
      factorId: pending.id, challengeId: challenge.data.id, code: digits,
    });
    setBusy(false);
    if (err) {
      setCode('');
      setError(
        /invalid|incorrect/i.test(err.message)
          ? t('That code is not right, or it has already rotated. Try the current one.')
          : err.message,
      );
      return;
    }
    setEnrolling(false); setQrCode(''); setSecret(''); setCode('');
    await refresh();
  }

  async function remove(id: string) {
    setBusy(true);
    const { error: err } = await supabase.auth.mfa.unenroll({ factorId: id });
    setBusy(false);
    setConfirmRemove(null);
    if (err) { setError(err.message); return; }
    await refresh();
  }

  const enabled = factors.some(f => f.status === 'verified');

  return (
    <Card style={{ padding: 'var(--s-5)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--s-3)', marginBottom: 'var(--s-4)' }}>
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            {t('Two-factor authentication')}
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 0', lineHeight: 1.6 }}>
            {t('A six-digit code from an authenticator app, asked for every time you sign in.')}
          </p>
        </div>
        {enabled && (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0,
            fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
            padding: '3px 8px', borderRadius: 'var(--r-pill)',
            border: '1px solid var(--border)', color: 'var(--success)',
          }}>
            <ShieldCheck size={11} strokeWidth={2.5} aria-hidden /> {t('On')}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: '0 0 var(--s-3)', lineHeight: 1.5 }}>
          {error}
        </p>
      )}

      {loading && (
        <div role="status" aria-live="polite">
          <span className="sr-only">{t('Checking two-factor status')}</span>
          <Skeleton h={40} />
        </div>
      )}

      {!loading && enabled && factors.filter(f => f.status === 'verified').map(f => (
        <div
          key={f.id}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 'var(--s-3)', flexWrap: 'wrap',
            padding: 'var(--s-3)', borderRadius: 'var(--r-md)',
            background: 'var(--bg-elevated)', border: '1px solid var(--border)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
            <ShieldCheck size={14} strokeWidth={2} style={{ color: 'var(--success)' }} aria-hidden />
            {t('Authenticator app')}
          </span>
          {confirmRemove === f.id ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {t('Turn it off? Your password alone will open the account.')}
              </span>
              <Button tone="secondary" onClick={() => void remove(f.id)} disabled={busy}>
                {busy ? t('Removing…') : t('Turn off')}
              </Button>
              <Button tone="ghost" onClick={() => setConfirmRemove(null)}>{t('Keep it')}</Button>
            </span>
          ) : (
            <Button tone="ghost" onClick={() => { setError(''); setConfirmRemove(f.id); }}>
              <ShieldOff size={13} strokeWidth={2} aria-hidden />
              {t('Turn off')}
            </Button>
          )}
        </div>
      ))}

      {!loading && !enabled && !enrolling && (
        <Button onClick={startEnroll}>
          <ShieldCheck size={14} strokeWidth={2} aria-hidden />
          {t('Turn on two-factor')}
        </Button>
      )}

      {enrolling && (
        <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
          {qrCode ? (
            <>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
                {t('Scan this with your authenticator app, then enter the code it shows.')}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                {/* White plate behind the QR regardless of theme — a code
                    inverted on a dark surface will not scan on some readers. */}
                <img
                  src={qrCode}
                  alt={t('QR code for setting up two-factor authentication')}
                  style={{ width: 168, height: 168, background: '#fff', padding: 8, borderRadius: 'var(--r-md)' }}
                />
              </div>
              {secret && (
                <div style={{
                  padding: 'var(--s-3)', borderRadius: 'var(--r-md)', textAlign: 'center',
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 4 }}>
                    {t('Or enter this key by hand')}
                  </div>
                  <code style={{ fontSize: 12.5, wordBreak: 'break-all', color: 'var(--text-secondary)' }}>{secret}</code>
                </div>
              )}
              <input
                value={code}
                onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label={t('Six-digit code from your authenticator app')}
                placeholder="000000"
                style={{
                  width: '100%', height: 48, textAlign: 'center',
                  background: 'var(--bg-surface)', border: '1px solid var(--border)',
                  borderRadius: 'var(--r-md)', outline: 'none',
                  fontSize: 20, fontWeight: 700, letterSpacing: '0.3em', textIndent: '0.3em',
                  color: 'var(--text-primary)', fontFamily: 'inherit', caretColor: 'var(--accent)',
                }}
              />
              <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
                <Button onClick={() => void verifyEnroll()} disabled={code.length !== 6 || busy}>
                  <Check size={14} strokeWidth={2.5} aria-hidden />
                  {busy ? t('Checking…') : t('Verify and turn on')}
                </Button>
                <Button tone="ghost" onClick={cancelEnroll}>
                  <X size={14} aria-hidden /> {t('Cancel')}
                </Button>
              </div>
            </>
          ) : (
            <div role="status" aria-live="polite">
              <span className="sr-only">{t('Preparing two-factor setup')}</span>
              <Skeleton h={168} />
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
