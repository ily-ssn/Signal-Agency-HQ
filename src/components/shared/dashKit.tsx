/**
 * Signal — the dashboard system.
 *
 * WHAT THE REFERENCES GET RIGHT, and what is taken from them:
 *
 *   · Air. The best of those layouts are two-thirds empty. Density reads as
 *     busy, not capable.
 *   · One number per card, and it is enormous. A 32px numeral over an 11px
 *     label is legible at a glance from across a desk; two 16px numbers
 *     fighting are not.
 *   · Exactly one saturated surface per screen. Every card the same weight
 *     is the generated look; one card carrying colour tells you where to
 *     start.
 *   · Hatched bars for the days nothing happened. It is the cleverest idea
 *     in the set: the shape of the week survives, without pretending a zero
 *     is a value.
 *
 * WHAT IS DELIBERATELY NOT TAKEN: the white canvas. Those are five light SaaS
 * dashboards, and a sixth would be a good imitation of a crowded genre.
 * Signal is ink and lime — it is what the forms a creator just filled in look
 * like, and dark done with this much restraint is rarer than another white
 * dashboard. The craft is the point, not the background colour.
 *
 * CHART COLOUR IS COMPUTED, NOT CHOSEN. One series wears Signal's lime.
 * Anything categorical uses SERIES below, which is the palette that passed
 * the validator on this surface — lightness band, chroma floor, colour-vision
 * separation, contrast — rather than four hexes that looked nice together.
 *
 * MOTION IS PHYSICS. 120–250ms, ease-out for arrivals, transform and opacity
 * only, and a real reduced-motion path rather than a broken one.
 */

import React, { useEffect, useRef, useState } from 'react';
import { COUNT_UP_MS, countUpFrame } from '../../lib/countUp';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { F, S, R } from './formKit';
import AliveIcon from './AliveIcon';
import { t } from '../../lib/i18n';

export { F, S, R };

// ── Surfaces ──────────────────────────────────────────────────

export const D = {
  /** The page behind everything. */
  canvas: F.page,
  /** A card. */
  card: F.surface,
  /** Something inside a card. */
  inset: F.raised,
  line: F.line,
  lineHi: F.lineHi,
  text: F.text,
  dim: F.dim,
  faint: F.faint,
  accent: F.accent,
  accentText: F.accentText,
  onAccent: F.onAccent,
  ok: F.ok,
  warn: F.warn,
  bad: F.danger,
} as const;

/**
 * The categorical palette, validated on this surface.
 *
 *   node scripts/validate_palette.js "#7d9a10,#3987e5,#c98500,#d55181" \
 *        --mode dark --surface "#101014"
 *   → ALL CHECKS PASS
 *
 * Slot 1 is a deep lime rather than the interface accent: #cff723 sits at
 * L 0.92, far outside the band a data mark needs on ink, and a fill that
 * bright flattens everything beside it. The bright lime stays where it
 * belongs — buttons, focus rings, the one hero surface.
 */
export const SERIES = ['#7d9a10', '#3987e5', '#c98500', '#d55181'] as const;

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// ── Motion ────────────────────────────────────────────────────

/** Children arrive in sequence. Small stagger: 40ms reads as one gesture. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } },
};

// Pages no longer fade and slide in section by section: content is simply
// there. Motion is kept for changes of state (a sheet opening, a row being
// removed, the active tab moving). The variants stay so call sites needn't
// change.
export const rise: Variants = {
  hidden: { opacity: 1 },
  show: { opacity: 1 },
};

/**
 * A number that counts up to its value.
 *
 * Not decoration: the movement is what makes the eye land on the number
 * rather than the card. Sixteen frames, not sixty — a count-up that takes a
 * second is a number you cannot read for a second.
 */
export function useCountUp(value: number, enabled = true): number {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce || !enabled ? value : 0);
  const from = useRef(0);

  useEffect(() => {
    if (reduce || !enabled) { setShown(value); return; }
    const start = performance.now();
    const a = from.current;
    const b = value;
    let raf = 0;
    const tick = (now: number) => {
      // Same ease-out curve and duration as <CountUp> (lib/countUp).
      const v = countUpFrame(a, b, now - start, COUNT_UP_MS);
      setShown(v);
      if (v !== b) raf = requestAnimationFrame(tick);
      else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce, enabled]);

  return shown;
}

// ── Card ──────────────────────────────────────────────────────

