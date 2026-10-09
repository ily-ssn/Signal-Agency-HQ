/**
 * Signal — product UI primitives.
 *
 * The small set of pieces every screen is built from. They exist because the
 * same things were being rebuilt per page and drifting: seven different page
 * widths (1180, 1152, 1024, 860, 672, 1400 and none), so every page started
 * at a different left edge; three separate copies of a Skeleton; and empty
 * states that ranged from a full card with a call to action down to one line
 * of grey text.
 *
 * Motion here is state, not decoration: things that enter ease out, things
 * that leave ease in, and everything respects prefers-reduced-motion by
 * rendering the final state immediately rather than a broken half-animation.
 */

import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import AliveIcon from './AliveIcon';
import { t } from '../../lib/i18n';
import { haptic } from '../../lib/haptics';

// Matches --ease-out in index.css. Duplicated as an array because motion
// takes cubic-bezier control points, not a CSS custom property.
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// One motion voice. SPRING for anything that physically moves into place
// (sheets, drawers, modals, menus, tab indicators, toasts); SPRING_SOFT for
// larger surfaces that should settle rather than snap; PRESS for the tap
// feedback every pressable shares. Reduced motion swaps in INSTANT.
export const SPRING = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 } as const;
export const SPRING_SOFT = { type: 'spring', stiffness: 260, damping: 32, mass: 1 } as const;
export const INSTANT = { duration: 0 } as const;
export const PRESS = { scale: 0.97 } as const;
/** Icon buttons: a touch more travel than a full-width pressable. */
export const PRESS_ICON = { scale: 0.92 } as const;
/** Hover is shown by colour (see .icon-btn), not by things growing. */
export const HOVER = {} as const;
/** The three durations, in seconds: a colour change, a small move, a panel. */
export const DUR = { fast: 0.12, base: 0.2, slow: 0.32 } as const;

/** True below the tablet breakpoint (768px) — where detail views become sheets. */
export function useIsPhone(): boolean {
  const q = '(max-width: 767px)';
  const [phone, setPhone] = React.useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  React.useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setPhone(m.matches);
    on();
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return phone;
}

// ── Page shell ────────────────────────────────────────────────

/**
 * One measure for the whole product.
 *
 * `wide` is for a split workspace (an editor beside a live preview) that
 * genuinely needs the room. Nothing else should opt out — a page that sets
 * its own width is how the left edge starts moving between screens.
 */
const WIDTHS = { default: 1180, wide: 1400 } as const;

export function Page({
  children,
  width = 'default',
  className = '',
}: {
  children: ReactNode;
  width?: keyof typeof WIDTHS;
  className?: string;
}) {
  return (
    <div
      className={`page-pad mobile-nav-pad ${className}`}
      style={{ maxWidth: WIDTHS[width], marginInline: 'auto' }}
    >
      {children}
    </div>
  );
}

/**
 * The title block.
 *
 * `title` must match the navigation label. They had drifted — the sidebar
 * said Campaigns while the page said "My Deals", and Applications opened
 * something headed "Registrations" — which makes a person wonder whether
 * they clicked the wrong thing.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
  spaced = true,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** A small label above the title (e.g. the section it belongs to). */
  eyebrow?: string;
  /** Adds the bottom margin; off when the page lays out with a grid gap. */
  spaced?: boolean;
}) {
  // The ONE page title for both sides of the product (PageHead in dashKit
  // renders through this). Still — the title is simply there.
  return (
    <header
      style={{
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
        gap: 'var(--s-4)', flexWrap: 'wrap', marginBottom: spaced ? 'var(--s-6)' : 0,
      }}
    >
      <div style={{ minWidth: 0 }}>
        {eyebrow && (
          <p style={{
            fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
            color: 'var(--accent-text)', margin: '0 0 6px',
          }}>
            {eyebrow}
          </p>
        )}
        <h1
          className="syne"
          style={{
            fontSize: 'clamp(24px, 2.6vw, 30px)', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1,
            color: 'var(--text-primary)', margin: 0,
          }}
        >
          {title}
        </h1>
        {subtitle && (
          <p style={{
            fontSize: 14, color: 'var(--text-secondary)',
            margin: '8px 0 0', maxWidth: '60ch', lineHeight: 1.6,
          }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>{actions}</div>}
    </header>
  );
}

// ── Surfaces ──────────────────────────────────────────────────

export const cardSurface: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--card-edge)',
  borderRadius: 'var(--r-card)',
};

export function Card({
  children, style, className = '',
}: { children: ReactNode; style?: React.CSSProperties; className?: string; key?: React.Key }) {
  return (
    <div className={className} style={{ ...cardSurface, ...style }}>
      {children}
    </div>
  );
}

// ── Loading ───────────────────────────────────────────────────

