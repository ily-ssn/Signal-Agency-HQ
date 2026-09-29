/**
 * Signal — set a new password after a reset link.
 *
 * WHY THIS HAS TO EXIST. Offering "Forgotten your password?" without it left
 * the flow broken end to end: the emailed link signs the person in, the app
 * dropped them at the dashboard, and the only place to change a password —
 * Settings — asks for the CURRENT one, which is precisely what they had
 * forgotten. They ended up permanently signed in and permanently unable to
 * set a password.
 *
 * NO CURRENT PASSWORD IS ASKED FOR HERE, and that is correct rather than a
 * shortcut: possession of a single-use link sent to the registered address IS
 * the proof. Supabase has already established a recovery session by the time
 * this renders, so updateUser is the whole operation.
 *
 * It renders over everything, because a half-finished password reset is not a
 * state to let someone wander away from.
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { EASE_OUT } from './shared/ui';
import { t } from '../lib/i18n';

interface Props {
  /** Called once the new password is saved and the app can continue. */
  onDone: () => void;
  onSignOut: () => void;
}

export default function SetNewPassword({ onDone, onSignOut }: Props) {
  const reduce = useReducedMotion();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (password.length < 8) { setError(t('Use at least 8 characters.')); return; }
    if (password !== confirm) { setError(t('The two passwords do not match.')); return; }

    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (err) {
      // A recovery link is single-use and time-limited; saying so is more
      // useful than repeating whatever Supabase called it.
      setError(
        /expired|invalid/i.test(err.message)
          ? t('That reset link has expired. Request a new one from the sign-in page.')
          : err.message,
      );
      return;
    }
    onDone();
  }

  const field: React.CSSProperties = {
    width: '100%', height: 46, background: 'var(--bg-surface)',
    border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
    padding: '0 13px', fontSize: 15, color: 'var(--text-primary)',
    outline: 'none', fontFamily: 'inherit', caretColor: 'var(--accent)',
  };
  const label: React.CSSProperties = {
    display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
    textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
  };

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.32, ease: EASE_OUT }}
      role="dialog"
      aria-modal="true"
      aria-label={t('Set a new password')}
      style={{
        position: 'fixed', inset: 0, zIndex: 'var(--z-auth)', isolation: 'isolate',
        background: 'var(--bg-base)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'var(--s-6)',
      }}
    >
      <div style={{ width: '100%', maxWidth: 380 }}>
        <span aria-hidden style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 44, height: 44, borderRadius: 'var(--r-md)', marginBottom: 'var(--s-4)',
          background: 'var(--primary)', color: 'var(--on-primary)',
        }}>
          <KeyRound size={19} strokeWidth={2.2} />
        </span>

        <h1 className="syne" style={{
          fontSize: 24, fontWeight: 900, letterSpacing: '-0.02em',
          color: 'var(--text-primary)', margin: '0 0 8px',
        }}>
          {t('Set a new password')}
        </h1>
        <p style={{
          fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6,
          margin: '0 0 var(--s-6)',
        }}>
          {t('Choose something you have not used before. You will stay signed in.')}
        </p>

        <form onSubmit={submit} style={{ display: 'grid', gap: 'var(--s-4)' }}>
          <div>
            <label style={label} htmlFor="new-password">{t('New password')}</label>
            <div style={{ position: 'relative' }}>
              <input
                id="new-password"
                ref={inputRef}
                type={show ? 'text' : 'password'}
                value={password}
                onChange={e => { setPassword(e.target.value); setError(''); }}
                autoComplete="new-password"
                style={{ ...field, paddingRight: 74 }}
              />
              <button
                type="button"
                onClick={() => setShow(v => !v)}
                aria-pressed={show}
                aria-label={show ? t('Hide password') : t('Show password')}
                style={{
                  position: 'absolute', right: 0, top: 0, height: 46,
                  minWidth: 44, padding: '0 12px',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--text-faint)',
                }}
              >
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div>
            <label style={label} htmlFor="confirm-password">{t('Confirm it')}</label>
            <input
              id="confirm-password"
              type={show ? 'text' : 'password'}
              value={confirm}
              onChange={e => { setConfirm(e.target.value); setError(''); }}
              autoComplete="new-password"
              style={field}
            />
          </div>

          {error && (
            <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: 0, lineHeight: 1.5 }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !password || !confirm}
            style={{
              minHeight: 46, borderRadius: 'var(--r-md)', border: 'none',
              fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
              background: busy || !password || !confirm ? 'var(--bg-elevated)' : 'var(--primary)',
              color: busy || !password || !confirm ? 'var(--text-faint)' : 'var(--on-primary)',
              cursor: busy || !password || !confirm ? 'not-allowed' : 'pointer',
            }}
          >
            {busy ? t('Saving…') : t('Save and continue')}
          </button>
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
            {t('Cancel and sign out')}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
