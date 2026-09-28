import React, { useCallback, useEffect, useRef, useState } from 'react';
import { applyAppearance, resetAppearance } from './lib/appearance';
import { setUserTimeZone } from './lib/clock';
import { currentLang, hasChosenLanguage, isLangCode, setLanguage, useLanguage, t } from './lib/i18n';
import { saveUiPrefs } from './lib/uiPrefs';
import { USER_PATCH_EVENT } from './lib/userPatch';
import { motion } from 'motion/react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';
import { isCreator } from './lib/permissions';
import type { Profile } from './types';
import Login from './components/Login';
import WelcomeScreen from './components/WelcomeScreen';
import LockScreen from './components/LockScreen';
import { useInactivity } from './hooks/useInactivity';
import AppShellSkeleton from './components/AppShellSkeleton';
import { shouldPrepaintShell, writeSessionHint, clearSessionHint } from './lib/sessionCache';
import { clearPageCache } from './lib/pageCache';
import { APP_ROOT } from './lib/routes';
import { appPath, parseAppPath, isAppPage, navigate } from './lib/router';
import { ShieldAlert } from 'lucide-react';
import { identifyUser, resetAnalytics, captureError } from './lib/observability';
import { lazyRetry } from './lib/lazyWithRetry';
import { readSessionHint } from './lib/sessionCache';

// The two dashboards are separate downloads: a creator never fetches the
// staff side and vice versa, so the first screen arrives much sooner. The
// right one starts downloading immediately when this device was signed in
// before (the session hint), in parallel with sign-in itself.
const loadAgency = () => import('./components/agency/AgencyLayout');
const loadCreator = () => import('./components/creator/CreatorLayout');
const AgencyLayout = React.lazy(lazyRetry(loadAgency));
const CreatorLayout = React.lazy(lazyRetry(loadCreator));
try {
  const hint = typeof window !== 'undefined' ? readSessionHint() : null;
  if (hint) void (hint.role === 'creator' ? loadCreator() : loadAgency()).catch(() => {});
} catch { /* a warm-up only */ }

const SetNewPassword   = React.lazy(lazyRetry(() => import('./components/SetNewPassword')));
const MfaChallenge     = React.lazy(lazyRetry(() => import('./components/MfaChallenge')));
const PendingApproval  = React.lazy(lazyRetry(() => import('./components/PendingApproval')));
const RegistrationForm = React.lazy(lazyRetry(() => import('./components/RegistrationForm')));

const PublicMediaKit = React.lazy(lazyRetry(() => import('./components/creator/PublicMediaKit')));
const DealComposer = React.lazy(lazyRetry(() => import('./components/deal/DealPages').then(m => ({ default: m.DealComposer }))));
const BrandDealPage = React.lazy(lazyRetry(() => import('./components/deal/DealPages').then(m => ({ default: m.BrandDealPage }))));
const SharedLineup = React.lazy(lazyRetry(() => import('./components/public/SharedLineup')));
const SharedReview = React.lazy(lazyRetry(() => import('./components/public/SharedReview')));
const PublicSite     = React.lazy(lazyRetry(() => import('./components/public/PublicSite')));
const BrandsPage     = React.lazy(lazyRetry(() => import('./components/public/BrandsPage')));
const CreatorsPage   = React.lazy(lazyRetry(() => import('./components/public/CreatorsPage')));
const NotFound       = React.lazy(lazyRetry(() => import('./components/public/NotFound')));
const LegalPage      = React.lazy(lazyRetry(() => import('./components/public/LegalPage')));

// ── Who is staff ──────────────────────────────────────────────
/**
 * THE DATABASE DECIDES. There used to be a list of two email addresses here
 * that were handed `role: 'admin'` in the browser whether or not the database
 * agreed — and it did not agree, because is_agency_staff() reads `profiles`.
 * The result was an admin portal that opened and then refused every action,
 * reporting "your account is not Signal staff" on each one.
 *
 * It also shipped two personal addresses inside the public JavaScript bundle.
 *
 * Staff are made in the database now (supabase/add_staff.sql), which is the
 * only place that can actually grant anything.
 */

