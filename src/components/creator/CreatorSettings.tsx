import React, { useState, useRef, useEffect } from 'react';
import { TwoFactorExplainer } from '../shared/TwoFactorNudge';
import AppearancePicker from '../shared/AppearancePicker';
import { withCommas } from '../../lib/numberInput';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Eye, EyeOff, Check, X, ShieldCheck, ShieldOff, Copy, ExternalLink, Loader2 } from 'lucide-react';
import type { Profile } from '../../types';
import PlatformLogo from '../shared/PlatformLogo';
import { supabase } from '../../lib/supabaseClient';
import { toast as showAppToast } from '../shared/Toaster';
import { updateProfile, claimUsername } from '../../lib/db';
import { checkHandle, slugifyHandle, mediaKitUrl } from '../../lib/handle';
import { uploadProfileImage } from '../../lib/uploadImage';
import { COUNTRIES, flagEmoji } from '../../lib/countries';
import { Skeleton } from '../shared/ui';
import { t, tk } from '../../lib/i18n';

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
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      onClick={() => onChange(!on)}
      className="relative inline-flex items-center shrink-0 transition-colors duration-200"
      style={{
        // The TRACK stays 44x26 — that is the control people see. The BUTTON
        // is 44x44 with transparent padding, because a 26px-high switch is
        // under the 44px touch target the rest of this codebase holds to and
        // was measurably fiddly on a 390px screen.
        width: 44,
        height: 44,
        background: 'none',
        border: 'none',
        padding: '9px 0',
        cursor: 'pointer',
        boxSizing: 'border-box',
      }}
      aria-checked={on}
      // These had NO accessible name at all: no text, no aria-label. A screen
      // reader announced four identical unlabelled switches on this page.
      aria-label={label}
      role="switch"
    >
      <span
        aria-hidden
        className="relative inline-flex items-center rounded-full transition-colors duration-200"
        style={{
          width: 44,
          height: 26,
          background: on ? 'var(--accent)' : 'var(--lt-track, rgba(255,255,255,0.12))',
        }}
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
      </span>
    </button>
  );
}

// ── Section header ────────────────────────────────────────────
/**
 * A section heading, and the anchor the sub-nav jumps to.
 *
 * `scroll-margin-top` matters: without it a jump lands with the heading
 * under the sticky top bar, and the person arrives looking at the middle of
 * the section they asked for.
 */
function SectionHeader({ label, id }: { label: string; id?: string }) {
  return (
    <h2
      id={id}
      data-settings-section={id}
      className="text-[10px] font-black uppercase tracking-[0.18em] px-1 mt-7 mb-1.5"
      style={{ color: 'var(--text-faint)', scrollMarginTop: 96 }}
    >
      {label}
    </h2>
  );
}

const SETTINGS_SECTIONS = [
  { id: 'profile', label: tk('Profile') },
  { id: 'social', label: tk('Social links') },
  { id: 'audience', label: tk('Audience') },
  { id: 'security', label: tk('Security') },
  { id: 'appearance', label: tk('Language & display') },
  { id: 'notifications', label: tk('Notifications') },
  { id: 'danger', label: tk('Danger zone') },
] as const;

/**
 * The left column, from the reference.
 *
 * Settings was one long scroll: six unrelated groups, and finding
 * Notifications meant scrolling past your own bio. The content is unchanged —
 * this is a way IN to it, which is what the reference actually gets right.
 *
 * Sticky, and it follows you: whichever section is on screen is the one lit
 * up, so the nav answers "where am I" as well as "where can I go".
 */
