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
import { t, tk } from './i18n';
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
  add('bugs', 'bugs', t('A new fault report'), n => t('{n} new fault reports', { n }));
  add('registrations', 'registrations', t('An application to decide'), n => t('{n} applications to decide', { n }));
  add('comms', 'comms', t('A creator is waiting for a reply'), n => t('{n} creators are waiting for a reply', { n }));
  add('deal-cards', 'deal-cards', t('A brand proposal is waiting on a creator'), n => t('{n} brand proposals are waiting on creators', { n }));
  add('approval', 'approval', t('Content to review'), n => t('{n} pieces of content to review', { n }));
  add('roster', 'roster', t('Screenshots to check'), n => t('{n} screenshots to check', { n }));
  add('growth-inbox', 'growth-inbox', t('A growth request to answer'), n => t('{n} growth requests to answer', { n }));
  const pay = c.payouts;
  if (pay?.overdue) {
    out.push({ key: 'payouts', page: 'payouts', days: 0, tone: 'late',
      text: pay.overdue === 1 ? t('A payout is past its due date') : t('{n} payouts are past their due date', { n: pay.overdue }) });
  } else if (pay?.n) {
    out.push({ key: 'payouts', page: 'payouts', days: 0, tone: 'waiting',
      text: pay.undated
        ? (pay.undated === 1 ? t('A payout is owed with no due date recorded') : t('{n} payouts are owed with no due date recorded', { n: pay.undated }))
        : (pay.n === 1 ? t('A payout to send') : t('{n} payouts to send', { n: pay.n })) });
  }
  add('email', 'email', t('An email could not be delivered'), n => t('{n} emails could not be delivered', { n }));
  add('airtable', 'overview', t('An Airtable update could not be written'), n => t('{n} Airtable updates could not be written', { n }));
  const stale = c.stale_figures?.n ?? 0;
  if (stale) out.push({ key: 'stale_figures', page: 'roster', text: stale === 1 ? t('One creator’s figures are over 90 days old') : t('{n} creators’ figures are over 90 days old', { n: stale }), days: 0, tone: 'waiting' });
  const rank = (t: TodayItem) => (t.tone === 'late' ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b));
}

// ── Presence ─────────────────────────────────────────────────────────────────
export interface Present {
  user_id: string; full_name: string; page: string; record_id: string | null; seen_at: string;
  /** Live presence only (058); the touch_presence fallback leaves these out. */
  avatar_url?: string | null; title?: string | null; status?: 'active' | 'away';
}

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
  application_received: tk('application received'), creator_approved: tk('approval'), info_requested: tk('request for more information'),
  application_declined: tk('decision'), campaign_invite: tk('campaign invitation'), campaign_confirmed: tk('campaign confirmation'),
  revision_requested: tk('revision request'), content_approved: tk('content approval'), analytics_verified: tk('figures verified'),
  analytics_needs_update: tk('figures need updating'), payment_paid: tk('payment sent'),
};

const STATUS_WORDS: Record<string, string> = {
  under_review: tk('moved to under review'), needs_more_info: tk('asked for more information'), rejected: tk('declined'),
  approved: tk('approved'), pending: tk('moved back to pending'), accepted: tk('accepted'), info_requested: tk('asked for a clearer screenshot'),
  revision_requested: tk('asked for changes'), answered: tk('answered'), closed: tk('closed'), in_progress: tk('picked up'),
  owed: tk('marked owed'), scheduled: tk('scheduled'), sent: tk('marked sent'), failed: tk('marked failed'), cancelled: tk('cancelled'),
  new: tk('reopened'), seen: tk('marked seen'), resolved: tk('resolved'), shortlisted: tk('shortlisted'), selected: tk('selected'),
  declined: tk('declined'), verified: tk('verified'), needs_update: tk('marked as needing an update'),
};

const ENTITY_WORDS: Record<string, string> = {
  application: tk('Application'), creator: tk('Account'), content: tk('Content'), evidence: tk('Screenshot'), growth_request: tk('Growth request'),
  payout: tk('Payout'), campaign_creator: tk('Campaign place'), bug: tk('Fault report'), profile: tk('Profile'), email: tk('Email'),
};

/** One timeline row as a sentence staff can read at a glance. */
export function describeTimeline(e: Pick<TimelineEntry, 'kind' | 'detail'>): string {
  const d = e.detail ?? {};
  switch (e.kind) {
    case 'application.submitted':  return t('Submitted an application');
    case 'application.activated':  return t('Account created from the application');
    case 'content.submitted':      return d.version > 1 ? t('Submitted content (version {version})', { version: d.version }) : t('Submitted content');
    case 'evidence.submitted':     return d.platform ? t('Uploaded {platform} screenshots', { platform: d.platform }) : t('Uploaded screenshots');
    case 'growth_request.asked':   return d.kind ? t('Asked for help with {kind}', { kind: String(d.kind).replace(/_/g, ' ') }) : t('Asked for help');
    case 'campaign.added':         return d.brand ? t('Added to {title} for {brand}', { title: d.title ?? t('a campaign'), brand: d.brand }) : t('Added to {title}', { title: d.title ?? t('a campaign') });
    case 'email.resent':           return t('Email queued to send again');
  }
  if (e.kind.startsWith('email.')) {
    const what = TEMPLATE_NAMES[d.template] ? t(TEMPLATE_NAMES[d.template]) : t('an email');
    const status = e.kind.slice(6);
    return status === 'sent' ? t('Emailed: {what}', { what }) : status === 'dead' || status === 'failed' ? t('Email not delivered: {what}', { what }) : t('Email queued: {what}', { what });
  }
  const [entity, verb, value] = e.kind.split('.');
  const noun = ENTITY_WORDS[entity] ? t(ENTITY_WORDS[entity]) : entity.replace(/_/g, ' ');
  if (verb === 'deleted') return t('{noun} deleted', { noun });
  if ((verb === 'status' || verb === 'state') && value) return t('{noun} {change}', { noun, change: STATUS_WORDS[value] ? t(STATUS_WORDS[value]) : value.replace(/_/g, ' ') });
  if (verb === 'stage' && value) return t('{noun} moved to {stage}', { noun, stage: value.replace(/_/g, ' ') });
  const changed = Object.keys(d.to ?? {}).map(k => k.replace(/_/g, ' '));
  return changed.length ? t('{noun}: {fields} changed', { noun, fields: changed.join(', ') }) : t('{noun} updated', { noun });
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
  if (error) throw new Error(t('That reply could not be saved. Try again.'));
  return data as SavedReply;
}

export async function deleteReply(id: string): Promise<void> {
  const { error } = await supabase.from('saved_replies').delete().eq('id', id);
  if (error) throw new Error(t('That reply could not be removed. Try again.'));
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
  if (error) throw new Error(t('That email could not be queued again. Try again.'));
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
  if (error) throw new Error(t('That update could not be queued again. Try again.'));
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
  if (r.kind === 'creator_status') return t('Status → {status}', { status: r.payload.status });
  if (r.kind === 'creator_next_action') return t('Next Action filled');
  return t('Signal status → {value}', { value: r.payload.value });
}
