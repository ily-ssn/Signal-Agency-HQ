import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';
import { isCreator } from './lib/permissions';
import type { Profile } from './types';
import Login from './components/Login';
import AgencyLayout from './components/agency/AgencyLayout';
import CreatorLayout from './components/creator/CreatorLayout';
import WelcomeScreen from './components/WelcomeScreen';
import LockScreen from './components/LockScreen';
import { useInactivity } from './hooks/useInactivity';
import { ShieldAlert } from 'lucide-react';

const PendingApproval  = React.lazy(() => import('./components/PendingApproval'));
const RegistrationForm = React.lazy(() => import('./components/RegistrationForm'));

const PublicMediaKit = React.lazy(() => import('./components/creator/PublicMediaKit'));

// ── Profile hydration ─────────────────────────────────────────
function fallbackProfile(authUser: User): Profile {
  const role = (authUser.user_metadata?.role ?? 'creator') as Profile['role'];
  return {
    id: authUser.id,
    full_name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'Signal User',
    username: authUser.user_metadata?.username || authUser.email?.split('@')[0] || 'signaluser',
    email: authUser.email || '',
    role,
    access_level: role,
  };
}

// Returns null when no profile exists or when the profile is incomplete (needs registration)
async function hydrateProfile(authUser: User): Promise<Profile | null> {
  if (!isSupabaseConfigured) return fallbackProfile(authUser);
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .single();
    if (error?.code === 'PGRST116') return null; // row not found → new user
    if (error || !data) {
      // Never fall open on error when Supabase is configured — block access
      console.error('[auth] hydrateProfile error:', error?.message);
      return null;
    }
    const profile = data as Profile;
    // Any non-staff account with no social handle = RegistrationForm was never
    // completed. Catch this regardless of approval_status so the check works
    // even if the DB trigger wasn't patched to set 'pending'.
    const isStaff = ['owner', 'admin', 'ops'].includes(profile.role);
    if (!isStaff && !profile.instagram_handle && !profile.tiktok_handle && !profile.youtube_handle) {
      return null;
    }
    return profile;
  } catch {
    return null;
  }
}

// ── AI runner — all calls route to the backend Claude endpoint ───
async function generateOffline(_prompt: string): Promise<string> {
  // Server-side Claude handles all AI — this path is only hit when the
  // Express server is unreachable (network error / cold start).
  return '';
}

// ── Authenticated app shell ────────────────────────────────────
const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

function AuthenticatedApp() {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [locked, setLocked] = useState(false);
  const [adminAccessDenied, setAdminAccessDenied] = useState(false);
  // authUser is set when Supabase session exists but no profile row yet (new user)
  const [pendingAuthUser, setPendingAuthUser] = useState<User | null>(null);

  const { resume } = useInactivity(
    IDLE_TIMEOUT_MS,
    () => { if (user) setLocked(true); }
  );

  const runAI = useCallback(async (prompt: string, system?: string): Promise<string> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        const res = await fetch('/api/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ prompt, system, userId: session.user.id }),
        });
        const data = await res.json();
        if (res.ok && data.text) return data.text;
      }
    } catch {}
    return generateOffline(system ? `${system}\n\n${prompt}` : prompt);
  }, []);

  useEffect(() => {
    let active = true;
    // Hard deadline: if loading is STILL true after 8s, show login.
    // NOT cleared when onAuthStateChange fires — protects against
    // hydrateProfile hanging indefinitely after the auth event.
    const failSafe = setTimeout(() => { if (active) setLoading(false); }, 8000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event: string, session: Session | null) => {
        if (!active) return;
        if (session?.user) {
          const profile = await hydrateProfile(session.user);
          if (!active) return;
          if (profile === null) {
            // New user — show registration form
            setPendingAuthUser(session.user);
            setUser(null);
          } else {
            setPendingAuthUser(null);
            const key = `signal_welcome_${profile.id}`;
            if (!localStorage.getItem(key) && profile.approval_status !== 'pending') {
              setShowWelcome(true);
            }
            setUser(profile);
          }
          setLoading(false);
        } else {
          setUser(null);
          setPendingAuthUser(null);
          setLoading(false);
        }
      }
    );

    return () => { active = false; clearTimeout(failSafe); subscription.unsubscribe(); };
  }, []);

  // Real-time listener: when the pending user's profile gets approved/rejected,
  // update state immediately so they don't have to refresh
  useEffect(() => {
    if (!user?.id || (user.approval_status !== 'pending' && user.approval_status !== 'rejected')) return;
    const channel = supabase
      .channel(`approval-watch:${user.id}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'profiles',
        filter: `id=eq.${user.id}`,
      }, (payload) => {
        const updated = payload.new as Profile;
        if (updated.approval_status === 'approved') {
          setUser(updated);
        } else if (updated.approval_status === 'rejected') {
          setUser(updated);
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, user?.approval_status]);

  function handleLogout() {
    supabase.auth.signOut();
    setUser(null);
    setPendingAuthUser(null);
    setLocked(false);
  }

  function handleUnlock() {
    setLocked(false);
    resume();
  }

  if (loading) return <LoadingSpinner />;

  // Lock screen — shown over any authenticated state after idle
  if (locked && user) {
    return (
      <AnimatePresence>
        <LockScreen
          key="lock"
          user={user}
          onUnlock={handleUnlock}
          onSignOut={handleLogout}
        />
      </AnimatePresence>
    );
  }

  // New user just signed in via Google/email — needs to complete registration
  if (pendingAuthUser) {
    return (
      <React.Suspense fallback={<LoadingSpinner />}>
        <RegistrationForm
          authUser={pendingAuthUser}
          onComplete={(profile) => {
            setPendingAuthUser(null);
            setUser(profile);
          }}
          onCancel={() => {
            supabase.auth.signOut();
            setPendingAuthUser(null);
          }}
        />
      </React.Suspense>
    );
  }

  if (!user) return <Login />;

  // User registered but awaiting admin approval
  if (user.approval_status === 'pending' || user.approval_status === 'rejected') {
    return (
      <React.Suspense fallback={<LoadingSpinner />}>
        <PendingApproval
          user={user}
          onLogout={handleLogout}
          onRefresh={async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.user) return;
            const fresh = await hydrateProfile(session.user);
            if (fresh) setUser(fresh);
          }}
        />
      </React.Suspense>
    );
  }

  if (showWelcome) {
    return <WelcomeScreen user={user} onDismiss={() => {
      localStorage.setItem(`signal_welcome_${user.id}`, '1');
      setShowWelcome(false);
    }} />;
  }

  if (isCreator(user)) {
    return <CreatorLayout user={user} onLogout={handleLogout} runAI={runAI} />;
  }
  return <AgencyLayout user={user} onLogout={handleLogout} runAI={runAI} />;
}

function LoadingSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg-base)' }}>
      <div className="flex flex-col items-center gap-5">
        <div className="w-11 h-11 rounded-2xl flex items-center justify-center syne font-black text-lg text-white"
          style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', boxShadow: '0 0 24px rgba(99,102,241,0.3)' }}>
          S
        </div>
        <div className="flex gap-1.5">
          {[0,1,2].map(i => (
            <div key={i} className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce"
              style={{ animationDelay: `${i * 0.12}s`, opacity: 0.7 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────
export default function App() {
  if (window.location.pathname.startsWith('/kit/')) {
    return (
      <React.Suspense fallback={<div style={{ background: '#0a0a0f', minHeight: '100vh' }} />}>
        <PublicMediaKit />
      </React.Suspense>
    );
  }
  return <AuthenticatedApp />;
}