function SettingsNav() {
  const [active, setActive] = React.useState<string>(SETTINGS_SECTIONS[0].id);

  React.useEffect(() => {
    const headings = SETTINGS_SECTIONS
      .map(s => document.getElementById(s.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (headings.length === 0) return;

    const io = new IntersectionObserver(
      entries => {
        // The topmost heading currently inside the band wins. Without the
        // sort, the ACTIVE section flickers between two as you scroll past
        // a boundary.
        const visible = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setActive(visible[0].target.id);
      },
      { rootMargin: '-88px 0px -62% 0px', threshold: 0 },
    );
    headings.forEach(h => io.observe(h));
    return () => io.disconnect();
  }, []);

  function jump(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    setActive(id);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <nav aria-label={t('Settings sections')} style={{ position: 'sticky', top: 88, alignSelf: 'start' }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
        {SETTINGS_SECTIONS.map(s => {
          const on = active === s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => jump(s.id)}
                aria-current={on ? 'true' : undefined}
                style={{
                  width: '100%', textAlign: 'left', cursor: 'pointer',
                  padding: '10px 14px', borderRadius: 12, border: 'none',
                  background: on ? 'var(--accent-dim)' : 'transparent',
                  color: on ? 'var(--accent-text)' : 'var(--text-secondary)',
                  fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit',
                  transition: 'background-color 150ms ease, color 150ms ease',
                }}
                onMouseEnter={e => { if (!on) e.currentTarget.style.color = 'var(--text-primary)'; }}
                onMouseLeave={e => { if (!on) e.currentTarget.style.color = 'var(--text-secondary)'; }}
              >
                {t(s.label)}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// ── Row ───────────────────────────────────────────────────────
function Row({ children, last }: { key?: React.Key; children: React.ReactNode; last?: boolean }) {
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

/**
 * Country picker, styled to match RowInput.
 *
 * A native <select>: it is keyboard-operable, screen-reader-announced and
 * uses the platform's own picker on a phone, all of which a custom dropdown
 * has to reimplement and usually gets wrong. Flags are emoji derived from the
 * ISO code — see lib/countries.ts — so there is no image to load.
 *
 * "Not set" is a real option rather than a disabled placeholder, because
 * clearing a country you set by mistake has to be possible.
 */
function RowCountry({
  label, value, onChange, last,
}: { label: string; value: string; onChange: (v: string) => void; last?: boolean }) {
  const known = COUNTRIES.find(c => c.name === value);
  return (
    <div
      className="flex items-center gap-4 py-2.5 px-4"
      style={{
        borderBottom: last ? 'none' : '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}
    >
      <label
        htmlFor="settings-country"
        className="text-sm font-medium shrink-0"
        style={{ color: 'var(--text-secondary)', minWidth: 100 }}
      >
        {label}
      </label>
      <span aria-hidden style={{ fontSize: 17, lineHeight: 1, width: 22, textAlign: 'center' }}>
        {known ? flagEmoji(known.code) : ''}
      </span>
      <select
        id="settings-country"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="flex-1 bg-transparent text-sm outline-none"
        style={{ color: value ? 'var(--text-primary)' : 'var(--text-faint)', fontFamily: 'inherit' }}
      >
        <option value="">{t('Not set')}</option>
        {/* A value saved before this was a dropdown ("London, UK") is kept as
            its own option, so opening Settings cannot silently discard it. */}
        {value && !known && <option value={value}>{value}</option>}
        {COUNTRIES.map(c => (
          <option key={c.code} value={c.name}>{flagEmoji(c.code)}  {c.name}</option>
        ))}
      </select>
    </div>
  );
}

function RowInput({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  inputMode,
  inputRef,
  last,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  /** Numeric keypad on phones for the audience figures. */
  inputMode?: 'text' | 'numeric' | 'decimal';
  /** So a Profile Strength row can focus THIS field, not the section. */
  inputRef?: React.RefObject<HTMLInputElement | null>;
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
        ref={inputRef}
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="flex-1 bg-transparent text-sm outline-none text-right"
        style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
      />
    </div>
  );
}

/**
 * The creator's public address — shown, copyable, and theirs to change.
 *
 * THIS IS THE WHOLE POINT. The media kit has always lived at /kit/<username>,
 * but the username was invented at registration as the email's local part plus
 * four random digits (`luxenovastudios4821`) and was never once displayed. So
 * the link existed, worked, and nobody — least of all its owner — could say
 * what it was. Typing the obvious /kit/luxenovastudios gave "Creator not
 * found" for an account that plainly existed.
 *
 * The handle is now taken from the social handle they gave at sign-up, and
 * this row is where they see it. A public address its owner cannot read out
 * is not an address.
 *
 * WHY IT SAVES ON ITS OWN, and not with the rest of the profile: changing it
 * changes a URL that may already be in a brand's inbox, so it deserves its own
 * deliberate press. And it goes through `claim_username()`, which checks the
 * reserved list and takes the name in ONE statement — checking here and
 * writing there is a race two people registering in the same second would
 * lose, with a constraint violation neither could read.
 */
function MediaKitLinkRow({
  current, onSaved, last,
}: { current: string; onSaved: (handle: string) => void; last?: boolean }) {
  const [handle, setHandle] = React.useState(current);
  const [editing, setEditing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState('');
  const [copied, setCopied] = React.useState(false);

  const url = mediaKitUrl(current);
  const dirty = slugifyHandle(handle) !== current.toLowerCase();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard is refused without a user gesture on some browsers, and in
      // http contexts. Selecting the text is the fallback that always works.
      setProblem(t('Copy it from the address above.'));
    }
  }

  async function save() {
    const check = checkHandle(handle);
    if (!check.ok) { setProblem((check as { reason: string }).reason); return; }

    setBusy(true);
    setProblem('');
    const res = await claimUsername(check.handle);
    setBusy(false);

    if (!res.ok) { setProblem(res.reason ?? t('That handle could not be saved.')); return; }
    onSaved(res.handle ?? check.handle);
    setEditing(false);
  }

  return (
    <div
      className="flex flex-col gap-2 py-3 px-4"
      style={{
        borderBottom: last ? 'none' : '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
          {t('Your media kit link')}
        </span>
        {!editing && (
          <button
            type="button"
            onClick={() => { setHandle(current); setProblem(''); setEditing(true); }}
            aria-label={t('Change your media kit link')}
            className="text-xs font-semibold"
            style={{ color: 'var(--accent-ink, var(--text-primary))' }}
          >
            {t('Change')}
          </button>
        )}
      </div>

      {editing ? (
        <>
          <div
            className="flex items-center gap-1 rounded-xl px-3 py-2"
            style={{ border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}
          >
            <span className="text-sm shrink-0" style={{ color: 'var(--text-faint)' }}>
              /kit/
            </span>
            <input
              autoFocus
              value={handle}
              onChange={e => { setHandle(e.target.value); setProblem(''); }}
              onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
              placeholder={t('yourname')}
              spellCheck={false}
              autoCapitalize="none"
              className="flex-1 bg-transparent text-sm outline-none min-w-0"
              style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={save}
              disabled={busy || !dirty}
              className="text-xs font-bold rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5"
              style={{
                background: dirty ? 'var(--accent)' : 'var(--bg-elevated)',
                color: dirty ? 'var(--on-accent)' : 'var(--text-faint)',
                opacity: busy ? 0.7 : 1,
              }}
            >
              {busy && <Loader2 size={12} className="animate-spin" aria-hidden />}
              {t('Save link')}
            </button>
            <button
              type="button"
              onClick={() => { setEditing(false); setHandle(current); setProblem(''); }}
              className="text-xs font-semibold px-2 py-1.5"
              style={{ color: 'var(--text-faint)' }}
            >
              {t('Cancel')}
            </button>
          </div>
          {/* What they typed is not what they get: "Lux Nova Studios" becomes
              lux-nova-studios. Showing the result as they type means nobody
              presses save and then discovers the link they were given is not
              the one they wrote. */}
          <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
            {slugifyHandle(handle) && slugifyHandle(handle) !== handle ? (
              <>
                {t('Your link will be')}{' '}
                <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                  /kit/{slugifyHandle(handle)}
                </span>
                {' · '}
              </>
            ) : null}
            {t('Letters, numbers and hyphens. Anyone you send this to can open it — changing it stops the old link working.')}
          </p>
        </>
      ) : (
        <div className="flex items-center gap-2">
          <span
            className="text-sm truncate flex-1"
            style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}
          >
            {url.replace(/^https?:\/\//, '')}
          </span>
          <button
            type="button"
            onClick={copy}
            aria-label={t('Copy your media kit link')}
            className="rounded-lg p-1.5"
            style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
          >
            {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          </button>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('Open your media kit')}
            className="rounded-lg p-1.5"
            style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
          >
            <ExternalLink size={14} aria-hidden />
          </a>
        </div>
      )}

      {problem && (
        <p className="text-[11px]" style={{ color: 'var(--danger, #d55181)' }}>{problem}</p>
      )}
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

/**
 * "45,000", "45k" and "  45000 " are all things people type into a follower
 * box. Only digits survive, and undefined (not 0) is returned for an empty
 * field — writing 0 would claim the creator has no followers rather than
 * that they have not said.
 */
function toCount(v: string): number | undefined {
  const digits = v.replace(/[^\d]/g, '');
  if (!digits) return undefined;
  const n = Number(digits);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** A percentage. Anything outside 0–100 is a typo, not a rate. */
function toRate(v: string): number | undefined {
  const n = Number(v.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 && n <= 100 ? n : undefined;
}

// ── Profile Strength Widget ───────────────────────────────────
/**
 * `target` is what makes a row DO something.
 *
 * These rows were a div and a span styled like actions — accent colour, an
 * arrow, no handler. Worse, two of them ("Add follower count", "Add
 * engagement rate") pointed at fields that did not exist anywhere on this
 * page: they were collected once during onboarding and never editable again,
 * which is wrong for numbers that change every week.
 */
/**
 * `audience` and `engagement` sit in the same section but are deliberately
 * separate targets. Focusing the first field in the section sent somebody who
 * tapped "Add engagement rate" to the Instagram followers box — near enough to
 * scroll to, wrong enough to type in.
 */
type StrengthTarget = 'bio' | 'niche' | 'social' | 'audience' | 'engagement' | 'photo';

/** Kept in step with onboarding's list — see CreatorOnboarding's NICHES. */
const SETTINGS_NICHES = [
  tk('Lifestyle'), tk('Fashion'), tk('Beauty'), tk('Fitness'), tk('Food'), tk('Finance'), tk('Tech'),
  tk('Gaming'), tk('Travel'), tk('Comedy'), tk('Music'), tk('Education'), tk('Parenting'), tk('Sport'),
] as const;
interface StrengthItem {
  label: string; hint: string; done: boolean; pts: number; target: StrengthTarget;
}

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
      label: t('Full name'),
      hint: t('Add your full name →'),
      done: !!(localState.displayName || user.full_name),
      pts: 10,
      target: 'bio',
    },
    {
      label: t('Social handle'),
      hint: t('Connect a social account →'),
      done: hasSocial,
      pts: 20,
      target: 'social',
    },
    {
      label: t('Niche'),
      hint: t('Set your content niche →'),
      done: !!(user.niches?.length || user.niche),
      pts: 15,
      target: 'niche',
    },
    {
      label: t('Bio'),
      hint: t('Write a short bio →'),
      done: !!(localState.bio || (user as any).bio),
      pts: 15,
      target: 'bio',
    },
    {
      label: t('Follower count'),
      hint: t('Add follower count →'),
      done: hasFollowers,
      pts: 20,
      target: 'audience',
    },
    {
      label: t('Engagement rate'),
      hint: t('Add engagement rate →'),
      done: (user.engagement_rate ?? 0) > 0,
      pts: 10,
      target: 'engagement',
    },
    {
      label: t('Profile photo'),
      hint: t('Upload a profile photo →'),
      done: localState.avatarUploaded || !!user.avatar_url,
      pts: 10,
      target: 'photo',
    },
  ];

  const score = items.filter(i => i.done).reduce((s, i) => s + i.pts, 0);
  return { score, items };
}

function ProfileStrengthCard({
  user,
  localState,
  onGoTo,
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
  /** Sends the reader to the field that fixes this item. */
  onGoTo?: (target: StrengthTarget) => void;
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
      style={{ border: `1px solid color-mix(in srgb, ${barColor} 20%, transparent)` }}
    >
      {/* Animated progress bar */}
      <div style={{ height: 4, background: 'var(--lt-wash-hi, rgba(255,255,255,0.06))' }}>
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
              {t('Profile details')}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
              {t('The fields on this page. How ready your kit is lives on Home.')}
            </div>
          </div>
          <div
            className="syne font-black text-2xl"
            style={{ color: barColor }}
          >
            {items.filter(i => i.done).length}/{items.length}
          </div>
        </div>

        {/* Incomplete items */}
        {incomplete.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {incomplete.map(item => (
              <button
                key={item.label}
                type="button"
                onClick={() => onGoTo?.(item.target)}
                className="flex items-center justify-between px-3 rounded-xl w-full text-left"
                style={{
                  minHeight: 44,
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {item.label}
                </span>
                <span className="text-xs font-semibold" style={{ color: 'var(--accent-text)' }}>
                  {item.hint}
                </span>
              </button>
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
              {t('Profile complete — great job!')}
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
  const bannerRef = useRef<HTMLInputElement>(null);

  // Profile state, seeded from the SAVED profile.
  //
  // Every one of these used to start empty, and `username` was invented from
  // the display name rather than read. Opening Settings therefore showed
  // blank fields over real data — and once saving actually worked, pressing
  // Save would have written those blanks back over the profile.
  const [displayName, setDisplayName] = useState(user.full_name ?? '');
  const [username, setUsername] = useState(user.username ?? '');
  const [bio, setBio] = useState(user.bio ?? '');
  const [location, setLocation] = useState(user.location ?? '');
  // Niches were chosen at onboarding and then frozen: the checklist said "Set
  // your content niche →" and Settings had no field for it. Multi-select, to
  // match onboarding — the first is the main label brands see.
  const [niches, setNiches] = useState<string[]>(
    user.niches?.length ? user.niches : (user.niche ? [user.niche] : []),
  );

  const [avatarLoading, setAvatarLoading] = useState(false);
  const [avatarUploaded, setAvatarUploaded] = useState(Boolean(user.avatar_url));
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url ?? '');
  const [bannerUrl, setBannerUrl] = useState(user.banner_url ?? '');
  // Follower counts and engagement were collected ONCE at onboarding and were
  // not editable anywhere afterwards — for numbers that change every week.
  const [igFollowers, setIgFollowers] = useState(user.instagram_followers ? String(user.instagram_followers) : '');
  const [ttFollowers, setTtFollowers] = useState(user.tiktok_followers ? String(user.tiktok_followers) : '');
  const [ytSubs, setYtSubs] = useState(user.youtube_subscribers ? String(user.youtube_subscribers) : '');
  const [engagement, setEngagement] = useState(user.engagement_rate ? String(user.engagement_rate) : '');
  const audienceRef = useRef<HTMLDivElement>(null);
  const socialRef = useRef<HTMLDivElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);
  const engagementRef = useRef<HTMLInputElement>(null);
  const nicheRef = useRef<HTMLDivElement>(null);
  const [bannerLoading, setBannerLoading] = useState(false);

  // Social links
  const [instagram, setInstagram] = useState(user.instagram_handle ?? '');
  const [tiktok, setTiktok] = useState(user.tiktok_handle ?? '');
  const [youtube, setYoutube] = useState(user.youtube_handle ?? '');
  const [twitterX, setTwitterX] = useState(user.twitter_handle ?? '');
  const [threads, setThreads] = useState(user.threads_handle ?? '');
  const [linkedin, setLinkedin] = useState(user.linkedin_handle ?? '');
  const [website, setWebsite] = useState(user.website_url ?? '');

  const [saveError, setSaveError] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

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
  // Section-level only. This page renders from the `user` prop, which is
  // already loaded by the time it mounts — the enrolled factors are the one
  // thing fetched, so they are the one thing with a loading state.
  const [loadingMfa, setLoadingMfa] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [factorId, setFactorId] = useState('');
  const [mfaError, setMfaError] = useState('');
  // Removing the second factor asks first. Turning protection off should not
  // be a single tap when turning it on took a QR scan and a code.
  const [confirmRemoveMfa, setConfirmRemoveMfa] = useState<string | null>(null);

  // Email preferences (045). These four toggles used to be local state that
  // saved nothing and changed nothing. Now each is a real opt-out, stored on
  // the profile and honoured when an email is queued.
  const initialPrefs = ((user as unknown as { email_prefs?: Record<string, boolean> }).email_prefs) ?? {};
  const [emailPrefs, setEmailPrefs] = useState<Record<string, boolean>>(initialPrefs);
  const [prefSaving, setPrefSaving] = useState<string | null>(null);
  async function setPref(key: 'opportunities' | 'campaigns' | 'analytics', on: boolean) {
    const next = { ...emailPrefs, [key]: on };
    setEmailPrefs(next); setPrefSaving(key);
    const { error } = await supabase.rpc('set_my_email_prefs', { p_prefs: next });
    setPrefSaving(null);
    if (error) { setEmailPrefs(emailPrefs); showAppToast(t('That didn’t save — try again'), 'error'); return; }
    showAppToast(on ? t('You’ll get these emails') : t('Those emails are off — you’ll still see them in Signal'));
  }

  // Save / toast
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // On mount, check existing MFA factors
  useEffect(() => {
    supabase.auth.mfa.listFactors()
      .then(({ data }) => setMfaFactors(data?.totp ?? []))
      .catch(() => null)
      .finally(() => setLoadingMfa(false));
  }, []);

  async function startEnroll() {
    setEnrolling(true);
    setMfaError('');
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Signal HQ' });
    if (error || !data?.totp) { setMfaError(error?.message ?? t('Two-factor setup could not start. Try again, or ask Signal.')); setEnrolling(false); return; }
    setQrCode(data.totp.qr_code);
    setTotpSecret(data.totp.secret);
    setFactorId(data.id);
  }

  async function verifyEnroll() {
    setMfaError('');
    const challengeRes = await supabase.auth.mfa.challenge({ factorId });
    if (challengeRes.error) { setMfaError(challengeRes.error.message); return; }
    const verifyRes = await supabase.auth.mfa.verify({ factorId, challengeId: challengeRes.data.id, code: verifyCode });
    if (verifyRes.error) { setMfaError(t('Invalid code — try again')); return; }
    setQrCode(''); setTotpSecret(''); setVerifyCode(''); setEnrolling(false);
    setMfaFactors(prev => [...prev, { id: factorId, status: 'verified' }]);
    showToast(t('2FA enabled successfully'));
  }

  async function unenroll(id: string) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    setConfirmRemoveMfa(null);
    // The old version dropped the factor from local state before checking the
    // result, so a failed removal still said "2FA removed" and hid a factor
    // that was very much still on the account.
    if (error) { setMfaError(error.message); return; }
    setMfaFactors(prev => prev.filter(f => f.id !== id));
    showToast(t('Two-factor turned off'));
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

  /**
   * Upload an avatar to Supabase storage.
   *
   * This was a 1s setTimeout that then announced "Profile picture updated" —
   * nothing was uploaded and nothing was stored. It writes to the `avatars`
   * bucket now and saves the public URL onto the profile, and it reports a
   * failure instead of claiming success.
   */
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setSaveError(t('That file is not an image.'));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setSaveError(t('Images must be under 4MB.'));
      return;
    }

    setAvatarLoading(true);
    setSaveError('');
    // Shared with the banner. The validation is the interesting part, and two
    // copies would be two places to forget a size or type check.
    const res = await uploadProfileImage(user.id, file, 'avatar');
    if (!res.ok || !res.url) {
      setSaveError(res.error ?? t('Couldn\'t upload that image.'));
    } else if (!(await updateProfile(user.id, { avatar_url: res.url }))) {
      setSaveError(t('Uploaded, but saving it to your profile failed.'));
    } else {
      setAvatarUrl(res.url);
      setAvatarUploaded(true);
      showToast(t('Profile picture updated'));
    }
    setAvatarLoading(false);
    e.target.value = '';
  }

  /** Same flow for the media kit header. */
  async function handleBannerChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBannerLoading(true);
    setSaveError('');
    const res = await uploadProfileImage(user.id, file, 'banner');
    if (!res.ok || !res.url) {
      setSaveError(res.error ?? t('Couldn\'t upload that image.'));
    } else if (!(await updateProfile(user.id, { banner_url: res.url }))) {
      setSaveError(t('Uploaded, but saving it to your profile failed.'));
    } else {
      setBannerUrl(res.url);
      showToast(t('Banner updated'));
    }
    setBannerLoading(false);
    e.target.value = '';
  }

  async function removeBanner() {
    setBannerLoading(true);
    if (await updateProfile(user.id, { banner_url: null })) {
      setBannerUrl('');
      showToast(t('Banner removed'));
    } else {
      setSaveError(t('That did not save.'));
    }
    setBannerLoading(false);
  }

  /**
   * Take the reader to the thing that fixes a Profile Strength item.
   *
   * Scroll AND focus, not just scroll: landing near a field still leaves
   * somebody hunting for which one was meant, and the focus ring answers
   * that. The photo row opens the picker outright, since there is no field
   * to fill in — the action IS the answer.
   */
  function goToSection(target: StrengthTarget) {
    if (target === 'photo') { fileRef.current?.click(); return; }
    const el = target === 'engagement' ? engagementRef.current
      : target === 'niche' ? nicheRef.current
      : target === 'audience' ? audienceRef.current
      : target === 'social' ? socialRef.current
      : bioRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // After the scroll settles, or the focus fights it.
    setTimeout(() => {
      // The target may BE the field (engagement rate, bio) or merely contain
      // it (a whole section). Searching only inside silently focused nothing
      // when it was the field itself.
      // Fields first, then chips — the niche section has no input at all, and
      // a section that has one should never land on a button instead.
      const focusable = el.matches('input, textarea, select')
        ? el
        : el.querySelector<HTMLElement>('input, textarea, select')
          ?? el.querySelector<HTMLElement>('button');
      focusable?.focus();
    }, 380);
  }

  /** Strip a leading @ and surrounding space; store handles bare. */
  function handle(v: string): string | null {
    const t = v.trim().replace(/^@+/, '');
    return t ? t : null;
  }

  async function handleSaveProfile() {
    if (saving) return;
    setSaving(true);
    setSaveError('');

    // This used to be `await new Promise(r => setTimeout(r, 600))` followed by
    // a "Profile saved" toast. It never touched the database. The toast is
    // now driven by the result, so it cannot claim a save that did not happen.
    const ok = await updateProfile(user.id, {
      full_name: displayName.trim() || user.full_name,
      // NOT username. It is a public URL, so it is claimed deliberately in
      // MediaKitLinkRow through claim_username() — which checks the reserved
      // list and takes the name in one statement. Saving it here too would
      // race with that and could quietly rewrite a link already sent out.
      bio: bio.trim() || null,
      location: location.trim() || null,
      niche: niches[0] ?? null,
      niches: niches.length ? niches : null,
      instagram_handle: handle(instagram),
      tiktok_handle: handle(tiktok),
      youtube_handle: handle(youtube),
      twitter_handle: handle(twitterX),
      threads_handle: handle(threads),
      linkedin_handle: handle(linkedin),
      website_url: website.trim() || null,
      // Digits only: "45,000" and "45k" are both things people type, and a
      // NaN written to the column would read as zero followers.
      instagram_followers: toCount(igFollowers),
      tiktok_followers: toCount(ttFollowers),
      youtube_subscribers: toCount(ytSubs),
      engagement_rate: toRate(engagement),
    });

    setSaving(false);
    if (ok) showToast(t('Profile saved'));
    else setSaveError(t('Couldn\'t save your profile. Check your connection and try again.'));
  }

  /**
   * Change the password, for real.
   *
   * This previously waited 600ms and said "Password updated" without calling
   * anything — so someone could believe they had rotated a password that had
   * not moved, which is worse than the feature being absent.
   *
   * The current password is verified by re-authenticating with it first.
   * Supabase's updateUser does NOT ask for the old password, so without this
   * step anyone who walked up to an unlocked laptop could set a new one.
   */
  async function handleSavePassword() {
    if (pwSaving) return;
    setPwError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError(t('Fill in all three fields.'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t('The new passwords do not match.'));
      return;
    }
    if (newPassword.length < 8) {
      setPwError(t('Use at least 8 characters.'));
      return;
    }
    if (newPassword === currentPassword) {
      setPwError(t('The new password is the same as the current one.'));
      return;
    }

    setPwSaving(true);
    try {
      const { error: reauth } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (reauth) {
        setPwError(t('That current password is not right.'));
        setPwSaving(false);
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPwError(error.message);
        setPwSaving(false);
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordPanelOpen(false);
      showToast(t('Password updated'));
    } catch {
      setPwError(t('Something went wrong. Try again.'));
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto pb-32" style={{ maxWidth: 1180 }}>
      <style>{`
        .settings-grid { display: grid; gap: 32px; grid-template-columns: minmax(0, 1fr); }
        .settings-nav { display: none; }
        @media (min-width: 900px) {
          .settings-grid { grid-template-columns: 208px minmax(0, 1fr); }
          .settings-nav { display: block; }
        }
      `}</style>

      {/* Page header */}
      <div className="mb-6 pt-2">
        <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
          {t('Settings')}
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
          {t('Manage your profile and preferences')}
        </p>
      </div>

      {/*
        Two columns on a wide screen, one on a phone.
        `minmax(0, 1fr)` rather than `1fr`: a grid track's default minimum is
        its content, so a long social URL in the right-hand column would push
        the whole grid wider than the page instead of wrapping.
      */}
      <div className="settings-grid">
        <div className="settings-nav"><SettingsNav /></div>
        <div style={{ minWidth: 0 }}>

      {/* ── PROFILE STRENGTH ─────────────────────────────────── */}
      <ProfileStrengthCard
        onGoTo={goToSection}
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
      <SectionHeader label={t('Profile')} id="profile" />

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
            ) : avatarUrl ? (
              // The picture itself. This showed a tick after uploading, so you
              // were told it worked but never saw what you had chosen.
              <img
                src={avatarUrl}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
              />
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
            {displayName || t('Your Name')}
          </div>
          <button
            onClick={handleAvatarClick}
            className="text-xs mt-0.5"
            style={{ color: 'var(--accent-text)', minHeight: 32 }}
          >
            {avatarLoading ? t('Uploading…') : t('Change photo')}
          </button>
        </div>
      </div>

      {/* ── Media kit banner ─────────────────────────────────────
          The media kit is the page a creator sends to a brand, and its header
          was a flat block of accent colour. A preview is shown at the real
          aspect ratio, because a banner that looks right in a square picker
          and wrong on the page is not much use. */}
      <div className="px-4 py-4" style={{ background: 'var(--bg-surface)' }}>
        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <div>
            <div className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t('Media kit banner')}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
              {t('The header on the page you send to brands. Wide images work best.')}
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => bannerRef.current?.click()}
              className="text-xs font-semibold px-3 rounded-lg"
              style={{
                minHeight: 32, background: 'var(--accent-dim)', color: 'var(--accent-text)',
                border: '1px solid var(--lt-accent-line, rgba(207,247,35,0.3))',
              }}
            >
              {bannerLoading ? t('Uploading…') : bannerUrl ? t('Replace') : t('Upload')}
            </button>
            {bannerUrl && !bannerLoading && (
              <button
                onClick={removeBanner}
                className="text-xs font-semibold px-3 rounded-lg"
                style={{
                  minHeight: 32, background: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)', border: '1px solid var(--border)',
                }}
              >
                {t('Remove')}
              </button>
            )}
          </div>
        </div>

        <input
          ref={bannerRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleBannerChange}
          className="hidden"
        />

        <div
          style={{
            width: '100%', aspectRatio: '3 / 1', borderRadius: 'var(--r-md)',
            overflow: 'hidden', border: '1px solid var(--border)',
            background: bannerUrl ? 'var(--bg-elevated)' : 'var(--accent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {bannerUrl
            ? <img src={bannerUrl} alt={t('Your media kit banner')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--on-accent)' }}>{t('No banner yet')}</span>}
        </div>
      </div>

      <RowInput
        label={t('Display Name')}
        value={displayName}
        onChange={setDisplayName}
        placeholder={t('Your full name')}
      />
      <MediaKitLinkRow current={username} onSaved={setUsername} />

      {/* Bio */}
      <div
        className="flex flex-col gap-1.5 py-3 px-4"
        style={{
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-surface)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>{t('Bio')}</span>
          <span className="text-[10px]" style={{ color: bio.length > 130 ? 'var(--warning)' : 'var(--text-faint)' }}>
            {bio.length}/150
          </span>
        </div>
        <textarea
          ref={bioRef}
          value={bio}
          onChange={e => { if (e.target.value.length <= 150) setBio(e.target.value); }}
          placeholder={t('Tell brands about yourself...')}
          rows={3}
          className="bg-transparent text-sm outline-none resize-none leading-relaxed"
          style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
        />
      </div>

      {/* Niches — the same fourteen offered at onboarding, so a profile
          cannot drift into a label the roster filters do not know. */}
      <div
        ref={nicheRef}
        className="flex flex-col gap-2 py-3 px-4"
        style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-surface)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>{t('Niches')}</span>
          <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
            {niches.length ? t('First shown to brands: {niche}', { niche: t(niches[0]) }) : t('Pick as many as fit')}
          </span>
        </div>
        <div role="group" aria-label={t('Your niches')} className="flex flex-wrap gap-2">
          {SETTINGS_NICHES.map(n => {
            const active = niches.includes(n);
            return (
              <button
                key={n}
                type="button"
                role="checkbox"
                aria-checked={active}
                onClick={() => setNiches(prev =>
                  prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n],
                )}
                style={{
                  minHeight: 36, padding: '0 12px',
                  borderRadius: 'var(--r-pill)',
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                  background: active ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                  transition: 'border-color 150ms, background-color 150ms, color 150ms',
                }}
              >
                {t(n)}
              </button>
            );
          })}
        </div>
      </div>

      <RowCountry label={t('Country')} value={location} onChange={setLocation} last />
      <div style={{ height: 1, background: 'transparent' }} className="rounded-b-xl overflow-hidden">
        {/* bottom rounding cap */}
      </div>

      {/* ── SOCIAL LINKS ─────────────────────────────────────── */}
      <SectionHeader label={t('Social Links')} id="social" />

      <div ref={socialRef} className="rounded-xl overflow-hidden">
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

      {/*
        ── AUDIENCE ─────────────────────────────────────────────
        These four numbers were collected once during onboarding and then had
        nowhere to be changed. Profile Strength asked for them, the media kit
        showed them to brands, and a creator whose following had grown had no
        way to say so. Editable here, at the same address the checklist points
        at.
      */}
      <SectionHeader label={t('Audience')} id="audience" />

      <div ref={audienceRef} className="rounded-xl overflow-hidden">
        <RowInput
          label={t('Instagram followers')}
          value={withCommas(igFollowers)}
          onChange={x => setIgFollowers(withCommas(x))}
          placeholder={t('e.g. 24,800')}
          inputMode="numeric"
        />
        <RowInput
          label={t('TikTok followers')}
          value={withCommas(ttFollowers)}
          onChange={x => setTtFollowers(withCommas(x))}
          placeholder={t('e.g. 51200')}
          inputMode="numeric"
        />
        <RowInput
          label={t('YouTube subscribers')}
          value={withCommas(ytSubs)}
          onChange={x => setYtSubs(withCommas(x))}
          placeholder={t('e.g. 8900')}
          inputMode="numeric"
        />
        <RowInput
          label={t('Engagement rate')}
          value={engagement}
          onChange={setEngagement}
          placeholder={t('e.g. 4.2 (%)')}
          inputMode="decimal"
          inputRef={engagementRef}
          last
        />
      </div>

      <p
        className="text-[11px] leading-relaxed px-4 pt-2"
        style={{ color: 'var(--text-faint)' }}
      >
        {t('Brands see these on your media kit. Keep them honest — Signal checks them against your accounts before putting you forward.')}
      </p>

      {/* ── SECURITY ─────────────────────────────────────────── */}
      <SectionHeader label={t('Security')} id="security" />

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
            {t('Change Password')}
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
                    placeholder={t('Current password')}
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
                    placeholder={t('New password')}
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
                    placeholder={t('Confirm new password')}
                    className="flex-1 bg-transparent text-sm outline-none"
                    style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
                  />
                  <button onClick={() => setShowConfirm(o => !o)} style={{ color: 'var(--text-faint)' }}>
                    {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {/* Why it failed, said where it happened rather than as a
                    toast that has already gone by the time you look up. */}
                {pwError && (
                  <p role="alert" className="text-xs" style={{ color: 'var(--danger)', lineHeight: 1.5 }}>
                    {pwError}
                  </p>
                )}
                {/* Save / cancel */}
                <div className="flex gap-2">
                  <button
                    onClick={handleSavePassword}
                    disabled={pwSaving}
                    className="flex-1 text-center text-sm font-semibold py-2.5 rounded-xl transition-opacity hover:opacity-80 disabled:opacity-60"
                    style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                  >
                    {pwSaving ? t('Updating…') : t('Save')}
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
                {t('Two-Factor Authentication')}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
                {t('Secure your account with TOTP')}
              </div>
              <div style={{ marginTop: 8 }}><TwoFactorExplainer /></div>
            </div>
            {mfaFactors.length > 0 && (
              <span
                className="flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full"
                style={{ background: 'rgba(62,207,142,0.12)', color: 'var(--success)', border: '1px solid rgba(62,207,142,0.25)' }}
              >
                <ShieldCheck size={11} strokeWidth={2.5} />
                {t('2FA Enabled')}
              </span>
            )}
          </div>

          {mfaError && !enrolling && (
            <p role="alert" className="text-xs mb-2" style={{ color: 'var(--danger)' }}>{mfaError}</p>
          )}

          {/* Already enrolled */}
          {mfaFactors.length > 0 && (
            <div className="flex flex-col gap-2">
              {mfaFactors.map(factor => (
                <div key={factor.id} className="flex items-center justify-between px-3 py-2 rounded-xl" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={14} style={{ color: 'var(--success)' }} />
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {t('Authenticator App')}
                    </span>
                  </div>
                  {confirmRemoveMfa === factor.id ? (
                    <span className="flex items-center gap-2 flex-wrap justify-end">
                      <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {t('Your password alone will open the account.')}
                      </span>
                      <button
                        onClick={() => unenroll(factor.id)}
                        className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg"
                        style={{ background: 'rgba(240,68,56,0.1)', color: 'var(--danger)', border: '1px solid rgba(240,68,56,0.25)', minHeight: 32 }}
                      >
                        {t('Turn off')}
                      </button>
                      <button
                        onClick={() => setConfirmRemoveMfa(null)}
                        className="text-xs font-semibold px-2.5 py-1.5 rounded-lg"
                        style={{ background: 'var(--bg-surface)', color: 'var(--text-secondary)', border: '1px solid var(--border)', minHeight: 32 }}
                      >
                        {t('Keep it')}
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => { setMfaError(''); setConfirmRemoveMfa(factor.id); }}
                      className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg transition-opacity hover:opacity-80"
                      style={{ background: 'rgba(240,68,56,0.1)', color: 'var(--danger)', border: '1px solid rgba(240,68,56,0.25)' }}
                    >
                      <ShieldOff size={11} strokeWidth={2.5} />
                      {t('Turn off')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Until the factors are known, offering "Enable 2FA" to someone who
              already has it on is a worse guess than saying nothing yet. */}
          {loadingMfa && (
            <div role="status" aria-live="polite">
              <span className="sr-only">{t('Checking two-factor status')}</span>
              <Skeleton h={40} />
            </div>
          )}

          {/* Enroll flow */}
          {!loadingMfa && mfaFactors.length === 0 && !enrolling && (
            <button
              onClick={startEnroll}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)', border: '1px solid var(--lt-accent-line, rgba(207,247,35,0.3))' }}
            >
              <ShieldCheck size={14} strokeWidth={2} />
              {t('Enable 2FA')}
            </button>
          )}

          {enrolling && (
            <div className="flex flex-col gap-3">
              {qrCode && (
                <>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {t('Scan this QR code with your authenticator app (e.g. Google Authenticator):')}
                  </div>
                  <div className="flex justify-center">
                    <img src={qrCode} alt={t('2FA QR Code')} className="rounded-xl" style={{ width: 160, height: 160, background: '#fff', padding: 8 }} />
                  </div>
                  {totpSecret && (
                    <div className="px-3 py-2 rounded-xl text-center" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                      <div className="text-[10px] font-black uppercase tracking-wide mb-1" style={{ color: 'var(--text-faint)' }}>{t('Manual entry key')}</div>
                      <code className="text-xs font-mono break-all" style={{ color: 'var(--text-secondary)' }}>{totpSecret}</code>
                    </div>
                  )}
                  <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                    <input
                      type="text"
                      value={verifyCode}
                      onChange={e => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder={t('Enter 6-digit code')}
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
                      {t('Verify & Activate')}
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
                  <span className="text-xs">{t('Setting up 2FA…')}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── YOUR LOOK ────────────────────────────────────────── */}
      <SectionHeader label={t('Language & display')} id="appearance" />
      <AppearancePicker user={user} />

      {/* ── NOTIFICATIONS ────────────────────────────────────── */}
      <SectionHeader label={t('Notifications')} id="notifications" />

      <div className="rounded-xl overflow-hidden">
        {([
          ['opportunities', t('New opportunities by email'), t('When Signal invites you to a campaign.')],
          ['campaigns', t('Campaign updates by email'), t('Confirmations, revision requests and approvals.')],
          ['analytics', t('Analytics verification by email'), t('When Signal verifies your figures or needs an update.')],
        ] as const).map(([key, label, hint], i) => (
          <Row key={key} last={i === 2}>
            <span>
              <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)', display: 'block' }}>{label}</span>
              <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{hint}{prefSaving === key ? ` · ${t('saving…')}` : ''}</span>
            </span>
            <Toggle on={emailPrefs[key] !== false} onChange={v => void setPref(key, v)} label={label} />
          </Row>
        ))}
      </div>
      <p className="text-xs" style={{ color: 'var(--text-faint)', margin: '8px 4px 0', lineHeight: 1.6 }}>
        {t('Everything still appears in your Signal notifications. Emails about your application, payments and your account always send.')}
      </p>

      {/* ── DANGER ZONE ──────────────────────────────────────── */}
      <SectionHeader label={t('Danger Zone')} id="danger" />

      <div className="rounded-xl overflow-hidden">
        <Row last>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>{t('Sign out of your account')}</span>
          <button
            onClick={onLogout}
            className="text-sm font-semibold px-4 py-2 rounded-xl transition-opacity hover:opacity-80"
            style={{
              background: 'rgba(240,68,56,0.12)',
              color: 'var(--danger)',
              border: '1px solid rgba(240,68,56,0.25)',
            }}
          >
            {t('Sign Out')}
          </button>
        </Row>
      </div>

      {/* ── Save Profile floating button ──────────────────── */}
      {saveError && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 text-sm"
          style={{
            background: 'rgba(250,114,104,0.10)', border: '1px solid rgba(250,114,104,0.3)',
            color: 'var(--danger)', marginTop: 16, lineHeight: 1.5,
          }}
        >
          {saveError}
        </div>
      )}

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
              <circle cx="12" cy="12" r="10" style={{ stroke: 'var(--lt-onaccent-wash, rgba(255,255,255,0.35))' }} strokeWidth="3" />
              <path d="M12 2a10 10 0 0 1 10 10" style={{ stroke: 'var(--lt-ink, #fff)' }} strokeWidth="3" strokeLinecap="round" />
            </svg>
          ) : (
            <Check size={14} strokeWidth={2.5} />
          )}
          {saving ? t('Saving…') : t('Save Profile')}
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
      </div>
    </div>
  );
}
