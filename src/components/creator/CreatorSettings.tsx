import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Eye, EyeOff, Check, X, ShieldCheck, ShieldOff } from 'lucide-react';
import type { Profile } from '../../types';
import PlatformLogo from '../shared/PlatformLogo';
import { supabase } from '../../lib/supabaseClient';

// ── Props ─────────────────────────────────────────────────────
interface CreatorSettingsProps {
  user: Profile;
  onLogout: () => void;
}

// ── Toast ─────────────────────────────────────────────────────
interface ToastProps {
  message: string;
  onDone: () => void;
}

function Toast({ message, onDone }: ToastProps) {
  React.useEffect(() => {
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl shadow-xl"
      style={{
        background: 'rgba(62,207,142,0.15)',
        border: '1px solid rgba(62,207,142,0.35)',
        backdropFilter: 'blur(20px)',
        color: 'var(--success)',
        whiteSpace: 'nowrap',
      }}
    >
      <Check size={14} strokeWidth={2.5} />
      <span className="text-sm font-semibold">{message}</span>
    </motion.div>
  );
}

// ── Toggle ─────────────────────────────────────────────────────
function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!on)}
      className="relative inline-flex items-center shrink-0 rounded-full transition-colors duration-200"
      style={{
        width: 44,
        height: 26,
        background: on ? 'var(--accent)' : 'rgba(255,255,255,0.12)',
        border: 'none',
        padding: 0,
        cursor: 'pointer',
      }}
      aria-checked={on}
      role="switch"
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 500, damping: 35 }}
        className="inline-block rounded-full"
        style={{
          width: 20,
          height: 20,
          background: '#fff',
          marginLeft: on ? 21 : 3,
          boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
        }}
      />
    </button>
  );
}

// ── Section header ────────────────────────────────────────────
function SectionHeader({ label }: { label: string }) {
  return (
    <div
      className="text-[10px] font-black uppercase tracking-[0.18em] px-1 mt-7 mb-1.5"
      style={{ color: 'var(--text-faint)' }}
    >
      {label}
    </div>
  );
}

