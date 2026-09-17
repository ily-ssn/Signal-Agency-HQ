/**
 * Signal Agency — Supabase data layer
 *
 * Every exported function first checks `isSupabaseConfigured`.
 * When Supabase is not configured (no env vars), functions return
 * empty arrays / null so the UI shows proper empty states.
 */

import { supabase, isSupabaseConfigured } from './supabaseClient';
import type {
  Profile, Deal, Brand, Program, Module, Lesson,
  AppNotification, Message, GrowthDataPoint, HealthFlag,
  Opportunity, Resource, Assignment, PendingRegistration,
  AuditEntry, Brief, ContentApproval, UserRole,
} from '../types';
import type { OpportunityInterest } from './opportunities';
// ─────────────────────────────────────────────────────────────────────────────
//  Profiles
// ─────────────────────────────────────────────────────────────────────────────

export async function getProfile(userId: string): Promise<Profile | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) { console.error('[db] getProfile:', error.message); return null; }
  return data as Profile;
}

export async function getCreators(managerId?: string): Promise<Profile[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase.from('creator_roster').select('*');
  if (managerId) query = query.eq('manager_id', managerId);
  const { data, error } = await query;
  if (error) { console.error('[db] getCreators:', error.message); return []; }
  return (data ?? []) as Profile[];
}

export async function updateProfile(
  userId: string,
  updates: Partial<Omit<Profile, 'id'>>
): Promise<boolean> {
  if (!isSupabaseConfigured) return true; // demo: silently succeed
  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId);
  if (error) { console.error('[db] updateProfile:', error.message); return false; }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Deals
// ─────────────────────────────────────────────────────────────────────────────

export async function getDeals(options?: {
  creatorId?: string;
  stage?: Deal['stage'];
  limit?: number;
}): Promise<Deal[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from('pipeline_summary')
    .select('*')
    .order('created_at', { ascending: false });

  if (options?.creatorId) {
    query = query.contains('creator_ids', [options.creatorId]);
  }
  if (options?.stage) {
    query = query.eq('stage', options.stage);
  }
  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;
  if (error) { console.error('[db] getDeals:', error.message); return []; }
  return (data ?? []) as unknown as Deal[];
}

export async function getDeal(dealId: string): Promise<Deal | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('pipeline_summary')
    .select('*')
    .eq('id', dealId)
    .single();
  if (error) { console.error('[db] getDeal:', error.message); return null; }
  return data as unknown as Deal;
}

export async function createDeal(
  deal: Omit<Deal, 'id' | 'creator_payout' | 'created_at'>,
  creatorIds: string[]
): Promise<string | null> {
  if (!isSupabaseConfigured) return 'demo-deal-' + Date.now();

  const { data, error } = await supabase
    .from('deals')
    .insert({
      brand_name: deal.brand_name,
      brand_logo: deal.brand_logo,
      title: deal.title,
      stage: deal.stage,
      deal_value: deal.deal_value,
      agency_commission_pct: deal.agency_commission_pct,
      deliverables: deal.deliverables,
      platform: deal.platform,
      deadline: deal.deadline,
      notes: deal.notes,
    })
    .select('id')
    .single();

  if (error || !data) { console.error('[db] createDeal:', error?.message); return null; }

  if (creatorIds.length > 0) {
    const { error: linkError } = await supabase.from('deal_creators').insert(
      creatorIds.map(cid => ({ deal_id: data.id, creator_id: cid }))
    );
    if (linkError) console.error('[db] createDeal link creators:', linkError.message);
  }

  return data.id;
}