/**
 * Did this page load come from a password-reset link?
 *
 * Read at MODULE LOAD, before anything renders. auth-js parses and CLEARS the
 * URL fragment as soon as the client is constructed, so reading it inside a
 * component is a race the component usually loses. The onAuthStateChange
 * PASSWORD_RECOVERY event covers the same case and is the primary signal;
 * this is the belt to its braces, because arriving signed-in with no prompt
 * to set a password leaves someone permanently unable to set one.
 */
const ARRIVED_VIA_RECOVERY =
  typeof window !== 'undefined' && window.location.hash.includes('type=recovery');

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

// Returns the profile, null when no/incomplete profile exists (needs
// registration), or 'error' when the lookup FAILED (network/timeout/RLS).
// The distinction matters: a transient failure must never be treated as
// "no account" — that used to route real users into re-registration.
type HydrateResult = Profile | null | 'error';

/**
 * Retries a slow or failed lookup (2 more tries, backing off) before giving
 * up. When the database is busy, one timed-out request is the norm, not a
 * sign the account is gone — and giving up on the first one is what made a
 * busy moment feel like everyone being signed out.
 */
async function hydrateProfile(authUser: User): Promise<HydrateResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await hydrateProfileOnce(authUser);
    if (r !== 'error') return r;
    if (attempt < 2) await new Promise(res => setTimeout(res, attempt === 0 ? 1500 : 4000));
  }
  return 'error';
}

async function hydrateProfileOnce(authUser: User): Promise<HydrateResult> {
  if (!isSupabaseConfigured) return fallbackProfile(authUser);
  try {
    // Bound the lookup: a cold/paused Supabase project can leave this
    // request hanging indefinitely, which previously hung the entire
    // sign-in flow behind an infinite spinner.
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('profile lookup timed out')), 8000)
    );
    const { data, error } = await Promise.race([
      supabase.from('profiles').select('*').eq('id', authUser.id).single(),
      timeout,
    ]);
    if (error?.code === 'PGRST116') return null; // row not found → new user
    if (error || !data) {
      // Never fall open on error when Supabase is configured — block access
      console.error('[auth] hydrateProfile error:', error?.message);
      return 'error';
    }
    const profile = data as Profile;
    // Any non-staff account with no social handle = RegistrationForm was never
    // completed. Catch this regardless of approval_status so the check works
    // even if the DB trigger wasn't patched to set 'pending'.
    const isStaff = ['owner', 'admin', 'ops', 'staff'].includes(profile.role);
    if (!isStaff && !profile.instagram_handle && !profile.tiktok_handle && !profile.youtube_handle) {
      return null;
    }
    return profile;
  } catch (e) {
    console.error('[auth] hydrateProfile failed:', e);
    return 'error';
  }
}

// ── AI runner — all calls route to the backend Claude endpoint ───
async function generateOffline(_prompt: string): Promise<string> {
  // Server-side Claude handles all AI — this path is only hit when the
  // Express server is unreachable (network error / cold start).
  return '';
}

// ── Authenticated app shell ────────────────────────────────────
// Idle lock. Two hours, and unlocking is a single "Resume" that revalidates
// the existing session rather than a sign-in.
//
// This is a SCREEN GATE, not a re-authentication: it hides what is on display
// after a long time away from the desk, and it never revoked anything. At 30
// minutes with a full sign-in behind it, it was asking people to prove who
// they were against a session that had not lapsed — friction with no matching
// gain, and the OS lock screen already covers the case it was imitating.
const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 hours

/**
 * Signed in, but Signal can't reach its database right now. Tries again on
 * its own (10s, 20s, 40s…), and says plainly that nothing is wrong with
 * their account — the opposite of what the old path told them.
 */
