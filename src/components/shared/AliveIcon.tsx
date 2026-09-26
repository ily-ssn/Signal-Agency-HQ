/**
 * An icon that is quietly alive — for empty states, where nothing else on
 * the page is moving and a still glyph reads as "broken" rather than
 * "nothing here yet".
 *
 * ONE RHYTHM for the whole product: ~1s of motion, then a ~2.6s rest,
 * forever. Each icon gets the motion that means something for it — money
 * flips like a coin, a bell rings, a chart's bars rise in turn, sparkles
 * twinkle, an inbox bobs — but they all breathe at the same pace, so the
 * app feels like one thing. Transform and opacity only; nothing when the
 * person has asked for reduced motion.
 *
 * Data is NOT animated this way. Charts and numbers animate once, on
 * arrival (dashKit: WeekBars, Ring, useCountUp), and then stay still so
 * they can be read.
 */
import React from 'react';
import { motion, useReducedMotion, type TargetAndTransition } from 'motion/react';

type Kind = 'coin' | 'ring' | 'bars' | 'twinkle' | 'bob' | 'tilt' | 'wiggle' | 'flip' | 'pulse' | 'sweep' | 'float';

const BY_NAME: Record<string, Kind> = {
  DollarSign: 'coin', PoundSterling: 'coin', Banknote: 'coin', Wallet: 'coin', CreditCard: 'coin', Coins: 'coin', BanknoteArrowUp: 'coin',
  Bell: 'ring', BellRing: 'ring',
  BarChart: 'bars', BarChart2: 'bars', BarChart3: 'bars', ChartBar: 'bars', ChartColumn: 'bars', TrendingUp: 'bars', LineChart: 'bars', ChartLine: 'bars',
  Sparkles: 'twinkle', Star: 'twinkle', Zap: 'twinkle',
  Inbox: 'bob', Mail: 'bob', MessageCircle: 'bob', MessageSquare: 'bob', Send: 'bob', Package: 'bob',
  Megaphone: 'tilt', Handshake: 'tilt', Briefcase: 'tilt',
  Bug: 'wiggle', AlertTriangle: 'wiggle', TriangleAlert: 'wiggle',
  Calendar: 'flip', CalendarDays: 'flip', CalendarClock: 'flip', FileText: 'flip', FileCheck: 'flip', FileVideo: 'flip', Clock: 'flip',
  Users: 'pulse', UserCheck: 'pulse', User: 'pulse', UserRound: 'pulse', Heart: 'pulse', ShieldCheck: 'pulse', CheckCircle2: 'pulse',
  Search: 'sweep', Compass: 'sweep',
  // Lucide's newer canonical names for some of the above.
  ChartNoAxesColumn: 'bars', ChartNoAxesColumnIncreasing: 'bars', CircleCheck: 'pulse', CircleCheckBig: 'pulse',
  MessageSquareText: 'bob', MailOpen: 'bob', Clock3: 'flip', FileClock: 'flip',
};

const REST = 2.6;
const MOTION: Record<Exclude<Kind, 'bars'>, TargetAndTransition> = {
  coin:    { rotateY: [0, 180, 360], transition: { duration: 1.1, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  ring:    { rotate: [0, 16, -13, 9, -6, 0], transition: { duration: 0.9, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  twinkle: { scale: [1, 1.18, 0.94, 1], opacity: [1, 0.7, 1, 1], transition: { duration: 1, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  bob:     { y: [0, -4, 0, -2, 0], transition: { duration: 1.1, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  tilt:    { rotate: [0, -10, 4, 0], transition: { duration: 1, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  wiggle:  { x: [0, -2, 2, -1.5, 1.5, 0], transition: { duration: 0.8, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  flip:    { rotateX: [0, 22, 0], y: [0, -1, 0], transition: { duration: 0.9, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  pulse:   { scale: [1, 1.1, 1], transition: { duration: 1, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  sweep:   { rotate: [0, -14, 14, 0], transition: { duration: 1.1, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST } },
  float:   { y: [0, -3, 0], transition: { duration: 1.4, ease: 'easeInOut', repeat: Infinity, repeatDelay: REST - 0.4 } },
};

function kindOf(type: unknown): Kind {
  const t = type as { displayName?: string; name?: string } | undefined;
  const name = t?.displayName ?? t?.name ?? '';
  return BY_NAME[name] ?? 'float';
}

/** Three bars rising in turn: the chart icon, drawn so its bars can move. */
function Bars({ size, reduce }: { size: number; reduce: boolean }) {
  const w = Math.max(3, Math.round(size / 6));
  const heights = [0.5, 0.85, 0.65];
  return (
    <span aria-hidden style={{ display: 'inline-flex', alignItems: 'flex-end', gap: Math.max(2, Math.round(size / 10)), height: size, width: size, justifyContent: 'center' }}>
      {heights.map((h, i) => (
        <motion.span key={i}
          style={{ width: w, height: size * h, borderRadius: 2, background: 'currentColor', transformOrigin: 'bottom', display: 'block' }}
          animate={reduce ? undefined : { scaleY: [1, 0.45, 1] }}
          transition={reduce ? undefined : { duration: 0.9, ease: 'easeInOut', delay: i * 0.14, repeat: Infinity, repeatDelay: REST }} />
      ))}
    </span>
  );
}

/**
 * Pass either an icon component (`icon={Wallet}`) or an element
 * (`icon={<Wallet size={26} />}`); the motion is chosen from the icon.
 */
export default function AliveIcon({ icon, size = 20, strokeWidth = 1.6 }: {
  icon: React.ElementType | React.ReactNode;
  size?: number;
  strokeWidth?: number;
}) {
  const reduce = !!useReducedMotion();
  const isElement = React.isValidElement(icon);
  const type = isElement ? (icon as React.ReactElement).type : icon;
  const kind = kindOf(type);
  const elementSize = isElement ? Number(((icon as React.ReactElement).props as { size?: number }).size ?? size) : size;

  if (kind === 'bars') return <Bars size={elementSize} reduce={reduce} />;
  const glyph = isElement ? icon : React.createElement(icon as React.ElementType, { size, strokeWidth });
  return (
    <motion.span aria-hidden
      style={{ display: 'inline-flex', transformOrigin: kind === 'ring' ? '50% 10%' : '50% 50%', transformPerspective: 200 }}
      animate={reduce ? undefined : MOTION[kind]}>
      {glyph as React.ReactNode}
    </motion.span>
  );
}

export { kindOf as aliveKindOf };
