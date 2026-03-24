import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Profile } from '../types';
import { cn } from '../lib/utils';

interface Props {
  onLogin: (user: Profile) => void;
  admins: Profile[];
  demoInfluencer: Profile;
}

export default function Login({ onLogin, admins, demoInfluencer }: Props) {
  const [mode, setMode] = useState<'admin' | 'influencer'>('admin');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');

  const resolveUser = () => {
    const normalized = usernameOrEmail.trim().toLowerCase();

    if (mode === 'admin') {
      const matchedAdmin =
        admins.find(
          (admin) =>
            admin.username.toLowerCase() === normalized || admin.email.toLowerCase() === normalized
        ) || admins[0];

      return matchedAdmin;
    }

    return demoInfluencer;
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedUser = resolveUser();
    onLogin(matchedUser);
  };

  return (
    <div className="flex min-h-screen bg-slate-950 text-white">
      <div className="hidden flex-1 flex-col justify-center overflow-hidden bg-gradient-to-br from-blue-700 via-blue-600 to-slate-950 p-16 lg:flex">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.24em]">
            Signal Agency
          </div>
          <h1 className="max-w-xl text-6xl font-black tracking-tight">Manage creators, deals, tasks, and proof uploads in one place.</h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-blue-100/80">
            A cleaner operating system for Shayne, Craig, and the influencers they manage.
          </p>
        </motion.div>
      </div>

      <div className="flex flex-1 items-center justify-center bg-white p-8 text-slate-900">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.22em] text-blue-700">
              Shared Login
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Welcome back</h2>
            <p className="mt-2 text-sm text-slate-500">Use admin mode or influencer mode from the same sign-in screen.</p>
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
                Username or Email
              </label>
              <input
                type="text"
                value={usernameOrEmail}
                onChange={(e) => setUsernameOrEmail(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-blue-500 focus:bg-white"
                placeholder={mode === 'admin' ? 'shaynesignal or craigsignal' : 'mayasignal'}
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
                placeholder="Demo mode: any password works"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700"
            >
              Enter Signal
            </button>
          </form>

          <div className="mt-8 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
            <div className="font-semibold text-slate-800">Demo accounts</div>
            <div className="mt-2">Admin: shaynesignal or craigsignal</div>
            <div>Influencer: mayasignal</div>
          </div>
        </div>
      </div>
    </div>
  );
}
