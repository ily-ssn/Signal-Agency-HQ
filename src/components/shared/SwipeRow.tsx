/**
 * A list row with a touch swipe action. Only a finger starts the swipe —
 * mouse and keyboard users get the same action from a visible button the
 * caller renders inside the row. Reduced motion: no swipe at all.
 *
 * The action shows in the strip the row uncovers as it moves, never under
 * the row, so it works on any background.
 */
import React from 'react';
import { motion, animate, useDragControls, useMotionValue, useTransform, useReducedMotion, type PanInfo, type MotionValue } from 'motion/react';
import { SPRING } from './ui';
import { swipeCommit } from '../../lib/gestures';

interface Action { label: string; icon?: React.ReactNode; tone?: string; onCommit: () => void; /** Row slides away (true) or springs back (false). */ removes?: boolean }

interface Props {
  left?: Action;   // revealed by swiping LEFT
  right?: Action;  // revealed by swiping RIGHT
  style?: React.CSSProperties;
  className?: string;
  children: React.ReactNode;
  key?: React.Key;
}

function Strip({ side, width, action }: { side: 'left' | 'right'; width: MotionValue<number>; action: Action }) {
  const opacity = useTransform(width, [0, 36], [0, 1]);
  return (
    <motion.div aria-hidden style={{
      position: 'absolute', top: 0, bottom: 0, [side === 'left' ? 'right' : 'left']: 0, width, overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: side === 'left' ? 'flex-end' : 'flex-start',
      background: action.tone ?? 'var(--accent-dim)', color: 'var(--text-primary)', opacity,
    }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 16px', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap' }}>
        {action.icon}{action.label}
      </span>
    </motion.div>
  );
}

export default function SwipeRow({ left, right, style, className, children }: Props) {
  const reduce = useReducedMotion();
  const controls = useDragControls();
  const x = useMotionValue(0);
  const leftW = useTransform(x, v => Math.max(0, -v));
  const rightW = useTransform(x, v => Math.max(0, v));
  const ref = React.useRef<HTMLDivElement>(null);

  const dragged = React.useRef(false);

  function onPointerDown(e: React.PointerEvent) {
    dragged.current = false;
    if (reduce || e.pointerType !== 'touch') return;
    controls.start(e);
  }

  function onDragEnd(_: unknown, info: PanInfo) {
    const w = ref.current?.offsetWidth ?? 320;
    const dir = swipeCommit(info.offset.x, info.velocity.x, w);
    const action = dir === 'left' ? left : dir === 'right' ? right : undefined;
    if (!action) { void animate(x, 0, SPRING); return; }
    if (action.removes) {
      void animate(x, dir === 'left' ? -w : w, { ...SPRING, restDelta: 2 }).then(action.onCommit);
    } else {
      action.onCommit();
      void animate(x, 0, SPRING);
    }
  }

  const enabled = !reduce && (left || right);
  return (
    <div ref={ref} style={{ position: 'relative', overflow: 'hidden' }}>
      {left && <Strip side="left" width={leftW} action={left} />}
      {right && <Strip side="right" width={rightW} action={right} />}
      <motion.div
        className={className}
        style={{ ...style, x, position: 'relative', touchAction: 'pan-y' }}
        drag={enabled ? 'x' : false}
        dragListener={false}
        dragControls={controls}
        dragDirectionLock
        dragConstraints={{ left: left ? -10000 : 0, right: right ? 10000 : 0 }}
        dragElastic={0.12}
        dragMomentum={false}
        onPointerDown={onPointerDown}
        onDragStart={() => { dragged.current = true; }}
        onDragEnd={onDragEnd}
        // A swipe is not a tap: swallow the click a drag would otherwise end in.
        onClickCapture={e => { if (dragged.current) { e.stopPropagation(); e.preventDefault(); dragged.current = false; } }}
        data-swipe-row
      >
        {children}
      </motion.div>
    </div>
  );
}