export async function updateDealStage(
  dealId: string,
  stage: Deal['stage']
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  const { error } = await supabase
    .from('deals')
    .update({ stage })
    .eq('id', dealId);
  if (error) { console.error('[db] updateDealStage:', error.message); return false; }

  // Notify all creators linked to this deal
  const { data: links } = await supabase
    .from('deal_creators')
    .select('creator_id, deal:deals(brand_name)')
    .eq('deal_id', dealId);

  if (links?.length) {
    const brandName = (links[0] as any).deal?.brand_name ?? 'A brand';
    const stageLabels: Record<string, string> = {
      contracted: 'Contracted', brief_delivered: 'Brief Delivered',
      content_due: 'Content Due', in_review: 'In Review',
      live: 'Live', completed: 'Completed', closed: 'Closed',
    };
    const label = stageLabels[stage] ?? stage;
    await Promise.all(links.map((l: any) =>
      createNotification({
        user_id: l.creator_id,
        type: 'deal',
        subtype: 'deal_update',
        title: `Deal Update — ${brandName}`,
        message: `Your campaign has moved to: ${label}`,
        is_read: false,
      })
    ));
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Brands
// ─────────────────────────────────────────────────────────────────────────────

export async function getBrands(): Promise<Brand[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .order('name');
  if (error) { console.error('[db] getBrands:', error.message); return []; }
  return (data ?? []) as Brand[];
}

export async function createBrand(brand: Omit<Brand, 'id' | 'created_at'>): Promise<string | null> {
  if (!isSupabaseConfigured) return 'demo-brand-' + Date.now();
  const { data, error } = await supabase.from('brands').insert(brand).select('id').single();
  if (error) { console.error('[db] createBrand:', error.message); return null; }
  return data.id;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Notifications
// ─────────────────────────────────────────────────────────────────────────────

export async function getNotifications(
  userId: string,
  limit = 30
): Promise<AppNotification[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) { console.error('[db] getNotifications:', error.message); return []; }
  return (data ?? []) as AppNotification[];
}

export async function markNotificationsRead(
  userId: string,
  notifIds?: string[]
): Promise<void> {
  if (!isSupabaseConfigured) return;
  let query = supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId);
  if (notifIds?.length) query = query.in('id', notifIds);
  const { error } = await query;
  if (error) console.error('[db] markNotificationsRead:', error.message);
}

export async function createNotification(
  notif: Omit<AppNotification, 'id' | 'created_at'>
): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('notifications').insert(notif);
  if (error) console.error('[db] createNotification:', error.message);
}

