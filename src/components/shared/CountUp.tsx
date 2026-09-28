/**
 * Signal — a headline number that counts to its value.
 *
 * <CountUp value={total} format={n => money(n)} />
 *
 * ~600ms ease-out on requestAnimationFrame, from the previous value (0 on
 * first paint), so a background refresh glides between numbers rather than
 * jumping. Under prefers-reduced-motion it simply shows the value. `format`
 * is the same formatter the call site already uses, so the settled text is
 * identical to what it replaced.
 */
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { COUNT_UP_MS, countUpFrame, formatFrame } from '../../lib/countUp';

export default function CountUp({ value, format, decimals = 0, ms = COUNT_UP_MS }: {
  value: number;
  format?: (n: number) => string;
  decimals?: number;
  ms?: number;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const current = useRef(shown);

  useEffect(() => {
    if (reduce || !Number.isFinite(value)) { setShown(value); current.current = value; return; }
    const a = current.current;
    if (a === value) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const v = countUpFrame(a, value, now - start, ms, decimals);
      current.current = v;
      setShown(v);
      if (v !== value) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce, ms, decimals]);

  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatFrame(shown, format)}</span>;
}
