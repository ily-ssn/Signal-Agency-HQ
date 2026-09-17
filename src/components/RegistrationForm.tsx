import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, LogOut, Ticket, User as UserIcon, Instagram, Music2, Youtube } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { Profile } from '../types';
import { createPendingProfile, createPendingRegistration, useInviteCode, validateInviteCode } from '../lib/db';

interface Props {
  authUser: User;
  onComplete: (profile: Profile) => void;
  onCancel: () => void;
}

const PLATFORMS = [
  { key: 'Instagram' as const, Icon: Instagram },
  { key: 'TikTok'    as const, Icon: Music2 },
  { key: 'YouTube'   as const, Icon: Youtube },
];
type PlatformKey = typeof PLATFORMS[number]['key'];

const NICHES = [
  'Lifestyle', 'Fashion', 'Beauty', 'Fitness', 'Food',
  'Finance', 'Tech', 'Gaming', 'Travel', 'Comedy', 'Music', 'Education', 'Other',
];

// ── Soft pill input with left icon + focus glow ───────────────
function PillField({
  icon, error, ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { icon: React.ReactNode; error?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <span style={{
        position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)',
        color: focused ? 'var(--accent-text)' : 'rgba(255,255,255,0.30)',
        pointerEvents: 'none', display: 'flex', alignItems: 'center',
        transition: 'color 0.15s',
      }}>
        {icon}
      </span>
      <input
        {...props}
        onFocus={e => { setFocused(true); props.onFocus?.(e); }}
        onBlur={e => { setFocused(false); props.onBlur?.(e); }}
        style={{
          width: '100%', height: 52,
          background: 'rgba(255,255,255,0.06)',
          border: `1px solid ${error ? 'rgba(240,68,56,0.55)' : focused ? 'rgba(207,247,35,0.65)' : 'rgba(255,255,255,0.10)'}`,
          boxShadow: focused ? '0 0 0 4px rgba(207,247,35,0.12)' : 'none',
          borderRadius: 999,
          paddingLeft: 46, paddingRight: 18,
          fontSize: 15, color: 'var(--text-primary)',
          outline: 'none',
          transition: 'border-color 0.15s, box-shadow 0.15s',
          ...props.style,
        }}
      />
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label style={{
      display: 'block', fontSize: 12.5, fontWeight: 600,
      color: 'rgba(255,255,255,0.55)', marginBottom: 8,
    }}>
      {children}
    </label>
  );
}