// Subscribe to real-time notifications for a user
export function subscribeToNotifications(
  userId: string,
  onNew: (notif: AppNotification) => void
) {
  if (!isSupabaseConfigured) return () => {};

  const channel = supabase
    .channel(`notifications:${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      (payload: { new: unknown }) => onNew(payload.new as AppNotification)
    )
    .subscribe();

  return () => { supabase.removeChannel(channel); };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Messages / Comms
// ─────────────────────────────────────────────────────────────────────────────

export async function getMessages(userId: string, limit = 50): Promise<Message[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('comms_messages')
    .select('*, sender:profiles!sender_id(full_name, role)')
    .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) { console.error('[db] getMessages:', error.message); return []; }
  return (data ?? []) as unknown as Message[];
}

export async function sendMessage(
  senderId: string,
  recipientId: string,
  body: string,
  aiSuggested = false
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  const { error } = await supabase.from('comms_messages').insert({
    sender_id: senderId,
    recipient_id: recipientId,
    body,
    ai_suggested: aiSuggested,
  });
  if (error) { console.error('[db] sendMessage:', error.message); return false; }
  return true;
}

export function subscribeToMessages(
  userId: string,
  onNew: (msg: Message) => void
) {
  if (!isSupabaseConfigured) return () => {};

  const channel = supabase
    .channel(`comms:${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'comms_messages',
        filter: `recipient_id=eq.${userId}`,
      },
      (payload: { new: unknown }) => onNew(payload.new as Message)
    )
    .subscribe();

  return () => { supabase.removeChannel(channel); };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Growth
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The creator's own follower/engagement series.
 *
 * The standalone growth and campaign-analytics PAGES are gone, but the home
 * screen still summarises this, so the query stays.
 */
export async function getGrowthData(
  creatorId: string,
  days = 30
): Promise<GrowthDataPoint[]> {
  if (!isSupabaseConfigured) return [];
  const since = new Date();
  since.setDate(since.getDate() - days);
  const { data, error } = await supabase
    .from('growth_data')
    .select('*')
    .eq('creator_id', creatorId)
    .gte('date', since.toISOString().split('T')[0])
    .order('date');
  if (error) { console.error('[db] getGrowthData:', error.message); return []; }
  return (data ?? []) as GrowthDataPoint[];
}

// ─────────────────────────────────────────────────────────────────────────────
//  Opportunities
// ─────────────────────────────────────────────────────────────────────────────

export async function getOpportunities(
  creatorId?: string
): Promise<Opportunity[]> {
  if (!isSupabaseConfigured) return [];
  // opportunity_feed = canonical opportunities + provenance display fields
  // (posted_by_name, on_behalf_of_brand_name, brand_logo_url). RLS on the
  // base table still applies (security_invoker view), so creators only
  // receive published rows they are eligible to see.
  //
  // Three requests total regardless of how many opportunities come back —
  // no per-card brand or interest lookup (no N+1).
  const [feedRes, interestRes, inviteRes] = await Promise.all([
    supabase.from('opportunity_feed').select('*').order('deadline'),
    creatorId
      ? supabase.from('opportunity_interests').select('*').eq('creator_id', creatorId)
      : Promise.resolve({ data: [], error: null } as const),
    creatorId
      ? supabase.from('opportunity_invitations').select('opportunity_id, created_at').eq('creator_id', creatorId)
      : Promise.resolve({ data: [], error: null } as const),
  ]);

  if (feedRes.error) {
    // Fallback for databases that haven't run migration 005/006 yet
    const { data, error } = await supabase.from('opportunities').select('*').order('deadline');
    if (error) { console.error('[db] getOpportunities:', error.message); return []; }
    return (data ?? []) as Opportunity[];
  }

  const interests = new Map<string, OpportunityInterest>(
    ((interestRes.data ?? []) as OpportunityInterest[]).map(r => [r.opportunity_id, r])
  );
  const invites = new Map<string, string>(
    ((inviteRes.data ?? []) as Array<{ opportunity_id: string; created_at: string }>)
      .map(r => [r.opportunity_id, r.created_at])
  );

  return (feedRes.data ?? []).map((o: Opportunity) => {
    const interest = interests.get(o.id) ?? null;
    return {
      ...o,
      interest,
      // Kept for existing callers (Creator Home preview, priority engine):
      // "has expressed interest" means an active interest, not a pass.
      has_expressed_interest: interest?.status === 'interested' || interest?.status === 'selected',
      is_invited: invites.has(o.id),
      invited_at: invites.get(o.id) ?? null,
    };
  });
}

/**
 * A single opportunity by id, with this creator's interest + invitation.
 * Authorization is the database's job: RLS returns no row if the creator is
 * not entitled to see it, so knowing an id is never enough.
 */
export async function getOpportunityById(
  opportunityId: string,
  creatorId?: string,
): Promise<Opportunity | null> {
  if (!isSupabaseConfigured) return null;
  const [feedRes, interestRes, inviteRes] = await Promise.all([
    supabase.from('opportunity_feed').select('*').eq('id', opportunityId).maybeSingle(),
    creatorId
      ? supabase.from('opportunity_interests').select('*')
          .eq('creator_id', creatorId).eq('opportunity_id', opportunityId).maybeSingle()
      : Promise.resolve({ data: null, error: null } as const),
    creatorId
      ? supabase.from('opportunity_invitations').select('created_at')
          .eq('creator_id', creatorId).eq('opportunity_id', opportunityId).maybeSingle()
      : Promise.resolve({ data: null, error: null } as const),
  ]);

  if (feedRes.error) { console.error('[db] getOpportunityById:', feedRes.error.message); return null; }
  if (!feedRes.data) return null; // not found OR not authorised — same answer

  const interest = (interestRes.data ?? null) as OpportunityInterest | null;
  return {
    ...(feedRes.data as Opportunity),
    interest,
    has_expressed_interest: interest?.status === 'interested' || interest?.status === 'selected',
    is_invited: !!inviteRes.data,
    invited_at: (inviteRes.data as { created_at?: string } | null)?.created_at ?? null,
  };
}

/**
 * Record (or change) a creator's interest. Idempotent by construction: the
 * table's composite primary key (opportunity_id, creator_id) means repeated
 * clicks, double submits and multiple tabs can only ever update one row.
 *
 * Creators may author 'interested', 'declined' and 'withdrawn' only —
 * selection outcomes are staff-authored and rejected by RLS here.
 */
export async function setOpportunityInterest(
  opportunityId: string,
  creator: Profile,
  status: 'interested' | 'declined' | 'withdrawn',
  declineReason?: string | null,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: false, reason: 'Not connected to the Signal database.' };

  const { data, error } = await supabase
    .from('opportunity_interests')
    .upsert({
      opportunity_id: opportunityId,
      creator_id: creator.id,
      status,
      decline_reason: status === 'declined' ? (declineReason ?? null) : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'opportunity_id,creator_id' })
    .select('opportunity_id');

  if (error) {
    console.error('[db] setOpportunityInterest:', error.message);
    return { ok: false, reason: error.message };
  }
  // RLS refusals affect zero rows without raising — treat that as denial
  if (!data || data.length === 0) {
    return { ok: false, reason: 'This opportunity is no longer accepting responses.' };
  }

  await writeAudit({
    actor_id: creator.id,
    actor_role: creator.role,
    action: status === 'interested' ? 'creator_interest_submitted'
      : status === 'declined' ? 'creator_declined' : 'creator_interest_withdrawn',
    entity_type: 'opportunity',
    entity_id: opportunityId,
    new_value: { status, ...(declineReason ? { decline_reason: declineReason } : {}) },
  });

  return { ok: true };
}

// ── Audit trail ───────────────────────────────────────────────

export async function writeAudit(entry: AuditEntry): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('audit_log').insert({
    actor_id: entry.actor_id,
    actor_role: entry.actor_role ?? null,
    action: entry.action,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id ?? null,
    previous_value: entry.previous_value ?? null,
    new_value: entry.new_value ?? null,
    reason: entry.reason ?? null,
  });
  if (error) console.error('[db] writeAudit:', error.message);
}

// ── Opportunity creation (staff / future brand portal) ────────
// ONE canonical entity with real provenance relationships. A Signal staff
// member posting for a brand sets on_behalf_of; a future brand user posts
// with their own brand_id (RLS "brand insert own" already permits it).

