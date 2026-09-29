/**
 * "Shayne is replying…" in a Support thread.
 *
 * One private Realtime channel per creator's thread, 'typing:<creator id>'
 * (migration 058: agency staff and that creator only). Keystrokes are
 * throttled — at most one "typing" every 2 seconds, and a "stopped" after 4
 * quiet seconds or on send — so a paragraph is a handful of messages, not
 * hundreds. Without the channel (058 not applied, Realtime down) nobody sees
 * anything, and nothing else changes.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { leaseChannel } from '../../lib/realtimeChannels';
import { createTypingThrottle, applyTyping, type Typist, type TypingThrottle } from '../../lib/livePresence';

export interface TypingMe { id: string; name: string; role: 'staff' | 'creator' }

export function useTyping(creatorId: string | null | undefined, me: TypingMe | null): {
  typists: Typist[]; onInput: () => void; onSend: () => void;
} {
  const [typists, setTypists] = useState<Typist[]>([]);
  const throttle = useRef<TypingThrottle | null>(null);
  const meRef = useRef(me);
  meRef.current = me;
  const selfId = me?.id ?? null;

  useEffect(() => {
    setTypists([]);
    if (!creatorId || !selfId) return;
    let on = true;
    let ch: RealtimeChannel | null = null;
    const lease = leaseChannel(`typing:${creatorId}`, { events: ['typing'] }, {
      onStatus: (s, c) => { ch = s === 'SUBSCRIBED' ? c : null; },
      onBroadcast: (_event, payload) => {
        if (on) setTypists(list => applyTyping(list, payload, { selfId, creatorId, now: Date.now() }));
      },
    });
    const send = (typing: boolean) => {
      const m = meRef.current;
      if (!ch || !m) return;
      try {
        void ch.send({ type: 'broadcast', event: 'typing', payload: { user_id: m.id, name: m.name, role: m.role, typing } })
          .catch(() => { /* a missed "typing" is fine */ });
      } catch { /* ignore */ }
    };
    const th = createTypingThrottle(send);
    throttle.current = th;
    // A "typing" whose "stopped" never arrived runs out on its own.
    const sweep = setInterval(() => {
      setTypists(list => {
        const now = Date.now();
        return list.some(x => x.until <= now) ? list.filter(x => x.until > now) : list;
      });
    }, 1_000);
    const bye = () => th.stop();
    window.addEventListener('pagehide', bye);
    return () => {
      on = false;
      th.stop();
      throttle.current = null;
      clearInterval(sweep);
      window.removeEventListener('pagehide', bye);
      lease.release();
    };
  }, [creatorId, selfId]);

  const onInput = useCallback(() => throttle.current?.input(), []);
  const onSend = useCallback(() => throttle.current?.stop(), []);
  return { typists, onInput, onSend };
}

/** A quiet line under the conversation: "Eirine is typing…". */
export function TypingNote({ text }: { text: string | null }) {
  const reduce = useReducedMotion();
  return (
    <div role="status" aria-live="polite" style={{
      minHeight: 18, padding: '0 var(--s-3)', fontSize: 12, fontWeight: 600,
      color: 'var(--text-faint)', display: 'flex', alignItems: 'center', gap: 6,
    }}>
      {text && (
        <>
          <span aria-hidden style={{ display: 'inline-flex', gap: 3 }}>
            {[0, 1, 2].map(i => (
              <motion.span key={i}
                style={{ width: 4, height: 4, borderRadius: 'var(--r-pill)', background: 'var(--text-faint)', display: 'block' }}
                animate={reduce ? undefined : { opacity: [0.3, 1, 0.3] }}
                transition={reduce ? undefined : { duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
              />
            ))}
          </span>
          {text}
        </>
      )}
    </div>
  );
}
