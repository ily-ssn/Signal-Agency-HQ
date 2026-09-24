/**
 * Signal — finish your account.
 *
 * The short form between signing in and applying. Three things, all of them
 * used: a name to call you, where you post, and your handle there.
 *
 * WHAT WAS WRONG WITH IT.
 *
 * 1. THE TOP WAS UNREACHABLE. The card was centred inside a `position: fixed`
 *    flex container with `align-items: center`. Centred flex content that is
 *    TALLER than its container overflows in BOTH directions, and the
 *    overflow above the start edge cannot be scrolled to — so on a short
 *    window the heading and the account chip were simply gone. It now starts
 *    at the top of a normal scrolling column with real padding, which cannot
 *    produce that state at any height.
 *
 * 2. EVERYTHING WAS THE SAME GREEN. Selected platform, selected niche and
 *    the submit button were one colour with one glow, so nothing on the page
 *    outranked anything else. Platforms now carry their own brands — which
 *    is also how you recognise them at a glance — and the accent is spent in
 *    one place: the button that finishes the form.
 *
 * 3. IT ASKED WHAT THEY MAKE, TWICE. Thirteen niche chips here, and the same
 *    question again on step two of the application — where there is room for
 *    a primary category and the rest, which is what matching actually reads.
 *    Asking before the account exists made this the longest screen in the
 *    flow and bought nothing. It is gone; the application asks.
 *
 * Craft notes: no decorative gradients (the Instagram mark is the single
 * deliberate exception — that gradient IS the brand), no glow used as
 * emphasis, named transitions only, spacing on an 8px scale, and a focus
 * ring on every control.
 */

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight, LogOut, User as UserIcon, Check } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { Profile } from '../types';
import { createPendingProfile, createPendingRegistration } from '../lib/db';

interface Props {
  authUser: User;
  onComplete: (profile: Profile) => void;
  onCancel: () => void;
}

// ── Tokens ────────────────────────────────────────────────────
// One neutral ramp, one spacing scale. Near-black rather than #000, so the
// card can sit above the page without either of them looking like a hole.
const C = {
  page:     '#0b0b0e',
  surface:  '#17171c',
  raised:   '#101014',
  line:     'rgba(255,255,255,0.08)',
  lineHi:   'rgba(255,255,255,0.16)',
  text:     '#f4f4f2',
  dim:      'rgba(244,244,242,0.62)',
  faint:    'rgba(244,244,242,0.38)',
  accent:   '#cff723',
  onAccent: '#14140a',
  danger:   '#f0685e',
  ok:       '#3ecf8e',
};

const S = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 40, 8: 48 } as const;

/**
 * Radii. Spacious and rounded is the brief, and rounding has to be a SYSTEM
 * or it reads as noise: the card is the most rounded thing, controls sit one
 * step inside it, and anything that is a tag is a full pill.
 */
const R = { card: 28, control: 16, panel: 20, pill: 999 } as const;

/**
 * The Signal mark, as shipped on the public site — not the word typed out in
 * a sans-serif and hoped for the best. Same asset, same proportions, so the
 * first screen inside the product agrees with the last screen outside it.
 */
function SignalWordmark({ size = 22 }: { size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.38 }}>
      <img
        src="/brand/generated/signal-mark.webp"
        alt=""
        aria-hidden
        width={512}
        height={217}
        style={{ width: size * 1.75, height: 'auto', display: 'block' }}
      />
      <span className="syne" style={{
        fontSize: size, fontWeight: 800, letterSpacing: '-0.035em', color: C.text,
      }}>
        Signal
      </span>
    </span>
  );
}

/**
 * The real marks, drawn inline.
 *
 * WHAT IT TAKES TO USE THE ACTUAL LOGOS: nothing installed and nothing
 * fetched. They are a few path commands each, so they live here as SVG —
 * which also means they inherit `currentColor`, scale without blurring, and
 * cost no network request. lucide's `Music2` was standing in for TikTok and
 * is simply a music note; it does not read as TikTok to anyone.
 *
 * These are trademarks. Using them to say "this is the Instagram field" is
 * ordinary identification, which is what they are for.
 */
function InstagramMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="12" cy="12" r="4.4" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="17.4" cy="6.6" r="1.25" fill="currentColor" />
    </svg>
  );
}