export function Card({
  children, style, tone = 'plain', onClick, label, interactive,
}: {
  key?: React.Key;
  children: React.ReactNode;
  style?: React.CSSProperties;
  /** `hero` is the one saturated surface a screen is allowed. */
  tone?: 'plain' | 'hero' | 'inset';
  onClick?: () => void;
  label?: string;
  interactive?: boolean;
}) {
  const reduce = useReducedMotion();
  const clickable = Boolean(onClick) || interactive;
  const bg = tone === 'hero' ? D.accent : tone === 'inset' ? D.inset : D.card;
  return (
    <motion.div
      variants={rise}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={label}
      onKeyDown={onClick ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      style={{
        background: bg,
        border: `1px solid ${tone === 'hero' ? 'transparent' : D.line}`,
        borderRadius: R.card,
        padding: 'clamp(18px, 2.2vw, 26px)',
        color: tone === 'hero' ? D.onAccent : D.text,
        cursor: clickable ? 'pointer' : undefined,
        minWidth: 0,
        ...style,
      }}
    >
      {children}
    </motion.div>
  );
}

// ── Stat ──────────────────────────────────────────────────────

export function Stat({
  label, value, unit, delta, tone = 'plain', onOpen, hint, format = 'count',
}: {
  key?: React.Key;
  label: string;
  value: number;
  unit?: string;
  /** e.g. +3 this month. Omitted rather than faked when there is no history. */
  delta?: string | null;
  tone?: 'plain' | 'hero';
  onOpen?: () => void;
  hint?: string;
  format?: 'count' | 'money';
}) {
  const shown = useCountUp(value);
  const grouped = React.useContext(InStatGroup);
  // Inside a StatGroup the figures share one surface; the lead figure is
  // marked by its colour, not by a lime box of its own.
  const hero = tone === 'hero' && !grouped;
  const ink = hero ? D.onAccent : D.text;
  const quiet = hero ? 'rgba(20,20,10,0.62)' : D.faint;

  return (
    <Card tone={hero ? 'hero' : 'plain'} onClick={onOpen} label={onOpen ? `${label}: ${value}` : undefined}
      style={grouped ? { borderRadius: 0, border: 'none', height: '100%' } : undefined}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: S[3] }}>
        <span style={{
          fontSize: 12, fontWeight: 600, color: quiet, letterSpacing: '0.01em', lineHeight: 1.4,
        }}>
          {label}
        </span>
        {onOpen && (
          <span aria-hidden style={{
            width: 26, height: 26, borderRadius: R.pill, flexShrink: 0,
            border: `1px solid ${hero ? 'rgba(20,20,10,0.22)' : D.line}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <ArrowUpRight size={13} strokeWidth={2.2} style={{ color: hero ? D.onAccent : D.dim }} />
          </span>
        )}
      </div>

      <div className="syne" style={{
        // clamp, so the number is enormous on a desktop and still fits a phone
        fontSize: 'clamp(30px, 3.4vw, 40px)', fontWeight: 800, letterSpacing: '-0.03em',
        lineHeight: 1.05, marginTop: S[4], color: grouped && tone === 'hero' ? D.accentText : ink,
        fontVariantNumeric: 'tabular-nums',
      }}>
        {format === 'money' ? `£${shown.toLocaleString('en-GB')}` : shown.toLocaleString('en-GB')}
        {unit && <span style={{ fontSize: '0.45em', fontWeight: 700, marginLeft: 4, color: quiet }}>{unit}</span>}
      </div>

      {(delta || hint) && (
        <p style={{ fontSize: 12.5, color: quiet, margin: `${S[2]}px 0 0`, lineHeight: 1.5 }}>
          {delta ?? hint}
        </p>
      )}
    </Card>
  );
}

const InStatGroup = React.createContext(false);

/**
 * Several figures on ONE surface, split by hairlines — not a row of
 * separate boxes each shouting the same size. Cells wrap on a phone; the
 * 1px gap over a line-coloured ground draws the dividers wherever they land.
 */
export function StatGroup({ children, min = 170 }: { children: React.ReactNode; min?: number }) {
  return (
    <motion.div variants={rise} style={{
      display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`, gap: 1,
      background: D.line, border: `1px solid ${D.line}`, borderRadius: R.card, overflow: 'hidden',
    }}>
      <InStatGroup.Provider value={true}>{children}</InStatGroup.Provider>
    </motion.div>
  );
}

// ── Section header ────────────────────────────────────────────

export function SectionTitle({ children, action, onAction }: {
  children: React.ReactNode; action?: string; onAction?: () => void;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: S[3], marginBottom: S[4],
    }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, color: D.text, margin: 0, letterSpacing: '-0.01em' }}>
        {children}
      </h2>
      {action && onAction && (
        <button
          onClick={onAction}
          style={{
            background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
            fontSize: 13, fontWeight: 600, color: D.dim, padding: 0,
            display: 'inline-flex', alignItems: 'center', gap: 4,
            transition: 'color 120ms ease',
          }}
          onMouseEnter={e => (e.currentTarget.style.color = D.text)}
          onMouseLeave={e => (e.currentTarget.style.color = D.dim)}
        >
          {action} <ArrowUpRight size={13} strokeWidth={2.2} aria-hidden />
        </button>
      )}
    </div>
  );
}

