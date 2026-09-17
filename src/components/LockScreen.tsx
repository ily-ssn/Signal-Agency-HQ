import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, Eye, EyeOff, LogOut } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { appRootUrl } from '../lib/routes';
import type { Profile } from '../types';

interface LockScreenProps {
  user: Profile;
  onUnlock: () => void;
  onSignOut: () => void;
}

// ── Live clock ────────────────────────────────────────────────
function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function pad(n: number) { return String(n).padStart(2, '0'); }

// ── Aurora blobs ──────────────────────────────────────────────
const BLOBS = [
  { color: 'rgba(99,102,241,0.35)',  size: 500, delay: 0,   x: ['5%','20%','2%','5%'],   y: ['10%','5%','25%','10%']  },
  { color: 'rgba(139,92,246,0.25)', size: 420, delay: 5,   x: ['60%','70%','55%','60%'], y: ['60%','40%','70%','60%'] },
  { color: 'rgba(56,189,248,0.2)',  size: 380, delay: 10,  x: ['75%','65%','80%','75%'], y: ['15%','30%','10%','15%'] },
  { color: 'rgba(167,139,250,0.2)', size: 350, delay: 7,   x: ['25%','35%','20%','25%'], y: ['75%','65%','80%','75%'] },
  { color: 'rgba(16,185,129,0.15)', size: 300, delay: 3,   x: ['45%','55%','40%','45%'], y: ['45%','55%','35%','45%'] },
];