/**
 * A shimmer block shaped like the thing it stands in for.
 *
 * Shaped, not a spinner: a skeleton that matches the real layout means
 * nothing jumps when the data lands. Three near-identical copies of this
 * existed in separate files.
 */
export function Skeleton({
  h, w = '100%', r = 'var(--r-md)', style,
}: {
  // This tsconfig has no `strict`, so React's implicit `key` is not folded
  // into props types and tsc reports it as an unknown prop.
  key?: React.Key;
  h: number; w?: number | string; r?: number | string; style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden
      className="skeleton"
      style={{ height: h, width: w, borderRadius: r, ...style }}
    />
  );
}

/**
 * The page-level loading state.
 *
 * Announced to assistive tech, because a screen reader gets nothing at all
 * from a shimmer.
 */
export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{t('Loading')}</span>
      <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
        {Array.from({ length: rows }, (_, i) => (
          <Card key={i} style={{ padding: 'var(--s-4)' }}>
            <Skeleton h={12} w={110} />
            <div style={{ height: 14 }} />
            <Skeleton h={22} w="58%" />
          </Card>
        ))}
      </div>
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────

/**
 * What a screen says when there is nothing in it yet.
 *
 * This is the first thing a new creator sees on most screens, so it is
 * treated as a real state rather than an apology: it says what will appear
 * here, and offers the one action that makes it appear.
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon?: React.ElementType;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_OUT }}
      style={{
        ...cardSurface,
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        textAlign: 'center', padding: 'var(--s-12) var(--s-6)',
      }}
    >
      {Icon && (
        <span
          aria-hidden
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 46, height: 46, borderRadius: 'var(--r-md)',
            background: 'var(--bg-elevated)', border: '1px solid var(--border)',
            color: 'var(--text-faint)', marginBottom: 'var(--s-4)',
          }}
        >
          <AliveIcon icon={Icon} size={20} strokeWidth={1.6} />
        </span>
      )}
      <p style={{
        fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0,
      }}>
        {title}
      </p>
      {body && (
        <p style={{
          fontSize: 13, color: 'var(--text-faint)', lineHeight: 1.6,
          margin: '8px 0 0', maxWidth: '44ch',
        }}>
          {body}
        </p>
      )}
      {action && <div style={{ marginTop: 'var(--s-5)' }}>{action}</div>}
    </motion.div>
  );
}

// ── Buttons ───────────────────────────────────────────────────

type ButtonTone = 'primary' | 'secondary' | 'ghost';

const TONES: Record<ButtonTone, React.CSSProperties> = {
  // Acid with ink on it. Direction matters: light text on acid is 1.24:1.
  primary:   { background: 'var(--primary)', color: 'var(--on-primary)', border: '1px solid transparent' },
  secondary: { background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border)' },
  ghost:     { background: 'transparent', color: 'var(--text-secondary)', border: '1px solid transparent' },
};

type Phase = 'idle' | 'busy' | 'done' | 'failed';
const BTN_SPRING = { type: 'spring', stiffness: 600, damping: 32, mass: 0.6 } as const;

/**
 * The button. One component behind ~100 actions, so its quality is the
 * product's quality.
 *
 * MATERIAL — `.sig-btn` gives every tone a physical edge: a soft highlight
 * along the top, a hairline shade along the bottom, and (primary) a layered
 * shadow that grows when it lifts. Restrained on purpose: it should read as
 * an object, not as chrome for its own sake.
 *
 * MOTION — springs, not durations: it rises a pixel under the pointer,
 * compresses under the finger and settles back; a trailing icon nudges
 * forward. Transform only, so it never triggers layout.
 *
 * STATES — opt in with `feedback` when onClick returns a promise: the label
 * holds its width while a pulse runs, a check draws itself when it
 * resolves, and a short shake says it failed. Opt-in because some actions
 * open a confirm dialog first, and a spinner under a question is wrong.
 */
