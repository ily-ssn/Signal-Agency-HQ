/**
 * Staff-only data for the management dashboard (migration 046): queue
 * counts, presence, the audit trail, the creator timeline, saved replies and
 * email delivery. Every call is refused by the database for non-staff; the
 * functions here return empty values on failure so a page never breaks
 * because one side-panel could not load.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { kickEmail } from './db';
import { businessDaysSince, addBusinessDays } from './relTime';
import { timeoutSignal } from './timeoutSignal';
export { businessDaysSince, addBusinessDays };

// ── Queue counts ─────────────────────────────────────────────────────────────
export type QueueKey = 'registrations' | 'approval' | 'growth-inbox' | 'comms' | 'bugs' | 'roster' | 'payouts' | 'email' | 'airtable' | 'deal-cards' | 'stale_figures';
export interface QueueCount { n: number; oldest?: string | null; overdue?: number; undated?: number; next_due?: string | null }
export type QueueCounts = Partial<Record<QueueKey, QueueCount>>;

export async function getQueueCounts(): Promise<QueueCounts> {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase.rpc('staff_queue_counts');
  if (error) { console.error('[admin] queue counts:', error.message); return {}; }
  return (data ?? {}) as QueueCounts;
}

/** Tell the sidebar something was decided, so its counts refresh now rather than in a minute. */
export function queuesChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('signal:queues'));
  // A decision may have queued an Airtable update; write it now, not tomorrow.
  kickAirtableSync();
}

export interface TodayItem { key: QueueKey; page: string; text: string; days: number; tone: 'late' | 'waiting' }

/**
 * How long each queue may wait, in WORKING days, before it is overdue.
 * Signal's own service levels. Payouts are not here: they are overdue only
 * against a recorded due date (creator_payouts.due_on), never by age.
 */
export const OVERDUE_AFTER: Partial<Record<QueueKey, number>> = {
  registrations: 2, comms: 1, approval: 1, roster: 2, 'growth-inbox': 3,
  bugs: 0, email: 0, airtable: 0,
};

/**
 * "Needs you today": every queue with something in it, as a sentence,
 * overdue first; within each group, in the order below — what costs Signal
 * most to leave (a fault still happening, a creator going cold).
 */
export function needsToday(c: QueueCounts, now = Date.now()): TodayItem[] {
  const out: TodayItem[] = [];
  const add = (key: QueueKey, page: string, one: string, many: (n: number) => string) => {
    const q = c[key];
    if (!q || !q.n) return;
    const limit = OVERDUE_AFTER[key];
    const late = limit === 0 || (limit !== undefined && !!q.oldest && now > addBusinessDays(q.oldest, limit));
    out.push({ key, page, text: q.n === 1 ? one : many(q.n), days: businessDaysSince(q.oldest, now), tone: late ? 'late' : 'waiting' });
  };
  add('bugs', 'bugs', 'A new fault report', n => `${n} new fault reports`);
  add('registrations', 'registrations', 'An application to decide', n => `${n} applications to decide`);
  add('comms', 'comms', 'A creator is waiting for a reply', n => `${n} creators are waiting for a reply`);
  add('deal-cards', 'deal-cards', 'A brand proposal is waiting on a creator', n => `${n} brand proposals are waiting on creators`);
  add('approval', 'approval', 'Content to review', n => `${n} pieces of content to review`);
  add('roster', 'roster', 'Screenshots to check', n => `${n} screenshots to check`);
  add('growth-inbox', 'growth-inbox', 'A growth request to answer', n => `${n} growth requests to answer`);
  const pay = c.payouts;
  if (pay?.overdue) {
    out.push({ key: 'payouts', page: 'payouts', days: 0, tone: 'late',
      text: pay.overdue === 1 ? 'A payout is past its due date' : `${pay.overdue} payouts are past their due date` });
  } else if (pay?.n) {
    out.push({ key: 'payouts', page: 'payouts', days: 0, tone: 'waiting',
      text: pay.undated
        ? (pay.undated === 1 ? 'A payout is owed with no due date recorded' : `${pay.undated} payouts are owed with no due date recorded`)
        : (pay.n === 1 ? 'A payout to send' : `${pay.n} payouts to send`) });
  }
  add('email', 'email', 'An email could not be delivered', n => `${n} emails could not be delivered`);
  add('airtable', 'overview', 'An Airtable update could not be written', n => `${n} Airtable updates could not be written`);
  const stale = c.stale_figures?.n ?? 0;
  if (stale) out.push({ key: 'stale_figures', page: 'roster', text: stale === 1 ? 'One creator’s figures are over 90 days old' : `${stale} creators’ figures are over 90 days old`, days: 0, tone: 'waiting' });
  const rank = (t: TodayItem) => (t.tone === 'late' ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b));
}

// ── Presence ─────────────────────────────────────────────────────────────────
export interface Present { user_id: string; full_name: string; page: string; record_id: string | null; seen_at: string }

