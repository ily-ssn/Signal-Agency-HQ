import { useState, useEffect, useRef, useCallback } from 'react';
import type { Profile } from '../../types';
import { generateWithBrain, generateWithBrainStream } from './generate';

// ── useAIStream ────────────────────────────────────────────────
// onChunk receives FULL accumulated text (not delta) — use setText(text), not append
export function useAIStream(
  user: Profile,
  query: string,
  enabled = true
): { text: string; loading: boolean; reset: () => void } {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const ran = useRef(false);

  const reset = useCallback(() => { setText(''); ran.current = false; }, []);

  useEffect(() => {
    if (!enabled || !query || ran.current) return;
    ran.current = true;
    setLoading(true);
    setText('');
    generateWithBrainStream(
      query, user, [],
      (accumulated) => setText(accumulated),   // replace, never append
      () => setLoading(false),
    );
  }, [query, user, enabled]);

  return { text, loading, reset };
}

// ── useAIOnce ──────────────────────────────────────────────────
export function useAIOnce(
  user: Profile,
  query: string,
  enabled = true
): { text: string; loading: boolean; reset: () => void } {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const ran = useRef(false);

  const reset = useCallback(() => { setText(''); ran.current = false; }, []);

  useEffect(() => {
    if (!enabled || !query || ran.current) return;
    ran.current = true;
    setLoading(true);
    generateWithBrain(query, user).then(r => {
      setText(r.text);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [query, user, enabled]);

  return { text, loading, reset };
}
