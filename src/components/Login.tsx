import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../lib/supabaseClient';
import { Eye, EyeOff } from 'lucide-react';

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

function TypeSelector({ value, onChange }: { value: LoginType; onChange: (v: LoginType) => void }) {
  return (
    <div
      className="flex mb-6 p-1 rounded-2xl"
      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
    >
      {(['influencer', 'agency'] as const).map(t => (
        <button
          key={t}
          type="button"
          onClick={() => onChange(t)}
          className="relative flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm font-bold rounded-xl transition-colors"
          style={{ color: value === t ? '#fff' : 'rgba(255,255,255,0.35)' }}
        >
          {value === t && (
            <motion.div
              layoutId="login-type-pill"
              transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              className="absolute inset-0 rounded-xl"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', boxShadow: '0 2px 12px rgba(99,102,241,0.40)' }}
            />
          )}
          <span className="relative z-10 text-[10px]">{t === 'influencer' ? '✦' : '⬡'}</span>
          <span className="relative z-10 capitalize">{t}</span>
        </button>
      ))}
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

  const inputStyle: React.CSSProperties = {
    width: '100%', height: 50,
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: '0 16px',
    color: '#f1f5f9',
    fontSize: 15,
    outline: 'none',
    transition: 'border-color 0.15s',
  };

  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, color: '#f1f5f9', letterSpacing: '-0.02em', marginBottom: 4 }}>
          {isInfluencer ? 'Welcome back' : 'Agency Portal'}
        </h2>
        <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.38)' }}>
          {isInfluencer ? 'Sign in to your creator dashboard' : 'Staff access only'}
        </p>
      </div>

      <TypeSelector value={loginType} onChange={setLoginType} />

      <AnimatePresence mode="wait">
        {!isInfluencer ? (
          <motion.div key="agency" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
            <div style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 12, background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.22)', fontSize: 12, color: 'rgba(255,255,255,0.50)', lineHeight: 1.5 }}>
              Signal Agency staff only. Contact your team admin for access.
            </div>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={busy}
              style={{
                width: '100%', height: 50, borderRadius: 999,
                background: 'rgba(255,255,255,0.07)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#f1f5f9', fontSize: 14, fontWeight: 600,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1,
                transition: 'all 0.15s',
              }}
            >
              <GoogleIcon />
              Continue with Google
            </button>
            <AnimatePresence>
              {errorText && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  style={{ marginTop: 12, padding: '10px 14px', borderRadius: 12, background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.30)', fontSize: 13, color: '#f87171' }}>
                  {errorText}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div key="influencer" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={busy}
              style={{
                width: '100%', height: 50, borderRadius: 999,
                background: 'rgba(255,255,255,0.07)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#f1f5f9', fontSize: 14, fontWeight: 600,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1,
                marginBottom: 16, transition: 'all 0.15s',
              }}
            >
              <GoogleIcon />
              Continue with Google
            </button>

            <div style={{ position: 'relative', marginBottom: 16 }}>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center' }}>
                <div style={{ width: '100%', borderTop: '1px solid rgba(255,255,255,0.08)' }} />
              </div>
              <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
                <span style={{ padding: '0 12px', fontSize: 11, color: 'rgba(255,255,255,0.30)', background: 'transparent', fontWeight: 500, letterSpacing: '0.05em' }}>
                  or sign in with email
                </span>
              </div>
            </div>

            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                required
                style={inputStyle}
              />
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Your password"
                  required
                  style={{ ...inputStyle, paddingRight: 48 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', cursor: 'pointer', padding: 0 }}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <AnimatePresence>
                {errorText && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                    style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.30)', fontSize: 13, color: '#f87171' }}>
                    {errorText}
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="submit"
                disabled={busy}
                style={{
                  height: 50, borderRadius: 999,
                  background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                  boxShadow: '0 4px 24px rgba(99,102,241,0.35)',
                  color: '#fff', fontSize: 14, fontWeight: 700, border: 'none',
                  cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.7 : 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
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
                ) : 'Sign in'}
              </button>
            </form>

            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.28)' }}>New to Signal? </span>
              <a
                href="/register"
                onClick={e => { e.preventDefault(); handleGoogleLogin(); }}
                style={{ fontSize: 12, fontWeight: 700, color: '#818cf8', textDecoration: 'none' }}
              >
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
function SignalOrb() {
  return (
    <div style={{ position: 'relative', width: 580, height: 580, flexShrink: 0 }}>
      {/* Outer glow halo */}
      <div style={{
        position: 'absolute', inset: -60,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(99,102,241,0.20) 0%, transparent 70%)',
        filter: 'blur(40px)',
      }} />

      {/* Main orb body */}
      <div style={{
        position: 'absolute', inset: 0,
        borderRadius: '50%',
        background: 'radial-gradient(circle at 38% 36%, rgba(167,139,250,0.95) 0%, rgba(99,102,241,0.80) 30%, rgba(67,56,202,0.60) 55%, rgba(37,99,235,0.30) 75%, transparent 90%)',
        overflow: 'hidden',
      }}>
        {/* Arc slice stripes — vertical ellipses like Crunchy */}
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
              border: '1px solid rgba(255,255,255,0.18)',
              background: `linear-gradient(to right, transparent, rgba(255,255,255,${0.02 + i * 0.01}), transparent)`,
              pointerEvents: 'none',
            }}
          />
        ))}

        {/* "Signal." brand inside orb */}
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', flexDirection: 'column',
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
      </div>

      {/* Floating labels — positioned around the orb like Crunchy */}
      <motion.div
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        style={{ position: 'absolute', top: '12%', left: '12%' }}
      >
        <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.65)', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
          Brand partnerships
        </span>
      </motion.div>

      <motion.div
        animate={{ y: [0, 6, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
        style={{ position: 'absolute', top: '50%', left: '-4%', transform: 'translateY(-50%)' }}
      >
        <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.65)', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
          AI coaching
        </span>
      </motion.div>

      <motion.div
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
        style={{ position: 'absolute', bottom: '14%', right: '6%', textAlign: 'right' }}
      >
        <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.65)', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
          Growth analytics
        </span>
      </motion.div>
    </div>
  );
}

