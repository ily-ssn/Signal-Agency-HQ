import React, { useState } from 'react';
import { motion } from 'motion/react';
import { supabase } from '../lib/supabaseClient';
import { cn } from '../lib/utils';

export default function Login() {
  const [mode, setMode] = useState<'admin' | 'influencer'>('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorText('');

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setErrorText(error.message);
    }

    setBusy(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-950 text-white">
      <div className="hidden flex-1 flex-col justify-center overflow-hidden bg-gradient-to-br from-blue-700 via-blue-600 to-slate-950 p-16 lg:flex">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.24em]">
            Signal Agency
          </div>
          <h1 className="max-w-xl text-6xl font-black tracking-tight">
            Real sign-in for admins and influencers.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-blue-100/80">
            Shared login screen, role-based routing, and a cleaner path to real data.
          </p>
        </motion.div>
      </div>

      <div className="flex flex-1 items-center justify-center bg-white p-8 text-slate-900">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.22em] text-blue-700">
              Supabase Login
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Welcome back</h2>
            <p className="mt-2 text-sm text-slate-500">
              Sign in with the email and password stored in Supabase Auth.
            </p>
          </div>

          <div className="mb-8 flex rounded-2xl bg-slate-100 p-1">
            <button
              onClick={() => setMode('admin')}
              className={cn(
                'flex-1 rounded-xl py-3 text-sm font-semibold transition',
                mode === 'admin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              )}
            >
              Admin
            </button>
            <button
              onClick={() => setMode('influencer')}
              className={cn(
                'flex-1 rounded-xl py-3 text-sm font-semibold transition',
                mode === 'influencer' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500'
              )}
            >
              Influencer
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-[0.18em] text-slate-600">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-blue-500 focus:bg-white"
                placeholder={
                  mode === 'admin'
                    ? 'shayne@luxenovastudios.com'
                    : 'maya.demo@signalagency.app'
                }
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-[0.18em] text-slate-600">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-blue-500 focus:bg-white"
                placeholder="Your account password"
              />
            </div>

            {errorText ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {errorText}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Enter Signal'}
            </button>
          </form>

          <div className="mt-8 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
            <div className="font-semibold text-slate-800">Before this works</div>
            <div className="mt-2">Create the users in Supabase Auth first.</div>
            <div>Then make sure each user has matching metadata for role and username.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
