import React, { useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import AdminDashboard from './components/admin/AdminDashboard';
import InfluencerDashboard from './components/influencer/InfluencerDashboard';
import Login from './components/Login';
import { supabase } from './lib/supabaseClient';
import type { Profile } from './types';

function fallbackProfile(authUser: User): Profile {
  const role = authUser.user_metadata?.role === 'admin' ? 'admin' : 'influencer';
  const accessLevel: Profile['access_level'] =
    authUser.user_metadata?.access_level || (role === 'admin' ? 'admin' : 'influencer');

  return {
    id: authUser.id,
    full_name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'Signal User',
    username: authUser.user_metadata?.username || authUser.email?.split('@')[0] || 'signaluser',
    email: authUser.email || '',
    role,
    access_level: accessLevel,
    theme_preference: 'dark',
  };
}

async function hydrateProfile(authUser: User, timeoutMs = 5000): Promise<Profile> {
  const fallback = fallbackProfile(authUser);

  const profilePromise = supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .single()
    .then(({ data, error }: { data: Profile | null; error: unknown }) => {
      if (error || !data) return fallback;
      return data;
    })
    .catch(() => fallback);

  const timeoutPromise = new Promise<Profile>((resolve) =>
    setTimeout(() => resolve(fallback), timeoutMs)
  );

  return Promise.race([profilePromise, timeoutPromise]);
}

export default function App() {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!active) return;
        if (session?.user) {
          const profile = await hydrateProfile(session.user);
          if (active) setUser(profile);
        } else {
          if (active) setUser(null);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    const failSafe = window.setTimeout(() => { if (active) setLoading(false); }, 7000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event: string, session: Session | null) => {
        if (!active) return;
        try {
          if (session?.user) {
            const profile = await hydrateProfile(session.user);
            if (active) setUser(profile);
          } else {
            if (active) setUser(null);
          }
        } catch {
          if (active) setUser(null);
        } finally {
          if (active) setLoading(false);
        }
      }
    );

    bootstrap();

    return () => {
      active = false;
      window.clearTimeout(failSafe);
      subscription.unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0F1E]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center font-black text-white text-xl shadow-lg shadow-violet-500/30">
            S
          </div>
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2 h-2 rounded-full bg-violet-400 animate-bounce"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
          <p className="text-white/40 text-sm">Loading Signal Agency...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {user.role === 'admin' ? (
        <AdminDashboard user={user} onLogout={() => supabase.auth.signOut()} />
      ) : (
        <InfluencerDashboard user={user} onLogout={() => supabase.auth.signOut()} />
      )}
    </div>
  );
}
