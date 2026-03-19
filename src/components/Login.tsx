import React, { useState } from 'react';
import { motion } from 'motion/react';
import { User, Influencer } from '../types';
import { cn } from '../lib/utils';

interface Props {
  onLogin: (user: User) => void;
}

export default function Login({ onLogin }: Props) {
  const [mode, setMode] = useState<'team' | 'influencer'>('team');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'influencer') {
      onLogin({
        id: 'inf_123',
        username: username || 'sarah_styles',
        name: 'Sarah Johnson',
        role: 'influencer',
        avatar: 'https://i.pravatar.cc/150?u=sarah',
        niche: 'Fashion & Lifestyle',
        location: 'London, UK',
        status: 'Active',
        eligibility_score: 85,
        eligible_for_brands: true,
        onboarded: true,
        ig_followers: 145000,
        tiktok_followers: 320000,
        youtube_followers: 45000,
      } as Influencer);
    } else {
      onLogin({
        id: 'admin_1',
        username: username || 'shayne',
        name: 'Shayne Lewis',
        role: 'admin',
        avatar: 'https://i.pravatar.cc/150?u=shayne',
      });
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0f111a] text-slate-100">
      <div className={cn(
        "hidden lg:flex flex-1 flex-col justify-center p-16 relative overflow-hidden transition-colors duration-500",
        mode === 'influencer' ? "bg-gradient-to-br from-indigo-900 to-purple-900" : "bg-gradient-to-br from-indigo-600 to-purple-600"
      )}>
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '32px 32px' }} />
        <div className="relative z-10">
          <h1 className="font-serif text-6xl font-bold tracking-tight mb-4">SIGNAL.</h1>
          <p className="text-xl text-white/80 max-w-md leading-relaxed">
            The platform for next-generation influencer management. Built for those who move fast.
          </p>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-white text-slate-900">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-600 text-xs font-bold tracking-wider uppercase mb-6">
              <div className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
              Signal Access
            </div>
            <h2 className="font-serif text-3xl font-bold mb-2">Welcome back</h2>
            <p className="text-slate-500">Sign in to your Signal account</p>
          </div>

          <div className="flex p-1 bg-slate-100 rounded-xl mb-8">
            <button 
              onClick={() => setMode('team')}
              className={cn("flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all", mode === 'team' ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700")}
            >
              Agency Team
            </button>
            <button 
              onClick={() => setMode('influencer')}
              className={cn("flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all", mode === 'influencer' ? "bg-indigo-600 shadow-md shadow-indigo-600/20 text-white" : "text-slate-500 hover:text-slate-700")}
            >
              My Signal
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Username or Email</label>
              <input 
                type="text" 
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none"
                placeholder={mode === 'team' ? "username or email" : "email@... or @handle"}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Password</label>
              <input 
                type="password" 
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none"
                placeholder="••••••••"
              />
            </div>
            <button type="submit" className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:-translate-y-0.5 transition-all">
              Enter {mode === 'influencer' ? 'My Signal' : 'Signal'} →
            </button>
          </form>
          
          <div className="mt-8 text-center text-sm text-slate-500">
            Demo mode: Just click Enter to log in.
          </div>
        </div>
      </div>
    </div>
  );
}