export async function touchPresence(page: string | null, record?: string | null): Promise<Present[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('touch_presence', { p_page: page, p_record: record ?? null });
  if (error) return [];
  return (data ?? []) as Present[];
}

// ── Audit trail ──────────────────────────────────────────────────────────────
export interface LastChange { action: string; at: string; by: string | null }

export async function getLastChange(entityType: string, entityId: string): Promise<LastChange | null> {
  if (!isSupabaseConfigured || !entityId) return null;
  const { data, error } = await supabase
    .from('audit_log')
    .select('action, created_at, actor:profiles!audit_log_actor_id_fkey(full_name)')
    .eq('entity_type', entityType).eq('entity_id', entityId)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as { action: string; created_at: string; actor: { full_name: string } | null };
  return { action: row.action, at: row.created_at, by: row.actor?.full_name ?? null };
}

// ── Timeline ─────────────────────────────────────────────────────────────────
export interface TimelineEntry { at: string; kind: string; detail: Record<string, any>; actor: string | null }

export async function getCreatorTimeline(creatorId: string, limit = 100): Promise<TimelineEntry[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('creator_timeline', { p_creator: creatorId, p_limit: limit });
  if (error) { console.error('[admin] timeline:', error.message); return []; }
  return (data ?? []) as TimelineEntry[];
}

const TEMPLATE_NAMES: Record<string, string> = {
  application_received: 'application received', creator_approved: 'approval', info_requested: 'request for more information',
  application_declined: 'decision', campaign_invite: 'campaign invitation', campaign_confirmed: 'campaign confirmation',
  revision_requested: 'revision request', content_approved: 'content approval', analytics_verified: 'figures verified',
  analytics_needs_update: 'figures need updating', payment_paid: 'payment sent',
};

const STATUS_WORDS: Record<string, string> = {
  under_review: 'moved to under review', needs_more_info: 'asked for more information', rejected: 'declined',
  approved: 'approved', pending: 'moved back to pending', accepted: 'accepted', info_requested: 'asked for a clearer screenshot',
  revision_requested: 'asked for changes', answered: 'answered', closed: 'closed', in_progress: 'picked up',
  owed: 'marked owed', scheduled: 'scheduled', sent: 'marked sent', failed: 'marked failed', cancelled: 'cancelled',
  new: 'reopened', seen: 'marked seen', resolved: 'resolved', shortlisted: 'shortlisted', selected: 'selected',
  declined: 'declined', verified: 'verified', needs_update: 'marked as needing an update',
};

const ENTITY_WORDS: Record<string, string> = {
  application: 'Application', creator: 'Account', content: 'Content', evidence: 'Screenshot', growth_request: 'Growth request',
  payout: 'Payout', campaign_creator: 'Campaign place', bug: 'Fault report', profile: 'Profile', email: 'Email',
};

/** One timeline row as a sentence staff can read at a glance. */
export function describeTimeline(e: Pick<TimelineEntry, 'kind' | 'detail'>): string {
  const d = e.detail ?? {};
  switch (e.kind) {
    case 'application.submitted':  return 'Submitted an application';
    case 'application.activated':  return 'Account created from the application';
    case 'content.submitted':      return d.version > 1 ? `Submitted content (version ${d.version})` : 'Submitted content';
    case 'evidence.submitted':     return `Uploaded ${d.platform ? `${d.platform} ` : ''}screenshots`;
    case 'growth_request.asked':   return `Asked for help${d.kind ? ` with ${String(d.kind).replace(/_/g, ' ')}` : ''}`;
    case 'campaign.added':         return `Added to ${d.title ?? 'a campaign'}${d.brand ? ` for ${d.brand}` : ''}`;
    case 'email.resent':           return 'Email queued to send again';
  }
  if (e.kind.startsWith('email.')) {
    const what = TEMPLATE_NAMES[d.template] ?? 'an email';
    const status = e.kind.slice(6);
    return status === 'sent' ? `Emailed: ${what}` : status === 'dead' || status === 'failed' ? `Email not delivered: ${what}` : `Email queued: ${what}`;
  }
  const [entity, verb, value] = e.kind.split('.');
  const noun = ENTITY_WORDS[entity] ?? entity.replace(/_/g, ' ');
  if (verb === 'deleted') return `${noun} deleted`;
  if ((verb === 'status' || verb === 'state') && value) return `${noun} ${STATUS_WORDS[value] ?? value.replace(/_/g, ' ')}`;
  if (verb === 'stage' && value) return `${noun} moved to ${value.replace(/_/g, ' ')}`;
  const changed = Object.keys(d.to ?? {}).map(k => k.replace(/_/g, ' '));
  return changed.length ? `${noun}: ${changed.join(', ')} changed` : `${noun} updated`;
}

// ── Saved replies ────────────────────────────────────────────────────────────
export interface SavedReply { id: string; title: string; body: string; created_by: string | null; updated_at: string }

export async function getSavedReplies(): Promise<SavedReply[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('saved_replies').select('id, title, body, created_by, updated_at').order('title');
  if (error) { console.error('[admin] saved replies:', error.message); return []; }
  return (data ?? []) as SavedReply[];
}