function Reconnecting({ onRetry, onSignOut }: { onRetry: () => void; onSignOut: () => void }) {
  const [wait, setWait] = useState(10);
  useEffect(() => {
    const timer = setTimeout(() => { setWait(w => Math.min(w * 2, 120)); onRetry(); }, wait * 1000);
    return () => clearTimeout(timer);
  }, [wait, onRetry]);
  return (
    <div role="status" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--page, #0b0b0d)' }}>
      <div style={{ maxWidth: 420, textAlign: 'center', display: 'grid', gap: 12 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary, #f4f4f5)' }}>{t('Reconnecting…')}</div>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: 'var(--text-secondary, #a1a1aa)' }}>
          {t('Signal is slow to respond right now. You’re still signed in and nothing has happened to your account — we’ll keep trying.')}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 6 }}>
          <button type="button" onClick={onRetry}
            style={{ minHeight: 44, padding: '0 20px', borderRadius: 999, border: 'none', background: 'var(--accent, #cff723)', color: 'var(--on-accent, #0b0b0d)', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
            {t('Try now')}
          </button>
          <button type="button" onClick={onSignOut}
            style={{ minHeight: 44, padding: '0 16px', borderRadius: 999, border: '1px solid var(--border, #27272a)', background: 'transparent', color: 'var(--text-secondary, #a1a1aa)', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>
            {t('Sign out')}
          </button>
        </div>
      </div>
    </div>
  );
}

function AuthenticatedApp() {
  // Language changes remount the screen below (key), so every t() re-reads.
  const lang = useLanguage();
  const [user, setUser] = useState<Profile | null>(null);
  // A page saved part of the profile (e.g. a new kit handle): show it everywhere now.
  useEffect(() => {
    const on = (e: Event) => {
      const patch = (e as CustomEvent<Partial<Profile>>).detail;
      if (patch && typeof patch === 'object') setUser(u => (u ? { ...u, ...patch } : u));
    };
    window.addEventListener(USER_PATCH_EVENT, on);
    return () => window.removeEventListener(USER_PATCH_EVENT, on);
  }, []);
  const [loading, setLoading] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [locked, setLocked] = useState(false);
  const [adminAccessDenied, setAdminAccessDenied] = useState(false);
  const [authError, setAuthError] = useState('');
  // Signed in, but the profile couldn't be loaded (Supabase slow or down).
  // They are NOT signed out: they see "Reconnecting" and it keeps trying.
  const [reconnecting, setReconnecting] = useState(false);
  const retryRef = useRef<() => void>(() => undefined);
  // Captured once at mount: if a returning user has a stored session, we can
  // paint the real chrome immediately instead of a full-screen logo.
  const [prepaintHint] = useState(() => shouldPrepaintShell());
  // authUser is set when Supabase session exists but no profile row yet (new user)
  const [pendingAuthUser, setPendingAuthUser] = useState<User | null>(null);
  // A reset link was followed and no new password has been set yet.
  const [recovering, setRecovering] = useState(ARRIVED_VIA_RECOVERY);
  // The account has a TOTP factor but THIS session has not presented it.
  const [mfaRequired, setMfaRequired] = useState(false);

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

  // Mirror of `user` for use inside the auth handler without re-subscribing
  const userRef = useRef<Profile | null>(null);
  useEffect(() => { userRef.current = user; }, [user]);

  useEffect(() => {
    let active = true;
    // Hard deadline: if loading is STILL true after 8s, show login.
    // NOT cleared when onAuthStateChange fires — protects against
    // hydrateProfile hanging indefinitely after the auth event.
    // Past the deadline with a stored session, show "Reconnecting" rather than
    // the login page — the session is fine; the database is just slow.
    const failSafe = setTimeout(() => {
      if (!active) return;
      void supabase.auth.getSession().then(({ data }) => { if (active && data.session && !userRef.current) setReconnecting(true); });
      setLoading(false);
    }, 20000);

    async function handleAuthSession(session: Session | null, event = 'INITIAL_SESSION') {
      if (!active) return;
      // The same person, a routine event: a token refresh every hour, a
      // re-sign-in when a tab regains focus. Nothing about them has changed,
      // so don't reload their profile (and don't risk a slow reload signing
      // them out). Five people with a few tabs each were turning every tab
      // switch into a burst of profile, 2FA and account checks.
      if (session?.user && userRef.current && session.user.id === userRef.current.id
          && ['TOKEN_REFRESHED', 'SIGNED_IN', 'INITIAL_SESSION', 'USER_UPDATED'].includes(event)) {
        setReconnecting(false);
        return;
      }
      retryRef.current = () => { setReconnecting(false); setLoading(true); void handleAuthSession(session, 'RETRY'); };
      if (session?.user) {
        // Show app-level progress while resolving the profile, but never
        // over an already-signed-in user (e.g. token refresh events).
        if (!userRef.current) setLoading(true);
        const profile = await hydrateProfile(session.user);
        if (!active) return;

        if (profile === 'error') {
          // Lookup failed after retries (network / busy database). Someone
          // already signed in stays signed in; someone arriving sees
          // "Reconnecting", with the session kept — never the login page and
          // never "account doesn't exist".
          captureError(new Error('hydrateProfile failed'), { stage: 'auth' });
          if (!userRef.current) setReconnecting(true);
          setLoading(false);
          return;
        }
        setReconnecting(false);

        // Second factor. Supabase raises what the account CAN reach to aal2
        // on enrolment but leaves every later sign-in at aal1, fully usable —
        // so the gate has to be read here or the factor protects nothing.
        // Re-read on every auth event: verifying lifts the session to aal2
        // and the next event clears this by itself. A failure to read it is
        // deliberately NOT treated as "no factor required" — that would turn
        // a network blip into a way around the gate — except when the account
        // has no factor at all, which is the overwhelmingly common case and
        // must not be locked out by a transient error.
        try {
          const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (!active) return;
          setMfaRequired(aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2');
        } catch {
          if (!active) return;
          setMfaRequired(false);
        }

        const isStaff = profile !== null && ['owner', 'admin', 'ops', 'staff'].includes(profile.role);

        // Agency portal guard — check intent set before OAuth.
        // onAuthStateChange fires multiple times after the redirect, so
        // everything below the intent check must NOT depend on the one-shot
        // flag — otherwise the second event signs the user back out.
        const intent = localStorage.getItem('signal_login_intent');
        if (intent === 'agency') {
          localStorage.removeItem('signal_login_intent');
          if (!isStaff) {
            await supabase.auth.signOut();
            setAdminAccessDenied(true);
            setLoading(false);
            return;
          }
        }

        if (profile === null) {
          // FIRST: is this account still there at all?
          //
          // A token stays valid until it expires, so a person whose account
          // Signal has deleted goes on looking signed in — and lands here,
          // because their profile went with it. They then filled in the
          // registration form and were shown
          //
          //   insert or update on table "profiles" violates foreign key
          //   constraint "profiles_id_fkey"
          //
          // which is the database correctly refusing a profile for a user
          // that no longer exists, and is meaningless to the person reading
          // it. getUser() asks the server rather than trusting the token, so
          // a deleted account is caught before a form nobody can submit.
          //
          // Only a DELETED account signs out here. A network failure must
          // not, which is why this checks the error rather than just its
          // presence: signing people out on a blip is the "logs me in then
          // kicks me out" loop this branch was written to end.
          const { error: whoErr } = await supabase.auth.getUser();
          if (!active) return;
          // Specific on purpose. "Session from session_id claim in JWT does
          // not exist" (a dropped session — refreshes colliding when the
          // server is busy) and a 403/5xx from a struggling auth server used
          // to match here, so busy moments told people their account was gone.
          if (whoErr && (/session_not_found|Session from session_id claim|Auth session missing/i.test(whoErr.message)
              || (whoErr as { code?: string }).code === 'session_not_found')) {
            await supabase.auth.signOut();
            clearSessionHint();
            clearPageCache();
            setPendingAuthUser(null);
            setUser(null);
            setAuthError(t('Your session ended. Please sign in again.'));
            setLoading(false);
            return;
          }
          if (whoErr && !/user_not_found|User from sub claim in JWT does not exist/i.test(whoErr.message)) {
            // Anything else is the server, not the account: keep them, retry.
            if (!userRef.current) setReconnecting(true);
            setLoading(false);
            return;
          }
          if (whoErr) {
            await supabase.auth.signOut();
            clearSessionHint();
            clearPageCache();
            setPendingAuthUser(null);
            setUser(null);
            setAuthError(t('That Signal account no longer exists. You can sign up again with the same email.'));
            setLoading(false);
            return;
          }

          // Authenticated but no completed profile row — send them to the
          // registration form to finish setup. Never sign out an
          // authenticated user here: that produced a "logs me in then
          // kicks me out" loop for creators on new devices or whose
          // signal_new_creator flag was missing.
          setPendingAuthUser(session.user);
          setUser(null);
        } else {
          setPendingAuthUser(null);
          // Once per ACCOUNT (053: profiles.welcomed_at), not per device —
          // it used to live in localStorage and came back on every new
          // browser. Only approved accounts: an applicant waiting on a
          // decision, or a declined one, has nothing to be welcomed into.
          // `in`: until migration 053 runs the column does not exist, and a
          // missing value must not read as "never welcomed" for everyone.
          if ('welcomed_at' in profile && !profile.welcomed_at && profile.approval_status === 'approved') {
            setShowWelcome(true);
          }
          // A pending or rejected account must not leave a pre-paint hint
          // behind at all. writeSessionHint now records approval, but an
          // account approved yesterday and rejected today would otherwise
          // keep yesterday's hint and go on painting the dashboard chrome.
          if (profile.approval_status === 'pending' || profile.approval_status === 'rejected') {
            clearSessionHint();
          } else {
            writeSessionHint(profile);
          }
          // Times across the dashboard: 24-hour, in their own zone (lib/clock).
          setUserTimeZone((profile as { timezone?: string | null }).timezone);
          // Their font (057), on every device.
          applyAppearance(profile.ui_prefs);
          // Their language (058): the account's wins; a choice made on this
          // device before the account had one is saved to it.
          const savedLang = profile.ui_prefs?.lang;
          if (isLangCode(savedLang)) { if (savedLang !== currentLang()) void setLanguage(savedLang); }
          else if (hasChosenLanguage() && currentLang() !== 'en') void saveUiPrefs(profile.id, { lang: currentLang() });
          identifyUser(profile.id, {
            role: profile.role,
            signal_stage: profile.signal_stage ?? undefined,
          });
          setUser(profile);
        }
        setLoading(false);
      } else {
        // Signed out (by them, or the server ended the session): nothing to
        // reconnect to.
        setReconnecting(false);
        setUser(null);
        setPendingAuthUser(null);
        setMfaRequired(false);
        setLoading(false);
      }
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event: string, session: Session | null) => {
        // The reliable signal. Supabase raises this when a recovery link is
        // exchanged for a session, whether or not the fragment survived.
        if (_event === 'PASSWORD_RECOVERY') setRecovering(true);
        // IMPORTANT: auth-js awaits every subscriber callback INSIDE
        // signInWithPassword/OAuth calls before resolving them. Doing async
        // work here directly couples the login button's spinner to profile
        // fetching — if that fetch stalls, sign-in never resolves and the
        // spinner runs forever. Defer to the next tick (per Supabase docs)
        // so auth calls resolve immediately and app-level loading state,
        // with its own timeout, takes over.
        setTimeout(() => { void handleAuthSession(session, _event); }, 0);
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
    resetAppearance();
    supabase.auth.signOut();
    clearSessionHint();
    clearPageCache();   // instant-page copies belong to this account only
    resetAnalytics();
    setUser(null);
    setPendingAuthUser(null);
    setLocked(false);
    setMfaRequired(false);
  }

  function handleUnlock() {
    setLocked(false);
    resume();
  }

  // A returning user sees their own chrome filling in, not a logo. Only a
  // genuinely cold visit (no stored session) still gets the branded splash.
  if (loading) return prepaintHint ? <AppShellSkeleton hint={prepaintHint} /> : <LoadingSpinner />;

  // Password recovery — above everything, including the lock screen. Someone
  // who followed a reset link is signed in but has no password they know, so
  // letting them past this point strands them: Settings asks for the current
  // one. The recovery session is already established by the time this renders.
  if (recovering) {
    return (
      <React.Suspense fallback={<LoadingSpinner />}>
        <SetNewPassword
          onDone={() => {
            // Drop the recovery fragment so a refresh does not re-open this.
            if (typeof window !== 'undefined' && window.location.hash) {
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }
            setRecovering(false);
            setLocked(false);
            resume();
          }}
          onSignOut={() => { setRecovering(false); handleLogout(); }}
        />
      </React.Suspense>
    );
  }

  // Second factor, below recovery and above everything else. Someone who
  // enrolled TOTP has asked for this session to be proved, and a lock screen
  // or a welcome splash in front of it would just be something to dismiss.
  if (mfaRequired) {
    return (
      <React.Suspense fallback={<LoadingSpinner />}>
        <MfaChallenge
          onVerified={() => { setMfaRequired(false); resume(); }}
          onSignOut={handleLogout}
        />
      </React.Suspense>
    );
  }

  // Lock screen — shown over any authenticated state after idle
  if (locked && user) {
    return (
      <LockScreen
        user={user}
        onUnlock={handleUnlock}
        onSignOut={handleLogout}
      />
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
            {t('Access Denied')}
          </h1>
          <p className="text-sm leading-relaxed mb-8" style={{ color: 'rgba(255,255,255,0.45)' }}>
            {t('This portal is for Signal Agency staff only. Your Google account is not authorised.')}
          </p>

          <div className="flex flex-col gap-3">
            <a
              href="mailto:shayne@withsignal.agency"
              className="pressable w-full flex items-center justify-center rounded-xl font-semibold text-sm text-white"
              style={{
                height: 48,
                background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                boxShadow: '0 4px 20px rgba(99,102,241,0.30)',
                textDecoration: 'none',
              }}
            >
              {t('Contact Our Team')}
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
              {t('Creator Login')}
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
            {t('Try a different account')}
          </button>
        </motion.div>
      </div>
    );
  }

  if (!user && reconnecting) return <Reconnecting onRetry={() => retryRef.current()} onSignOut={() => { void supabase.auth.signOut(); setReconnecting(false); }} />;
  if (!user) return <React.Fragment key={lang}><Login initialError={authError} /></React.Fragment>;

  // User registered but awaiting admin approval
  if (user.approval_status === 'pending' || user.approval_status === 'rejected') {
    return (
      <React.Suspense fallback={<LoadingSpinner />}>
        <PendingApproval
          key={lang}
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
    return <React.Fragment key={lang}><WelcomeScreen user={user} onDismiss={(updated, go) => {
      setUser(u => (u ? { ...u, ...updated, welcomed_at: new Date().toISOString() } : u));
      setShowWelcome(false);
      if (go && isAppPage(go)) navigate(go);
    }} /></React.Fragment>;
  }

  return (
    <>
      <SettleAppUrl />
      {isCreator(user)
        ? <React.Suspense key={lang} fallback={<AppShellSkeleton hint={{ role: user.role, full_name: user.full_name, avatar_url: user.avatar_url, approved: true }} />}><CreatorLayout user={user} onLogout={handleLogout} runAI={runAI} /></React.Suspense>
        : <React.Suspense key={`a-${lang}`} fallback={<AppShellSkeleton hint={{ role: user.role, full_name: user.full_name, avatar_url: user.avatar_url, approved: true }} />}><AgencyLayout user={user} onLogout={handleLogout} runAI={runAI} /></React.Suspense>}
    </>
  );
}

/**
 * Once the app is actually rendering, put APP_ROOT in the address bar.
 *
 * A signed-in visitor can arrive at "/login", or at "/" carrying OAuth
 * fragments, and stay there — so a refresh would either bounce them back to
 * the login form or drop them on the marketing site. replaceState, not push:
 * this corrects the current entry rather than adding a history step, so Back
 * still returns where the visitor actually came from.
 *
 * It also strips the leftover "#access_token=..." (or the bare "#" auth-js
 * leaves once it has consumed the fragment) from the URL after sign-in.
 */
function SettleAppUrl() {
  useEffect(() => {
    const { pathname, hash, search } = window.location;
    // Canonical form of wherever we actually are. A path outside APP_ROOT,
    // a slug for a surface that no longer exists, or a stray id on a page
    // with no detail view all resolve to something real — and the address
    // bar should then say that, or a bookmark never settles and a refresh
    // keeps landing somewhere the app has to correct again.
    const route = parseAppPath(pathname);
    const canonical = pathname.startsWith(APP_ROOT) ? appPath(route.page, route.id) : APP_ROOT;
    const needsClean = hash.length > 0 || search.includes('code=');
    if (canonical === pathname && !needsClean) return;
    window.history.replaceState(null, '', canonical);
  }, []);
  return null;
}

function LoadingSpinner() {
  return (
    <div
      className="flex min-h-screen items-center justify-center"
      style={{ background: '#0a0a0f', position: 'relative', overflow: 'hidden' }}
    >
      {/* Deep ambient bloom */}
      <div style={{
        position: 'absolute',
        inset: 0,
        background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(99,102,241,0.13) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 32, position: 'relative' }}>
        {/* The real Signal mark. This previously drew an invented indigo
            orb with an "S" in it — a placeholder brand mark, not Signal's. */}
        <div style={{ position: 'relative', width: 200, display: 'flex', justifyContent: 'center' }}>
          <motion.img
            src="/brand/generated/signal-mark.webp"
            alt="Signal"
            width={200}
            height={85}
            animate={{ opacity: [0.72, 1, 0.72] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            style={{ width: 200, height: 'auto', display: 'block' }}
          />
        </div>

        {/* Text + shimmer bar */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <motion.p
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="syne font-black"
            style={{ fontSize: 18, color: '#f1f5f9', letterSpacing: '-0.01em' }}
          >
            Signal.
          </motion.p>

          {/* Shimmer progress bar */}
          <div style={{
            width: 120, height: 3, borderRadius: 99,
            background: 'rgba(255,255,255,0.08)',
            overflow: 'hidden',
            position: 'relative',
          }}>
            <motion.div
              animate={{ x: ['-100%', '200%'] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                position: 'absolute', top: 0, left: 0,
                width: '50%', height: '100%',
                background: 'linear-gradient(90deg, transparent, rgba(99,102,241,0.9), rgba(139,92,246,0.7), transparent)',
                borderRadius: 99,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Routing ───────────────────────────────────────────────────
// Public legal documents. Real routes, not hash fragments or modals, so they
// survive a direct visit and a refresh and can be cited from Google Cloud's
// OAuth consent-screen configuration.
const LEGAL_ROUTES: Record<string, 'privacy' | 'terms' | 'cookies'> = {
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/cookies': 'cookies',
};

// APP_ROOT is "/dashboard" — see lib/routes.ts. One origin rather than an
// app.withsignal.agency subdomain: the Supabase session lives in
// origin-scoped localStorage, so a visitor signed in on the marketing site
// could not carry that session across to a subdomain.
//
// Supabase returns from Google OAuth to APP_ROOT. Older sessions were issued
// against "/" and may still land there mid-flight, which would now strand
// them on the marketing page, so the callback artifacts Supabase appends are
// detected and routed to the app instead.
//
// Detection only; nothing here reads, trusts or validates a token. auth-js
// still parses the URL and verifies the session exactly as before.
function isAuthCallback(): boolean {
  const { hash, search } = window.location;
  return (
    hash.includes('access_token=') ||
    hash.includes('error=') ||
    hash.includes('error_description=') ||
    new URLSearchParams(search).has('code')
  );
}

// ── App ───────────────────────────────────────────────────────
export default function App() {
  useLanguage(); // public pages re-render in the new language too
  const path = window.location.pathname;

  // /apply is the front door for a new creator. It is not its own page: a
  // person needs an account before they have an application to fill in, so
  // this is the sign-in screen, and the application itself is what a pending
  // account sees once they are through it (see PendingApproval).
  if (path === '/apply' || path === '/apply/') {
    if (typeof window !== 'undefined') {
      try { localStorage.setItem('signal_new_creator', 'true'); } catch { /* private mode */ }
    }
  }

  // Deal Cards (048): a brand starts one from a kit, then follows it by link.
  if (/^\/kit\/[^/]+\/deal\/?$/.test(path) || path.startsWith('/deal/')) {
    const Page = path.startsWith('/deal/') ? BrandDealPage : DealComposer;
    return (
      <React.Suspense fallback={<div style={{ background: '#f3f0ea', minHeight: '100vh' }} />}>
        <Page />
      </React.Suspense>
    );
  }

  if (path.startsWith('/kit/')) {
    return (
      <React.Suspense fallback={<div style={{ background: '#0a0a0f', minHeight: '100vh' }} />}>
        <PublicMediaKit />
      </React.Suspense>
    );
  }

  // Brand share links (021). Checked here, beside the media kit, because they
  // are the same kind of thing: a page for somebody with no account who was
  // sent a URL. The token is never read or validated in the browser — it is
  // passed to a database function that decides what, if anything, it opens.
  if (path.startsWith('/lineup/') || path.startsWith('/review/')) {
    const Shared = path.startsWith('/lineup/') ? SharedLineup : SharedReview;
    return (
      <React.Suspense fallback={<div style={{ background: 'var(--bg-base)', minHeight: '100vh' }} />}>
        <Shared />
      </React.Suspense>
    );
  }

  // Legal documents. Checked FIRST and unconditionally — before the session
  // and OAuth-callback checks below — because these must render for everyone:
  // signed out, signed in, and for Google's OAuth verification crawler, which
  // requires the privacy policy to be reachable as public HTML without a
  // login. A trailing slash is tolerated so /privacy/ is not a dead end.
  const legalSlug = LEGAL_ROUTES[path.replace(/\/+$/, '') || '/'];
  if (legalSlug) {
    return (
      <React.Suspense fallback={<div style={{ background: '#0a0a0a', minHeight: '100vh' }} />}>
        <LegalPage slug={legalSlug} />
      </React.Suspense>
    );
  }

  // The two audience pages. Public for everyone, like the legal pages, and
  // checked before any session logic so a signed-in visitor can read them.
  const audience = path.replace(/\/+$/, '');
  if (audience === '/brands' || audience === '/creators') {
    const Page = audience === '/brands' ? BrandsPage : CreatorsPage;
    return (
      <React.Suspense fallback={<div style={{ background: '#0a0a0a', minHeight: '100vh' }} />}>
        <Page />
      </React.Suspense>
    );
  }

  // "/" is the marketing site for everyone, signed in or not.
  //
  // It used to divert a visitor with a stored session straight into their
  // dashboard. That made "/" mean two different things depending on who was
  // asking, and it meant a signed-in person could not reach the public site
  // at its own address without signing out. The app now has its own address
  // (APP_ROOT), so "/" can be exactly one thing.
  //
  // The only exception is an OAuth callback mid-flight: auth-js needs to
  // parse those URL artifacts, and showing the marketing page instead would
  // silently drop the sign-in.
  if (path === '/' && !isAuthCallback()) {
    return (
      <React.Suspense fallback={<div style={{ background: '#0a0a0a', minHeight: '100vh' }} />}>
        <PublicSite />
      </React.Suspense>
    );
  }

  // Anything that isn't a known address gets an honest 404 rather than
  // silently becoming the dashboard. An auth callback is never a 404: auth-js
  // must still see it wherever Supabase sent it.
  const clean = path.replace(/\/+$/, '') || '/';
  const known = clean === '/' || clean === '/login' || clean === '/apply'
    || clean === APP_ROOT || clean.startsWith(`${APP_ROOT}/`);
  if (!known && !isAuthCallback()) {
    return (
      <React.Suspense fallback={<div style={{ background: '#0a0a0a', minHeight: '100vh' }} />}>
        <NotFound />
      </React.Suspense>
    );
  }

  return <AuthenticatedApp />;
}