export async function createOpportunity(
  input: {
    title: string;
    description?: string;
    brand_id?: string | null;
    brand_name: string;
    created_on_behalf_of_brand_id?: string | null;
    platform?: Opportunity['platform'];
    pay_min?: number;
    pay_max?: number;
    currency?: string;
    deadline: string;               // response deadline (YYYY-MM-DD)
    campaign_start?: string | null;
    campaign_end?: string | null;
    visibility?: Opportunity['visibility'];
    status?: Opportunity['status'];
    spots_available?: number;
  },
  actor: Profile,
): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const row = {
    title: input.title,
    description: input.description ?? null,
    brand_id: input.brand_id ?? null,
    brand_name: input.brand_name,
    created_on_behalf_of_brand_id: input.created_on_behalf_of_brand_id ?? null,
    platform: input.platform ?? 'multi',
    pay_min: input.pay_min ?? 0,
    pay_max: input.pay_max ?? 0,
    currency: (input.currency ?? 'GBP').toUpperCase(),
    deadline: input.deadline,
    campaign_start: input.campaign_start ?? null,
    campaign_end: input.campaign_end ?? null,
    visibility: input.visibility ?? 'roster',
    status: input.status ?? 'published',
    published_at: (input.status ?? 'published') === 'published' ? new Date().toISOString() : null,
    spots_available: input.spots_available ?? 1,
    created_by: actor.id,
    created_by_role: actor.role,
  };
  const { data, error } = await supabase.from('opportunities').insert(row).select('id').single();
  if (error || !data) { console.error('[db] createOpportunity:', error?.message); return null; }
  await writeAudit({
    actor_id: actor.id,
    actor_role: actor.role,
    action: 'opportunity.create',
    entity_type: 'opportunity',
    entity_id: data.id,
    new_value: row as unknown as Record<string, unknown>,
  });
  return data.id;
}

/**
 * Invite a specific creator to an opportunity (Signal staff / brand members).
 *
 * Authorization is enforced by RLS on opportunity_invitations — staff, or a
 * member of the owning brand. This is not an admin bypass: an unauthorized
 * caller's insert is refused by Postgres, not hidden by the UI.
 *
 * Also raises the creator-facing notification, which deep-links straight to
 * the opportunity. Direct invitations are the one notification Stage 2 sends.
 */
export async function inviteCreatorToOpportunity(
  opportunityId: string,
  creatorId: string,
  actor: Profile,
  message?: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: false, reason: 'Not connected to the Signal database.' };

  const { data, error } = await supabase
    .from('opportunity_invitations')
    .upsert({
      opportunity_id: opportunityId,
      creator_id: creatorId,
      invited_by: actor.id,
      message: message ?? null,
    }, { onConflict: 'opportunity_id,creator_id' })
    .select('opportunity_id');

  if (error) {
    console.error('[db] inviteCreatorToOpportunity:', error.message);
    return { ok: false, reason: error.message };
  }
  if (!data || data.length === 0) {
    return { ok: false, reason: 'You do not have permission to invite creators to this opportunity.' };
  }

  // Look up the opportunity for the notification copy. RLS applies, so this
  // only succeeds for a caller who may already read it.
  const { data: opp } = await supabase
    .from('opportunities')
    .select('title, brand_name')
    .eq('id', opportunityId)
    .maybeSingle();

  await createNotification({
    user_id: creatorId,
    type: 'deal',
    subtype: 'opportunity_invite',
    title: opp?.brand_name ? `${opp.brand_name} invited you` : 'You have a new invitation',
    message: opp?.title ? `You've been invited to ${opp.title}.` : 'A brand has invited you to a campaign.',
    is_read: false,
    priority: 'high',
    action_label: 'View opportunity',
    action_page: 'opportunities',
    // Consumed by the notification deep link to open this exact opportunity
    metadata: { opportunity_id: opportunityId },
  });

  await writeAudit({
    actor_id: actor.id,
    actor_role: actor.role,
    action: 'creator_invited',
    entity_type: 'opportunity',
    entity_id: opportunityId,
    new_value: { creator_id: creatorId },
  });

  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Assignments
// ─────────────────────────────────────────────────────────────────────────────

export async function getAssignments(creatorId: string): Promise<Assignment[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('assignments')
    .select('*, lesson:training_lessons(title)')
    .eq('creator_id', creatorId)
    .order('submitted_at', { ascending: false });
  if (error) { console.error('[db] getAssignments:', error.message); return []; }
  return (data ?? []).map(a => ({
    ...a,
    lesson_title: (a.lesson as { title: string })?.title ?? '',
  })) as Assignment[];
}

