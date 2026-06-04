import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';
import { isCreator } from './lib/permissions';
import { isDemoMode } from './lib/db';
import { DEMO_STAFF, DEMO_CREATORS } from './data/demoSeed';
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

          // Agency portal guard — check intent set before OAuth
          const intent = localStorage.getItem('signal_login_intent');
          if (intent === 'agency') {
            localStorage.removeItem('signal_login_intent');
            const isStaff = profile && ['owner', 'admin', 'ops', 'staff'].includes(profile.role);
            if (!isStaff) {
              // Not staff (or new user with no profile) — block access
              await supabase.auth.signOut();
              setAdminAccessDenied(true);
              setLoading(false);
              return;
            }
          }

          if (profile === null) {
            // Only show registration form for explicitly new creator sign-ups.
            // If no flag is set, the user has an existing session but no profile
            // (e.g. an admin account before DB setup) — sign them out cleanly.
            const isNewCreator = localStorage.getItem('signal_new_creator') === 'true';
            if (isNewCreator) {
              setPendingAuthUser(session.user);
              setUser(null);
            } else {
              await supabase.auth.signOut();
              setUser(null);
              setPendingAuthUser(null);
            }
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

  // Demo mode — bypass all auth
  const demoType = localStorage.getItem('signal_demo');
  if (demoType === 'admin') {
    const demoAdmin = DEMO_STAFF.find(s => s.role === 'admin') ?? DEMO_STAFF[0];
    return (
      <AgencyLayout
        user={demoAdmin}
        onLogout={() => { localStorage.removeItem('signal_demo'); window.location.reload(); }}
        runAI={async () => ''}
      />
    );
  }
  if (demoType === 'creator') {
    const demoCreator = DEMO_CREATORS[0];
    return (
      <CreatorLayout
        user={demoCreator}
        onLogout={() => { localStorage.removeItem('signal_demo'); window.location.reload(); }}
        runAI={async () => ''}
      />
    );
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

  // Access denied screen — shown when non-staff tries agency portal
  if (adminAccessDenied) {
    return (
      <div
        className="flex min-h-screen items-center justify-center px-6"
        style={{
          background: '#0a0a0f',
          backgroundImage: 'radial-gradient(ellipse at 50% 30%, rgba(239,68,68,0.08) 0%, transparent 60%)',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          className="w-full max-w-sm text-center"
        >
          {/* Logo */}
          <div className="syne text-2xl font-black tracking-tight mb-8" style={{ color: '#f1f5f9' }}>
            Signal.
          </div>

          {/* Red shield */}
          <div
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-6"
            style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)' }}
          >
            <ShieldAlert className="w-8 h-8" style={{ color: '#f87171' }} />
          </div>

          <h1 className="text-2xl font-black tracking-tight mb-3" style={{ color: '#f1f5f9' }}>
            Access Denied
          </h1>
          <p className="text-sm leading-relaxed mb-8" style={{ color: 'rgba(255,255,255,0.45)' }}>
            This portal is for Signal Agency staff only. Your Google account is not authorised.
          </p>

          <div className="flex flex-col gap-3">
            <a
              href="mailto:hello@signalagency.co.uk"
              className="pressable w-full flex items-center justify-center rounded-xl font-semibold text-sm text-white"
              style={{
                height: 48,
                background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                boxShadow: '0 4px 20px rgba(99,102,241,0.30)',
                textDecoration: 'none',
              }}
            >
              Contact Our Team
            </a>
            <button
              type="button"
              onClick={() => setAdminAccessDenied(false)}
              className="pressable w-full flex items-center justify-center rounded-xl font-semibold text-sm"
              style={{
                height: 48,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.10)',
                color: '#f1f5f9',
              }}
            >
              Creator Login
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut();
              setAdminAccessDenied(false);
            }}
            className="mt-5 text-xs"
            style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.30)', cursor: 'pointer' }}
          >
            Try a different account
          </button>
        </motion.div>
      </div>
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
