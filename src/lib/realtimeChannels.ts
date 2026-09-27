/**
 * Shared private Realtime channels, one per topic, handed out by lease.
 *
 * supabase.channel(topic) returns the SAME channel while one with that topic
 * exists, and subscribing a channel twice throws. React's StrictMode mounts,
 * unmounts and remounts every effect — so "create on mount, remove on
 * unmount" would hand the second mount a channel that is still leaving.
 * Leases fix that: the last release only removes the channel after a short
 * grace, and a lease taken inside it reuses the live one.
 *
 * Listeners are ours, not the channel's, so each lease can come and go
 * without unbinding anything from the socket.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './supabaseClient';

export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

export interface ChannelListener {
  onStatus?: (status: ChannelStatus, ch: RealtimeChannel) => void;
  onSync?: (ch: RealtimeChannel) => void;
  onBroadcast?: (event: string, payload: unknown) => void;
}

interface Entry {
  ch: RealtimeChannel | null;
  status: ChannelStatus | null;
  listeners: Set<ChannelListener>;
  drop: ReturnType<typeof setTimeout> | null;
}

const entries = new Map<string, Entry>();
const GRACE_MS = 1_000;

export interface Lease { ch: RealtimeChannel | null; release: () => void }

/**
 * Join `topic` as a PRIVATE channel (058's policies decide who may). With
 * `presenceKey`, presence is on and keyed by it. A channel that cannot be
 * made (no Supabase, or the client throws) reports CHANNEL_ERROR, so callers
 * always get an answer and can fall back.
 */
export function leaseChannel(
  topic: string,
  opts: { presenceKey?: string; events?: string[] },
  listener: ChannelListener,
): Lease {
  let e = entries.get(topic);
  if (e?.drop) { clearTimeout(e.drop); e.drop = null; }
  if (!e) {
    const entry: Entry = { ch: null, status: null, listeners: new Set(), drop: null };
    e = entry;
    entries.set(topic, entry);
    try {
      if (!isSupabaseConfigured) throw new Error('offline');
      const ch = supabase.channel(topic, {
        config: { private: true, ...(opts.presenceKey ? { presence: { key: opts.presenceKey } } : {}) },
      });
      for (const event of opts.events ?? []) {
        ch.on('broadcast', { event }, (m: { payload?: unknown }) => {
          for (const l of entry.listeners) { try { l.onBroadcast?.(event, m?.payload); } catch { /* one bad listener is not everyone's problem */ } }
        });
      }
      if (opts.presenceKey) {
        ch.on('presence', { event: 'sync' }, () => {
          for (const l of entry.listeners) { try { l.onSync?.(ch); } catch { /* ignore */ } }
        });
      }
      entry.ch = ch;
      ch.subscribe((status: string) => {
        entry.status = status as ChannelStatus;
        for (const l of entry.listeners) { try { l.onStatus?.(entry.status, ch); } catch { /* ignore */ } }
      });
    } catch {
      entry.status = 'CHANNEL_ERROR';
    }
  }
  const entry = e;
  entry.listeners.add(listener);
  // A late joiner hears where things stand.
  if (entry.status) {
    const ch = entry.ch;
    queueMicrotask(() => {
      if (!entry.listeners.has(listener) || !entry.status) return;
      listener.onStatus?.(entry.status, ch as RealtimeChannel);
      if (entry.status === 'SUBSCRIBED' && ch) listener.onSync?.(ch);
    });
  }
  let released = false;
  return {
    ch: entry.ch,
    release() {
      if (released) return;
      released = true;
      entry.listeners.delete(listener);
      if (entry.listeners.size > 0) return;
      entry.drop = setTimeout(() => {
        if (entry.listeners.size > 0) return;
        entries.delete(topic);
        if (entry.ch) void supabase.removeChannel(entry.ch).catch(() => { /* already gone */ });
      }, GRACE_MS);
    },
  };
}