export function Button({
  children, tone = 'primary', onClick, type = 'button', disabled, style, title, 'aria-label': ariaLabel, feedback,
}: {
  children: ReactNode;
  tone?: ButtonTone;
  onClick?: () => void | Promise<unknown>;
  type?: 'button' | 'submit';
  disabled?: boolean;
  style?: React.CSSProperties;
  title?: string;
  'aria-label'?: string;
  /** Show loading / done / failed for an async onClick. */
  feedback?: boolean;
  /**
   * Declared because this project's tsconfig has no `strict`, so React's
   * implicit `key` is not in the inferred props type and `<Button key=…/>`
   * inside a .map() fails to compile. Never read here — React strips it.
   */
  key?: React.Key;
}) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = React.useState<Phase>('idle');
  const busy = phase === 'busy';
  const run = async () => {
    if (!onClick || busy) return;
    if (tone === 'primary') haptic('light');
    const out = onClick();
    if (!feedback || !out || typeof (out as Promise<unknown>).then !== 'function') return;
    setPhase('busy');
    try {
      const r = await out;
      // Many actions report failure as { ok: false } rather than throwing.
      setPhase(r && typeof r === 'object' && 'ok' in (r as object) && (r as { ok: unknown }).ok === false ? 'failed' : 'done');
    } catch { setPhase('failed'); }
    setTimeout(() => setPhase('idle'), 1400);
  };
  const still = reduce || disabled || busy;
  return (
    <motion.button
      type={type}
      className={`sig-btn sig-btn--${tone}`}
      data-phase={phase}
      onClick={onClick ? () => { void run(); } : undefined}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      title={title}
      aria-label={ariaLabel}
      whileHover={still ? undefined : { y: -1 }}
      whileTap={still ? undefined : { scale: 0.965, y: 0 }}
      animate={phase === 'failed' && !reduce ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }}
      transition={phase === 'failed' ? { duration: 0.36 } : BTN_SPRING}
      style={{
        position: 'relative',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        // 44, not 40. This is the shared button behind nearly every action in
        // the app, so it set the floor for all of them — and 40 is under the
        // 44px touch target the rest of the codebase is held to. Padding is
        // unchanged, so only the hit area grows.
        minHeight: 44, padding: '0 16px', borderRadius: 'var(--r-md)',
        fontSize: 13.5, fontWeight: 700, fontFamily: 'inherit',
        cursor: disabled ? 'not-allowed' : busy ? 'progress' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        ...TONES[tone],
        ...style,
      }}
    >
      {/* The label keeps the button's width while a state shows over it. */}
      <span className="sig-btn__label" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, opacity: phase === 'idle' || phase === 'failed' ? 1 : 0, transition: 'opacity 140ms ease' }}>
        {children}
      </span>
      {busy && (
        <span aria-hidden className="sig-btn__state">
          {[0, 1, 2].map(i => <span key={i} className="sig-btn__dot" style={{ animationDelay: `${i * 0.12}s` }} />)}
        </span>
      )}
      {phase === 'done' && (
        <span aria-hidden className="sig-btn__state">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <motion.path d="M4 9.5l3.2 3.2L14 5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
              initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.32, ease: EASE_OUT }} />
          </svg>
        </span>
      )}
      <span className="sr-only" aria-live="polite">{phase === 'done' ? t('Done') : phase === 'failed' ? t('That did not work') : ''}</span>
    </motion.button>
  );
}

// ── Stats ─────────────────────────────────────────────────────

export interface Stat {
  label: string;
  /** A number, formatted text, or an animated <CountUp>. */
  value: React.ReactNode;
  /**
   * What the figure means. Shown as a small dot beside the label — the
   * number itself stays neutral, so a row of figures doesn't turn into a
   * row of colours. Only danger also colours the number: it needs acting on.
   */
  tone?: 'default' | 'warning' | 'danger' | 'success';
  /** Not final yet (owed, expected, forecast): a striped swatch, as in charts. */
  pending?: boolean;
}

const TONE_DOT = {
  default: null,
  warning: 'var(--warning)',
  danger:  'var(--danger)',
  success: 'var(--success)',
} as const;

function FigureLabel({ s }: { s: Stat }) {
  const dot = TONE_DOT[s.tone ?? 'default'];
  return (
    <p style={{
      display: 'flex', alignItems: 'center', gap: 7,
      fontSize: 12.5, fontWeight: 600, color: 'var(--text-faint)', margin: '0 0 8px', lineHeight: 1.3,
    }}>
      {s.pending
        ? <span aria-hidden className="hatch-swatch" style={{ color: dot ?? 'var(--text-secondary)' }} />
        : dot && <span aria-hidden style={{ width: 7, height: 7, borderRadius: 99, background: dot, flexShrink: 0 }} />}
      {s.label}
    </p>
  );
}

/**
 * A summary row with a point of view.
 *
 * Replaces the row of equally-weighted boxes that every list page opened
 * with. Four identical cards reading 0, 0, 0, 0 is the generated look: it
 * gives a quarter of the screen to four numbers while saying nothing about
 * which one you are supposed to act on, and it does it before you have seen
 * a single row of actual content.
 *
 * One number leads. The rest sit beside it as supporting figures, separated
 * by hairlines rather than boxed individually — which also returns roughly
 * 90px of vertical space to the content underneath.
 */