/**
 * TikTok's note, and its offset. The mark is defined by the cyan and magenta
 * copies sitting behind the white one, so a single-colour version is not the
 * logo — `duotone` draws all three, and the flat one is kept for the tiny
 * icon inside the handle field where the offset would just look like a smudge.
 */
function TikTokMark({ size = 18, duotone = false }: { size?: number; duotone?: boolean }) {
  const note = "M16.2 2.2h-3.05v12.3a2.5 2.5 0 1 1-2.5-2.5c.24 0 .47.03.69.1V9a5.6 5.6 0 1 0 4.87 5.55V8.42a6.9 6.9 0 0 0 4.03 1.29V6.66a3.86 3.86 0 0 1-2.8-1.2 3.9 3.9 0 0 1-1.24-3.26Z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      {duotone && <path d={note} fill="#25f4ee" transform="translate(-1.4,0.9)" />}
      {duotone && <path d={note} fill="#fe2c55" transform="translate(1.1,-0.5)" />}
      <path d={note} fill="currentColor" />
    </svg>
  );
}

function YouTubeMark({ size = 18, hole = '#17171c' }: { size?: number; hole?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <rect x="1.6" y="5" width="20.8" height="14" rx="4.6" fill="currentColor" />
      <path d="M10 8.9v6.2l5.4-3.1L10 8.9Z" fill={hole} />
    </svg>
  );
}

/**
 * The platforms, in their own colours.
 *
 * Each selected chip is that platform's OWN identity, so no one of them is
 * the showpiece and the other two an afterthought:
 *
 *   Instagram — its gradient, which is the brand and the only gradient here.
 *   TikTok    — cyan into magenta, the two colours its mark is built from.
 *   YouTube   — its red, flat, because flat red IS the brand.
 *
 * Unselected, the brand lives on the mark alone: enough to recognise, quiet
 * enough not to compete with the one green button.
 */
const PLATFORMS = [
  {
    key: 'Instagram' as const,
    Mark: InstagramMark,
    tint: '#e1306c',
    fill: 'linear-gradient(135deg, #f9ce34 0%, #ee2a7b 52%, #6228d7 100%)',
    on: '#ffffff',
  },
  {
    key: 'TikTok' as const,
    Mark: TikTokMark,
    tint: '#25f4ee',
    fill: 'linear-gradient(135deg, #25f4ee 0%, #000000 50%, #fe2c55 100%)',
    on: '#ffffff',
  },
  { key: 'YouTube' as const, Mark: YouTubeMark, tint: '#ff0000', fill: '#ff0000', on: '#ffffff' },
];

type PlatformKey = typeof PLATFORMS[number]['key'];

/**
 * The focus ring, in whatever colour the form is currently wearing.
 *
 * Two shadows: the first is a gap in the page colour so the ring never
 * touches the control it is around, the second is the ring. Both are solid —
 * a ring has to read as a ring, not as a glow (which is why this is a ring
 * and not a `filter: drop-shadow`).
 */
const ring = (colour: string) => `0 0 0 2px ${C.page}, 0 0 0 4px ${colour}`;

/** Signal's own accent, for anything that belongs to no platform. */
const focusRing = ring('rgba(207,247,35,0.85)');

// ── Pieces ────────────────────────────────────────────────────

function Field({
  label, hint, icon, accent = 'rgba(207,247,35,0.85)', ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string; hint?: string; icon: React.ReactNode; accent?: string;
}) {
  const id = React.useId();
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label htmlFor={id} style={{
        display: 'block', fontSize: 14, fontWeight: 600, color: C.text, marginBottom: S[1],
      }}>
        {label}
      </label>
      {hint && (
        <p style={{ fontSize: 12.5, color: C.faint, margin: `0 0 ${S[2]}px`, lineHeight: 1.5 }}>
          {hint}
        </p>
      )}
      <div style={{ position: 'relative', isolation: 'isolate' }}>
        <span aria-hidden style={{
          position: 'absolute', left: S[4], top: '50%', transform: 'translateY(-50%)',
          display: 'flex', color: focused ? C.text : C.faint,
          transition: 'color 150ms ease', pointerEvents: 'none', zIndex: 1,
        }}>
          {icon}
        </span>
        <input
          {...props}
          id={id}
          onFocus={e => { setFocused(true); props.onFocus?.(e); }}
          onBlur={e => { setFocused(false); props.onBlur?.(e); }}
          style={{
            width: '100%', height: 54, boxSizing: 'border-box',
            background: C.raised,
            border: `1px solid ${focused ? C.lineHi : C.line}`,
            borderRadius: R.control,
            paddingLeft: 46, paddingRight: S[4],
            fontSize: 15, color: C.text, fontFamily: 'inherit',
            outline: 'none',
            transition: 'border-color 150ms ease, box-shadow 150ms ease',
            boxShadow: focused ? ring(accent) : 'none',
            ...props.style,
          }}
        />
      </div>
    </div>
  );
}

