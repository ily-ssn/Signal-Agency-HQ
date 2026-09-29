/**
 * Signal — lock screen.
 *
 * Shown over the authenticated app after 30 minutes idle. It is a RE-entry,
 * not a sign-in: the person is already known, so the screen asks for one
 * thing and gets out of the way.
 *
 * AUTHENTICATION IS UNCHANGED. Everything below the handlers is
 * presentation — the same signInWithPassword / signInWithOAuth calls, the
 * same provider detection, the same sign-out.
 *
 * This was the last surface still on the old design: five animated "aurora"
 * blobs drifting behind frosted glass, 16px radii, hardcoded whites and
 * z-index 9999. It borrows the portal's language now — ink ground, hairline
 * borders, the display face on the clock — so locking the app does not look
 * like leaving the product.
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Eye, EyeOff, LogOut, Unlock } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { appRootUrl } from '../lib/routes';
import { EASE_OUT } from './shared/ui';
import type { Profile } from '../types';
import { t, currentLocale } from '../lib/i18n';

interface LockScreenProps {
  user: Profile;
  onUnlock: () => void;
  onSignOut: () => void;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function pad(n: number) { return String(n).padStart(2, '0'); }

export default function LockScreen({ user, onUnlock, onSignOut }: LockScreenProps) {
  const now = useClock();
  const reduce = useReducedMotion();
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [shake, setShake]       = useState(false);
  const [provider, setProvider] = useState<'email' | 'google' | 'other'>('email');
  /**
   * Whether the session behind the lock is actually gone.
   *
   * It usually is not. The idle lock is a SCREEN GATE — it hides what is on
   * display after a while away from the desk — and it never revoked anything.
   * So the default path asks Supabase whether the session still stands and
   * lets you straight back in if it does. Credentials are only requested once
   * the session has genuinely expired and could not be refreshed, which is
   * the only moment they prove anything.
   */
  const [expired, setExpired] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const initials = user.full_name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const dateStr = now.toLocaleDateString(currentLocale(), { weekday: 'long', day: 'numeric', month: 'long' });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const p = data.session?.user?.app_metadata?.provider;
      if (p === 'google') setProvider('google');
      else if (p && p !== 'email') setProvider('other');
    });
  }, []);

  // Focus the password box only once it is actually shown.
  useEffect(() => {
    if (expired && provider === 'email') {
      const timer = setTimeout(() => inputRef.current?.focus(), 250);
      return () => clearTimeout(timer);
    }
  }, [expired, provider]);

  function triggerShake() {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  }

  /**
   * Resume without signing in again.
   *
   * The lock never invalidated the session, so re-authenticating against a
   * session that is still valid proves nothing and costs a full OAuth round
   * trip. This asks the client for the session, refreshes it if the access
   * token has aged out, and only falls back to credentials when there is
   * genuinely nothing left to resume.
   */
  async function resume() {
    setLoading(true);
    setError('');
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session) { onUnlock(); return; }

      // An expired access token with a live refresh token is the common case
      // after a long idle — that is a silent refresh, not a sign-in.
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed.session) { onUnlock(); return; }

      setExpired(true);
      setError(t('Your session has expired. Sign in to continue.'));
    } catch {
      setExpired(true);
      setError(t('Could not restore your session. Sign in to continue.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlock(e?: React.FormEvent) {
    e?.preventDefault();
    if (provider === 'google') {
      // appRootUrl(), not location.href: href can carry a hash or query that
      // will not match Supabase's Redirect URLs, and an unlisted redirect is
      // silently swapped for the project's Site URL.
      await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appRootUrl() } });
      return;
    }
    if (!password.trim()) { inputRef.current?.focus(); return; }
    setLoading(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: user.email,
        password,
      });
      if (err) {
        setError(t('Incorrect password. Try again.'));
        setPassword('');
        triggerShake();
        inputRef.current?.focus();
      } else {
        onUnlock();
      }
    } catch {
      setError(t('Something went wrong. Try again.'));
      triggerShake();
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.32, ease: EASE_OUT }}
      role="dialog"
      aria-modal="true"
      aria-label={t('Session locked')}
      style={{
        position: 'fixed', inset: 0,
        // Above the app's own layers (tab bar 50, notification panel 100) and
        // a documented number rather than an arms race. `isolation` keeps
        // every z-index inside this overlay local to it.
        zIndex: 'var(--z-auth)', isolation: 'isolate',
        background: 'var(--bg-base)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'var(--s-6)',
      }}
    >
      <div style={{ width: '100%', maxWidth: 380 }}>
        {/* The clock is the one piece of brand on this screen; everything
            else is the task. */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: EASE_OUT }}
          style={{ textAlign: 'center', marginBottom: 'var(--s-10)' }}
        >
          <p
            className="num"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 76, fontWeight: 800, lineHeight: 0.9,
              letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0,
            }}
          >
            {timeStr}
          </p>
          <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '10px 0 0' }}>
            {dateStr}
          </p>
        </motion.div>

        {/* Who is locked out, so the screen is not anonymous */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.06, ease: EASE_OUT }}
          style={{
            display: 'flex', alignItems: 'center', gap: 'var(--s-3)',
            padding: 'var(--s-3)', marginBottom: 'var(--s-4)',
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--r-lg)',
          }}
        >
          <span style={{
            width: 38, height: 38, borderRadius: 'var(--r-md)', flexShrink: 0,
            background: 'var(--primary)', color: 'var(--on-primary)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, fontWeight: 800, overflow: 'hidden',
          }}>
            {user.avatar_url
              ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <span className="syne">{initials}</span>}
          </span>
          <span style={{ minWidth: 0 }}>
            <span style={{
              display: 'block', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {user.full_name}
            </span>
            <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)' }}>
              {expired ? t('Session expired') : t('Locked after inactivity')}
            </span>
          </span>
        </motion.div>

        {/* The one action */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.12, ease: EASE_OUT }}
        >
          {/* The ordinary path: one button, no credentials, because nothing
              was revoked. Credentials appear only once `expired` is true. */}
          {!expired ? (
            <button
              onClick={() => void resume()}
              disabled={loading}
              style={{
                width: '100%', minHeight: 46, borderRadius: 'var(--r-md)',
                background: 'var(--primary)', color: 'var(--on-primary)',
                border: 'none', cursor: loading ? 'progress' : 'pointer',
                fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
              }}
            >
              <Unlock size={16} strokeWidth={2.2} aria-hidden />
              {loading ? t('Resuming…') : t('Resume')}
            </button>
          ) : provider === 'google' ? (
            <button
              onClick={() => handleUnlock()}
              style={{
                width: '100%', minHeight: 46, borderRadius: 'var(--r-md)',
                background: 'var(--primary)', color: 'var(--on-primary)',
                border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              {t('Continue with Google')}
            </button>
          ) : (
            <form onSubmit={handleUnlock}>
              <label htmlFor="lock-password" className="sr-only">{t('Password')}</label>
              <motion.div
                // The shake is the error arriving before you have read it.
                // Skipped entirely under reduced motion, where the message
                // below carries it instead.
                animate={shake && !reduce ? { x: [-7, 7, -5, 5, -2, 2, 0] } : { x: 0 }}
                transition={{ duration: 0.32 }}
                style={{
                  display: 'flex', alignItems: 'center', overflow: 'hidden',
                  background: 'var(--bg-surface)',
                  border: `1px solid ${error ? 'var(--danger)' : 'var(--border-hi)'}`,
                  borderRadius: 'var(--r-md)',
                }}
              >
                <input
                  id="lock-password"
                  ref={inputRef}
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError(''); }}
                  placeholder={t('Password')}
                  autoComplete="current-password"
                  aria-invalid={!!error}
                  aria-describedby={error ? 'lock-error' : undefined}
                  style={{
                    flex: 1, minWidth: 0, height: 46, background: 'transparent',
                    border: 'none', outline: 'none', fontFamily: 'inherit',
                    color: 'var(--text-primary)', fontSize: 15,
                    padding: '0 14px', caretColor: 'var(--accent)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  aria-pressed={showPw}
                  aria-label={showPw ? t('Hide password') : t('Show password')}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--text-faint)', padding: '0 12px', height: 46,
                    display: 'flex', alignItems: 'center',
                  }}
                >
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
                <button
                  type="submit"
                  disabled={loading || !password}
                  style={{
                    height: 46, paddingInline: 18, flexShrink: 0,
                    // Disabled goes NEUTRAL rather than faded acid. Acid at
                    // 50% opacity over ink lands on a muddy olive that reads
                    // as a broken colour instead of an inactive control.
                    background: loading || !password ? 'var(--bg-elevated)' : 'var(--primary)',
                    color: loading || !password ? 'var(--text-faint)' : 'var(--on-primary)',
                    border: 'none', fontSize: 13, fontWeight: 700,
                    cursor: loading || !password ? 'not-allowed' : 'pointer',
                    transition: 'background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out)',
                  }}
                >
                  {loading ? t('Unlocking…') : t('Unlock')}
                </button>
              </motion.div>
            </form>
          )}

          <AnimatePresence>
            {error && (
              <motion.p
                id="lock-error"
                role="alert"
                initial={reduce ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                style={{
                  color: 'var(--danger)', fontSize: 13,
                  textAlign: 'center', margin: '12px 0 0',
                }}
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <div style={{ textAlign: 'center', marginTop: 'var(--s-6)' }}>
            <button
              onClick={onSignOut}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--text-faint)', fontSize: 13, fontWeight: 600,
                display: 'inline-flex', alignItems: 'center', gap: 6,
                minHeight: 44, padding: '0 8px',
              }}
            >
              <LogOut size={13} strokeWidth={2} aria-hidden />
              {t('Sign out instead')}
            </button>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
