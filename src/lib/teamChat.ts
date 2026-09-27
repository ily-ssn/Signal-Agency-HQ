/**
 * Team chat (059): staff message each other — the whole team in one thread,
 * or one colleague privately. The database decides who may read what; a DM
 * is readable only by its two people, never by the rest of the team.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';

export interface TeamMessage { id: string; thread: string; sender_id: string | null; body: string; created_at: string }

export const TEAM_THREAD = 'team';

/** The one thread id for two people, whichever of them opens it. */
export function dmThread(a: string, b: string): string {
  const [x, y] = [a, b].sort();
  return `dm:${x}:${y}`;
}

/** The other person in a DM, or null for the team thread. */
export function otherInThread(thread: string, me: string): string | null {
  if (!thread.startsWith('dm:')) return null;
  const [, x, y] = thread.split(':');
  return x === me ? y : y === me ? x : null;
}

export async function listTeamMessages(thread: string, limit = 200): Promise<TeamMessage[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('team_messages').select('id, thread, sender_id, body, created_at')
    .eq('thread', thread).order('created_at', { ascending: false }).limit(limit);
  if (error) { console.error('[teamChat] list:', error.message); return []; }
  return ((data ?? []) as TeamMessage[]).reverse();
}

/** Newest message per thread I can see, for the list and unread dots. */
export async function latestPerThread(): Promise<Record<string, TeamMessage>> {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase.from('team_messages').select('id, thread, sender_id, body, created_at')
    .order('created_at', { ascending: false }).limit(500);
  if (error) return {};
  const out: Record<string, TeamMessage> = {};
  for (const m of (data ?? []) as TeamMessage[]) if (!out[m.thread]) out[m.thread] = m;
  return out;
}

export async function readMarks(userId: string): Promise<Record<string, string>> {
  if (!isSupabaseConfigured) return {};
  const { data } = await supabase.from('team_reads').select('thread, read_at').eq('user_id', userId);
  return Object.fromEntries(((data ?? []) as { thread: string; read_at: string }[]).map(r => [r.thread, r.read_at]));
}

export async function markRead(userId: string, thread: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  await supabase.from('team_reads').upsert({ user_id: userId, thread, read_at: new Date().toISOString() });
}

export async function sendTeamMessage(senderId: string, thread: string, body: string): Promise<boolean> {
  const text = body.trim();
  if (!text) return false;
  if (!isSupabaseConfigured) return true;
  const { error } = await supabase.from('team_messages').insert({ thread, sender_id: senderId, body: text.slice(0, 4000) });
  if (error) { console.error('[teamChat] send:', error.message); return false; }
  return true;
}

/** New messages as they arrive (only ones RLS lets me see are delivered). */
export function subscribeTeamMessages(onNew: (m: TeamMessage) => void): () => void {
  if (!isSupabaseConfigured) return () => {};
  const ch = supabase.channel('team-messages')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'team_messages' },
      (p: { new: unknown }) => onNew(p.new as TeamMessage))
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

/** Is a thread unread for me? (Someone else wrote after I last looked.) */
export function isUnread(latest: TeamMessage | undefined, me: string, readAt: string | undefined): boolean {
  if (!latest || latest.sender_id === me) return false;
  return !readAt || latest.created_at > readAt;
}