// ─────────────────────────────────────────────────────────────────────────────
//  Registration approval workflow
// ─────────────────────────────────────────────────────────────────────────────


export async function getPendingRegistrations(): Promise<PendingRegistration[]> {
  if (!isSupabaseConfigured) return [];

  // Pull both tables in parallel — pending_registrations is the audit trail,
  // but creators whose row was lost / never created still show in profiles.
  const [regRes, profRes] = await Promise.all([
    supabase
      .from('pending_registrations')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, full_name, email, instagram_handle, tiktok_handle, youtube_handle, approval_status, joined_at')
      .eq('role', 'creator')
      .in('approval_status', ['pending', 'rejected'])
      .order('joined_at', { ascending: false }),
  ]);

  if (regRes.error) console.error('[db] getPendingRegistrations regs:', regRes.error.message);
  if (profRes.error) console.error('[db] getPendingRegistrations profiles:', profRes.error.message);

  const regs = (regRes.data ?? []) as PendingRegistration[];
  const knownUserIds = new Set(regs.map(r => r.user_id).filter(Boolean) as string[]);

  // Synthesise PendingRegistration rows for profiles not already in the audit table
  const synthetic: PendingRegistration[] = ((profRes.data ?? []) as Profile[])
    .filter(p => !knownUserIds.has(p.id))
    .map(p => ({
      id: `profile-${p.id}`,
      user_id: p.id,
      email: p.email,
      full_name: p.full_name,
      instagram_handle: p.instagram_handle ?? null,
      tiktok_handle: p.tiktok_handle ?? null,
      youtube_handle: p.youtube_handle ?? null,
      primary_platform: null,
      oauth_provider: 'email' as const,
      status: (p.approval_status ?? 'pending') as PendingRegistration['status'],
      review_notes: null,
      created_at: p.joined_at ?? new Date().toISOString(),
      reviewed_at: null,
      reviewed_by: null,
    }));

  return [...regs, ...synthetic];
}

export async function createPendingRegistration(
  reg: Omit<PendingRegistration, 'id' | 'created_at' | 'status'>,
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  const { error } = await supabase
    .from('pending_registrations')
    .upsert({ ...reg, status: 'pending' }, { onConflict: 'email' });
  if (error) { console.error('[db] createPendingRegistration:', error.message); return false; }
  return true;
}

// Result of a review action. `reason` is safe to show to staff — it
// explains WHY the database refused, instead of a bare "failed".
// (Flat shape rather than a discriminated union: this project compiles
// without strictNullChecks, where union narrowing on `ok` doesn't work.)
export interface ReviewResult { ok: boolean; reason?: string }

const NOT_STAFF_REASON =
  'The database refused this change because your Supabase account is not staff. ' +
  "Your profile row's role must be owner, admin or ops — being allow-listed in the app " +
  'only grants access to the portal UI, not database permissions.';

// Postgres refuses at the GRANT layer before any RLS policy is consulted, so
// this is NOT a "you aren't staff" problem and must not be reported as one.
function explainWriteFailure(message: string): string {
  if (/permission denied for table/i.test(message)) {
    return 'The database has not granted this app permission to write to that table. ' +
      'Run migration 009_restore_table_grants.sql in the Supabase SQL editor.';
  }
  if (/row-level security|violates row-level/i.test(message)) return NOT_STAFF_REASON;
  return message;
}

export async function approveRegistration(
  registrationId: string,
  userId: string | null,
  reviewedBy: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  if (!userId) return { ok: false, reason: 'This registration has no linked account to approve.' };

  // Update profiles FIRST — this is the critical operation that unlocks access.
  // `.select()` matters: an UPDATE blocked by RLS affects zero rows WITHOUT
  // raising an error, so without this the UI reported success while nothing
  // changed. Zero returned rows therefore means "permission denied".
  const { data, error: profError } = await supabase
    .from('profiles')
    .update({ approval_status: 'approved', approved_at: new Date().toISOString() })
    .eq('id', userId)
    .select('id');

  if (profError) {
    console.error('[db] approveRegistration profile:', profError.message);
    return { ok: false, reason: explainWriteFailure(profError.message) };
  }
  if (!data || data.length === 0) {
    console.error('[db] approveRegistration: 0 rows updated (RLS denied)');
    return { ok: false, reason: NOT_STAFF_REASON };
  }

  // Update pending_registrations as audit trail (non-critical, don't block on failure).
  // Synthetic rows use a `profile-<uuid>` id and have no row here — skip those.
  if (!registrationId.startsWith('profile-')) {
    const { error: regError } = await supabase
      .from('pending_registrations')
      .update({ status: 'approved', reviewed_at: new Date().toISOString() })
      .eq('id', registrationId);
    if (regError) console.error('[db] approveRegistration reg record:', regError.message);
  }

  return { ok: true };
}