/** True when the viewport is wide enough for the two-column arrangement. */
function useWide(): boolean {
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches,
  );
  React.useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

// ── Form ──────────────────────────────────────────────────────

export default function RegistrationForm({ authUser, onComplete, onCancel }: Props) {
  const reduce = useReducedMotion();
  const wide = useWide();
  const googleName = authUser.user_metadata?.full_name ?? authUser.user_metadata?.name ?? '';
  const googleAvatar = authUser.user_metadata?.avatar_url ?? '';

  const [fullName, setFullName] = useState(googleName);
  const [primaryPlatform, setPrimaryPlatform] = useState<PlatformKey>('Instagram');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const active = useMemo(
    () => PLATFORMS.find(p => p.key === primaryPlatform)!,
    [primaryPlatform],
  );

  const canSubmit = fullName.trim().length > 1 && handle.trim().replace(/^@/, '').length > 1;

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError('');

    // No invite code. Registration is gated by approve/reject instead — see
    // migration 012. The code was a second gate in front of the first.
    const cleanHandle = handle.trim().replace(/^@/, '');
    const handles = {
      instagram_handle: primaryPlatform === 'Instagram' ? cleanHandle : undefined,
      tiktok_handle:    primaryPlatform === 'TikTok'    ? cleanHandle : undefined,
      youtube_handle:   primaryPlatform === 'YouTube'   ? cleanHandle : undefined,
    };

    const ok = await createPendingProfile(authUser.id, {
      full_name: fullName.trim(),
      email: authUser.email ?? '',
      ...handles,
    });

    if (!ok.ok) {
      setError(ok.reason ?? 'We could not save your registration. Please try again.');
      setBusy(false);
      return;
    }

    // The application record for the review queue. Non-blocking — a creator
    // who has an account must not be turned away because a second row failed
    // — but logged, because a silent failure here is how creators ended up in
    // the queue with no application to decide on.
    await createPendingRegistration({
      user_id: authUser.id,
      email: authUser.email ?? '',
      full_name: fullName.trim(),
      ...handles,
      primary_platform: primaryPlatform,
      oauth_provider: (authUser.app_metadata?.provider as string) === 'google' ? 'google' : 'email',
    }).catch(err => { console.error('[registration] application row not saved:', err); return null; });

    localStorage.removeItem('signal_invite_code');
    localStorage.removeItem('signal_new_creator');

    onComplete({
      id: authUser.id,
      full_name: fullName.trim(),
      email: authUser.email ?? '',
      username: (authUser.email ?? '').split('@')[0],
      role: 'creator',
      approval_status: 'pending',
    });
  }

  return (
    // A NORMAL SCROLLING COLUMN, starting at the top.
    //
    // Not `position: fixed` + `align-items: center`: centred flex content
    // taller than its container overflows above the start edge as well as
    // below it, and that half cannot be scrolled to. That is why the heading
    // was cut off — at every window height where the form did not fit.
    <div style={{
      height: '100svh', maxHeight: '100svh', width: '100%',
      background: C.page, color: C.text,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      padding: `${S[7]}px ${S[4]}px`, boxSizing: 'border-box',
      // This surface scrolls ITSELF, because `body, #root { height: 100% }`
      // in index.css pins the document to the viewport — so a tall page
      // cannot scroll the window at all. Changing that globally would move
      // the ground under every other screen; this is the same arrangement
      // the rest of the full-screen surfaces already use.
      //
      // What matters is that it scrolls from the TOP. The old version
      // centred with `align-items: center`, and centred content taller than
      // its container overflows above the start edge as well as below —
      // that half cannot be scrolled to, at any height, which is why the
      // heading was cut off. `margin: auto 0` on the card centres it only
      // when there is room to spare and resolves to zero when there is not.
      overflowY: 'auto',
    }}>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        style={{
          width: '100%', maxWidth: wide ? 980 : 440, margin: 'auto 0',
          display: 'grid', alignItems: 'center',
          gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 460px)' : 'minmax(0, 1fr)',
          gap: wide ? S[8] : S[5],
        }}
      >
        {/* The say-what-this-is column. On a phone it sits above the card;
            on a wide screen it sits beside it, which is also what stops the
            form running past the bottom of the window. */}
        {wide && (
          <div style={{ minWidth: 0 }}>
            <SignalWordmark size={24} />
            <h1 style={{
              fontSize: 'clamp(34px, 4vw, 46px)', fontWeight: 800, letterSpacing: '-0.03em',
              lineHeight: 1.05, margin: `${S[4]}px 0 ${S[4]}px`, maxWidth: '14ch',
            }}>
              Finish your account
            </h1>
            <p style={{ fontSize: 16, color: C.dim, lineHeight: 1.65, margin: 0, maxWidth: '38ch' }}>
              Three quick things, then the full application — which saves as you
              go, so you can stop and come back to it.
            </p>
            <p style={{ fontSize: 14, color: C.faint, lineHeight: 1.6, margin: `${S[5]}px 0 0`, maxWidth: '38ch' }}>
              Signal reads every application itself. No automated screening, and no
              commitment either way until we have both said yes.
            </p>
          </div>
        )}
        <div style={{ minWidth: 0 }}>
        <form
          onSubmit={handleSubmit}
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderRadius: R.card,
            // Room to breathe, and more of it on a wide screen than a phone.
            padding: 'clamp(24px, 5.5vw, 36px)',
          }}
        >
          {/* Header. One big thing per view — this is it. */}
          {!wide && <header style={{ marginBottom: S[6] }}>
            <SignalWordmark size={20} />
            <h1 style={{
              fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em',
              lineHeight: 1.12, margin: `${S[3]}px 0 ${S[2]}px`,
            }}>
              Finish your account
            </h1>
            <p style={{ fontSize: 14.5, color: C.dim, lineHeight: 1.6, margin: 0 }}>
              Three quick things. The full application comes next, and it saves as
              you go.
            </p>
          </header>}

          {googleAvatar && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: S[3],
              padding: S[4], borderRadius: R.panel,
              background: C.raised, border: `1px solid ${C.line}`,
              marginBottom: S[6],
            }}>
              <img src={googleAvatar} alt="" referrerPolicy="no-referrer"
                style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div className="truncate" style={{ fontSize: 14, fontWeight: 600 }}>
                  {googleName || authUser.email}
                </div>
                <div style={{ fontSize: 12, color: C.faint }}>Signed in with Google</div>
              </div>
              <span style={{
                marginLeft: 'auto', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4,
                fontSize: 11, fontWeight: 700, color: C.ok,
              }}>
                <Check size={13} strokeWidth={2.6} aria-hidden /> Verified
              </span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: S[6] }}>
            <Field
              accent={active.tint}
              label="What should we call you?"
              icon={<UserIcon size={16} strokeWidth={1.8} aria-hidden />}
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              placeholder="John Doe"
              autoComplete="name"
            />

            {/* Where you post. Brand colour does the recognising. */}
            <div>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 600, marginBottom: S[2] }}>
                Where do you post most?
              </span>
              <div role="radiogroup" aria-label="Where do you post most"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: S[2] }}>
                {PLATFORMS.map(({ key, Mark, tint, fill, on }) => {
                  const selected = key === primaryPlatform;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPrimaryPlatform(key)}
                      onFocus={e => (e.currentTarget.style.boxShadow = ring(tint))}
                      onBlur={e => (e.currentTarget.style.boxShadow = 'none')}
                      style={{
                        height: 54, borderRadius: R.control, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        // "Instagram" is the long one, and three across a
                        // 390px phone leaves it about 100px. The label
                        // shrinks rather than touching the chip's edge.
                        minWidth: 0, padding: `0 ${S[2]}px`,
                        background: selected ? fill : C.raised,
                        border: `1px solid ${selected ? 'transparent' : C.line}`,
                        color: selected ? on : C.dim,
                        fontSize: 'clamp(11.5px, 3.1vw, 13px)', fontWeight: 600, fontFamily: 'inherit',
                        whiteSpace: 'nowrap',
                        transition: 'background-color 150ms ease, border-color 150ms ease, color 150ms ease',
                      }}
                    >
                      <span style={{ display: 'flex', color: selected ? on : tint, flexShrink: 0 }}>
                        <Mark
                          size={17}
                          {...(key === 'TikTok' && !selected ? { duotone: true } : {})}
                          {...(key === 'YouTube' && selected ? { hole: '#ff0000' } : {})}
                        />
                      </span>
                      {key}
                    </button>
                  );
                })}
              </div>
            </div>

            <Field
              accent={active.tint}
              label="Your main creator handle"
              hint={`The one people find you by on ${primaryPlatform}.`}
              icon={<span style={{ display: 'flex', color: active.key === 'TikTok' ? C.text : active.tint }}>
                <active.Mark size={17} />
              </span>}
              value={handle}
              onChange={e => setHandle(e.target.value.replace(/^@/, ''))}
              placeholder="johndoe"
              autoComplete="off"
              spellCheck={false}
            />

            <AnimatePresence>
              {error && (
                <motion.p
                  role="alert"
                  initial={reduce ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  style={{
                    margin: 0, padding: S[4], borderRadius: R.panel,
                    background: 'rgba(240,104,94,0.10)',
                    border: '1px solid rgba(240,104,94,0.28)',
                    color: C.danger, fontSize: 13.5, lineHeight: 1.55,
                  }}
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {/* The accent is spent here and nowhere else. */}
          <button
            type="submit"
            disabled={!canSubmit || busy}
            onFocus={e => (e.currentTarget.style.boxShadow = ring(active.tint))}
            onBlur={e => (e.currentTarget.style.boxShadow = 'none')}
            style={{
              width: '100%', height: 56, marginTop: S[6], borderRadius: R.pill,
              // The same brand the chosen platform chip is wearing. One
              // colour decision travels through the form instead of a green
              // button arguing with a pink field.
              background: canSubmit ? active.fill : C.raised,
              color: canSubmit ? active.on : C.faint,
              border: `1px solid ${canSubmit ? 'transparent' : C.line}`,
              fontSize: 15, fontWeight: 700, fontFamily: 'inherit',
              cursor: canSubmit && !busy ? 'pointer' : 'not-allowed',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: S[2],
              transition: 'background-color 150ms ease, color 150ms ease, border-color 150ms ease',
            }}
          >
            {busy ? 'Sending…' : <>Submit registration <ArrowRight size={16} strokeWidth={2.2} aria-hidden /></>}
          </button>

          {!canSubmit && (
            <p style={{ fontSize: 12.5, color: C.faint, margin: `${S[2]}px 0 0`, textAlign: 'center' }}>
              Your name and a handle, and you are done.
            </p>
          )}

          {/* Not a consent checkbox: submitting IS the processing, so a tick
              box here would be theatre. It states the purpose and links the
              policy, which is the part that is actually useful. */}
          <p style={{
            fontSize: 12, lineHeight: 1.6, textAlign: 'center',
            color: C.faint, margin: `${S[4]}px 0 0`,
          }}>
            By submitting you agree we may process your information as set out in
            our{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer"
              style={{ color: C.dim, textDecoration: 'underline', textUnderlineOffset: 2 }}>
              Privacy Policy
            </a>.
          </p>
        </form>

        <div style={{ textAlign: 'center', marginTop: S[4] }}>
          <button
            onClick={onCancel}
            type="button"
            style={{
              background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
              color: C.faint, fontSize: 13, padding: S[2],
              display: 'inline-flex', alignItems: 'center', gap: 6,
              transition: 'color 150ms ease',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = C.text)}
            onMouseLeave={e => (e.currentTarget.style.color = C.faint)}
            onFocus={e => { e.currentTarget.style.color = C.text; e.currentTarget.style.boxShadow = focusRing; }}
            onBlur={e => { e.currentTarget.style.color = C.faint; e.currentTarget.style.boxShadow = 'none'; }}
          >
            <LogOut size={13} aria-hidden /> Sign out
          </button>
        </div>
        </div>
      </motion.div>
    </div>
  );
}
