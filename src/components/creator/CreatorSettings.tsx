import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Eye, EyeOff, Check, X } from 'lucide-react';
import type { Profile } from '../../types';
import PlatformLogo from '../shared/PlatformLogo';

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
        background: 'rgba(16,185,129,0.15)',
        border: '1px solid rgba(16,185,129,0.35)',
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
  const [twoFA, setTwoFA] = useState(false);

  // Notifications
  const [notifDeals, setNotifDeals] = useState(true);
  const [notifDeadlines, setNotifDeadlines] = useState(true);
  const [notifPayments, setNotifPayments] = useState(true);
  const [notifTraining, setNotifTraining] = useState(false);

  // Save / toast
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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
    <div className="max-w-2xl mx-auto page-pad pb-32">

      {/* Page header */}
      <div className="mb-6 pt-2">
        <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
          Settings
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Manage your profile and preferences
        </p>
      </div>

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
              background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
              color: '#fff',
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
            style={{ color: 'var(--accent)' }}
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
              style={{ background: 'rgba(99,102,241,0.18)' }}
            >
              <Globe size={13} style={{ color: 'var(--accent)' }} />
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
                    style={{ background: 'var(--accent)', color: '#fff' }}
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

        {/* 2FA toggle */}
        <Row last>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            Two-factor authentication
          </span>
          <Toggle on={twoFA} onChange={setTwoFA} />
        </Row>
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
              background: 'rgba(239,68,68,0.12)',
              color: 'var(--danger)',
              border: '1px solid rgba(239,68,68,0.25)',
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
            color: '#fff',
            boxShadow: '0 4px 24px rgba(99,102,241,0.35)',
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