export async function rejectRegistration(
  registrationId: string,
  userId: string | null,
  reviewedBy: string,
  notes?: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  if (!userId) return { ok: false, reason: 'This registration has no linked account to reject.' };

  // See approveRegistration for why `.select()` is required here.
  const { data, error: profError } = await supabase
    .from('profiles')
    .update({ approval_status: 'rejected' })
    .eq('id', userId)
    .select('id');

  if (profError) {
    console.error('[db] rejectRegistration profile:', profError.message);
    return { ok: false, reason: explainWriteFailure(profError.message) };
  }
  if (!data || data.length === 0) {
    console.error('[db] rejectRegistration: 0 rows updated (RLS denied)');
    return { ok: false, reason: NOT_STAFF_REASON };
  }

  // Audit trail — non-blocking; synthetic rows have no pending_registrations row
  if (!registrationId.startsWith('profile-')) {
    const { error: regError } = await supabase
      .from('pending_registrations')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString(), review_notes: notes ?? null })
      .eq('id', registrationId);
    if (regError) console.error('[db] rejectRegistration reg record:', regError.message);
  }
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Invite Codes
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Invite code check. Goes through a SECURITY DEFINER function so the codes
 * table stays unreadable — a client that could SELECT it could enumerate
 * every valid code.
 *
 * Distinguishes "wrong code" from "couldn't check", because collapsing both
 * into false told a creator their valid code was invalid whenever the table
 * was unreachable.
 */

// Invite codes were retired in migration 012: registration is gated by
// approve/reject instead. validateInviteCode / useInviteCode are gone with
// the gate. The TABLE survives as a record of who was invited; nothing reads
// it.

// ─────────────────────────────────────────────────────────────────────────────
//  Profile creation
// ─────────────────────────────────────────────────────────────────────────────

export async function createPendingProfile(authUserId: string, reg: {
  full_name: string;
  email: string;
  instagram_handle?: string;
  tiktok_handle?: string;
  youtube_handle?: string;
  niche?: string;
}): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: false, reason: 'Not connected to the Signal database.' };
  const username = reg.email.split('@')[0].replace(/[^a-z0-9]/gi, '').toLowerCase() + Math.floor(Math.random() * 9000 + 1000);
  const { error } = await supabase.from('profiles').upsert({
    id: authUserId,
    username,
    full_name: reg.full_name,
    email: reg.email,
    role: 'creator',
    approval_status: 'pending',
    instagram_handle: reg.instagram_handle ?? null,
    tiktok_handle: reg.tiktok_handle ?? null,
    youtube_handle: reg.youtube_handle ?? null,
    niche: reg.niche ?? null,
    joined_at: new Date().toISOString(),
  });
  if (error) {
    console.error('[db] createPendingProfile:', error.message);
    return { ok: false, reason: explainWriteFailure(error.message) };
  }
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Creator Command Center — home aggregation
//  One parallel fetch over canonical entities. The Home page is a
//  projection of operational data; nothing here duplicates records.
// ─────────────────────────────────────────────────────────────────────────────

export async function getCreatorBriefs(creatorId: string): Promise<Brief[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('briefs')
    .select('*')
    .eq('creator_id', creatorId)
    .in('status', ['sent', 'approved'])
    .order('deadline', { ascending: true, nullsFirst: false });
  if (error) { console.error('[db] getCreatorBriefs:', error.message); return []; }
  return (data ?? []) as Brief[];
}

export async function getCreatorApprovals(creatorId: string): Promise<ContentApproval[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('content_approvals')
    .select('*')
    .eq('creator_id', creatorId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) { console.error('[db] getCreatorApprovals:', error.message); return []; }
  return (data ?? []) as ContentApproval[];
}

export interface CreatorHomeData {
  deals: Deal[];
  briefs: Brief[];
  approvals: ContentApproval[];
  opportunities: Opportunity[];
  notifications: AppNotification[];
  growth: GrowthDataPoint[];
  errors: { [K in 'deals' | 'briefs' | 'approvals' | 'opportunities' | 'notifications' | 'growth']?: boolean };
}

/**
 * Everything Creator Home needs, in parallel, module-isolated.
 * A failed module returns [] and is flagged in `errors` so the UI can show
 * a per-module fallback instead of crashing the whole page.
 */
