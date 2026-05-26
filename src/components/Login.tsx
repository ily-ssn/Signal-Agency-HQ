import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../lib/supabaseClient';
import { Eye, EyeOff, Sparkles, TrendingUp, Users, Zap, ChevronRight } from 'lucide-react';
import type { Profile } from '../types';
import { DEMO_STAFF, DEMO_CREATORS } from '../data/demoSeed';
import { getRoleLabel } from '../lib/permissions';

interface Props {
  onDemoLogin?: (profile: Profile) => void;
}

const features = [
  { icon: TrendingUp, label: 'Track your growth', desc: 'Real-time analytics across every platform' },
  { icon: Users, label: 'Manage your roster', desc: 'Full influencer CRM built for agencies' },
  { icon: Zap, label: 'AI-powered coaching', desc: 'Personalised tasks and content tips daily' },
  { icon: Sparkles, label: 'Brand deal ready', desc: 'Know exactly when you\'re deal-eligible' },
];

// Demo accounts shown on the login screen
const DEMO_ACCOUNTS: Array<{ profile: Profile; description: string }> = [
  {
    profile: DEMO_STAFF[0], // Shayne Lewis — owner
    description: 'Full agency access, financials',
  },
  {
    profile: DEMO_STAFF[1], // Craig Henderson — admin
    description: 'Agency manager view',
  },
  {
    profile: DEMO_CREATORS[0], // Maya Thompson — creator
    description: 'Beauty creator, micro tier',
  },
  {
    profile: DEMO_CREATORS[1], // Jordan Blake — creator
    description: 'Fitness creator, micro tier',
  },
];

const ROLE_COLORS: Record<string, string> = {
  owner: '#f59e0b',
  admin: '#6366f1',
  ops: '#10b981',
  creator: '#e1306c',
};

function initials(name: string): string {
  const p = name.trim().split(' ');
  return p.length >= 2 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
}

export default function Login({ onDemoLogin }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [showDemoPanel, setShowDemoPanel] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorText('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErrorText(error.message);
    setBusy(false);
  };

  function loginAsDemo(profile: Profile) {
    onDemoLogin?.(profile);
  }

  return (
    <div className="flex min-h-screen bg-[#0A0F1E] text-white overflow-hidden">
      {/* Left panel — desktop only */}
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

      {/* Right panel — full screen on mobile, right column on desktop */}
      <div className="flex flex-1 flex-col min-h-screen lg:min-h-0 items-center justify-center bg-white lg:justify-center p-6 lg:p-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="w-full max-w-md"
        >
          {/* Mobile logo + brand — larger, more breathing room */}
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center font-black text-xl shadow-lg shadow-violet-500/25">
              S
            </div>
            <div>
              <div className="font-bold text-slate-900 text-xl leading-tight">Signal Agency</div>
              <div className="text-xs text-slate-400 tracking-widest uppercase mt-0.5">HQ Platform</div>
            </div>
          </div>

          {/* Heading */}
          <div className="mb-6">
            <h2 className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900">Welcome back</h2>
            <p className="mt-2 text-sm text-slate-500">Sign in to your dashboard</p>
          </div>

          {/* Demo login section */}
          <div className="mb-6 rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDemoPanel(o => !o)}
              className="pressable w-full flex items-center justify-between px-4 py-3.5 bg-slate-50 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                Try a demo account
              </span>
              <motion.div
                animate={{ rotate: showDemoPanel ? 90 : 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              >
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </motion.div>
            </button>

            <AnimatePresence>
              {showDemoPanel && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white">
                    {DEMO_ACCOUNTS.map((acct, i) => {
                      const color = ROLE_COLORS[acct.profile.role] ?? '#6366f1';
                      return (
                        <motion.button
                          key={acct.profile.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.05 }}
                          type="button"
                          onClick={() => loginAsDemo(acct.profile)}
                          className="pressable flex items-center gap-2.5 p-3.5 rounded-xl border border-slate-100 hover:border-violet-200 hover:bg-violet-50 transition-all text-left group"
                        >
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 text-white"
                            style={{ background: color }}
                          >
                            {initials(acct.profile.full_name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-800 truncate leading-tight">
                              {acct.profile.full_name}
                            </div>
                            {/* Role with colored dot */}
                            <div className="flex items-center gap-1 mt-0.5">
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ background: color }}
                              />
                              <span
                                className="text-[10px] font-semibold uppercase tracking-wide"
                                style={{ color }}
                              >
                                {getRoleLabel(acct.profile.role)}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                              {acct.description}
                            </div>
                          </div>
                          {/* Tappable chevron */}
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-violet-400 transition-colors shrink-0" />
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Divider — only shown when demo panel is NOT expanded on mobile */}
          <AnimatePresence>
            {!showDemoPanel && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="relative mb-6"
              >
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white px-3 text-xs text-slate-400 font-medium">or sign in with email</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Show the divider again on desktop regardless */}
          {showDemoPanel && (
            <div className="hidden lg:block relative mb-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-xs text-slate-400 font-medium">or sign in with email</span>
              </div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-base text-slate-900 placeholder-slate-400 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-50"
                placeholder="you@example.com"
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
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 pr-12 text-base text-slate-900 placeholder-slate-400 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-50"
                  placeholder="Your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="pressable absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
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
              className="pressable w-full rounded-2xl px-4 py-4 text-base font-bold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 shadow-lg shadow-violet-200 disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-200"
            >
              {busy ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Signing in...
                </span>
              ) : 'Sign in to Signal'}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