export default function RegistrationForm({ authUser, onComplete, onCancel }: Props) {
  const googleName = authUser.user_metadata?.full_name ?? authUser.user_metadata?.name ?? '';
  const googleAvatar = authUser.user_metadata?.avatar_url ?? '';

  const [fullName, setFullName]               = useState(googleName);
  const [niche, setNiche]                     = useState('');
  const [primaryPlatform, setPrimaryPlatform] = useState<PlatformKey>('Instagram');
  const [handle, setHandle]                   = useState('');
  const [inviteCode, setInviteCode]           = useState(localStorage.getItem('signal_invite_code') ?? '');
  const [inviteError, setInviteError]         = useState('');
  const [busy, setBusy]                       = useState(false);
  const [error, setError]                     = useState('');

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError('');
    setInviteError('');

    // Validate invite code if not already stored
    const storedCode = localStorage.getItem('signal_invite_code');
    const codeToUse = (storedCode || inviteCode).trim().toUpperCase();
    if (!codeToUse) {
      setInviteError('Please enter your invite code to continue.');
      setBusy(false);
      return;
    }
    if (!storedCode) {
      const check = await validateInviteCode(codeToUse);
      if (check !== 'valid') {
        // Say which of the three things actually happened, rather than
        // telling someone with a good code that it is invalid.
        setInviteError(
          check === 'used'
            ? 'That invite code has already been used. Contact Signal for a new one.'
            : check === 'error'
              ? "We couldn't check that code just now. Please check your connection and try again."
              : 'We don\'t recognise that invite code. Check it for typos, or contact Signal to get yours.'
        );
        setBusy(false);
        return;
      }
      localStorage.setItem('signal_invite_code', codeToUse);
    }

    const cleanHandle = handle.trim().replace(/^@/, '');

    const ok = await createPendingProfile(authUser.id, {
      full_name: fullName.trim(),
      email: authUser.email ?? '',
      instagram_handle: primaryPlatform === 'Instagram' ? cleanHandle : undefined,
      tiktok_handle:    primaryPlatform === 'TikTok'    ? cleanHandle : undefined,
      youtube_handle:   primaryPlatform === 'YouTube'   ? cleanHandle : undefined,
      niche,
    });

    if (!ok.ok) {
      setError(ok.reason ?? 'We could not save your registration. Please try again.');
      setBusy(false);
      return;
    }

    // Audit-trail record for the admin approvals queue (non-blocking)
    await createPendingRegistration({
      user_id: authUser.id,
      email: authUser.email ?? '',
      full_name: fullName.trim(),
      instagram_handle: primaryPlatform === 'Instagram' ? cleanHandle : undefined,
      tiktok_handle:    primaryPlatform === 'TikTok'    ? cleanHandle : undefined,
      youtube_handle:   primaryPlatform === 'YouTube'   ? cleanHandle : undefined,
      primary_platform: primaryPlatform,
      oauth_provider: (authUser.app_metadata?.provider as string) === 'google' ? 'google' : 'email',
    }).catch(() => null);

    // Mark invite code as used
    useInviteCode(codeToUse, authUser.email || '').catch(() => null);
    localStorage.removeItem('signal_invite_code');
    localStorage.removeItem('signal_new_creator');

    // Return a pending profile so App.tsx can show the waiting screen
    onComplete({
      id: authUser.id,
      full_name: fullName.trim(),
      email: authUser.email ?? '',
      username: (authUser.email ?? '').split('@')[0],
      role: 'creator',
      approval_status: 'pending',
      niche,
    });
  }

  const canSubmit = fullName.trim().length > 1 && handle.trim().replace(/^@/, '').length > 1;
  const activePlatform = PLATFORMS.find(p => p.key === primaryPlatform)!;

  return (
    <div
      style={{
        position: 'fixed', inset: 0,
        background: '#08080e',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '24px 16px', overflowY: 'auto',
      }}
    >
      {/* Ambient orb glow */}
      <div style={{
        position: 'fixed', top: '-10%', right: '-8%',
        width: 520, height: 520, borderRadius: '50%',
        background: 'radial-gradient(circle at 40% 40%, rgba(207,247,35,0.28) 0%, rgba(207,247,35,0.16) 45%, transparent 70%)',
        filter: 'blur(70px)', pointerEvents: 'none',
      }} />
      <div style={{
        position: 'fixed', bottom: '-12%', left: '-6%',
        width: 420, height: 420, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(207,247,35,0.12) 0%, transparent 70%)',
        filter: 'blur(80px)', pointerEvents: 'none',
      }} />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 1 }}
      >
        {/* Frosted glass card */}
        <form
          onSubmit={handleSubmit}
          style={{
            background: 'rgba(12,12,18,0.92)',
            border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: 28,
            padding: '32px 28px',
            backdropFilter: 'blur(44px)',
            WebkitBackdropFilter: 'blur(44px)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.50), 0 1px 0 rgba(255,255,255,0.08) inset',
          }}
        >
          {/* Header */}
          <div style={{ marginBottom: 26 }}>
            <span className="syne font-black" style={{ fontSize: 17, color: 'var(--text-primary)', letterSpacing: '-0.03em' }}>Signal.</span>
            <h1 style={{ fontSize: 30, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.03em', margin: '14px 0 6px', lineHeight: 1.1 }}>
              Almost there.
            </h1>
            <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.42)', lineHeight: 1.6, margin: 0 }}>
              A few details and your request goes straight to our team.
            </p>
          </div>

          {/* Google account chip */}
          {googleAvatar && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '10px 14px', borderRadius: 999,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.08)',
              marginBottom: 22,
            }}>
              <img src={googleAvatar} alt="" style={{ width: 34, height: 34, borderRadius: '50%' }} referrerPolicy="no-referrer" />
              <div style={{ minWidth: 0 }}>
                <div className="truncate" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{googleName || authUser.email}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)' }}>Signed in with Google</div>
              </div>
              <span style={{
                marginLeft: 'auto', flexShrink: 0,
                fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase',
                color: 'var(--success)', background: 'rgba(62,207,142,0.10)',
                padding: '4px 10px', borderRadius: 999,
              }}>
                Verified
              </span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Invite code */}
            {!localStorage.getItem('signal_invite_code') && (
              <div>
                <FieldLabel>Invite code</FieldLabel>
                <PillField
                  icon={<Ticket size={16} strokeWidth={1.8} />}
                  value={inviteCode}
                  onChange={e => { setInviteCode(e.target.value); setInviteError(''); }}
                  placeholder="SIGNAL-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  error={!!inviteError}
                  style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
                />
                <AnimatePresence>
                  {inviteError && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                      style={{ margin: '8px 0 0 18px', fontSize: 12.5, color: 'var(--danger)' }}
                    >
                      {inviteError}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Full name */}
            <div>
              <FieldLabel>Your name</FieldLabel>
              <PillField
                icon={<UserIcon size={16} strokeWidth={1.8} />}
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="Full name"
                autoComplete="name"
              />
            </div>

            {/* Primary platform — segmented pill */}
            <div>
              <FieldLabel>Primary platform</FieldLabel>
              <div style={{
                display: 'flex', gap: 4,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 999, padding: 4,
              }}>
                {PLATFORMS.map(({ key, Icon }) => {
                  const active = key === primaryPlatform;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPrimaryPlatform(key)}
                      style={{
                        flex: 1, height: 40, borderRadius: 999,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                        border: 'none', cursor: 'pointer',
                        background: active ? 'var(--accent)' : 'transparent',
                        color: active ? 'var(--on-accent)' : 'rgba(255,255,255,0.42)',
                        fontSize: 12.5, fontWeight: 700,
                        transition: 'all 0.15s',
                        boxShadow: active ? '0 2px 12px rgba(207,247,35,0.35)' : 'none',
                      }}
                    >
                      <Icon size={14} strokeWidth={2} />
                      {key}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Social handle */}
            <div>
              <FieldLabel>Your {primaryPlatform} handle</FieldLabel>
              <PillField
                icon={<activePlatform.Icon size={16} strokeWidth={1.8} />}
                value={handle}
                onChange={e => setHandle(e.target.value.replace(/^@/, ''))}
                placeholder="@yourhandle"
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            {/* Niche */}
            <div>
              <FieldLabel>Your niche <span style={{ color: 'rgba(255,255,255,0.28)', fontWeight: 500 }}>(optional)</span></FieldLabel>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {NICHES.map(n => {
                  const active = niche === n.toLowerCase();
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNiche(active ? '' : n.toLowerCase())}
                      style={{
                        height: 32, padding: '0 14px', borderRadius: 999,
                        fontSize: 12, fontWeight: 600, cursor: 'pointer',
                        transition: 'all 0.15s',
                        border: `1px solid ${active ? 'transparent' : 'rgba(255,255,255,0.10)'}`,
                        background: active ? 'var(--accent)' : 'rgba(255,255,255,0.04)',
                        color: active ? 'var(--on-accent)' : 'rgba(255,255,255,0.45)',
                        boxShadow: active ? '0 2px 10px rgba(207,247,35,0.30)' : 'none',
                      }}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Submission error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  style={{
                    padding: '11px 16px', borderRadius: 14,
                    background: 'rgba(240,68,56,0.08)', border: '1px solid rgba(240,68,56,0.22)',
                    color: 'var(--danger)', fontSize: 13,
                  }}
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Submit */}
          <motion.button
            type="submit"
            whileHover={canSubmit ? { scale: 1.01 } : {}}
            whileTap={canSubmit ? { scale: 0.98 } : {}}
            disabled={!canSubmit || busy}
            style={{
              width: '100%', height: 54, marginTop: 26, borderRadius: 999,
              background: canSubmit ? 'var(--accent)' : 'rgba(207,247,35,0.25)',
              color: canSubmit ? 'var(--on-accent)' : 'rgba(255,255,255,0.45)',
              fontSize: 15, fontWeight: 700, border: 'none',
              cursor: canSubmit && !busy ? 'pointer' : 'not-allowed',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              boxShadow: canSubmit ? '0 6px 24px rgba(207,247,35,0.35)' : 'none',
              transition: 'background 0.2s, box-shadow 0.2s',
            }}
          >
            {busy ? (
              <>
                <svg className="animate-spin" width="16" height="16" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Submitting…
              </>
            ) : (
              <>Submit registration <ArrowRight size={16} /></>
            )}
          </motion.button>

          {/* Contextual privacy notice. Not a consent checkbox: submitting an
              application is the processing, so a tick-box here would be
              theatre rather than a meaningful choice. It states the purpose
              and links the policy, which is what is actually useful. */}
          <p
            style={{
              fontSize: 11.5,
              lineHeight: 1.6,
              textAlign: 'center',
              color: 'rgba(255,255,255,0.42)',
              margin: '14px 0 0',
            }}
          >
            Signal reviews every application. By submitting, you acknowledge that we
            will process your information as described in our{' '}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'rgba(255,255,255,0.72)', textDecoration: 'underline', textUnderlineOffset: 2 }}
            >
              Privacy Policy
            </a>
            .
          </p>
        </form>

        {/* Sign out */}
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button
            onClick={onCancel}
            type="button"
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'rgba(255,255,255,0.28)', fontSize: 12,
              display: 'inline-flex', alignItems: 'center', gap: 5,
              transition: 'color 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.55)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.28)')}
          >
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </motion.div>
    </div>
  );
}
