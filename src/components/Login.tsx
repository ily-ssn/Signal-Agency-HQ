import React, { useEffect, useState } from 'react';
import LanguagePicker from './shared/LanguagePicker';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { appRootUrl } from '../lib/routes';
import EditorialImage from './public/EditorialImage';
import Turnstile, { turnstileEnabled } from './shared/Turnstile';
import { captchaOptions, isCaptchaRefusal, readyToSubmit, CAPTCHA_REFUSED, CAPTCHA_PENDING } from '../lib/captcha';
import type { EditorialAsset } from './public/EditorialImage';
import { t, tk } from '../lib/i18n';
import './public/public.css';
import './public/portal.css';

/**
 * Signal — portal (login).
 *
 * The hinge between the public site and the platform, so it renders inside
 * `.signal-public` and reuses that design system's tokens and classes
 * directly rather than restating them. Composition lives in portal.css.
 *
 * AUTHENTICATION IS UNCHANGED. Everything below the handlers is
 * presentation. In particular:
 *
 *   - loginType is NOT a cosmetic role selector. Choosing "agency" sets
 *     signal_login_intent, which App.tsx reads AFTER authentication to
 *     enforce the staff/allowlist guard. Which tab rendered the form never
 *     grants a role, and removing the control would disable that guard.
 *   - signal_new_creator marks a Google sign-in as a creator signup so the
 *     registration form is shown once a session exists.
 *   - APPLYING IS NOT SIGNING IN. Applying goes to /apply, Signal's own
 *     application (migration 023) — it was an Airtable form until P0. Google
 *     remains the way an accepted creator gets into the portal, but it is no
 *     longer the front door — pointing "Apply to join" at an OAuth button
 *     meant a creator without a Google account could not so much as apply,
 *     and it asked for an account before we had agreed
 *     to give them one. Password RESET is Supabase's own
 *     resetPasswordForEmail, so no additional authentication is introduced by
 *     offering it.
 */

// The application. Kept here as well as on the marketing site because both
// are front doors and neither should own the other's URL.
//
// This pointed at Airtable until P0 and was MISSED when the marketing site
// was repointed — so the sign-in screen, which is exactly where a creator who
// has been sent a link but has no account lands, was still sending them to
// the old external form.
const APPLY_FORM = '/apply';

// Map raw Supabase auth errors to messages a creator can act on
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return t('Wrong email or password. If you signed up with Google, use the Google button instead.');
  }
  if (m.includes('email not confirmed')) {
    return t('Please confirm your email first — check your inbox for the verification link.');
  }
  if (m.includes('failed to fetch') || m.includes('network')) {
    return t('Could not reach the login server. Check your connection and try again.');
  }
  return message;
}

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
    </svg>
  );
}

type LoginType = 'influencer' | 'agency';

const TABS: Array<{ id: LoginType; label: string }> = [
  { id: 'influencer', label: tk('Creator') },
  { id: 'agency', label: tk('Agency') },
];

// Entrance vocabulary shared with the public site: short rise, no overshoot.
const EASE = [0.16, 1, 0.3, 1] as const;

function riseIn(prefersReduced: boolean | null, delay = 0) {
  if (prefersReduced) return { initial: { opacity: 1, y: 0 }, animate: { opacity: 1, y: 0 } };
  return {
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.55, ease: EASE, delay },
  };
}