export async function saveReply(title: string, body: string): Promise<SavedReply> {
  const { data, error } = await supabase.from('saved_replies')
    .insert({ title: title.trim().slice(0, 80), body: body.trim().slice(0, 4000) })
    .select('id, title, body, created_by, updated_at').single();
  if (error) throw new Error('That reply could not be saved. Try again.');
  return data as SavedReply;
}

export async function deleteReply(id: string): Promise<void> {
  const { error } = await supabase.from('saved_replies').delete().eq('id', id);
  if (error) throw new Error('That reply could not be removed. Try again.');
}

/** Fill {first_name} and {name} so one saved reply reads personally for everyone. */
export function fillReply(body: string, name?: string | null): string {
  const full = (name ?? '').trim();
  const first = full.split(/\s+/)[0] ?? '';
  return body.replace(/\{first_name\}/g, first || 'there').replace(/\{name\}/g, full || 'there');
}

// ── Email delivery ───────────────────────────────────────────────────────────
export interface EmailRow {
  id: string; template: string; to_user: string | null; to_name: string | null; status: 'queued' | 'sending' | 'sent' | 'failed' | 'dead';
  attempts: number; created_at: string; sent_at: string | null; last_error: string | null;
}

export async function getEmailDelivery(filter: 'problems' | 'all' = 'problems', limit = 50): Promise<EmailRow[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('email_outbox_status').select('*').order('created_at', { ascending: false }).limit(limit);
  if (filter === 'problems') q = q.in('status', ['failed', 'dead']);
  const { data, error } = await q;
  if (error) { console.error('[admin] email delivery:', error.message); return []; }
  return (data ?? []) as EmailRow[];
}

export async function resendEmail(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('staff_resend_email', { p_id: id });
  if (error) throw new Error('That email could not be queued again. Try again.');
  if (data) kickEmail();
  return Boolean(data);
}

export function templateName(t: string): string {
  return (TEMPLATE_NAMES[t] ?? t.replace(/_/g, ' ')).replace(/^./, c => c.toUpperCase());
}

// ── Integration health ───────────────────────────────────────────────────────
export interface HealthCheck { ok: boolean | null; note: string }

export async function getIntegrationHealth(): Promise<Record<string, HealthCheck> | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    const res = await fetch('/api/admin/health', { headers: { Authorization: `Bearer ${session.access_token}` }, signal: timeoutSignal(15_000) });
    if (!res.ok) return null;
    return await res.json() as Record<string, HealthCheck>;
  } catch {
    return null;
  }
}

// ── Stale figures ────────────────────────────────────────────────────────────
export const STALE_DAYS = 90;

/** Newest figure date per creator (as_of when given, else when it was saved). */
export async function getFigureAges(): Promise<Record<string, string>> {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase.from('creator_metrics').select('creator_id, as_of, updated_at').limit(5000);
  if (error) return {};
  const out: Record<string, string> = {};
  for (const r of (data ?? []) as { creator_id: string; as_of: string | null; updated_at: string }[]) {
    const at = r.as_of ?? r.updated_at;
    if (!out[r.creator_id] || at > out[r.creator_id]) out[r.creator_id] = at;
  }
  return out;
}

export function staleFor(iso: string | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  return days > STALE_DAYS ? days : null;
}

// ── Airtable write-back ──────────────────────────────────────────────────────
export interface AirtableSyncRow {
  id: string; kind: string; creator_name: string | null; payload: Record<string, string>; reason: string;
  status: 'queued' | 'sending' | 'done' | 'skipped' | 'failed' | 'dead'; attempts: number;
  result: string | null; last_error: string | null; created_at: string; done_at: string | null;
}

export async function getAirtableSync(filter: 'problems' | 'all' = 'problems', limit = 50): Promise<AirtableSyncRow[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('airtable_sync_status').select('*').order('created_at', { ascending: false }).limit(limit);
  if (filter === 'problems') q = q.in('status', ['failed', 'dead']);
  const { data, error } = await q;
  if (error) return [];
  return (data ?? []) as AirtableSyncRow[];
}

export async function retryAirtableSync(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('staff_retry_airtable_sync', { p_id: id });
  if (error) throw new Error('That update could not be queued again. Try again.');
  if (data) kickAirtableSync();
  return Boolean(data);
}

/** Ask the server to write queued Airtable updates now; the daily sweep catches anything missed. */
export function kickAirtableSync(): void {
  if (!isSupabaseConfigured) return;
  void (async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      await fetch('/api/airtable/sync', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } });
    } catch { /* the daily sweep will write it */ }
  })();
}

export function describeSync(r: Pick<AirtableSyncRow, 'kind' | 'payload'>): string {
  if (r.kind === 'creator_status') return `Status → ${r.payload.status}`;
  if (r.kind === 'creator_next_action') return 'Next Action filled';
  return `Signal status → ${r.payload.value}`;
}