export default function Login() {
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [busy, setBusy]           = useState(false);
  const [errorText, setErrorText] = useState('');
  const [loginType, setLoginType] = useState<LoginType>('influencer');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErrorText(error.message);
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
    if (error) { setErrorText(error.message); setBusy(false); }
  };

  const handleDemoLogin = () => {
    localStorage.setItem('signal_demo', loginType === 'agency' ? 'admin' : 'creator');
    window.location.reload();
  };

  const formProps = { email, setEmail, password, setPassword, showPass, setShowPass, busy, errorText, loginType, setLoginType, handleLogin, handleGoogleLogin };

  return (
    <div style={{ minHeight: '100vh', background: '#08080e', overflow: 'hidden', position: 'relative' }}>

      {/* ── Top navigation bar ─────────────────────────────────── */}
      <nav style={{
        position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '28px 48px',
      }}>
        <span className="syne font-black" style={{ fontSize: 22, color: '#f1f5f9', letterSpacing: '-0.03em' }}>Signal.</span>
        <div style={{ display: 'flex', gap: 36, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.35)' }}>
          {['Creators', 'Agency', 'About'].map(label => (
            <span key={label} style={{ cursor: 'pointer', transition: 'color 0.15s' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.75)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.35)')}>
              {label}
            </span>
          ))}
        </div>
      </nav>

      {/* ── MOBILE ─────────────────────────────────────────────── */}
      <div className="md:hidden" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '100px 24px 48px', position: 'relative' }}>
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
          <div style={{ textAlign: 'center', marginBottom: 36 }}>
            <div className="syne font-black" style={{ fontSize: 32, color: '#f1f5f9', letterSpacing: '-0.04em', marginBottom: 6 }}>Signal.</div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.22em', color: 'rgba(255,255,255,0.30)' }}>Creator Portal</div>
          </div>
          <div style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: 28,
            padding: '28px 24px',
            backdropFilter: 'blur(24px)',
          }}>
            <LoginForm {...formProps} />
          </div>
          <div style={{ textAlign: 'center', marginTop: 20 }}>
            <button type="button" onClick={handleDemoLogin}
              style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.22)', fontSize: 11, cursor: 'pointer', letterSpacing: '0.05em' }}>
              Try demo
            </button>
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
              <span style={{
                background: 'linear-gradient(135deg, #a78bfa 0%, #818cf8 40%, #60a5fa 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}>
                on signal.
              </span>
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
                  <div style={{
                    width: 7, height: 7, borderRadius: '50%',
                    background: 'linear-gradient(135deg, #6366f1, #818cf8)',
                    boxShadow: '0 0 8px rgba(99,102,241,0.6)',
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
          {/* Orb positioned right-center, slightly overflowing */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            style={{ position: 'absolute', right: -80, top: '50%', transform: 'translateY(-50%)', zIndex: 0 }}
          >
            <SignalOrb />
          </motion.div>

          {/* Login card — floats over the orb */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 30, delay: 0.15 }}
            style={{
              position: 'relative', zIndex: 20,
              width: 360,
              background: 'rgba(8,8,14,0.80)',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 28,
              padding: '32px 28px',
              backdropFilter: 'blur(32px)',
              WebkitBackdropFilter: 'blur(32px)',
              boxShadow: '0 32px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04) inset',
            }}
          >
            <LoginForm {...formProps} />
            <div style={{ textAlign: 'center', marginTop: 18 }}>
              <button
                type="button"
                onClick={handleDemoLogin}
                style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.20)', fontSize: 11, cursor: 'pointer', letterSpacing: '0.06em', transition: 'color 0.15s' }}
                onMouseEnter={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.45)')}
                onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.20)')}
              >
                Try demo
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