export function StatStrip({
  primary, stats = [], loading = false,
}: { primary: Stat; stats?: Stat[]; loading?: boolean }) {
  const show = (v: Stat['value']) => (loading ? '—' : v);
  return (
    <Card
      style={{
        display: 'flex', alignItems: 'stretch', flexWrap: 'wrap',
        padding: 0, overflow: 'hidden', marginBottom: 'var(--s-5)',
      }}
    >
      <div style={{ padding: 'var(--s-4) var(--s-5)', minWidth: 190 }}>
        <FigureLabel s={primary} />
        <p className="figure" style={{
          fontSize: 'clamp(30px, 3vw, 38px)',
          color: primary.tone === 'danger' ? 'var(--danger)' : 'var(--text-primary)',
        }}>
          {show(primary.value)}
        </p>
      </div>

      {stats.map((s) => (
        <div
          key={s.label}
          style={{
            padding: 'var(--s-4) var(--s-5)',
            borderLeft: '1px solid var(--border)',
            display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
            minWidth: 130,
          }}
        >
          <FigureLabel s={s} />
          <p className="figure" style={{
            fontSize: 22,
            color: s.tone === 'danger' ? 'var(--danger)' : 'var(--text-primary)',
          }}>
            {show(s.value)}
          </p>
        </div>
      ))}
    </Card>
  );
}

/**
 * Centres a single state in the space the page actually has.
 *
 * An empty state pinned to the top of a 950px viewport leaves most of the
 * screen black, which reads as a page that failed to load rather than one
 * with nothing in it yet.
 */
export function CenteredState({ children }: { children: ReactNode }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: 'min(56dvh, 460px)',
    }}>
      <div style={{ width: '100%', maxWidth: 560 }}>{children}</div>
    </div>
  );
}

/**
 * The back arrow in a thin-outlined circle, placed before a back link's
 * label ("← All campaigns"). Same circle as the header's icon buttons.
 */
export function BackCircle() {
  return (
    <span aria-hidden className="icon-btn icon-btn--sm" style={{ marginInlineEnd: 4, pointerEvents: 'none' }}>
      <ArrowLeft size={15} strokeWidth={2} className="flip-rtl" />
    </span>
  );
}

/**
 * The small ↗ in a card's corner: one consistent "open this" signal on
 * campaigns, opportunities, creators and headlines. Decorative — the card
 * itself is the button — so it is hidden from screen readers.
 */
export function OpenArrow({ size = 34 }: { size?: number }) {
  return (
    <span aria-hidden className="icon-btn open-arrow" style={{ width: size, height: size, pointerEvents: 'none' }}>
      <ArrowUpRight size={Math.round(size * 0.45)} strokeWidth={2} className="flip-rtl" />
    </span>
  );
}

/**
 * Overlapping faces with a round "+n" for the rest (Intelly-style). Used for
 * the creators on a campaign and who's looking at a record.
 */
export function FaceStack({ people, max = 4, size = 28, label }: {
  people: { id: string; name: string; avatar?: string | null }[]; max?: number; size?: number; label?: string;
}) {
  if (!people.length) return null;
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  const ring = '2px solid var(--bg-base)';
  const initials = (n: string) => n.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase() || '?';
  return (
    <span role="img" aria-label={label ?? people.map(p => p.name).join(', ')} title={label ?? people.map(p => p.name).join(', ')}
      style={{ display: 'inline-flex', alignItems: 'center' }}>
      {shown.map((p, i) => (
        <span key={p.id} style={{
          width: size, height: size, borderRadius: 'var(--r-pill)', border: ring, marginInlineStart: i ? -Math.round(size / 3) : 0,
          overflow: 'hidden', display: 'grid', placeItems: 'center', background: 'var(--accent-dim)', color: 'var(--accent-text)',
          fontSize: Math.round(size * 0.36), fontWeight: 800, flexShrink: 0, position: 'relative', zIndex: max - i,
        }}>
          {p.avatar ? <img src={p.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials(p.name)}
        </span>
      ))}
      {rest > 0 && (
        <span style={{
          width: size, height: size, borderRadius: 'var(--r-pill)', border: ring, marginInlineStart: -Math.round(size / 3),
          display: 'grid', placeItems: 'center', background: 'var(--bg-elevated)', color: 'var(--text-primary)',
          fontSize: Math.round(size * 0.34), fontWeight: 800, flexShrink: 0,
        }}>+{rest}</span>
      )}
    </span>
  );
}

/** A row of five dots, filled for how far something has got (HelixCRM-style). */
export function Dots({ value, of = 5, tone = 'accent', label }: { value: number; of?: number; tone?: 'accent' | 'warn' | 'bad'; label: string }) {
  const filled = Math.max(0, Math.min(of, Math.round(value)));
  const colour = tone === 'warn' ? 'var(--warning)' : tone === 'bad' ? 'var(--danger)' : 'var(--lt-accent-mark, var(--accent))';
  return (
    <span role="img" aria-label={label} title={label} style={{ display: 'inline-flex', gap: 3, alignItems: 'center' }}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} style={{ width: 7, height: 7, borderRadius: 'var(--r-pill)', background: i < filled ? colour : 'var(--border)' }} />
      ))}
    </span>
  );
}