export default function LockScreen({ user, onUnlock, onSignOut }: LockScreenProps) {
  const now         = useClock();
  const [password, setPassword] = useState('');
  const [showPw,   setShowPw]   = useState(false);
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const [shake,    setShake]    = useState(false);
  const [provider, setProvider] = useState<'email' | 'google' | 'other'>('email');
  const inputRef   = useRef<HTMLInputElement>(null);

  const initials = user.full_name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();

  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const secStr  = pad(now.getSeconds());
  const dateStr = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const p = data.session?.user?.app_metadata?.provider;
      if (p === 'google') setProvider('google');
      else if (p && p !== 'email') setProvider('other');
    });
    setTimeout(() => inputRef.current?.focus(), 400);
  }, []);

  function triggerShake() {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  }

  async function handleUnlock(e?: React.FormEvent) {
    e?.preventDefault();
    if (provider === 'google') {
      // appRootUrl(), not location.href: href can carry a hash or query that
      // will not match Supabase's Redirect URLs, and an unlisted redirect is
      // silently swapped for the project's Site URL.
      await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appRootUrl() } });
      return;
    }
    if (!password.trim()) { inputRef.current?.focus(); return; }
    setLoading(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: user.email,
        password,
      });
      if (err) {
        setError('Incorrect password. Try again.');
        setPassword('');
        triggerShake();
        inputRef.current?.focus();
      } else {
        onUnlock();
      }
    } catch {
      setError('Something went wrong. Try again.');
      triggerShake();
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: '#04040a',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Aurora background */}
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
        {BLOBS.map((blob, i) => (
          <motion.div
            key={i}
            animate={{ x: blob.x, y: blob.y }}
            transition={{
              duration: 18 + i * 4,
              delay: blob.delay,
              repeat: Infinity,
              ease: 'easeInOut',
              repeatType: 'mirror',
            }}
            style={{
              position: 'absolute',
              width: blob.size,
              height: blob.size,
              borderRadius: '50%',
              background: `radial-gradient(circle, ${blob.color} 0%, transparent 70%)`,
              filter: 'blur(70px)',
              transform: 'translate(-50%, -50%)',
            }}
          />
        ))}
        {/* Grain texture overlay */}
        <div style={{
          position: 'absolute', inset: 0,
          backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E\")",
          opacity: 0.4,
        }} />
      </div>

      {/* Content */}
      <div style={{
        position: 'relative', zIndex: 1,
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: 0, width: '100%', maxWidth: 400, padding: '0 24px',
      }}>
        {/* Clock */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15, duration: 0.5, ease: 'easeOut' }}
          style={{ textAlign: 'center', marginBottom: 4 }}
        >
          <div style={{
            display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 4,
          }}>
            <span className="syne" style={{
              fontSize: 88, fontWeight: 900, color: '#fff',
              lineHeight: 1, letterSpacing: -4,
              textShadow: '0 0 60px rgba(139,92,246,0.5)',
            }}>
              {timeStr}
            </span>
            <span className="syne num" style={{
              fontSize: 28, fontWeight: 700, color: 'rgba(255,255,255,0.4)',
              lineHeight: 1, letterSpacing: -1, marginBottom: 2,
            }}>
              {secStr}
            </span>
          </div>
          <div style={{
            fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.45)',
            marginTop: 6, letterSpacing: 0.3,
          }}>
            {dateStr}
          </div>
        </motion.div>

        {/* Divider */}
        <div style={{ height: 40 }} />

        {/* Avatar + name */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.25, duration: 0.45, ease: 'easeOut' }}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}
        >
          <div style={{
            width: 80, height: 80, borderRadius: '50%',
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 28, fontWeight: 900, color: '#fff',
            boxShadow: '0 0 40px rgba(99,102,241,0.5), 0 8px 32px rgba(0,0,0,0.4)',
            border: '2px solid rgba(255,255,255,0.12)',
            overflow: 'hidden',
          }}>
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <span className="syne">{initials}</span>
            )}
          </div>
          <div style={{ textAlign: 'center' }}>
            <div className="syne" style={{ fontSize: 18, fontWeight: 800, color: '#fff', letterSpacing: -0.3 }}>
              {user.full_name}
            </div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 2 }}>
              Signal Agency HQ
            </div>
          </div>
        </motion.div>

        <div style={{ height: 28 }} />

        {/* Auth form */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.35, duration: 0.45, ease: 'easeOut' }}
          style={{ width: '100%' }}
        >
          {provider === 'google' ? (
            <button
              onClick={() => handleUnlock()}
              style={{
                width: '100%', height: 52, borderRadius: 16,
                background: 'rgba(255,255,255,0.09)',
                border: '1px solid rgba(255,255,255,0.15)',
                backdropFilter: 'blur(20px)',
                color: '#fff', fontSize: 15, fontWeight: 700,
                cursor: 'pointer', display: 'flex', alignItems: 'center',
                justifyContent: 'center', gap: 10,
                boxShadow: '0 4px 24px rgba(0,0,0,0.3)',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </button>
          ) : (
            <form onSubmit={handleUnlock} style={{ width: '100%' }}>
              <motion.div
                animate={shake ? { x: [-8, 8, -6, 6, -3, 3, 0] } : { x: 0 }}
                transition={{ duration: 0.45 }}
                style={{
                  display: 'flex', alignItems: 'center',
                  background: 'rgba(255,255,255,0.08)',
                  border: `1px solid ${error ? 'rgba(239,68,68,0.6)' : 'rgba(255,255,255,0.15)'}`,
                  backdropFilter: 'blur(20px)',
                  borderRadius: 16, overflow: 'hidden',
                  boxShadow: '0 4px 24px rgba(0,0,0,0.3)',
                }}
              >
                <Lock size={16} style={{ color: 'rgba(255,255,255,0.3)', marginLeft: 16, flexShrink: 0 }} />
                <input
                  ref={inputRef}
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError(''); }}
                  placeholder="Enter password to unlock"
                  style={{
                    flex: 1, height: 52, background: 'transparent',
                    border: 'none', outline: 'none',
                    color: '#fff', fontSize: 15, padding: '0 12px',
                    caretColor: '#8b5cf6',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'rgba(255,255,255,0.3)', padding: '0 14px', height: 52,
                    display: 'flex', alignItems: 'center',
                  }}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
                <button
                  type="submit"
                  disabled={loading || !password}
                  style={{
                    height: 52, paddingInline: 18,
                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                    border: 'none', cursor: loading || !password ? 'not-allowed' : 'pointer',
                    color: '#fff', fontSize: 13, fontWeight: 700,
                    opacity: loading || !password ? 0.5 : 1,
                    transition: 'opacity 0.2s',
                    borderLeft: '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  {loading ? '…' : 'Unlock'}
                </button>
              </motion.div>
            </form>
          )}

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                style={{
                  color: 'rgba(239,68,68,0.9)', fontSize: 13,
                  textAlign: 'center', marginTop: 10,
                }}
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          {/* Sign out */}
          <div style={{ textAlign: 'center', marginTop: 24 }}>
            <button
              onClick={onSignOut}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'rgba(255,255,255,0.3)', fontSize: 13, fontWeight: 500,
                display: 'inline-flex', alignItems: 'center', gap: 6,
                transition: 'color 0.2s',
              }}
              onMouseEnter={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.3)')}
            >
              <LogOut size={13} />
              Sign out instead
            </button>
          </div>
        </motion.div>
      </div>

      {/* Bottom branding */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        style={{
          position: 'absolute', bottom: 28,
          color: 'rgba(255,255,255,0.15)',
          fontSize: 11, letterSpacing: 2, fontWeight: 600,
          textTransform: 'uppercase',
        }}
      >
        Signal Agency HQ
      </motion.div>
    </motion.div>
  );
}
