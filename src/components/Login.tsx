import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../lib/supabaseClient';
import { Eye, EyeOff, Sparkles, TrendingUp, Users, Zap } from 'lucide-react';

const features = [
  { icon: TrendingUp, label: 'Track your growth', desc: 'Real-time analytics across every platform' },
  { icon: Users, label: 'Manage your roster', desc: 'Full influencer CRM built for agencies' },
  { icon: Zap, label: 'AI-powered coaching', desc: 'Personalised tasks and content tips daily' },
  { icon: Sparkles, label: 'Brand deal ready', desc: 'Know exactly when you\'re deal-eligible' },
];

export default function Login() {
  const [mode, setMode] = useState<'admin' | 'influencer'>('influencer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorText('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErrorText(error.message);
    setBusy(false);
  };

  return (
    <div className="flex min-h-screen bg-[#0A0F1E] text-white overflow-hidden">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-[55%] relative flex-col justify-between p-12 overflow-hidden">
        {/* Gradient orbs */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -left-40 w-96 h-96 bg-violet-600/30 rounded-full blur-3xl" />
          <div className="absolute top-1/2 -right-20 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl" />
          <div className="absolute -bottom-20 left-1/3 w-72 h-72 bg-pink-500/15 rounded-full blur-3xl" />
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-16">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center font-black text-lg shadow-lg shadow-violet-500/30">
              S
            </div>
            <div>
              <div className="font-bold text-lg tracking-tight">Signal Agency</div>
              <div className="text-xs text-white/40 tracking-widest uppercase">HQ Platform</div>
            </div>
          </div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/70 mb-6">
              <Sparkles className="w-3 h-3 text-violet-400" />
              Built for creators and the people who grow them
            </div>
            <h1 className="text-5xl font-black tracking-tight leading-[1.1] mb-6">
              Your career,<br />
              <span className="bg-gradient-to-r from-violet-400 to-pink-400 bg-clip-text text-transparent">
                on signal.
              </span>
            </h1>
            <p className="text-lg text-white/50 leading-relaxed max-w-md">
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
              className="rounded-2xl border border-white/8 bg-white/5 p-4 backdrop-blur-sm"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500/30 to-indigo-500/30 flex items-center justify-center mb-3">
                <f.icon className="w-4 h-4 text-violet-300" />
              </div>
              <div className="font-semibold text-sm mb-1">{f.label}</div>
              <div className="text-xs text-white/45 leading-relaxed">{f.desc}</div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Right panel */}
      <div className="flex flex-1 items-center justify-center bg-white p-8">
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md"
        >
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center font-black text-lg">
              S
            </div>
            <div className="font-bold text-slate-900 text-lg">Signal Agency</div>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Welcome back</h2>
            <p className="mt-2 text-sm text-slate-500">Sign in to your dashboard</p>
          </div>

          {/* Mode toggle */}
          <div className="mb-8 flex rounded-2xl bg-slate-100 p-1.5 gap-1">
            {(['influencer', 'admin'] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setEmail('');
                  setErrorText('');
                }}
                className={`flex-1 rounded-xl py-2.5 text-sm font-semibold transition-all duration-200 ${
                  mode === m
                    ? m === 'influencer'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-200'
                      : 'bg-slate-900 text-white shadow-md'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {m === 'influencer' ? 'Creator' : 'Manager'}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <div className="mb-6 rounded-2xl bg-slate-50 border border-slate-100 p-4">
                <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Demo credentials</div>
                <div className="text-sm text-slate-600 font-medium">
                  {mode === 'influencer' ? 'maya.demo@signalagency.app' : 'shayne@luxenovastudios.com'}
                </div>
                <button
                  type="button"
                  onClick={() => setEmail(mode === 'influencer' ? 'maya.demo@signalagency.app' : 'shayne@luxenovastudios.com')}
                  className="mt-2 text-xs font-semibold text-violet-600 hover:text-violet-700 transition"
                >
                  Use this email →
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-50"
                placeholder={mode === 'influencer' ? 'maya.demo@signalagency.app' : 'shayne@luxenovastudios.com'}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">Password</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 pr-12 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-50"
                  placeholder="Your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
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
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
                >
                  {errorText}
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={busy}
              className={`w-full rounded-2xl px-4 py-3.5 text-sm font-bold text-white transition-all duration-200 ${
                mode === 'influencer'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 shadow-lg shadow-violet-200'
                  : 'bg-slate-900 hover:bg-slate-800 shadow-lg shadow-slate-200'
              } disabled:opacity-60 disabled:cursor-not-allowed`}
            >
              {busy ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Signing in...
                </span>
              ) : (
                `Sign in to Signal`
              )}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
