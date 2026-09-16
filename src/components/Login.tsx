import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';

// Map raw Supabase auth errors to messages a creator can act on
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'Wrong email or password. If you signed up with Google, use the Google button instead.';
  }
  if (m.includes('email not confirmed')) {
    return 'Please confirm your email first — check your inbox for the verification link.';
  }
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Could not reach the login server. Check your connection and try again.';
  }
  return message;
}
import { Eye, EyeOff, ArrowRight } from 'lucide-react';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
    </svg>
  );
}

type LoginType = 'influencer' | 'agency';

// ── Pill input with left icon ──────────────────────────────────
function PillInput({ icon, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { icon: React.ReactNode }) {
  return (
    <div style={{ position: 'relative' }}>
      <span style={{
        position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)',
        color: 'rgba(255,255,255,0.30)', pointerEvents: 'none', display: 'flex', alignItems: 'center',
      }}>
        {icon}
      </span>
      <input
        {...props}
        className={`signal-auth-field ${props.className ?? ''}`}
        style={{
          width: '100%', height: 54,
          background: 'rgba(255,255,255,0.07)',
          border: '1px solid rgba(255,255,255,0.10)',
          borderRadius: 999,
          paddingLeft: 46, paddingRight: 16,
          fontSize: 15, color: '#f1f5f9',
          outline: 'none',
          ...props.style,
        }}
      />
    </div>
  );
}

