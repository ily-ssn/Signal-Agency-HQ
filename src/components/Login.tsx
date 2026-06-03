import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../lib/supabaseClient';
import { validateInviteCode } from '../lib/db';
import { Eye, EyeOff, Sparkles, TrendingUp, Users, Zap } from 'lucide-react';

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

const features = [
  { icon: TrendingUp, label: 'Track your growth',    desc: 'Real-time analytics across every platform' },
  { icon: Users,     label: 'Manage your roster',    desc: 'Full influencer CRM built for agencies' },
  { icon: Zap,       label: 'AI-powered coaching',   desc: 'Personalised tasks and content tips daily' },
  { icon: Sparkles,  label: 'Brand deal ready',      desc: 'Know exactly when you\'re deal-eligible' },
];

type LoginType = 'influencer' | 'agency';

// ── Login type selector pill ──────────────────────────────────
function TypeSelector({ value, onChange, dark }: { value: LoginType; onChange: (v: LoginType) => void; dark?: boolean }) {
  const types: { id: LoginType; label: string; emoji: string }[] = [
    { id: 'influencer', label: 'Influencer', emoji: '✦' },
    { id: 'agency',     label: 'Agency',     emoji: '⬡' },
  ];
  return (
    <div
      className="flex mb-6 p-1 rounded-2xl"
      style={{
        background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
        border: dark ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.08)',
      }}
    >
      {types.map(t => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className="relative flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm font-bold rounded-xl transition-colors"
          style={{ color: value === t.id ? '#fff' : dark ? 'rgba(255,255,255,0.40)' : '#64748b' }}
        >
          {value === t.id && (
            <motion.div
              layoutId="login-type-pill"
              transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              className="absolute inset-0 rounded-xl"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', boxShadow: '0 2px 12px rgba(99,102,241,0.40)' }}
            />
          )}
          <span className="relative z-10 text-[11px]">{t.emoji}</span>
          <span className="relative z-10">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

// ── Shared form used by both mobile and desktop ───────────────
function LoginContent({
  email, setEmail,
  password, setPassword,
  showPass, setShowPass,
  busy, errorText,
  loginType, setLoginType,
  handleLogin, handleGoogleLogin,
  inviteCode, setInviteCode,
  inviteError,
  dark,
}: {
  email: string; setEmail: (v: string) => void;
  password: string; setPassword: (v: string) => void;
  showPass: boolean; setShowPass: (v: boolean) => void;
  busy: boolean; errorText: string;
  loginType: LoginType; setLoginType: (v: LoginType) => void;
  handleLogin: (e: React.FormEvent) => void;
  handleGoogleLogin: () => void;
  inviteCode: string; setInviteCode: (v: string) => void;
  inviteError: string;
  dark?: boolean;
}) {
  const isInfluencer = loginType === 'influencer';
  const labelColor   = dark ? 'rgba(255,255,255,0.45)' : undefined;
  const headingColor = dark ? '#f1f5f9' : '#0f172a';
  const subColor     = dark ? 'rgba(255,255,255,0.40)' : '#64748b';

  const inputCls = dark
    ? 'w-full rounded-xl border px-4 text-base text-white placeholder-white/25 outline-none transition'
    : 'w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900 placeholder-slate-400 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-50';

  const inputStyle: React.CSSProperties = dark
    ? { height: 52, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)', backdropFilter: 'blur(8px)', color: '#f1f5f9', fontSize: 16 }
    : { height: 52, fontSize: 16 };

  return (
    <>
      {/* Heading */}
      <div className="mb-5">
        <h2 className="text-2xl font-black tracking-tight" style={{ color: headingColor }}>
          {isInfluencer ? 'Welcome back' : 'Agency Portal'}
        </h2>
        <p className="mt-1 text-sm" style={{ color: subColor }}>
          {isInfluencer ? 'Sign in to your creator dashboard' : 'Staff access only'}
        </p>
      </div>

      {/* Type selector */}
      <TypeSelector value={loginType} onChange={setLoginType} dark={dark} />

      {/* Agency tab — Google only */}
      <AnimatePresence>
        {!isInfluencer && (
          <motion.div
            key="agency-section"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            {/* Agency note */}
            <div
              className="mb-5 px-4 py-3 rounded-xl text-xs font-medium"
              style={{
                background: dark ? 'rgba(99,102,241,0.10)' : 'rgba(99,102,241,0.06)',
                border: '1px solid rgba(99,102,241,0.20)',
                color: dark ? 'rgba(255,255,255,0.55)' : '#6366f1',
              }}
            >
              This portal is for Signal Agency staff only. Access is restricted — contact your team admin if you need access.
            </div>

            {/* Agency Google button */}
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={busy}
              className="pressable w-full flex items-center justify-center gap-3 rounded-xl font-semibold text-sm mb-4 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{
                height: 48,
                background: dark ? 'rgba(255,255,255,0.07)' : '#fff',
                border: `1px solid ${dark ? 'rgba(255,255,255,0.14)' : '#e2e8f0'}`,
                color: dark ? '#f1f5f9' : '#0f172a',
                backdropFilter: dark ? 'blur(8px)' : undefined,
              }}
            >
              <GoogleIcon />
              Continue with Google
            </button>

            <AnimatePresence>
              {errorText && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 mb-4"
                >
                  {errorText}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Influencer tab */}
      <AnimatePresence>
        {isInfluencer && (
          <motion.div
            key="influencer-section"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            {/* Invite code field */}
            <div className="mb-4">
              <label className="block text-xs font-bold uppercase tracking-widest mb-2" style={{ color: labelColor ?? '#64748b' }}>
                Invite Code
              </label>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                className={inputCls}
                style={inputStyle}
                placeholder="e.g. SIGNAL-2026-ALPHA"
                autoComplete="off"
                spellCheck={false}
              />
              <AnimatePresence>
                {inviteError && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-1.5 text-xs text-red-400"
                  >
                    {inviteError}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>

            {/* Google OAuth */}
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={busy}
              className="pressable w-full flex items-center justify-center gap-3 rounded-xl font-semibold text-sm mb-4 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{
                height: 48,
                background: dark ? 'rgba(255,255,255,0.07)' : '#fff',
                border: `1px solid ${dark ? 'rgba(255,255,255,0.14)' : '#e2e8f0'}`,
                color: dark ? '#f1f5f9' : '#0f172a',
                backdropFilter: dark ? 'blur(8px)' : undefined,
              }}
            >
              <GoogleIcon />
              Continue with Google
            </button>

            <div className="relative mb-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t" style={{ borderColor: dark ? 'rgba(255,255,255,0.10)' : '#e2e8f0' }} />
              </div>
              <div className="relative flex justify-center">
                <span className="px-3 text-xs font-medium" style={{ background: dark ? 'transparent' : '#fff', color: dark ? 'rgba(255,255,255,0.35)' : '#94a3b8' }}>
                  or sign in with email
                </span>
              </div>
            </div>

            {/* Email / Password form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest mb-2" style={{ color: labelColor ?? '#64748b' }}>
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputCls}
                  style={inputStyle}
                  placeholder="you@gmail.com"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-widest mb-2" style={{ color: labelColor ?? '#64748b' }}>
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputCls}
                    style={{ ...inputStyle, paddingRight: 48 }}
                    placeholder="Your password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="pressable absolute right-4 top-1/2 -translate-y-1/2 transition"
                    style={{ color: dark ? 'rgba(255,255,255,0.40)' : '#94a3b8' }}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {errorText && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400"
                  >
                    {errorText}
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="submit"
                disabled={busy}
                className="pressable w-full rounded-xl text-base font-bold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                style={{
                  height: 52,
                  background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                  boxShadow: '0 4px 24px rgba(99,102,241,0.35)',
                }}
              >
                {busy ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Signing in...
                  </span>
                ) : 'Sign in as Creator'}
              </button>
            </form>

            {/* Register link */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-5 text-center"
            >
              <span className="text-xs" style={{ color: dark ? 'rgba(255,255,255,0.30)' : '#94a3b8' }}>
                New to Signal?{' '}
              </span>
              <a
                href="/register"
                onClick={(e) => { e.preventDefault(); handleGoogleLogin(); }}
                className="text-xs font-bold"
                style={{ color: '#6366f1' }}
              >
                Register now
              </a>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function Login() {
  const [email, setEmail]           = useState('');
  const [password, setPassword]     = useState('');
  const [showPass, setShowPass]     = useState(false);
  const [busy, setBusy]             = useState(false);
  const [errorText, setErrorText]   = useState('');
  const [loginType, setLoginType]   = useState<LoginType>('influencer');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteError, setInviteError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setInviteError('');

    // Validate invite code for influencers before email/password login
    if (loginType === 'influencer') {
      if (!inviteCode.trim()) {
        setInviteError('Please enter your invite code to continue.');
        return;
      }
      setBusy(true);
      const valid = await validateInviteCode(inviteCode);
      if (!valid) {
        setInviteError('Invalid or already used invite code. Contact Signal to get yours.');
        setBusy(false);
        return;
      }
      localStorage.setItem('signal_invite_code', inviteCode.toUpperCase().trim());
      localStorage.setItem('signal_login_intent', 'influencer');
    }

    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErrorText(error.message);
    setBusy(false);
  };

  const handleGoogleLogin = async () => {
    setErrorText('');
    setInviteError('');

    if (loginType === 'influencer') {
      if (!inviteCode.trim()) {
        setInviteError('Please enter your invite code to continue.');
        return;
      }
      setBusy(true);
      const valid = await validateInviteCode(inviteCode);
      if (!valid) {
        setInviteError('Invalid or already used invite code. Contact Signal to get yours.');
        setBusy(false);
        return;
      }
      localStorage.setItem('signal_invite_code', inviteCode.toUpperCase().trim());
      localStorage.setItem('signal_login_intent', 'influencer');
    } else {
      // Agency path — store intent only
      localStorage.setItem('signal_login_intent', 'agency');
    }

    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setErrorText(error.message);
      setBusy(false);
    }
  };

  const sharedProps = {
    email, setEmail,
    password, setPassword,
    showPass, setShowPass,
    busy, errorText,
    loginType, setLoginType,
    handleLogin, handleGoogleLogin,
    inviteCode, setInviteCode,
    inviteError,
  };

  return (
    <div className="flex min-h-screen overflow-hidden" style={{ background: '#0a0a0f' }}>

      {/* ── MOBILE ───────────────────────────────────────────── */}
      <div
        className="md:hidden flex flex-col items-center justify-center min-h-screen w-full px-6 relative overflow-hidden"
        style={{
          background: '#0a0a0f',
          backgroundImage: [
            'radial-gradient(ellipse at 20% 50%, rgba(99,102,241,0.15) 0%, transparent 60%)',
            'radial-gradient(ellipse at 80% 20%, rgba(59,130,246,0.10) 0%, transparent 60%)',
          ].join(', '),
        }}
      >
        <div
          style={{
            position: 'absolute', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 340, height: 340,
            background: 'radial-gradient(circle, rgba(99,102,241,0.22), transparent 70%)',
            filter: 'blur(60px)',
            animation: 'pulse 4s ease-in-out infinite',
            pointerEvents: 'none', zIndex: 0,
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          className="w-full max-w-sm relative z-10"
        >
          <div className="flex flex-col items-center mb-8 text-center">
            <div className="syne text-3xl font-black tracking-tight mb-1" style={{ color: '#f1f5f9' }}>
              Signal.
            </div>
            <div className="text-[10px] font-black uppercase tracking-[0.22em]" style={{ color: 'rgba(255,255,255,0.35)' }}>
              Creator Portal
            </div>
          </div>

          <LoginContent {...sharedProps} dark />
        </motion.div>
      </div>

      {/* ── DESKTOP ──────────────────────────────────────────── */}
      <div
        className="hidden md:flex w-full"
        style={{
          backgroundImage: [
            'radial-gradient(ellipse at 20% 50%, rgba(99,102,241,0.12) 0%, transparent 60%)',
            'radial-gradient(ellipse at 80% 20%, rgba(59,130,246,0.08) 0%, transparent 60%)',
          ].join(', '),
        }}
      >
        {/* Left panel */}
        <div className="hidden lg:flex lg:w-[55%] relative flex-col justify-between p-12 overflow-hidden">
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -top-40 -left-40 w-96 h-96 bg-violet-600/25 rounded-full blur-3xl" />
            <div className="absolute top-1/2 -right-20 w-80 h-80 bg-indigo-500/15 rounded-full blur-3xl" />
            <div className="absolute -bottom-20 left-1/3 w-72 h-72 bg-blue-500/10 rounded-full blur-3xl" />
          </div>

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-16">
              <div className="syne text-2xl font-black tracking-tight" style={{ color: '#f1f5f9' }}>Signal.</div>
              <div className="text-[10px] font-black uppercase tracking-[0.22em] mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                Creator Portal
              </div>
            </div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <div
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold mb-6"
                style={{ border: '1px solid rgba(255,255,255,0.10)', background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.65)' }}
              >
                <Sparkles className="w-3 h-3" style={{ color: '#a78bfa' }} />
                Built for creators and the people who grow them
              </div>
              <h1 className="text-5xl font-black tracking-tight leading-[1.1] mb-6" style={{ color: '#f1f5f9' }}>
                Your career,<br />
                <span className="bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent">
                  on signal.
                </span>
              </h1>
              <p className="text-lg leading-relaxed max-w-md" style={{ color: 'rgba(255,255,255,0.45)' }}>
                From training to brand deals — everything you need to grow as a creator, all in one place.
              </p>
            </motion.div>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-4">
            {features.map((f, i) => (
              <motion.div
                key={f.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.08 }}
                className="rounded-2xl p-4"
                style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(12px)' }}
              >
                <div className="w-8 h-8 rounded-xl flex items-center justify-center mb-3" style={{ background: 'rgba(99,102,241,0.20)' }}>
                  <f.icon className="w-4 h-4" style={{ color: '#a78bfa' }} />
                </div>
                <div className="font-semibold text-sm mb-1" style={{ color: '#f1f5f9' }}>{f.label}</div>
                <div className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.40)' }}>{f.desc}</div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Right panel — login card */}
        <div className="flex flex-1 flex-col items-center justify-center p-6 lg:p-8 relative">
          <div
            style={{
              position: 'absolute', top: '50%', left: '50%',
              transform: 'translate(-50%, -50%)',
              width: 300, height: 300,
              background: 'radial-gradient(circle, rgba(99,102,241,0.25), transparent 70%)',
              filter: 'blur(60px)',
              animation: 'pulse 4s ease-in-out infinite',
              pointerEvents: 'none', zIndex: 0,
            }}
          />

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="w-full max-w-md relative z-10 p-8 rounded-3xl"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.10)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
          >
            <div className="flex items-center gap-2 mb-7">
              <span className="syne text-xl font-black tracking-tight" style={{ color: '#f1f5f9' }}>Signal.</span>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                Creator Portal
              </span>
            </div>

            <LoginContent {...sharedProps} dark />
          </motion.div>
        </div>
      </div>
    </div>
  );
}