// ── Status ────────────────────────────────────────────────────

const TONES = {
  live:    { fg: D.ok,   bg: 'rgba(62,207,142,0.10)',  br: 'rgba(62,207,142,0.22)' },
  waiting: { fg: D.warn, bg: 'rgba(245,165,36,0.10)',  br: 'rgba(245,165,36,0.22)' },
  late:    { fg: D.bad,  bg: 'rgba(240,104,94,0.10)',  br: 'rgba(240,104,94,0.24)' },
  quiet:   { fg: D.faint, bg: 'transparent',           br: D.line },
} as const;

export function Pill({ children, tone = 'quiet' }: {
  children: React.ReactNode; tone?: keyof typeof TONES;
}) {
  const t = TONES[tone];
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, letterSpacing: '0.03em',
      color: t.fg, background: t.bg, border: `1px solid ${t.br}`,
      padding: '3px 9px', borderRadius: R.pill, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

// ── The week, as bars ─────────────────────────────────────────

/**
 * Seven bars, and the empty days are hatched rather than absent.
 *
 * Straight from the reference, and it is the best idea in it: a missing day
 * drawn as a ghost keeps the SHAPE of the week — you can see that Thursday
 * was quiet — without a zero pretending to be a value. Rounded only at the
 * top, anchored to the baseline, because a bar rounded at both ends stops
 * being a measurement of anything.
 */
export function WeekBars({
  data, label = t('Activity'), height = 132, format = (n: number) => String(n),
}: {
  data: { day: string; value: number }[];
  label?: string;
  height?: number;
  format?: (n: number) => string;
}) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map(d => d.value));

  return (
    <div role="group" aria-label={label}>
      <div style={{ position: 'relative', height, display: 'flex', alignItems: 'flex-end', gap: 'clamp(6px, 1.4vw, 14px)' }}>
        {data.map((d, i) => {
          const empty = d.value === 0;
          // Headroom. Without it a week of ones is seven full-height bars —
          // a wall, which reads as "maxed out" rather than "one a day".
          const h = empty ? 0.22 : 0.16 + (d.value / max) * 0.72;
          return (
            <div
              key={d.day + i}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${d.day}: ${format(d.value)}`}
              style={{
                flex: 1, minWidth: 0, height: '100%', display: 'flex',
                alignItems: 'flex-end', justifyContent: 'center',
                position: 'relative', outline: 'none', cursor: 'default',
              }}
            >
              <motion.div
                initial={reduce ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.32, ease: EASE_OUT, delay: 0.05 + i * 0.035 }}
                style={{
                  // Thin marks. A bar as wide as its gap reads as a block of
                  // colour rather than a measurement, and the week stops
                  // having a shape.
                  width: '100%', maxWidth: 46, height: `${h * 100}%`, transformOrigin: 'bottom',
                  // Rounded at the top only: the foot of a bar is a
                  // measurement, and rounding both ends stops it being one.
                  borderRadius: '6px 6px 2px 2px',
                  // LONGHANDS ONLY, never `background` beside them. React
                  // writes the keys in order and sets `undefined` as empty
                  // string, so `backgroundColor: undefined` after a
                  // `background` shorthand WIPES the shorthand — which is
                  // exactly what happened: every bar with a value rendered
                  // the right height and completely transparent.
                  backgroundColor: empty ? 'transparent' : D.accent,
                  backgroundImage: empty
                    ? 'repeating-linear-gradient(45deg, var(--lt-line-hi, rgba(244,244,242,0.16)) 0 2px, transparent 2px 6px)'
                    : 'none',
                  border: empty ? `1px solid ${D.line}` : 'none',
                  opacity: hover === null || hover === i ? 1 : 0.42,
                  transition: 'opacity 120ms ease',
                }}
              />
              {hover === i && (
                <div role="status" style={{
                  position: 'absolute', bottom: 'calc(100% + 8px)', left: '50%', transform: 'translateX(-50%)',
                  background: D.text, color: D.canvas, fontSize: 12, fontWeight: 700,
                  padding: '4px 9px', borderRadius: 'var(--r-inner)', whiteSpace: 'nowrap', zIndex: 2,
                  fontVariantNumeric: 'tabular-nums', pointerEvents: 'none',
                }}>
                  {format(d.value)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 'clamp(6px, 1.4vw, 14px)', marginTop: S[3] }}>
        {data.map((d, i) => (
          <span key={d.day + i} style={{
            flex: 1, textAlign: 'center', fontSize: 11.5, fontWeight: 600,
            color: hover === i ? D.text : D.faint, transition: 'color 120ms ease',
          }}>
            {d.day}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── A ring, for a split ───────────────────────────────────────

/**
 * A donut, with a 2px surface gap between segments and the headline in the
 * middle. Three segments at most: past that the eye cannot compare arcs and
 * the thing should be a bar chart.
 */
export function Ring({
  segments, centreValue, centreLabel, size = 168, formatValue,
}: {
  segments: { label: string; value: number; colour: string }[];
  centreValue: string;
  centreLabel: string;
  size?: number;
  /** Money needs its symbol in the legend too, not only in the middle. */
  formatValue?: (n: number) => string;
}) {
  const reduce = useReducedMotion();
  const total = segments.reduce((n, s) => n + s.value, 0) || 1;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  // The gap is drawn as a dash, which is how you get a surface-coloured
  // separator without stacking a second ring on top.
  const gap = 2;

  let offset = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: S[5], flexWrap: 'wrap' }}>
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} role="img" aria-label={`${centreLabel}: ${centreValue}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={D.inset} strokeWidth={stroke} />
          {segments.map((s, i) => {
            const len = (s.value / total) * c;
            const dash = Math.max(0, len - gap);
            const el = (
              <motion.circle
                key={s.label}
                cx={size / 2} cy={size / 2} r={r}
                fill="none" stroke={s.colour} strokeWidth={stroke} strokeLinecap="butt"
                strokeDasharray={`${dash} ${c - dash}`}
                initial={reduce ? false : { strokeDashoffset: -offset + c }}
                animate={{ strokeDashoffset: -offset }}
                transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.1 + i * 0.09 }}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
        }}>
          <span className="syne" style={{
            fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', color: D.text,
            fontVariantNumeric: 'tabular-nums',
          }}>
            {centreValue}
          </span>
          <span style={{ fontSize: 11.5, color: D.faint, marginTop: 2 }}>{centreLabel}</span>
        </div>
      </div>

      {/* Always a legend for two or more, and direct labels with it: identity
          is never carried by colour alone. */}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: S[3], minWidth: 0 }}>
        {segments.map(s => (
          <li key={s.label} style={{ display: 'flex', alignItems: 'center', gap: S[3] }}>
            <span aria-hidden style={{
              width: 10, height: 10, borderRadius: 3, background: s.colour, flexShrink: 0,
            }} />
            <span style={{ fontSize: 13.5, color: D.dim, flex: 1, minWidth: 0 }}>{s.label}</span>
            <span style={{
              fontSize: 14, fontWeight: 700, color: D.text, fontVariantNumeric: 'tabular-nums',
            }}>
              {formatValue ? formatValue(s.value) : s.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Rows ──────────────────────────────────────────────────────

export function Row({
  avatar, title, sub, right, onClick, initials,
}: {
  key?: React.Key;
  avatar?: string | null;
  initials?: string;
  title: string;
  sub?: string;
  right?: React.ReactNode;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: S[3], width: '100%',
        padding: `${S[3]}px 0`, background: 'none', border: 'none',
        borderBottom: `1px solid ${D.line}`, textAlign: 'left',
        cursor: onClick ? 'pointer' : 'default', fontFamily: 'inherit',
      }}
    >
      {(avatar || initials) && (
        <span aria-hidden style={{
          width: 38, height: 38, borderRadius: R.pill, flexShrink: 0, overflow: 'hidden',
          background: D.inset, border: `1px solid ${D.line}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 13, fontWeight: 700, color: D.dim,
        }}>
          {avatar
            ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : initials}
        </span>
      )}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{
          display: 'block', fontSize: 14.5, fontWeight: 600, color: D.text,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {title}
        </span>
        {sub && (
          <span style={{
            display: 'block', fontSize: 12.5, color: D.faint, marginTop: 1,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {sub}
          </span>
        )}
      </span>
      {right && <span style={{ flexShrink: 0 }}>{right}</span>}
    </Tag>
  );
}

// ── Empty ─────────────────────────────────────────────────────

export function Empty({ title, body, icon, action }: { title: string; body: string; icon?: React.ReactNode; action?: { label: string; onClick: () => void } }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: S[2],
      padding: `${S[6]}px ${S[4]}px`, textAlign: 'center',
    }}>
      {icon && <span aria-hidden style={{ color: D.faint, marginBottom: 2 }}><AliveIcon icon={icon} /></span>}
      <p style={{ fontSize: 14.5, fontWeight: 600, color: D.dim, margin: 0 }}>{title}</p>
      <p style={{ fontSize: 13, color: D.faint, margin: 0, lineHeight: 1.6, maxWidth: '34ch' }}>{body}</p>
      {action && (
        <button type="button" onClick={action.onClick} style={{
          marginTop: S[2], minHeight: 36, padding: `0 ${S[4]}px`, borderRadius: 'var(--r-pill)', border: `1px solid ${D.line}`,
          background: 'transparent', color: D.text, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>{action.label}</button>
      )}
    </div>
  );
}

/** The grid every dashboard is laid out on. */
export function Grid({ children, min = 240, gap = S[4] }: {
  children: React.ReactNode; min?: number; gap?: number;
}) {
  return (
    <div style={{
      display: 'grid', gap,
      gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`,
    }}>
      {children}
    </div>
  );
}

// ── Page head ─────────────────────────────────────────────────

/**
 * The top of a dashboard page.
 *
 * Extracted because the creator side now has nine of these and they were
 * drifting — different clamp sizes, different gaps, a subtitle sometimes
 * above and sometimes below. A page that looks like a different product from
 * the one before it costs more than the duplication saved.
 *
 * `lede` is a sentence, not a label: every one of these screens opens by
 * saying what it is for, in the same voice as Home.
 */
export function PageHead({ eyebrow, title, lede, action }: {
  eyebrow?: string;
  title: string;
  lede?: string;
  action?: React.ReactNode;
}) {
  return (
    <motion.header variants={rise} style={{
      display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
      gap: S[4], flexWrap: 'wrap',
    }}>
      <div style={{ minWidth: 0 }}>
        {eyebrow && (
          <p style={{
            fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
            color: D.accentText, margin: 0,
          }}>
            {eyebrow}
          </p>
        )}
        <h1 className="syne" style={{
          fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 800, letterSpacing: '-0.03em',
          color: D.text, margin: `${eyebrow ? S[2] : 0}px 0 0`, lineHeight: 1.1,
        }}>
          {title}
        </h1>
        {lede && (
          <p style={{
            fontSize: 14.5, color: D.dim, margin: `${S[2]}px 0 0`,
            lineHeight: 1.6, maxWidth: '54ch',
          }}>
            {lede}
          </p>
        )}
      </div>
      {action}
    </motion.header>
  );
}

/** The loading state every one of these pages shows. */
export function PageSkeleton({ tiles = 4 }: { tiles?: number }) {
  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180, paddingBottom: 96 }}>
      <div style={{ display: 'grid', gap: S[4] }}>
        <div className="skeleton" style={{ height: 96, borderRadius: R.card }} />
        <Grid min={220}>
          {Array.from({ length: tiles }, (_, i) =>
            <div key={i} className="skeleton" style={{ height: 150, borderRadius: R.card }} />)}
        </Grid>
        <div className="skeleton" style={{ height: 280, borderRadius: R.card }} />
      </div>
    </div>
  );
}

/** The shell every dashboard page sits in, so the gaps cannot drift. */
export function Page({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="page-pad mobile-nav-pad mx-auto"
      variants={stagger} initial="hidden" animate="show"
      style={{ maxWidth: 1180, paddingBottom: 96, display: 'grid', gap: S[5] }}
    >
      {children}
    </motion.div>
  );
}