function LoginForm({
  email, setEmail, password, setPassword,
  showPass, setShowPass, busy, errorText,
  loginType, setLoginType,
  handleLogin, handleGoogleLogin,
}: {
  email: string; setEmail: (v: string) => void;
  password: string; setPassword: (v: string) => void;
  showPass: boolean; setShowPass: (v: boolean) => void;
  busy: boolean; errorText: string;
  loginType: LoginType; setLoginType: (v: LoginType) => void;
  handleLogin: (e: React.FormEvent) => void;
  handleGoogleLogin: () => void;
}) {
  const isInfluencer = loginType === 'influencer';

  // Shared email/password form — one implementation for both portals.
  // Authorization (staff vs creator) is enforced in App.tsx after
  // authentication, never by which tab rendered this form.
  const credentialsForm = (
    <>
      {/* Divider */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.08)' }} />
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.30)', fontWeight: 500, letterSpacing: '0.05em', flexShrink: 0 }}>or email</span>
        <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.08)' }} />
      </div>

      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Email pill */}
        <PillInput
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="e-mail address"
          required
          autoComplete="email"
          icon={<span style={{ fontSize: 14 }}>@</span>}
        />

        {/* Password pill + I forgot inline */}
        <div style={{ position: 'relative' }}>
          <PillInput
            type={showPass ? 'text' : 'password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="password"
            required
            autoComplete="current-password"
            style={{ paddingRight: 90 }}
            icon={
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>
            }
          />
          <button
            type="button"
            onClick={() => setShowPass(!showPass)}
            style={{
              position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
              background: 'rgba(255,255,255,0.10)', border: 'none', borderRadius: 999,
              padding: '4px 10px', fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.55)',
              cursor: 'pointer',
            }}
          >
            {showPass ? 'hide' : 'show'}
          </button>
        </div>

        <AnimatePresence>
          {errorText && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.18)', fontSize: 13, color: '#dc2626' }}>
              {errorText}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Submit — dark pill with arrow */}
        <button
          type="submit"
          disabled={busy}
          className="signal-auth-submit"
          style={{
            marginTop: 4,
            height: 54, borderRadius: 999,
            background: '#0a0a0f',
            color: '#fff', fontSize: 14, fontWeight: 700, border: 'none',
            cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.7 : 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            boxShadow: '0 4px 20px rgba(0,0,0,0.18)',
            transition: 'all 0.15s',
          }}
        >
          {busy ? (
            <>
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Signing in...
            </>
          ) : (
            <><span>Sign in</span><ArrowRight size={15} /></>
          )}
        </button>
      </form>
    </>
  );

  return (
    <>
      {/* Visible keyboard focus for auth controls — the pill inputs set
          outline:none for their custom look, which otherwise removes the
          focus indicator entirely. */}
      <style>{`
        .signal-auth-field:focus-visible {
          outline: none;
          border-color: rgba(99,102,241,0.75) !important;
          box-shadow: 0 0 0 3px rgba(99,102,241,0.30);
        }
        .signal-auth-submit:focus-visible,
        .signal-auth-google:focus-visible {
          outline: 2px solid #818cf8;
          outline-offset: 2px;
        }
      `}</style>
      {!isSupabaseConfigured && (
        <div style={{
          marginBottom: 16, padding: '10px 14px', borderRadius: 12,
          background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.25)',
          fontSize: 12, color: '#fbbf24', lineHeight: 1.5,
        }}>
          Login is unavailable: this deployment is missing its Supabase configuration
          (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY environment variables).
        </div>
      )}
      {/* ── Card top row: Signal. + tab switcher ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <span className="syne" style={{ fontSize: 17, fontWeight: 900, color: '#f1f5f9', letterSpacing: '-0.03em' }}>Signal.</span>
        <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.07)', borderRadius: 999, padding: 3 }}>
          {(['influencer', 'agency'] as const).map(t => (
            <button
              key={t}
              type="button"
              onClick={() => setLoginType(t)}
              style={{
                position: 'relative', padding: '5px 14px', borderRadius: 999,
                fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer',
                background: loginType === t ? '#6366f1' : 'transparent',
                color: loginType === t ? '#fff' : 'rgba(255,255,255,0.40)',
                transition: 'all 0.15s', textTransform: 'capitalize',
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* ── Heading row: "Log in" + Google pill ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, gap: 12 }}>
        <h2 style={{ fontSize: 38, fontWeight: 900, color: '#f1f5f9', letterSpacing: '-0.04em', lineHeight: 1, margin: 0 }}>
          {isInfluencer ? 'Log in.' : 'Agency.'}
        </h2>
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={busy}
          className="signal-auth-google"
          style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '8px 14px', borderRadius: 999, flexShrink: 0, marginTop: 4,
            background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)',
            fontSize: 12, fontWeight: 600, color: '#f1f5f9',
            cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1,
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
            transition: 'all 0.15s',
          }}
        >
          <GoogleIcon />
          Google
        </button>
      </div>

      <AnimatePresence mode="wait">
        {!isInfluencer ? (
          <motion.div key="agency" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.40)', marginBottom: 20, lineHeight: 1.6 }}>
              Staff access only. Sign in with your agency email or continue with Google.
            </p>
            {credentialsForm}
          </motion.div>
        ) : (
          <motion.div key="influencer" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {credentialsForm}

            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.28)' }}>New to Signal? </span>
              <a href="/register" onClick={e => { e.preventDefault(); handleGoogleLogin(); }}
                style={{ fontSize: 12, fontWeight: 700, color: '#6366f1', textDecoration: 'none' }}>
                Register now
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ── Giant orb with arc slices (Crunchy-inspired) ──────────────
// Floating glass chip label — no static transform on the element motion
// animates (mixing the two makes the transform fight itself every frame)
function OrbChip({
  label, style, float, duration, delay, className,
}: { label: string; style: React.CSSProperties; float: number; duration: number; delay: number; className?: string }) {
  return (
    <motion.div
      className={className ?? 'flex'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, y: [0, float, 0] }}
      transition={{
        opacity: { duration: 0.8, delay: delay + 0.4 },
        y: { duration, repeat: Infinity, ease: 'easeInOut', delay },
      }}
      style={{
        position: 'absolute',
        alignItems: 'center', gap: 7,
        padding: '7px 14px', borderRadius: 999,
        background: 'rgba(255,255,255,0.08)',
        border: '1px solid rgba(255,255,255,0.14)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.20)',
        whiteSpace: 'nowrap',
        // Decorative: never intercept clicks meant for the form,
        // and always sit above the orb but below the auth card.
        pointerEvents: 'none',
        zIndex: 10,
        ...style,
      }}
    >
      <span style={{
        width: 5, height: 5, borderRadius: '50%',
        background: '#a5b4fc', boxShadow: '0 0 8px rgba(165,180,252,0.9)',
        flexShrink: 0,
      }} />
      <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.80)', letterSpacing: '0.04em' }}>
        {label}
      </span>
    </motion.div>
  );
}

function SignalOrb() {
  return (
    <div style={{ position: 'relative', width: 580, height: 580, flexShrink: 0 }}>
      {/* Outer glow halo — slow breathing */}
      <motion.div
        animate={{ opacity: [0.7, 1, 0.7], scale: [1, 1.05, 1] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        style={{
          position: 'absolute', inset: -60,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(99,102,241,0.22) 0%, transparent 70%)',
          filter: 'blur(40px)',
        }}
      />

      {/* Main orb body — gentle breathing */}
      <motion.div
        animate={{ scale: [1, 1.015, 1] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        style={{
          position: 'absolute', inset: 0,
          borderRadius: '50%',
          background: 'radial-gradient(circle at 38% 36%, rgba(167,139,250,0.95) 0%, rgba(99,102,241,0.80) 30%, rgba(67,56,202,0.60) 55%, rgba(37,99,235,0.30) 75%, transparent 90%)',
          overflow: 'hidden',
        }}
      >
        {/* Arc stripe field — very slow rotation for a living globe feel */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 90, repeat: Infinity, ease: 'linear' }}
          style={{ position: 'absolute', inset: '-20%' }}
        >
          {[-220, -110, 0, 110, 220].map((x, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                top: '50%', left: '50%',
                width: 140,
                height: '115%',
                transform: `translate(calc(-50% + ${x}px), -50%)`,
                borderRadius: '50%',
                border: '1px solid rgba(255,255,255,0.16)',
                background: `linear-gradient(to right, transparent, rgba(255,255,255,${0.02 + i * 0.01}), transparent)`,
                pointerEvents: 'none',
              }}
            />
          ))}
        </motion.div>

        {/* Specular sweep — a soft light band drifting across */}
        <motion.div
          animate={{ x: ['-30%', '30%', '-30%'] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.07) 48%, rgba(255,255,255,0.10) 52%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        {/* "Signal." brand inside orb — hidden below xl, where the narrow
            pane would put it behind the auth card (nav wordmark covers
            branding there) */}
        <div className="hidden xl:flex" style={{
          position: 'absolute', inset: 0,
          flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          gap: 6,
        }}>
          <span className="syne" style={{
            fontSize: 52, fontWeight: 900, color: 'rgba(255,255,255,0.95)',
            letterSpacing: '-0.04em', textShadow: '0 2px 40px rgba(0,0,0,0.3)',
          }}>Signal.</span>
          <span style={{
            fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.25em', color: 'rgba(255,255,255,0.50)',
          }}>Creator Platform</span>
        </div>
      </motion.div>

      {/* Floating chips — distributed in the negative space AROUND the
          auth card (never behind it). Hidden below xl where the pane is
          too narrow to guarantee clearance. */}
      <OrbChip label="Brand partnerships" className="hidden xl:flex" style={{ top: '8%',  left: '40%' }}  float={-7} duration={4.5} delay={0} />
      <OrbChip label="AI coaching"        className="hidden xl:flex" style={{ top: '63%', left: '46%' }}  float={7}  duration={5.2} delay={0.8} />
      <OrbChip label="Growth analytics"   className="hidden xl:flex" style={{ bottom: '20%', left: '42%' }} float={-6} duration={4.8} delay={1.5} />
    </div>
  );
}