export async function getCreatorHome(creatorId: string): Promise<CreatorHomeData> {
  const settle = async <T,>(p: Promise<T>): Promise<[T | null, boolean]> => {
    try { return [await p, false]; }
    catch (e) { console.error('[db] getCreatorHome module:', e); return [null, true]; }
  };

  const [
    [deals, dealsErr],
    [briefs, briefsErr],
    [approvals, approvalsErr],
    [opportunities, oppsErr],
    [notifications, notifsErr],
    [growth, growthErr],
  ] = await Promise.all([
    settle(getDeals({ creatorId })),
    settle(getCreatorBriefs(creatorId)),
    settle(getCreatorApprovals(creatorId)),
    settle(getOpportunities(creatorId)),
    settle(getNotifications(creatorId, 8)),
    settle(getGrowthData(creatorId, 30)),
  ]);

  return {
    deals: deals ?? [],
    briefs: briefs ?? [],
    approvals: approvals ?? [],
    opportunities: opportunities ?? [],
    notifications: notifications ?? [],
    growth: growth ?? [],
    errors: {
      ...(dealsErr && { deals: true }),
      ...(briefsErr && { briefs: true }),
      ...(approvalsErr && { approvals: true }),
      ...(oppsErr && { opportunities: true }),
      ...(notifsErr && { notifications: true }),
      ...(growthErr && { growth: true }),
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Support
//
//  Creators talk to "Signal Support", not to a named person. One thread per
//  creator, keyed by the creator's own id, so a conversation is found by whose
//  it is rather than by scanning for a shared thread_id. Whichever staff
//  member replies, the creator sees Support — the roster is not a directory
//  and a creator should not learn who is on shift.
// ─────────────────────────────────────────────────────────────────────────────

export interface SupportMessage {
  id: string;
  body: string;
  created_at: string;
  /** True when Signal sent it; false when the creator did. */
  from_support: boolean;
  is_read: boolean;
}

export interface SupportThread {
  creator_id: string;
  creator_name: string;
  creator_avatar: string | null;
  last_body: string;
  last_at: string;
  /** Unread messages FROM the creator, i.e. what staff still owe a reply to. */
  unread: number;
}

/** The staff account a creator's messages are addressed to. */
export async function getSupportRecipientId(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  // Owner first, then any staff: a message must never be addressed to nobody,
  // and the owner is the account guaranteed to exist.
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role')
    .in('role', ['owner', 'admin', 'ops'])
    .order('role', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) { console.error('[db] getSupportRecipientId:', error.message); return null; }
  return (data as { id: string } | null)?.id ?? null;
}

/** One creator's whole conversation with Support, oldest first. */
export async function getSupportThread(creatorId: string): Promise<SupportMessage[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('comms_messages')
    .select('id, body, created_at, is_read, sender_id')
    .eq('thread_id', creatorId)
    .order('created_at', { ascending: true });
  if (error) { console.error('[db] getSupportThread:', error.message); return []; }
  return ((data ?? []) as Array<{ id: string; body: string; created_at: string; is_read: boolean; sender_id: string }>)
    .map(m => ({
      id: m.id,
      body: m.body,
      created_at: m.created_at,
      is_read: m.is_read,
      from_support: m.sender_id !== creatorId,
    }));
}

/**
 * Send into a creator's support thread.
 *
 * `creatorId` names the THREAD, which is not the same as the recipient: when
 * staff reply, the creator is the recipient; when a creator writes, Support
 * is. Getting these the wrong way round is how a message ends up addressed to
 * its own sender, so the caller states the thread and this works out the rest.
 */
export async function sendSupportMessage(
  creatorId: string,
  senderId: string,
  body: string,
): Promise<boolean> {
  const text = body.trim();
  if (!text) return false;
  if (!isSupabaseConfigured) return true;

  const fromCreator = senderId === creatorId;
  const recipientId = fromCreator ? await getSupportRecipientId() : creatorId;
  if (!recipientId) {
    console.error('[db] sendSupportMessage: no support account to address');
    return false;
  }

  const { error } = await supabase.from('comms_messages').insert({
    thread_id: creatorId,
    sender_id: senderId,
    recipient_id: recipientId,
    body: text,
  });
  if (error) { console.error('[db] sendSupportMessage:', error.message); return false; }
  return true;
}

/** Every creator conversation, most recently active first. Staff only. */
export async function listSupportThreads(): Promise<SupportThread[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('comms_messages')
    .select('thread_id, body, created_at, is_read, sender_id, creator:profiles!thread_id(full_name, avatar_url)')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) { console.error('[db] listSupportThreads:', error.message); return []; }

  const byThread = new Map<string, SupportThread>();
  for (const row of (data ?? []) as any[]) {
    const id = row.thread_id as string;
    const fromCreator = row.sender_id === id;
    const existing = byThread.get(id);
    if (!existing) {
      byThread.set(id, {
        creator_id: id,
        creator_name: row.creator?.full_name ?? 'Creator',
        creator_avatar: row.creator?.avatar_url ?? null,
        last_body: row.body,
        last_at: row.created_at,
        unread: fromCreator && !row.is_read ? 1 : 0,
      });
    } else if (fromCreator && !row.is_read) {
      existing.unread += 1;
    }
  }
  return [...byThread.values()];
}

/** Mark the other side's messages in a thread as read. */
export async function markSupportThreadRead(creatorId: string, viewerId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase
    .from('comms_messages')
    .update({ is_read: true })
    .eq('thread_id', creatorId)
    .neq('sender_id', viewerId)
    .eq('is_read', false);
  if (error) console.error('[db] markSupportThreadRead:', error.message);
}

/** New messages in one creator's thread, live. */
export function subscribeToSupportThread(creatorId: string, onNew: () => void) {
  if (!isSupabaseConfigured) return () => {};
  const channel = supabase
    .channel(`support:${creatorId}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'comms_messages', filter: `thread_id=eq.${creatorId}` },
      () => onNew())
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Team
// ─────────────────────────────────────────────────────────────────────────────

export interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
  last_active: string | null;
  joined_at: string | null;
}

/** Everyone with a staff role. */
export async function getTeam(): Promise<TeamMember[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, avatar_url, last_active, joined_at')
    .in('role', ['owner', 'admin', 'ops'])
    .order('role', { ascending: true });
  if (error) { console.error('[db] getTeam:', error.message); return []; }
  return (data ?? []) as TeamMember[];
}

/**
 * Take someone off the team.
 *
 * A demotion to 'creator', not a delete: their messages, approvals and audit
 * rows must survive, or the record of who approved whom leaves with them.
 * The database decides whether the caller may do this — see
 * remove_team_member in migration 012 — so a tampered client gets an error
 * rather than an outcome.
 */
export async function removeTeamMember(targetId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('remove_team_member', { target_uuid: targetId });
  if (error) {
    console.error('[db] removeTeamMember:', error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Content review
//
//  Submit → review → revise. A revision is a NEW row rather than an edit of
//  the rejected one, so what was actually submitted each time survives —
//  which is the whole point of having a record of it.
// ─────────────────────────────────────────────────────────────────────────────

/** A submission with the brief and creator it belongs to, for the staff queue. */
export interface ReviewItem extends ContentApproval {
  brief_title: string | null;
  brief_deadline: string | null;
  creator_name: string;
  creator_avatar: string | null;
}

/**
 * Submit work against a brief.
 *
 * Status is not a parameter. A submission is always pending and always
 * unreviewed — migration 014 enforces the same thing in the database, because
 * a creator who can choose their own status can approve their own work.
 */
export async function submitContent(
  creatorId: string,
  briefId: string | null,
  contentUrl: string,
  caption: string,
): Promise<{ ok: boolean; error?: string }> {
  const url = contentUrl.trim();
  if (!url) return { ok: false, error: 'Add a link to your content.' };
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'The link needs to start with http:// or https://' };
  }
  if (!isSupabaseConfigured) return { ok: true };

  const { error } = await supabase.from('content_approvals').insert({
    creator_id: creatorId,
    brief_id: briefId,
    content_url: url,
    caption: caption.trim() || null,
    status: 'pending',
  });
  if (error) {
    console.error('[db] submitContent:', error.message);
    return { ok: false, error: "That didn't submit. Try again." };
  }
  return { ok: true };
}

/** The staff review queue. `pending` only, unless asked for everything. */
export async function getReviewQueue(status: 'pending' | 'all' = 'pending'): Promise<ReviewItem[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase
    .from('content_approvals')
    .select('*, brief:briefs(title, deadline), creator:profiles!creator_id(full_name, avatar_url)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (status === 'pending') q = q.eq('status', 'pending');

  const { data, error } = await q;
  if (error) { console.error('[db] getReviewQueue:', error.message); return []; }
  return ((data ?? []) as any[]).map(r => ({
    ...r,
    brief_title: r.brief?.title ?? null,
    brief_deadline: r.brief?.deadline ?? null,
    creator_name: r.creator?.full_name ?? 'Creator',
    creator_avatar: r.creator?.avatar_url ?? null,
  })) as ReviewItem[];
}

/**
 * Approve, or send it back.
 *
 * Requesting a revision without saying why is the single most common way a
 * review loop wastes someone's week, so feedback is required for that branch
 * and optional for an approval.
 */
export async function reviewContent(
  submissionId: string,
  reviewerId: string,
  decision: 'approved' | 'revision_requested',
  feedback: string,
): Promise<{ ok: boolean; error?: string }> {
  const note = feedback.trim();
  if (decision === 'revision_requested' && !note) {
    return { ok: false, error: 'Say what needs changing.' };
  }
  if (!isSupabaseConfigured) return { ok: true };

  const { error } = await supabase
    .from('content_approvals')
    .update({
      status: decision,
      feedback: note || null,
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', submissionId);
  if (error) {
    console.error('[db] reviewContent:', error.message);
    return { ok: false, error: "That didn't save. Try again." };
  }
  // The creator is notified by a trigger (migration 014) rather than from
  // here, so a review always notifies — including one made outside this UI.
  return { ok: true };
}
