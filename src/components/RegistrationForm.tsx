import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, ArrowRight, LogOut } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { Profile } from '../types';
import { createPendingProfile, createPendingRegistration, useInviteCode, validateInviteCode } from '../lib/db';

interface Props {
  authUser: User;
  onComplete: (profile: Profile) => void;
  onCancel: () => void;
}

const PLATFORMS = ['Instagram', 'TikTok', 'YouTube'] as const;
const NICHES = [
  'Lifestyle', 'Fashion', 'Beauty', 'Fitness', 'Food',
  'Finance', 'Tech', 'Gaming', 'Travel', 'Comedy', 'Music', 'Education', 'Other',
];

export default function RegistrationForm({ authUser, onComplete, onCancel }: Props) {
  const googleName = authUser.user_metadata?.full_name ?? authUser.user_metadata?.name ?? '';
  const googleAvatar = authUser.user_metadata?.avatar_url ?? '';

  const [fullName, setFullName]             = useState(googleName);
  const [niche, setNiche]                   = useState('');
  const [primaryPlatform, setPrimaryPlatform] = useState<typeof PLATFORMS[number]>('Instagram');
  const [handle, setHandle]                 = useState('');
  const [inviteCode, setInviteCode]         = useState(localStorage.getItem('signal_invite_code') ?? '');
  const [inviteError, setInviteError]       = useState('');
  const [busy, setBusy]                     = useState(false);
  const [error, setError]                   = useState('');

  async function handleSubmit() {
    if (!fullName.trim() || !handle.trim()) return;
    setBusy(true);
    setError('');
    setInviteError('');

    // Validate invite code if not already stored
    const storedCode = localStorage.getItem('signal_invite_code');
    const codeToUse = storedCode || inviteCode.trim().toUpperCase();
    if (!codeToUse) {
      setInviteError('Please enter your invite code to continue.');
      setBusy(false);
      return;
    }
    if (!storedCode) {
      const valid = await validateInviteCode(codeToUse);
      if (!valid) {
        setInviteError('Invalid or already used invite code. Contact Signal to get yours.');
        setBusy(false);
        return;
      }
      localStorage.setItem('signal_invite_code', codeToUse);
    }

    const ok = await createPendingProfile(authUser.id, {
      full_name: fullName.trim(),
      email: authUser.email ?? '',
      instagram_handle: primaryPlatform === 'Instagram' ? handle : undefined,
      tiktok_handle:    primaryPlatform === 'TikTok'    ? handle : undefined,
      youtube_handle:   primaryPlatform === 'YouTube'   ? handle : undefined,
      niche,
    });

    await createPendingRegistration({
      user_id: authUser.id,
      email: authUser.email ?? '',
      full_name: fullName.trim(),
      instagram_handle: primaryPlatform === 'Instagram' ? handle : undefined,
      tiktok_handle:    primaryPlatform === 'TikTok'    ? handle : undefined,
      youtube_handle:   primaryPlatform === 'YouTube'   ? handle : undefined,
      primary_platform: primaryPlatform,
      oauth_provider: (authUser.app_metadata?.provider as string) === 'google' ? 'google' : 'email',
    });

    if (!ok) {
      setError('Something went wrong. Please try again.');
      setBusy(false);
      return;
    }

    // Return a pending profile so App.tsx can show the waiting screen
    const pendingProfile: Profile = {
      id: authUser.id,
      full_name: fullName.trim(),
      email: authUser.email ?? '',
      username: (authUser.email ?? '').split('@')[0],
      role: 'creator',
      approval_status: 'pending',
      niche,
    };
    // Clear new-creator flag now that registration is completing
    localStorage.removeItem('signal_new_creator');
    // Mark invite code as used
    const savedCode = localStorage.getItem('signal_invite_code');
    if (savedCode) {
      useInviteCode(savedCode, authUser.email || '').catch(() => null);
      localStorage.removeItem('signal_invite_code');
    }

    onComplete(pendingProfile);
  }

  const canSubmit = fullName.trim().length > 1 && handle.trim().length > 1;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#0a0a0f',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        overflowY: 'auto',
      }}
    >
      {/* Ambient glow */}
      <div style={{
        position: 'fixed', top: -150, left: '50%', transform: 'translateX(-50%)',
        width: 500, height: 350,
        background: 'radial-gradient(circle, rgba(99,102,241,0.18) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        style={{ width: '100%', maxWidth: 420, position: 'relative', zIndex: 1 }}
      >
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <motion.div
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ duration: 3, repeat: Infinity }}
            style={{
              display: 'inline-flex',
              width: 56,
              height: 56,
              borderRadius: 18,
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
              boxShadow: '0 0 32px rgba(99,102,241,0.4)',
            }}
          >
            <span className="syne font-black text-xl text-white">S</span>
          </motion.div>
          <div className="syne font-black text-2xl" style={{ color: '#f1f5f9', marginBottom: 4 }}>Almost there</div>
          <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.4)', lineHeight: 1.6 }}>
            Just a few more details and your request will be sent to our team.
          </div>
        </div>

        {/* Google avatar preview (if available) */}
        {googleAvatar && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: 14, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', marginBottom: 24 }}>
            <img src={googleAvatar} alt="" style={{ width: 40, height: 40, borderRadius: '50%' }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9' }}>{googleName || authUser.email}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)' }}>Google account</div>
            </div>
            <div style={{ marginLeft: 'auto', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#6366f1' }}>Verified</div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Invite code — only shown if not already stored from OAuth flow */}
          {!localStorage.getItem('signal_invite_code') && (
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
                Invite Code
              </label>
              <input
                className="input"
                value={inviteCode}
                onChange={e => { setInviteCode(e.target.value); setInviteError(''); }}
                placeholder="e.g. SIGNAL-2026-ALPHA"
                autoComplete="off"
                spellCheck={false}
                style={{ fontSize: 16, background: 'rgba(255,255,255,0.06)', border: `1px solid ${inviteError ? 'rgba(239,68,68,0.5)' : 'rgba(255,255,255,0.12)'}`, color: '#f1f5f9', textTransform: 'uppercase' }}
              />
              {inviteError && (
                <p style={{ marginTop: 6, fontSize: 12, color: '#f87171' }}>{inviteError}</p>
              )}
            </div>
          )}

          {/* Full name */}
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
              Your name
            </label>
            <input
              className="input"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              placeholder="Your full name"
              style={{ fontSize: 16, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#f1f5f9' }}
            />
          </div>

          {/* Primary platform */}
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
              Primary platform
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {PLATFORMS.map(p => (
                <motion.button
                  key={p}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setPrimaryPlatform(p)}
                  style={{
                    flex: 1, minHeight: 44, borderRadius: 12,
                    border: `1.5px solid ${p === primaryPlatform ? '#6366f1' : 'rgba(255,255,255,0.12)'}`,
                    background: p === primaryPlatform ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.04)',
                    color: p === primaryPlatform ? '#818cf8' : 'rgba(255,255,255,0.5)',
                    fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  {p}
                </motion.button>
              ))}
            </div>
          </div>

          {/* Social handle */}
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#818cf8', marginBottom: 6 }}>
              Your {primaryPlatform} handle
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.3)', fontSize: 16, pointerEvents: 'none' }}>@</span>
              <input
                className="input"
                value={handle}
                onChange={e => setHandle(e.target.value.replace('@', ''))}
                placeholder="yourhandle"
                style={{ paddingLeft: 28, fontSize: 16, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#f1f5f9' }}
              />
            </div>
          </div>

          {/* Niche */}
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', marginBottom: 8 }}>
              Your niche (optional)
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {NICHES.map(n => (
                <motion.button
                  key={n}
                  whileTap={{ scale: 0.93 }}
                  onClick={() => setNiche(niche === n.toLowerCase() ? '' : n.toLowerCase())}
                  style={{
                    padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
                    border: `1px solid ${niche === n.toLowerCase() ? '#6366f1' : 'rgba(255,255,255,0.10)'}`,
                    background: niche === n.toLowerCase() ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.04)',
                    color: niche === n.toLowerCase() ? '#818cf8' : 'rgba(255,255,255,0.45)',
                  }}
                >
                  {n}
                </motion.button>
              ))}
            </div>
          </div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', fontSize: 13 }}
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Submit */}
        <motion.button
          whileHover={canSubmit ? { scale: 1.015 } : {}}
          whileTap={canSubmit ? { scale: 0.97 } : {}}
          onClick={handleSubmit}
          disabled={!canSubmit || busy}
          style={{
            width: '100%', minHeight: 52, marginTop: 24, borderRadius: 16,
            background: canSubmit ? 'linear-gradient(135deg, #6366f1, #7c3aed)' : 'rgba(99,102,241,0.3)',
            color: '#fff', fontSize: 15, fontWeight: 700, border: 'none',
            cursor: canSubmit ? 'pointer' : 'not-allowed',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            boxShadow: canSubmit ? '0 4px 20px rgba(99,102,241,0.35)' : 'none',
          }}
        >
          {busy ? (
            <>
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Submitting...
            </>
          ) : (
            <>Submit registration <ArrowRight size={16} /></>
          )}
        </motion.button>

        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button
            onClick={onCancel}
            style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.25)', fontSize: 12, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </motion.div>
    </div>
  );
}