export default function Login({ initialError = '' }: { initialError?: string }) {
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [busy, setBusy]           = useState(false);
  const [errorText, setErrorText] = useState(initialError);
  const [loginType, setLoginType] = useState<LoginType>('influencer');

  // Auth-level errors (e.g. profile lookup failure after sign-in) arrive
  // via props after mount — mirror them into the visible error state.
  useEffect(() => {
    if (initialError) setErrorText(initialError);
  }, [initialError]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    // Agency email/password goes through the same guard as agency Google:
    // the intent flag makes App.tsx enforce staff/allowlist authorization
    // after authentication. Which login page was used never grants a role.
    if (loginType === 'agency') {
      localStorage.setItem('signal_login_intent', 'agency');
      localStorage.removeItem('signal_new_creator');
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErrorText(friendlyAuthError(error.message));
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
      options: { redirectTo: window.location.origin },
    });
    if (error) { setErrorText(friendlyAuthError(error.message)); setBusy(false); }
  };

  const formProps = { email, setEmail, password, setPassword, showPass, setShowPass, busy, errorText, loginType, setLoginType, handleLogin, handleGoogleLogin };

  return (
    <div style={{ minHeight: '100vh', background: '#08080e', overflow: 'hidden', position: 'relative' }}>

      {/* ── Ambient drifting glow field ────────────────────────── */}
      <motion.div
        animate={{ x: [0, 60, 0], y: [0, -40, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
        style={{
          position: 'absolute', top: '-15%', left: '-10%',
          width: 560, height: 560, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(99,102,241,0.10) 0%, transparent 70%)',
          filter: 'blur(70px)', pointerEvents: 'none',
        }}
      />
      <motion.div
        animate={{ x: [0, -70, 0], y: [0, 50, 0] }}
        transition={{ duration: 32, repeat: Infinity, ease: 'easeInOut', delay: 4 }}
        style={{
          position: 'absolute', bottom: '-20%', left: '30%',
          width: 640, height: 640, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(139,92,246,0.08) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none',
        }}
      />

      {/* ── Top navigation bar ─────────────────────────────────── */}
      <nav style={{
        position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '28px 48px',
      }}>
        <span className="syne font-black" style={{ fontSize: 22, color: '#f1f5f9', letterSpacing: '-0.03em' }}>Signal.</span>
        <span
          style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.35)', cursor: 'pointer', transition: 'color 0.15s' }}
          onMouseEnter={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.75)')}
          onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.35)')}
        >
          About
        </span>
      </nav>

      {/* ── MOBILE ─────────────────────────────────────────────── */}
      <div className="flex flex-col items-center justify-center md:hidden" style={{ minHeight: '100vh', padding: '100px 24px 48px', position: 'relative' }}>
        {/* Mobile orb background */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 400, height: 400, borderRadius: '50%',
          background: 'radial-gradient(circle at 40% 40%, rgba(139,92,246,0.40) 0%, rgba(99,102,241,0.25) 40%, transparent 70%)',
          filter: 'blur(60px)', pointerEvents: 'none',
        }} />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          style={{ width: '100%', maxWidth: 360, position: 'relative', zIndex: 10 }}
        >
          <div style={{
            background: 'rgba(12,12,18,0.92)',
            border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: 28,
            padding: '28px 24px',
            backdropFilter: 'blur(40px)',
            WebkitBackdropFilter: 'blur(40px)',
            boxShadow: '0 20px 60px rgba(0,0,0,0.28)',
          }}>
            <LoginForm {...formProps} />
          </div>
        </motion.div>
      </div>

      {/* ── DESKTOP ────────────────────────────────────────────── */}
      <div className="hidden md:flex" style={{ minHeight: '100vh' }}>

        {/* LEFT — headline + copy + feature list */}
        <div style={{
          flex: '0 0 52%',
          display: 'flex', flexDirection: 'column', justifyContent: 'center',
          padding: '120px 72px 80px',
          position: 'relative',
        }}>
          {/* Subtle ambient glow bottom-left */}
          <div style={{
            position: 'absolute', bottom: -80, left: -60,
            width: 420, height: 420, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 70%)',
            filter: 'blur(80px)', pointerEvents: 'none',
          }} />

          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <h1 className="syne" style={{
              fontSize: 'clamp(52px, 5.5vw, 82px)',
              fontWeight: 900,
              lineHeight: 0.95,
              letterSpacing: '-0.04em',
              color: '#f1f5f9',
              marginBottom: 28,
            }}>
              Your career,<br />
              <motion.span
                animate={{ backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
                transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
                style={{
                  background: 'linear-gradient(115deg, #a78bfa 0%, #818cf8 30%, #60a5fa 50%, #818cf8 70%, #a78bfa 100%)',
                  backgroundSize: '220% 100%',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                on signal.
              </motion.span>
            </h1>

            <p style={{
              fontSize: 17, lineHeight: 1.75,
              color: 'rgba(255,255,255,0.38)',
              maxWidth: 380, marginBottom: 56,
            }}>
              From training to brand deals —<br />everything you need to grow, all in one place.
            </p>

            {/* Feature labels — floating dots + text like Crunchy labels */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {[
                { label: 'Brand partnerships, simplified', delay: 0.2 },
                { label: 'AI-powered daily coaching',      delay: 0.3 },
                { label: 'Real-time growth analytics',     delay: 0.4 },
              ].map(({ label, delay }) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay }}
                  style={{ display: 'flex', alignItems: 'center', gap: 14 }}
                >
                  <motion.div
                    animate={{ scale: [1, 1.35, 1], boxShadow: [
                      '0 0 6px rgba(99,102,241,0.5)',
                      '0 0 14px rgba(99,102,241,0.9)',
                      '0 0 6px rgba(99,102,241,0.5)',
                    ] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: delay * 4 }}
                    style={{
                      width: 7, height: 7, borderRadius: '50%',
                      background: 'linear-gradient(135deg, #6366f1, #818cf8)',
                      flexShrink: 0,
                    }} />
                  <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.52)', fontWeight: 500, letterSpacing: '0.01em' }}>
                    {label}
                  </span>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* RIGHT — orb + login card floating over it */}
        <div style={{
          flex: '0 0 48%',
          position: 'relative',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          overflow: 'hidden',
        }}>
          {/* Orb positioned right of the card so its branding and chips
              fill the negative space instead of hiding behind the form */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            style={{ position: 'absolute', right: -140, top: '50%', y: '-50%', zIndex: 0 }}
          >
            <SignalOrb />
          </motion.div>

          {/* Login card — anchored left of the pane; foreground layer */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 30, delay: 0.15 }}
            style={{ position: 'relative', zIndex: 20, width: 370, marginRight: 'auto', marginLeft: 28 }}
          >
            <div style={{
              background: 'rgba(12,12,18,0.92)',
              border: '1px solid rgba(255,255,255,0.10)',
              borderRadius: 28,
              padding: '32px 28px',
              backdropFilter: 'blur(48px)',
              WebkitBackdropFilter: 'blur(48px)',
              boxShadow: '0 32px 80px rgba(0,0,0,0.50), 0 1px 0 rgba(255,255,255,0.08) inset',
            }}>
              <LoginForm {...formProps} />
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