// ── Form ───────────────────────────────────────────────────────
function LoginForm({
  email, setEmail, password, setPassword,
  showPass, setShowPass, busy, errorText,
  loginType, setLoginType, setCaptchaDown, signingUp, setSigningUp, notice, setErrorText,
  handleLogin, handleGoogleLogin, handleReset, resetNote, setCaptchaToken,
  captchaKey, captchaDown, retryCaptcha,
}: {
  email: string; setEmail: (v: string) => void;
  password: string; setPassword: (v: string) => void;
  showPass: boolean; setShowPass: (v: boolean) => void;
  busy: boolean; errorText: string;
  loginType: LoginType; setLoginType: (v: LoginType) => void;
  setCaptchaDown: (v: boolean) => void;
  signingUp: boolean; setSigningUp: (v: boolean) => void; notice: string;
  setErrorText: (v: string) => void;
  handleLogin: (e: React.FormEvent) => void;
  handleGoogleLogin: () => void;
  handleReset: () => void;
  resetNote: string;
  setCaptchaToken: (v: string) => void;
  captchaKey: number; captchaDown: boolean; retryCaptcha: () => void;
}) {
  const isInfluencer = loginType === 'influencer';
  const prefersReduced = useReducedMotion();

  return (
    <div className="portal-form-shell">
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
        <LanguagePicker compact id="login-language" />
      </div>
      {!isSupabaseConfigured && (
        <div className="portal-warning" role="status">
          {t('Login is unavailable: this deployment is missing its Supabase configuration (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY environment variables).')}
        </div>
      )}

      <motion.div {...riseIn(prefersReduced, 0.04)}>
        <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 16px' }}>
          {t('Member access')}
        </p>
        <h1
          className="pub-display"
          style={{ fontSize: 'clamp(34px, 6vw, 46px)', margin: '0 0 14px', color: 'var(--pub-on-ink)' }}
        >
          {t('Welcome back.')}
        </h1>
        <p
          style={{
            fontSize: 15,
            lineHeight: 1.6,
            color: 'var(--pub-on-ink-mute)',
            margin: '0 0 26px',
            maxWidth: '42ch',
          }}
        >
          {isInfluencer
            ? t('Sign in to your Signal account.')
            : t('Staff access only. Sign in with your agency email or continue with Google.')}
        </p>
      </motion.div>

      {/* Creator / Agency. Drives signal_login_intent — see the file header.
          These are toggle buttons, not tabs: choosing one changes the copy and
          the post-auth guard, but the same form stays mounted. The ARIA tab
          pattern promises a tabpanel to move to and arrow-key navigation
          between tabs, neither of which exists here, so a screen reader was
          being told "tab 1 of 2" and then finding nothing to enter. A grouped
          pair of pressed buttons describes what this control actually is. */}
      <div className="portal-tabs" role="group" aria-label={t('Account type')}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={loginType === tab.id}
            className="portal-tab"
            onClick={() => setLoginType(tab.id)}
          >
            {t(tab.label)}
            {loginType === tab.id && (
              <motion.span
                layoutId="portal-tab-rule"
                className="portal-tab-rule"
                transition={prefersReduced ? { duration: 0 } : { duration: 0.32, ease: EASE }}
              />
            )}
          </button>
        ))}
      </div>

      <motion.form
        onSubmit={handleLogin}
        {...riseIn(prefersReduced, 0.1)}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div>
          <label className="portal-label" htmlFor="portal-email">
            {t('Email')}
          </label>
          <input
            id="portal-email"
            className="portal-field"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="email"
          />
        </div>

        <div>
          <label className="portal-label" htmlFor="portal-password">
            {t('Password')}
          </label>
          <div style={{ position: 'relative' }}>
            <input
              id="portal-password"
              className="portal-field"
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              style={{ paddingRight: 82 }}
            />
            <button
              type="button"
              className="portal-reveal"
              onClick={() => setShowPass(!showPass)}
              aria-pressed={showPass}
            >
              {showPass ? t('Hide') : t('Show')}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {errorText && (
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, height: 0 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: EASE }}
              style={{ overflow: 'hidden' }}
            >
              {/* assertive: the submit that failed was user-initiated, so the
                  reason needs to reach a screen reader immediately. */}
              <div className="portal-error" role="alert" aria-live="assertive">
                {errorText}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {notice && (
          <div className="portal-error" role="status" aria-live="polite"
            style={{ background: 'rgba(207,247,35,0.10)', borderColor: 'var(--accent)', color: 'var(--pub-on-ink)' }}>
            {notice}
          </div>
        )}

        {/* Managed mode: most visitors see nothing here at all. Placed above
            the button so an interactive challenge does not shove the submit
            control off the fold when it does appear. */}
        <div style={{ marginTop: 2 }}>
          <div key={captchaKey}>
            <Turnstile onToken={setCaptchaToken} onUnavailable={setCaptchaDown} theme="dark" />
          </div>
          {captchaDown && (
            <button type="button" onClick={retryCaptcha} className="portal-link"
              style={{ background: 'none', border: 'none', padding: 0, marginTop: 4, cursor: 'pointer',
                       fontFamily: 'inherit', fontSize: 12.5, color: 'var(--accent)' }}>
              {t('Retry bot check')}
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="pub-btn pub-btn-solid"
          style={{ width: '100%', marginTop: 2, opacity: busy ? 0.65 : 1, cursor: busy ? 'not-allowed' : 'pointer' }}
        >
          {busy ? (
            <>
              <svg className="animate-spin" width="15" height="15" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              {signingUp ? t('Creating your account…') : t('Signing in…')}
            </>
          ) : (
            <>
              {signingUp ? t('Create account and apply') : t('Sign in')}
              <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
            </>
          )}
        </button>
      </motion.form>

      <motion.div {...riseIn(prefersReduced, 0.16)}>
        <div className="portal-or">
          <span>{t('or')}</span>
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={busy}
          className="pub-btn pub-btn-outline portal-google"
          style={{ opacity: busy ? 0.65 : 1, cursor: busy ? 'not-allowed' : 'pointer' }}
        >
          <GoogleIcon />
          {t('Continue with Google')}
        </button>

        {/* Someone who forgets their password had nowhere to go: the portal
            offered email/password sign-in with no way back in. Supabase's own
            reset flow, so no new authentication is introduced. */}
        <p style={{ fontSize: 12.5, textAlign: 'center', margin: '10px 0 0' }}>
          <button
            type="button"
            onClick={handleReset}
            disabled={busy}
            style={{
              // 44px minimum. As a bare inline button this was 19px tall —
              // under the touch-target floor the portal suite checks at every
              // width, and the kind of thing that is only hard to press on
              // the device where it matters most.
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              minHeight: 44, padding: '0 8px',
              background: 'none', border: 'none', font: 'inherit',
              fontWeight: 600, color: 'var(--pub-on-ink-mute)',
              textDecoration: 'underline', textUnderlineOffset: 3,
              cursor: busy ? 'not-allowed' : 'pointer',
            }}
          >
            {t('Forgotten your password?')}
          </button>
        </p>
        {resetNote && (
          <p
            role="status"
            style={{
              fontSize: 12.5, textAlign: 'center', lineHeight: 1.6,
              color: 'var(--pub-on-ink-mute)', margin: '10px 0 0',
            }}
          >
            {resetNote}
          </p>
        )}

        {isInfluencer && (
          <p
            style={{
              fontSize: 13,
              textAlign: 'center',
              color: 'var(--pub-on-ink-mute)',
              margin: '24px 0 0',
            }}
          >
            {/* This read "Not on the roster yet? Apply to Signal" and linked to
                /apply — which, on /apply, was the page you were already on.
                A loop with no way out for the one person it was written for.
                It is a MODE SWITCH now, not a link. */}
            {signingUp ? t('Already have an account?') : t('Not on the roster yet?')}{' '}
            <button
              type="button"
              onClick={() => { setSigningUp(!signingUp); setErrorText(''); }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 44,
                padding: 0,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                font: 'inherit',
                fontWeight: 700,
                color: 'var(--pub-on-ink)',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
              }}
            >
              {signingUp ? t('Sign in instead') : t('Apply to Signal')}
            </button>
          </p>
        )}
      </motion.div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────
export default function Login({ initialError = '' }: { initialError?: string }) {
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [busy, setBusy]           = useState(false);
  const [errorText, setErrorText] = useState(initialError);
  const [loginType, setLoginType] = useState<LoginType>('influencer');
  const [resetNote, setResetNote] = useState('');
  // Empty until Turnstile passes, and emptied again when the token lapses.
  const [captchaToken, setCaptchaToken] = useState('');
  /**
   * The challenge could not run. Distinct from "no token yet": one means the
   * person has not solved it, the other means there is nothing to solve.
   * Sending an empty token to be verified can only fail, and that is what was
   * locking people out of the live site.
   */
  const [captchaDown, setCaptchaDown] = useState(false);
  // Remounts the widget. Tokens are single-use, so every attempt needs a
  // fresh one; also how "Retry bot check" gets a second chance to load.
  const [captchaKey, setCaptchaKey] = useState(0);
  const resetCaptcha = () => { setCaptchaToken(''); setCaptchaDown(false); setCaptchaKey(k => k + 1); };
  // The latest token, readable from inside an async submit.
  const tokenRef = React.useRef('');
  tokenRef.current = captchaToken;
  /**
   * The bot check failed to load (common on a patchy phone connection, or
   * Safari with Private Relay). Rather than send a request Supabase will
   * refuse, run the check again and give it a few seconds to pass. Returns
   * the token, or '' if it still could not run — then the request goes
   * without one and Supabase decides, exactly as before.
   */
  const rerunCaptcha = async (): Promise<string> => {
    resetCaptcha();
    for (let waited = 0; waited < 9000; waited += 300) {
      await new Promise(r => setTimeout(r, 300));
      if (tokenRef.current) return tokenRef.current;
    }
    return '';
  };
  /** Supabase's error, or ours if it was the CAPTCHA that refused. */
  const authError = (message: string) =>
    isCaptchaRefusal(message) ? t(CAPTCHA_REFUSED) : friendlyAuthError(message);
  const prefersReduced = useReducedMotion();

  /**
   * APPLYING AND SIGNING IN ARE DIFFERENT THINGS, and until now only one of
   * them was possible.
   *
   * /apply routed here, and here had no way to create an account: the form
   * called signInWithPassword and nothing anywhere called signUp. So a
   * creator with no Google account could not apply at all, and the "Apply to
   * Signal" link at the bottom pointed back at /apply — a loop. Exactly the
   * problem the Airtable form was chosen to avoid, reintroduced when the
   * application moved in-house.
   *
   * `signingUp` starts true when the visitor arrived at /apply, so the front
   * door asks them to create an account rather than prove they already have
   * one. They can still switch to signing in, and vice versa.
   */
  const [signingUp, setSigningUp] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.pathname.replace(/\/+$/, '') === '/apply') return true;
    try { return localStorage.getItem('signal_new_creator') === 'true'; } catch { return false; }
  });
  const [notice, setNotice] = useState('');

  // The portal is a real destination people bookmark and land on directly,
  // so it needs its own tab title rather than inheriting whichever one the
  // app or the public site set last.
  useEffect(() => {
    const previous = document.title;
    document.title = t('Sign in — Signal');
    return () => {
      document.title = previous;
    };
  }, []);

  // Auth-level errors (e.g. profile lookup failure after sign-in) arrive
  // via props after mount — mirror them into the visible error state.
  useEffect(() => {
    if (initialError) setErrorText(initialError);
  }, [initialError]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    let token = captchaToken;
    let down = captchaDown;
    if (turnstileEnabled && captchaDown && !token) {
      setBusy(true);
      token = await rerunCaptcha();
      setBusy(false);
      down = !token; // still couldn't run: send without, and Supabase decides
    }

    // The token goes to Supabase, which verifies it — see src/lib/captcha.ts
    // for why this page no longer checks it itself.
    if (!readyToSubmit(turnstileEnabled, token, down)) {
      setErrorText(t(CAPTCHA_PENDING));
      return;
    }

    // Agency email/password goes through the same guard as agency Google:
    // the intent flag makes App.tsx enforce staff/allowlist authorization
    // after authentication. Which login page was used never grants a role.
    if (loginType === 'agency') {
      localStorage.setItem('signal_login_intent', 'agency');
      localStorage.removeItem('signal_new_creator');
    }
    setBusy(true);
    if (signingUp) {
      // Creating the account is step one of applying. The application itself
      // is what a pending account is shown once it exists — see
      // PendingApproval, which routes to the form.
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: appRootUrl(), ...captchaOptions(token) },
      });
      setBusy(false);
      resetCaptcha();
      if (error) { setErrorText(authError(error.message)); return; }
      try { localStorage.setItem('signal_new_creator', 'true'); } catch { /* private mode */ }
      // No session means Supabase is set to confirm addresses first. Say so
      // plainly — otherwise the page looks like it did nothing.
      if (!data.session) {
        setNotice(
          t('Check {email} for a link to confirm your address. Once you have, come back and your application is waiting.', { email }),
        );
      }
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email, password, options: captchaOptions(token),
    });
    if (error) { setErrorText(authError(error.message)); resetCaptcha(); }
    setBusy(false);
  };

  const handleGoogleLogin = async () => {
    setErrorText('');
    if (loginType === 'agency') {
      localStorage.setItem('signal_login_intent', 'agency');
      localStorage.removeItem('signal_new_creator');
    } else {
      localStorage.setItem('signal_new_creator', 'true');
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // The app's own address, not the origin: "/" is the marketing site now,
      // and returning there would show a signed-in visitor the public page.
      // This value must also be present in Supabase's Redirect URLs — an
      // unlisted redirect is silently replaced with the project's Site URL,
      // which is how sign-in used to land on the vercel.app domain.
      options: { redirectTo: appRootUrl() },
    });
    if (error) { setErrorText(friendlyAuthError(error.message)); setBusy(false); }
  };

  /**
   * Send a password reset link.
   *
   * Supabase's own flow — no new authentication is introduced, which is the
   * whole reason this was missing: the portal offered email/password sign-in
   * with no way back in for someone who had forgotten theirs.
   *
   * The confirmation is deliberately the SAME whether or not the address has
   * an account. Saying "no account with that email" turns this box into a way
   * to find out who is signed to Signal.
   */
  const handleReset = async () => {
    setErrorText('');
    const addr = email.trim();
    if (!addr) {
      setResetNote(t('Enter your email above first, then press this again.'));
      return;
    }
    if (!readyToSubmit(turnstileEnabled, captchaToken, captchaDown)) {
      setResetNote(t(CAPTCHA_PENDING));
      return;
    }
    setBusy(true);
    const res = await supabase.auth
      .resetPasswordForEmail(addr, { redirectTo: appRootUrl(), ...captchaOptions(captchaToken) })
      .catch(() => null);
    setBusy(false);
    resetCaptcha();
    // Only a CAPTCHA refusal is reported; any other outcome gets the same
    // answer, so this box cannot be used to learn who has an account.
    if (isCaptchaRefusal(res?.error?.message)) { setResetNote(t(CAPTCHA_REFUSED)); return; }
    setResetNote(t('If {email} has a Signal account, a reset link is on its way. Check your spam folder too.', { email: addr }));
  };

  const formProps = { email, setEmail, password, setPassword, showPass, setShowPass, busy, errorText, loginType, setLoginType, handleLogin, handleGoogleLogin, handleReset, resetNote, setCaptchaToken, setCaptchaDown, signingUp, setSigningUp, notice, setErrorText, captchaKey, captchaDown, retryCaptcha: resetCaptcha };

  // Grid cells are declared as data so the stagger index and the markup
  // cannot fall out of step. Crops are anchored per photograph; none of
  // these frames carries text, per the brief.
  const CELLS: Array<{ cls: string; asset: EditorialAsset; position: string; sizes: string }> = [
    { cls: 'portal-cell-a', asset: 'cap-portrait', position: '50% 26%', sizes: '20vw' },
    { cls: 'portal-cell-b', asset: 'jersey-duo', position: '50% 30%', sizes: '20vw' },
    // Two product stills break up a wall of faces — the grid read as six
    // portraits and nothing else, which is monotony however good the
    // photographs are.
    { cls: 'portal-cell-c', asset: 'brand-zip', position: '50% 46%', sizes: '20vw' },
    { cls: 'portal-cell-d', asset: 'city-duo', position: '50% 34%', sizes: '20vw' },
    { cls: 'portal-cell-e', asset: 'brand-spill', position: '50% 54%', sizes: '20vw' },
  ];

  return (
    <div className="signal-public signal-portal">
      {/* ── Paper: authentication ──────────────────────────────── */}
      <motion.div className="portal-auth" {...riseIn(prefersReduced)}>
        <div className="portal-auth-top">
          <a href="/" aria-label={t('Signal — home')} className="pub-wordmark" style={{ textDecoration: 'none' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
              <img
                src="/brand/generated/signal-mark.webp"
                alt=""
                aria-hidden="true"
                width={512}
                height={217}
                style={{ width: 34, height: 'auto', display: 'block' }}
              />
              <span
                className="pub-display"
                style={{ fontSize: 20, letterSpacing: '-0.04em', color: 'var(--pub-on-ink)' }}
              >
                Signal
              </span>
            </span>
          </a>
        </div>

        <div className="portal-auth-body">
          <LoginForm {...formProps} />
        </div>

        {/* One photograph under the form on narrow screens, where the grid
            is hidden — a miniature collage beside a login form helps nobody. */}
        <div className="portal-mobile">
          <EditorialImage
            asset="basketball-circle"
            sizes="(min-width: 1024px) 0px, 100vw"
            ratio="16 / 10"
            position="50% 40%"
          />
        </div>

        <div className="portal-auth-foot">
          <a href="/" className="portal-back">
            <ArrowLeft aria-hidden="true" style={{ width: 14, height: 14 }} />
            {t('Back to Signal')}
          </a>
          {/* Reachable without signing in, which is the point. */}
          <nav aria-label={t('Legal')} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 18px' }}>
            <a href="/privacy" className="portal-legal-link">
              {t('Privacy')}
            </a>
            <a href="/terms" className="portal-legal-link">
              {t('Terms')}
            </a>
          </nav>
        </div>
      </motion.div>

      {/* ── Ink: the photographic grid ─────────────────────────── */}
      <div className="portal-gallery" aria-hidden="true">
        <motion.div
          className="portal-cell portal-cell-hero"
          initial={prefersReduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.9, ease: EASE }}
        >
          <EditorialImage
            asset="basketball-circle"
            alt=""
            sizes="42vw"
            ratio="auto"
            position="50% 46%"
            style={{ height: '100%', aspectRatio: 'auto', background: 'transparent' }}
          />
        </motion.div>

        {CELLS.map((cell, i) => (
          <motion.div
            key={cell.cls}
            className={`portal-cell ${cell.cls}`}
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReduced ? { duration: 0 } : { duration: 0.5, ease: EASE, delay: 0.12 + i * 0.06 }
            }
          >
            <EditorialImage
              asset={cell.asset}
              alt=""
              sizes={cell.sizes}
              ratio="auto"
              position={cell.position}
              style={{ height: '100%', aspectRatio: 'auto', background: 'transparent' }}
            />
          </motion.div>
        ))}

        {/* The one text tile allowed in the composition. */}
        <motion.div
          className="portal-statement"
          initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.5, ease: EASE, delay: 0.3 }}
        >
          <p className="pub-display portal-statement-title">
            {t('Creator culture')}
            <br />
            {t('moves fast.')}
          </p>
          <p className="portal-statement-sub">{t('Signal helps you move with it.')}</p>
        </motion.div>
      </div>
    </div>
  );
}
