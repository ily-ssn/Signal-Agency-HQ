/**
 * Signal — a headline number that rolls to its value, odometer-style.
 *
 * <CountUp value={total} format={n => money(n)} />
 *
 * The settled text is exactly `format(value)` — the same formatter the call
 * site already uses. Each digit is a column of 0–9 that springs to its
 * place; columns are keyed from the right (units, tens, …), so 98 → 102
 * rolls the units and tens and grows a hundreds column rather than
 * re-rendering the whole number. Right-hand digits settle first, like a
 * mechanical counter. On first paint the digits roll up from 0.
 *
 * Screen readers get the plain number; under prefers-reduced-motion the
 * value is simply shown.
 */
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { formatFrame } from '../../lib/countUp';

const ROLL = { type: 'spring', stiffness: 170, damping: 22, mass: 0.9 } as const;

function Digit({ d, order, reduce }: { key?: string; d: number; order: number; reduce: boolean | null }) {
  return (
    <span aria-hidden style={{ display: 'inline-block', position: 'relative', overflow: 'hidden', verticalAlign: 'top', height: '1lh' }}>
      {/* Invisible copy holds the width of this exact digit. */}
      <span style={{ visibility: 'hidden' }}>{d}</span>
      <motion.span
        initial={reduce ? false : { y: '0%' }}
        animate={{ y: `${-d * 10}%` }}
        transition={reduce ? { duration: 0 } : { ...ROLL, delay: order * 0.045 }}
        style={{ position: 'absolute', left: 0, top: 0, display: 'flex', flexDirection: 'column', width: '100%' }}
      >
        {Array.from({ length: 10 }, (_, n) => <span key={n} style={{ height: '1lh', textAlign: 'center' }}>{n}</span>)}
      </motion.span>
    </span>
  );
}

export default function CountUp({ value, format, decimals = 0 }: {
  value: number;
  format?: (n: number) => string;
  decimals?: number;
  /** Kept for call-site compatibility; the roll is a spring now. */
  ms?: number;
}) {
  const reduce = useReducedMotion();
  // One frame at 0 so the first paint has something to roll FROM.
  const [ready, setReady] = useState(!!reduce);
  useEffect(() => { const r = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(r); }, []);

  const finite = Number.isFinite(value) ? value : 0;
  const text = formatFrame(Number(finite.toFixed(decimals)), format);
  const chars = [...text];
  let digitOrder = 0;
  // Keys count from the right so each column keeps its identity as the number grows.
  const cells = chars.map((ch, i) => {
    const fromRight = chars.length - 1 - i;
    if (/\d/.test(ch)) {
      const order = digitOrder++;
      return { key: `d${fromRight}`, ch, digit: Number(ch), order };
    }
    return { key: `c${fromRight}${ch}`, ch, digit: null as number | null, order: 0 };
  });
  const digits = cells.filter(c => c.digit != null).length;

  return (
    <span aria-label={text} role="text" style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {cells.map(c => c.digit == null
        ? <span key={c.key} aria-hidden>{c.ch}</span>
        : <Digit key={c.key} d={ready ? c.digit : 0} order={digits - 1 - c.order} reduce={reduce} />)}
    </span>
  );
}