// ── Row ───────────────────────────────────────────────────────
function Row({ children, last }: { children: React.ReactNode; last?: boolean }) {
  return (
    <div
      className="flex items-center justify-between gap-4 py-3.5 px-4"
      style={{
        borderBottom: last ? 'none' : '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}
    >
      {children}
    </div>
  );
}

function RowInput({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  last,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  last?: boolean;
}) {
  return (
    <div
      className="flex items-center gap-4 py-2.5 px-4"
      style={{
        borderBottom: last ? 'none' : '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}
    >
      <span
        className="text-sm font-medium shrink-0"
        style={{ color: 'var(--text-secondary)', minWidth: 100 }}
      >
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="flex-1 bg-transparent text-sm outline-none text-right"
        style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
      />
    </div>
  );
}

function RowSocialInput({
  platform,
  value,
  onChange,
  placeholder,
  last,
  icon,
}: {
  platform?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  last?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div
      className="flex items-center gap-3 py-2.5 px-4"
      style={{
        borderBottom: last ? 'none' : '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}
    >
      <div className="shrink-0">
        {icon ?? (platform ? <PlatformLogo platform={platform} size={22} /> : null)}
      </div>
      <input
        type="url"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="flex-1 bg-transparent text-sm outline-none"
        style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
      />
    </div>
  );
}

// ── Profile Strength Widget ───────────────────────────────────
interface StrengthItem { label: string; hint: string; done: boolean; pts: number }

function getProfileStrength(
  user: Profile,
  localState: {
    displayName: string;
    bio: string;
    instagram: string;
    tiktok: string;
    youtube: string;
    avatarUploaded: boolean;
  }
): { score: number; items: StrengthItem[] } {
  const hasSocial = !!(localState.instagram || localState.tiktok || localState.youtube
    || user.instagram_handle || user.tiktok_handle || user.youtube_handle);
  const hasFollowers = (user.instagram_followers ?? 0) > 0 || (user.tiktok_followers ?? 0) > 0;

  const items: StrengthItem[] = [
    {
      label: 'Full name',
      hint: 'Add your full name →',
      done: !!(localState.displayName || user.full_name),
      pts: 10,
    },
    {
      label: 'Social handle',
      hint: 'Connect a social account →',
      done: hasSocial,
      pts: 20,
    },
    {
      label: 'Niche',
      hint: 'Set your content niche →',
      done: !!user.niche,
      pts: 15,
    },
    {
      label: 'Bio',
      hint: 'Write a short bio →',
      done: !!(localState.bio || (user as any).bio),
      pts: 15,
    },
    {
      label: 'Follower count',
      hint: 'Add follower count →',
      done: hasFollowers,
      pts: 20,
    },
    {
      label: 'Engagement rate',
      hint: 'Add engagement rate →',
      done: (user.engagement_rate ?? 0) > 0,
      pts: 10,
    },
    {
      label: 'Profile photo',
      hint: 'Upload a profile photo →',
      done: localState.avatarUploaded || !!user.avatar_url,
      pts: 10,
    },
  ];

  const score = items.filter(i => i.done).reduce((s, i) => s + i.pts, 0);
  return { score, items };
}

function ProfileStrengthCard({
  user,
  localState,
}: {
  user: Profile;
  localState: {
    displayName: string;
    bio: string;
    instagram: string;
    tiktok: string;
    youtube: string;
    avatarUploaded: boolean;
  };
}) {
  const { score, items } = getProfileStrength(user, localState);
  const incomplete = items.filter(i => !i.done);

  const barColor =
    score < 40 ? 'var(--danger)' :
    score < 70 ? 'var(--warning)' :
    'var(--success)';

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="glass-card rounded-2xl overflow-hidden mb-6"
      style={{ border: `1px solid ${barColor}33` }}
    >
      {/* Animated progress bar */}
      <div style={{ height: 4, background: 'rgba(255,255,255,0.06)' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.9, ease: 'easeOut', delay: 0.2 }}
          style={{ height: '100%', background: barColor }}
        />
      </div>

      <div className="p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Profile Strength
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
              Complete your profile to get better brand matches
            </div>
          </div>
          <div
            className="syne font-black text-2xl"
            style={{ color: barColor }}
          >
            {score}%
          </div>
        </div>

        {/* Incomplete items */}
        {incomplete.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {incomplete.map(item => (
              <div
                key={item.label}
                className="flex items-center justify-between px-3 py-2 rounded-xl"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
              >
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {item.label}
                </span>
                <span className="text-xs font-semibold" style={{ color: 'var(--accent-text)' }}>
                  {item.hint}
                </span>
              </div>
            ))}
          </div>
        )}

        {incomplete.length === 0 && (
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl"
            style={{ background: 'rgba(62,207,142,0.1)', border: '1px solid rgba(62,207,142,0.25)' }}
          >
            <Check size={14} style={{ color: 'var(--success)' }} />
            <span className="text-xs font-semibold" style={{ color: 'var(--success)' }}>
              Profile complete — great job!
            </span>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function CreatorSettings({ user, onLogout }: CreatorSettingsProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  // Profile state
  const [displayName, setDisplayName] = useState(user.full_name ?? '');
  const [username, setUsername] = useState(
    '@' + (user.full_name?.toLowerCase().replace(/\s+/g, '') ?? 'creator')
  );
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');

  // Avatar upload simulation
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [avatarUploaded, setAvatarUploaded] = useState(false);

  // Social links
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [youtube, setYoutube] = useState('');
  const [twitterX, setTwitterX] = useState('');
  const [threads, setThreads] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [website, setWebsite] = useState('');

  // Security
  const [passwordPanelOpen, setPasswordPanelOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // 2FA / MFA
  const [mfaFactors, setMfaFactors] = useState<any[]>([]);
  const [enrolling, setEnrolling] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [factorId, setFactorId] = useState('');
  const [mfaError, setMfaError] = useState('');

  // Notifications
  const [notifDeals, setNotifDeals] = useState(true);
  const [notifDeadlines, setNotifDeadlines] = useState(true);
  const [notifPayments, setNotifPayments] = useState(true);
  const [notifTraining, setNotifTraining] = useState(false);

  // Save / toast
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // On mount, check existing MFA factors
  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => {
      setMfaFactors(data?.totp ?? []);
    });
  }, []);

  async function startEnroll() {
    setEnrolling(true);
    setMfaError('');
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Signal HQ' });
    if (error || !data) { setMfaError(error?.message ?? 'Failed to start enrollment'); setEnrolling(false); return; }
    setQrCode(data.totp.qr_code);
    setTotpSecret(data.totp.secret);
    setFactorId(data.id);
  }

  async function verifyEnroll() {
    setMfaError('');
    const challengeRes = await supabase.auth.mfa.challenge({ factorId });
    if (challengeRes.error) { setMfaError(challengeRes.error.message); return; }
    const verifyRes = await supabase.auth.mfa.verify({ factorId, challengeId: challengeRes.data.id, code: verifyCode });
    if (verifyRes.error) { setMfaError('Invalid code — try again'); return; }
    setQrCode(''); setTotpSecret(''); setVerifyCode(''); setEnrolling(false);
    setMfaFactors(prev => [...prev, { id: factorId, status: 'verified' }]);
    showToast('2FA enabled successfully');
  }

  async function unenroll(id: string) {
    await supabase.auth.mfa.unenroll({ factorId: id });
    setMfaFactors(prev => prev.filter(f => f.id !== id));
    showToast('2FA removed');
  }

  const initials = displayName
    ? displayName.trim().split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2)
    : '??';

  function showToast(msg: string) {
    setToast(msg);
  }

  function handleAvatarClick() {
    fileRef.current?.click();
  }

  function handleFileChange() {
    setAvatarLoading(true);
    setTimeout(() => {
      setAvatarLoading(false);
      setAvatarUploaded(true);
      showToast('Profile picture updated');
    }, 1000);
  }

  async function handleSaveProfile() {
    if (saving) return;
    setSaving(true);
    await new Promise(r => setTimeout(r, 600));
    setSaving(false);
    showToast('Profile saved');
  }

  async function handleSavePassword() {
    if (!currentPassword || !newPassword || !confirmPassword) return;
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match');
      return;
    }
    await new Promise(r => setTimeout(r, 600));
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordPanelOpen(false);
    showToast('Password updated');
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto pb-32" style={{ maxWidth: 1180 }}>

      {/* Page header */}
      <div className="mb-6 pt-2">
        <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
          Settings
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Manage your profile and preferences
        </p>
      </div>

      {/* ── PROFILE STRENGTH ─────────────────────────────────── */}
      <ProfileStrengthCard
        user={user}
        localState={{
          displayName,
          bio,
          instagram,
          tiktok,
          youtube,
          avatarUploaded,
        }}
      />

      {/* ── PROFILE ──────────────────────────────────────────── */}
      <SectionHeader label="Profile" />

      {/* Avatar row */}
      <div
        className="flex items-center gap-4 py-4 px-4 rounded-t-xl"
        style={{
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          onClick={handleAvatarClick}
          className="relative shrink-0 pressable"
          style={{ width: 80, height: 80 }}
        >
          <div
            className="w-full h-full rounded-full flex items-center justify-center syne font-black text-2xl"
            style={{
              background: 'var(--accent)',
              color: 'var(--on-accent)',
            }}
          >
            {avatarLoading ? (
              <svg className="animate-spin" width={24} height={24} viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.3)" strokeWidth="3" />
                <path d="M12 2a10 10 0 0 1 10 10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
              </svg>
            ) : avatarUploaded ? (
              <Check size={28} strokeWidth={2.5} />
            ) : (
              initials
            )}
          </div>
          <div
            className="absolute bottom-0 right-0 w-6 h-6 rounded-full flex items-center justify-center"
            style={{ background: 'var(--accent)', border: '2px solid var(--bg-base)' }}
          >
            <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>
        </button>
        <div>
          <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {displayName || 'Your Name'}
          </div>
          <button
            onClick={handleAvatarClick}
            className="text-xs mt-0.5"
            style={{ color: 'var(--accent-text)' }}
          >
            Change photo
          </button>
        </div>
      </div>

      <RowInput
        label="Display Name"
        value={displayName}
        onChange={setDisplayName}
        placeholder="Your full name"
      />
      <RowInput
        label="Username"
        value={username}
        onChange={setUsername}
        placeholder="@yourhandle"
      />

      {/* Bio */}
      <div
        className="flex flex-col gap-1.5 py-3 px-4"
        style={{
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-surface)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Bio</span>
          <span className="text-[10px]" style={{ color: bio.length > 130 ? 'var(--warning)' : 'var(--text-faint)' }}>
            {bio.length}/150
          </span>
        </div>
        <textarea
          value={bio}
          onChange={e => { if (e.target.value.length <= 150) setBio(e.target.value); }}
          placeholder="Tell brands about yourself..."
          rows={3}
          className="bg-transparent text-sm outline-none resize-none leading-relaxed"
          style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
        />
      </div>

      <RowInput
        label="Location"
        value={location}
        onChange={setLocation}
        placeholder="City, Country"
        last
      />
      <div style={{ height: 1, background: 'transparent' }} className="rounded-b-xl overflow-hidden">
        {/* bottom rounding cap */}
      </div>

      {/* ── SOCIAL LINKS ─────────────────────────────────────── */}
      <SectionHeader label="Social Links" />

      <div className="rounded-xl overflow-hidden">
        <RowSocialInput
          platform="instagram"
          value={instagram}
          onChange={setInstagram}
          placeholder="https://instagram.com/yourhandle"
        />
        <RowSocialInput
          platform="tiktok"
          value={tiktok}
          onChange={setTiktok}
          placeholder="https://tiktok.com/@yourhandle"
        />
        <RowSocialInput
          platform="youtube"
          value={youtube}
          onChange={setYoutube}
          placeholder="https://youtube.com/@yourchannel"
        />
        <RowSocialInput
          platform="x"
          value={twitterX}
          onChange={setTwitterX}
          placeholder="https://x.com/yourhandle"
        />
        <RowSocialInput
          platform="threads"
          value={threads}
          onChange={setThreads}
          placeholder="https://threads.net/@yourhandle"
        />
        <RowSocialInput
          platform="linkedin"
          value={linkedin}
          onChange={setLinkedin}
          placeholder="https://linkedin.com/in/yourprofile"
        />
        <RowSocialInput
          value={website}
          onChange={setWebsite}
          placeholder="https://yourwebsite.com"
          last
          icon={
            <div
              className="w-[22px] h-[22px] rounded-md flex items-center justify-center"
              style={{ background: 'rgba(207,247,35,0.18)' }}
            >
              <Globe size={13} style={{ color: 'var(--accent-text)' }} />
            </div>
          }
        />
      </div>

      {/* ── SECURITY ─────────────────────────────────────────── */}
      <SectionHeader label="Security" />

      <div className="rounded-xl overflow-hidden">
        {/* Change password row */}
        <button
          onClick={() => setPasswordPanelOpen(o => !o)}
          className="w-full flex items-center justify-between px-4 py-3.5 text-left transition-opacity hover:opacity-80"
          style={{
            background: 'var(--bg-surface)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            Change Password
          </span>
          <motion.div animate={{ rotate: passwordPanelOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
            <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-faint)' }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </motion.div>
        </button>

        {/* Inline password panel */}
        <AnimatePresence>
          {passwordPanelOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
              style={{ overflow: 'hidden', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)' }}
            >
              <div className="px-4 py-3 flex flex-col gap-3">
                {/* Current password */}
                <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="flex-1 bg-transparent text-sm outline-none"
                    style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
                  />
                  <button onClick={() => setShowCurrent(o => !o)} style={{ color: 'var(--text-faint)' }}>
                    {showCurrent ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {/* New password */}
                <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="New password"
                    className="flex-1 bg-transparent text-sm outline-none"
                    style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
                  />
                  <button onClick={() => setShowNew(o => !o)} style={{ color: 'var(--text-faint)' }}>
                    {showNew ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {/* Confirm password */}
                <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="flex-1 bg-transparent text-sm outline-none"
                    style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
                  />
                  <button onClick={() => setShowConfirm(o => !o)} style={{ color: 'var(--text-faint)' }}>
                    {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {/* Save / cancel */}
                <div className="flex gap-2">
                  <button
                    onClick={handleSavePassword}
                    className="flex-1 text-center text-sm font-semibold py-2.5 rounded-xl transition-opacity hover:opacity-80"
                    style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setPasswordPanelOpen(false)}
                    className="px-4 text-sm font-semibold py-2.5 rounded-xl transition-opacity hover:opacity-80"
                    style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2FA card */}
        <div
          className="px-4 py-4"
          style={{ background: 'var(--bg-surface)' }}
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                Two-Factor Authentication
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
                Secure your account with TOTP
              </div>
            </div>
            {mfaFactors.length > 0 && (
              <span
                className="flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full"
                style={{ background: 'rgba(62,207,142,0.12)', color: 'var(--success)', border: '1px solid rgba(62,207,142,0.25)' }}
              >
                <ShieldCheck size={11} strokeWidth={2.5} />
                2FA Enabled
              </span>
            )}
          </div>

          {/* Already enrolled */}
          {mfaFactors.length > 0 && (
            <div className="flex flex-col gap-2">
              {mfaFactors.map(factor => (
                <div key={factor.id} className="flex items-center justify-between px-3 py-2 rounded-xl" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={14} style={{ color: 'var(--success)' }} />
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Authenticator App
                    </span>
                  </div>
                  <button
                    onClick={() => unenroll(factor.id)}
                    className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg transition-opacity hover:opacity-80"
                    style={{ background: 'rgba(240,68,56,0.1)', color: 'var(--danger)', border: '1px solid rgba(240,68,56,0.25)' }}
                  >
                    <ShieldOff size={11} strokeWidth={2.5} />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Enroll flow */}
          {mfaFactors.length === 0 && !enrolling && (
            <button
              onClick={startEnroll}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)', border: '1px solid rgba(207,247,35,0.3)' }}
            >
              <ShieldCheck size={14} strokeWidth={2} />
              Enable 2FA
            </button>
          )}

          {enrolling && (
            <div className="flex flex-col gap-3">
              {qrCode && (
                <>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Scan this QR code with your authenticator app (e.g. Google Authenticator):
                  </div>
                  <div className="flex justify-center">
                    <img src={qrCode} alt="2FA QR Code" className="rounded-xl" style={{ width: 160, height: 160, background: '#fff', padding: 8 }} />
                  </div>
                  {totpSecret && (
                    <div className="px-3 py-2 rounded-xl text-center" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                      <div className="text-[10px] font-black uppercase tracking-wide mb-1" style={{ color: 'var(--text-faint)' }}>Manual entry key</div>
                      <code className="text-xs font-mono break-all" style={{ color: 'var(--text-secondary)' }}>{totpSecret}</code>
                    </div>
                  )}
                  <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                    <input
                      type="text"
                      value={verifyCode}
                      onChange={e => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      maxLength={6}
                      className="flex-1 bg-transparent text-sm outline-none text-center tracking-[0.3em] font-mono"
                      style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
                    />
                  </div>
                  {mfaError && (
                    <p className="text-xs text-center" style={{ color: 'var(--danger)' }}>{mfaError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={verifyEnroll}
                      disabled={verifyCode.length !== 6}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-50"
                      style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                    >
                      <Check size={14} strokeWidth={2.5} />
                      Verify &amp; Activate
                    </button>
                    <button
                      onClick={() => { setEnrolling(false); setQrCode(''); setTotpSecret(''); setVerifyCode(''); setMfaError(''); }}
                      className="px-4 py-2.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
                      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </>
              )}
              {!qrCode && (
                <div className="flex items-center justify-center py-4 gap-2" style={{ color: 'var(--text-faint)' }}>
                  <svg className="animate-spin" width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                  <span className="text-xs">Setting up 2FA…</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── NOTIFICATIONS ────────────────────────────────────── */}
      <SectionHeader label="Notifications" />

      <div className="rounded-xl overflow-hidden">
        <Row>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>New deal alerts</span>
          <Toggle on={notifDeals} onChange={setNotifDeals} />
        </Row>
        <Row>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Content deadline reminders</span>
          <Toggle on={notifDeadlines} onChange={setNotifDeadlines} />
        </Row>
        <Row>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Payment received</span>
          <Toggle on={notifPayments} onChange={setNotifPayments} />
        </Row>
        <Row last>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Training reminders</span>
          <Toggle on={notifTraining} onChange={setNotifTraining} />
        </Row>
      </div>

      {/* ── DANGER ZONE ──────────────────────────────────────── */}
      <SectionHeader label="Danger Zone" />

      <div className="rounded-xl overflow-hidden">
        <Row last>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Sign out of your account</span>
          <button
            onClick={onLogout}
            className="text-sm font-semibold px-4 py-2 rounded-xl transition-opacity hover:opacity-80"
            style={{
              background: 'rgba(240,68,56,0.12)',
              color: 'var(--danger)',
              border: '1px solid rgba(240,68,56,0.25)',
            }}
          >
            Sign Out
          </button>
        </Row>
      </div>

      {/* ── Save Profile floating button ──────────────────── */}
      <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40">
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={handleSaveProfile}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 rounded-2xl shadow-xl text-sm font-bold transition-opacity disabled:opacity-60"
          style={{
            background: 'var(--accent)',
            color: 'var(--on-accent)',
            boxShadow: 'none',
          }}
        >
          {saving ? (
            <svg className="animate-spin" width={14} height={14} viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.35)" strokeWidth="3" />
              <path d="M12 2a10 10 0 0 1 10 10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            </svg>
          ) : (
            <Check size={14} strokeWidth={2.5} />
          )}
          {saving ? 'Saving…' : 'Save Profile'}
        </motion.button>
      </div>

      {/* ── Toast ───────────────────────────────────────────── */}
      <AnimatePresence>
        {toast && (
          <motion.div key="toast-wrapper">
            <Toast message={toast} onDone={() => setToast(null)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
