import React, { useEffect, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import AdminDashboard from './components/admin/AdminDashboard';
import InfluencerDashboard from './components/influencer/InfluencerDashboard';
import Login from './components/Login';
import { supabase } from './lib/supabaseClient';
import { Profile } from './types';

function fallbackProfileFromAuthUser(authUser: SupabaseUser): Profile {
  const role = authUser.user_metadata?.role === 'admin' ? 'admin' : 'influencer';
  const accessLevel =
    authUser.user_metadata?.access_level ||
    (role === 'admin' ? 'admin' : 'influencer');

  return {
    id: authUser.id,
    full_name:
      authUser.user_metadata?.full_name ||
      authUser.email?.split('@')[0] ||
      'Signal User',
    username:
      authUser.user_metadata?.username ||
      authUser.email?.split('@')[0] ||
      'signaluser',
    email: authUser.email || '',
    role,
    access_level: accessLevel,
    theme_preference: 'dark',
  };
}

async function hydrateProfileWithTimeout(authUser: SupabaseUser, timeoutMs = 5000): Promise<Profile> {
  const fallback = fallbackProfileFromAuthUser(authUser);

  const profilePromise = supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .single()
    .then(({ data, error }) => {
      if (error || !data) return fallback;
      return data as Profile;
    })
    .catch(() => fallback);

  const timeoutPromise = new Promise<Profile>((resolve) => {
    setTimeout(() => resolve(fallback), timeoutMs);
  });

  return Promise.race([profilePromise, timeoutPromise]);
}

export default function App() {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!active) return;

        if (session?.user) {
          const profile = await hydrateProfileWithTimeout(session.user, 5000);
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

    const failSafe = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 7000);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!active) return;

      try {
        if (session?.user) {
          const profile = await hydrateProfileWithTimeout(session.user, 5000);
          if (active) setUser(profile);
        } else {
          if (active) setUser(null);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    });

    bootstrap();

    return () => {
      active = false;
      window.clearTimeout(failSafe);
      subscription.unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-4 text-sm">
          Loading Signal Agency...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {user.role === 'admin' ? (
        <AdminDashboard
          user={user}
          onLogout={() => {
            supabase.auth.signOut();
          }}
        />
      ) : (
        <InfluencerDashboard
          user={user}
          onLogout={() => {
            supabase.auth.signOut();
          }}
        />
      )}
    </div>
  );
}
