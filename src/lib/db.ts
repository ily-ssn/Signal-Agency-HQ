/**
 * Signal Agency — Supabase data layer
 *
 * Every exported function first checks `isSupabaseConfigured`.
 * When Supabase is not configured (no env vars), functions return
 * empty arrays / null so the UI shows proper empty states.
 */

import { friendlyDbError } from './dbErrors';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import type {
  Profile, Deal, Brand, Program, Module, Lesson,
  AppNotification, Message, GrowthDataPoint, HealthFlag,
  Opportunity, Resource, Assignment, PendingRegistration,
  AuditEntry, Brief, ContentApproval, UserRole,
  CampaignCreator, CampaignCreatorState, CampaignStage, PaymentState, SignalStage,
  ApplicationStatus,
} from '../types';
import type { OpportunityInterest } from './opportunities';
import { track, feeBand } from './observability';
import { SIGNAL_EMAIL } from './emailTemplate';
import { suggestHandle, slugifyHandle } from './handle';
import { t, tk } from './i18n';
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

// ── The media kit a creator edits ────────────────────────────────────────────
/**
 * What the creator set on their own kit.
 *
 * Every field is optional: a kit saved before a field existed must keep
 * working, and the page falls back to figures derived from their following
 * wherever a rate is absent.
 */
export interface MediaKitSettings {
  rates?: { base?: number; story?: number; reel?: number; youtube?: number };
  show?: { instagram?: boolean; tiktok?: boolean; youtube?: boolean };
  /** Past campaigns the creator wants listed. Ids, resolved when rendering. */
  brandIds?: string[];
  /** Accent colour id from KIT_ACCENTS (lib/kitStyle). */
  accent?: string;
  /** Up to six posts for the kit's grid, validated again when shown. */
  posts?: import('./kitStyle').KitPost[];
  updated_at?: string;
}

/**
 * Save it.
 *
 * THIS IS WHAT "PUBLISH CHANGES" DID BEFORE:
 *
 *     setTimeout(() => { setPublishing(false); setPublished(true); }, 900);
 *
 * Nine hundred milliseconds and a tick. Nothing was written, so every rate a
 * creator set was gone on reload and the public kit never saw any of it.
 *
 * Returns false rather than throwing: the caller shows the creator that it
 * did not save, which is the entire point of the change.
 */
export async function saveMediaKit(userId: string, kit: MediaKitSettings): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const { error } = await supabase
    .from('profiles')
    .update({ media_kit: { ...kit, updated_at: new Date().toISOString() } })
    .eq('id', userId);
  if (error) { console.error('[db] saveMediaKit:', error.message); return false; }
  return true;
}

/** Read it back, for the editor to open on what was last saved. */
export async function getMediaKit(userId: string): Promise<MediaKitSettings | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('media_kit')
    .eq('id', userId)
    .maybeSingle();
  if (error) { console.error('[db] getMediaKit:', error.message); return null; }
  return (data?.media_kit as MediaKitSettings) ?? null;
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
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  let query = supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId);
  if (notifIds?.length) query = query.in('id', notifIds);
  const { error } = await query;
  if (error) console.error('[db] markNotificationsRead:', error.message);
  // Callers that update the screen first roll back on false.
  return !error;
}

export async function createNotification(
  notif: Omit<AppNotification, 'id' | 'created_at'>
): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('notifications').insert(notif);
  if (error) console.error('[db] createNotification:', error.message);
}

// Subscribe to real-time notifications for a user
/**
 * Remove a notification for good.
 *
 * "Dismiss" and "Clear read" previously only filtered the local array, so a
 * refresh brought everything back. A control that undoes itself is worse than
 * one that is not there — it teaches people the app does not remember.
 */
export async function deleteNotifications(userId: string, ids: string[]): Promise<boolean> {
  if (!isSupabaseConfigured || ids.length === 0) return true;
  const { error } = await supabase
    .from('notifications')
    .delete()
    // Scoped to the owner as well as the ids: RLS enforces this too, but a
    // query that could in principle address someone else's row is one edit
    // away from doing so.
    .eq('user_id', userId)
    .in('id', ids);
  if (error) { console.error('[db] deleteNotifications:', error.message); return false; }
  return true;
}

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

/**
 * THROWS on failure — deliberately. It used to return [] on error, which the
 * page rendered as "no opportunities right now": a creator could not tell a
 * quiet week from a broken query, and the page's own error-and-retry state
 * never appeared. [] now means genuinely empty. Callers catch: the
 * Opportunities page shows retry, and getCreatorHome's settle() marks the
 * module as failed.
 */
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

  let feedRows = (feedRes.data ?? []) as Opportunity[];
  if (feedRes.error) {
    // Fallback for databases that haven't run migration 005/006 yet.
    // open_opportunities, not the table: 031 revoked the brand's budget, the
    // brand contact and Signal's internal notes from `authenticated`, and a
    // `select('*')` naming a column the caller cannot read fails outright —
    // so this fallback would have become a guaranteed error rather than a
    // fallback. The view carries the safe columns and keeps RLS.
    const { data, error } = await supabase.from('open_opportunities').select('*').order('deadline');
    if (error) {
      console.error('[db] getOpportunities:', error.message);
      throw new Error(t('Opportunities could not be loaded.'));
    }
    // Merge this creator's interest and invitations here too: without them
    // Home kept saying "New opportunity" after they'd already responded.
    feedRows = (data ?? []) as Opportunity[];
  }

  // Without these the cards would show "not interested" and "not invited"
  // for opportunities the creator HAS acted on — wrong, not merely missing.
  if (interestRes.error || inviteRes.error) {
    console.error('[db] getOpportunities state:', (interestRes.error ?? inviteRes.error)?.message);
    throw new Error(t('Opportunities could not be loaded.'));
  }

  const interests = new Map<string, OpportunityInterest>(
    ((interestRes.data ?? []) as OpportunityInterest[]).map(r => [r.opportunity_id, r])
  );
  const invites = new Map<string, string>(
    ((inviteRes.data ?? []) as Array<{ opportunity_id: string; created_at: string }>)
      .map(r => [r.opportunity_id, r.created_at])
  );

  return feedRows.map((o: Opportunity) => {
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

  // The same fallback the LIST uses (getOpportunities): where opportunity_feed
  // errors, the list quietly showed open_opportunities while this page said
  // "isn't available" for the very card the creator had just tapped.
  let row = feedRes.data as Opportunity | null;
  if (feedRes.error || !row) {
    if (feedRes.error) console.error('[db] getOpportunityById feed:', feedRes.error.message);
    const alt = await supabase.from('open_opportunities').select('*').eq('id', opportunityId).maybeSingle();
    if (alt.error) console.error('[db] getOpportunityById open:', alt.error.message);
    row = (alt.data as Opportunity | null) ?? null;
  }
  if (!row) return null; // not found OR not authorised — same answer

  const interest = (interestRes.data ?? null) as OpportunityInterest | null;
  return {
    ...row,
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
  if (!isSupabaseConfigured) return { ok: false, reason: t('Not connected to the Signal database.') };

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
    // A short reference (the constraint or code) so Support can tell which
    // database rule refused it without showing the raw error.
    const ref = error.message.match(/constraint "([\w-]+)"/)?.[1] ?? (error as { code?: string }).code ?? '';
    return { ok: false, reason: /check constraint|violates|schema cache|does not exist/i.test(error.message)
      ? t('That didn’t go through because of a problem on Signal’s side. Please try again shortly, or tell us in Support.') + (ref ? ` (ref: ${ref})` : '')
      : friendlyDbError(error.message, t('That didn’t go through. Try again.')) };
  }
  // RLS refusals affect zero rows without raising — treat that as denial
  if (!data || data.length === 0) {
    return { ok: false, reason: t('This opportunity is no longer accepting responses.') };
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

  // The ANSWER, never the reason they gave. A decline reason is something a
  // creator wrote to Signal in confidence.
  if (status === 'interested')    track('opportunity_interest_expressed', { opportunity_id: opportunityId, creator_id: creator.id });
  else if (status === 'declined') track('opportunity_declined', { opportunity_id: opportunityId, creator_id: creator.id });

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
    /**
     * The brief fields added in 016 (objective, audience, rights, internal
     * notes, stage). Kept as a bag rather than fifteen more parameters, and
     * passed through verbatim — the columns exist, so Postgres validates it.
     */
    extra?: Record<string, unknown>;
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
    ...(input.extra ?? {}),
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
  if (!isSupabaseConfigured) return { ok: false, reason: t('Not connected to the Signal database.') };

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
    return { ok: false, reason: t('You do not have permission to invite creators to this opportunity.') };
  }

  // The creator's notification and email are raised by the database with
  // the invitation itself (042/043): once, with a link to this opportunity.
  kickEmail();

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
      // staff_applications, not the table. 025 removed `internal_notes` from
      // the table's SELECT grant — a creator could otherwise read what their
      // manager wrote about them straight from PostgREST — and a column the
      // caller cannot read makes `select('*')` fail for EVERYONE, staff too.
      // The view runs as its owner and checks is_agency_staff() itself.
      .from('staff_applications')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, full_name, email, instagram_handle, tiktok_handle, youtube_handle, approval_status, joined_at')
      .eq('role', 'creator')
      // APPROVED is in the list deliberately. It used to be pending and
      // rejected only, on the reasoning that this page is a review queue —
      // which meant a creator who was already on the roster and had no
      // application row (everyone who joined before the application flow
      // existed) appeared nowhere in the product at all. Not in the queue,
      // not on any other page: there is no separate roster screen. So there
      // was no way to open them, and no way to remove them.
      .in('approval_status', ['pending', 'rejected', 'approved'])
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
  // A plain INSERT, as a DRAFT. This was an upsert on email, and Postgres
  // checks UPDATE rights on every column an upsert could write — user_id,
  // oauth_provider and status are deliberately not the applicant's to
  // update — so it was refused for everyone, silently: nobody's platform or
  // handle from sign-up ever reached their application. (Draft, because the
  // application isn't submitted yet; the review queue shows submitted ones.)
  const { error } = await supabase.from('pending_registrations').insert({ ...reg, status: 'draft' });
  if (!error) return true;
  // Already have a row (signed up before): fill in what sign-up asked,
  // touching only columns the applicant may change.
  if (/duplicate key|unique/i.test(error.message) && reg.user_id) {
    const patch: Record<string, unknown> = {};
    for (const k of ['full_name', 'instagram_handle', 'tiktok_handle', 'youtube_handle', 'primary_platform'] as const) {
      const v = (reg as Record<string, unknown>)[k];
      if (v != null && v !== '') patch[k] = v;
    }
    const { error: upErr } = await supabase.from('pending_registrations').update(patch).eq('user_id', reg.user_id);
    if (!upErr) return true;
    console.error('[db] createPendingRegistration (update):', upErr.message);
    return false;
  }
  console.error('[db] createPendingRegistration:', error.message);
  return false;
}

// Result of a review action. `reason` is safe to show to staff — it
// explains WHY the database refused, instead of a bare "failed".
// (Flat shape rather than a discriminated union: this project compiles
// without strictNullChecks, where union narrowing on `ok` doesn't work.)
export interface ReviewResult { ok: boolean; reason?: string }

const NOT_STAFF_REASON =
  tk("The database refused this change because your Supabase account is not staff. Your profile row's role must be owner, admin or ops — being allow-listed in the app only grants access to the portal UI, not database permissions.");

// Postgres refuses at the GRANT layer before any RLS policy is consulted, so
// this is NOT a "you aren't staff" problem and must not be reported as one.
/** True when a failure means the signed-in auth account no longer exists. */
export function isDeletedAccount(message: string): boolean {
  // profiles.id references auth.users(id). The only way to violate that while
  // holding a session is for the account behind the session to have been
  // deleted — a token stays valid until it expires, so the browser goes on
  // believing it is signed in as somebody who is gone.
  return /profiles_id_fkey|foreign key constraint .*profiles/i.test(message)
      || /user_not_found|User from sub claim in JWT does not exist/i.test(message);
}

function explainWriteFailure(message: string): string {
  if (isDeletedAccount(message)) {
    return t('This Signal account no longer exists — it was removed by Signal. Sign out and sign up again to start a new application.');
  }
  if (/permission denied for table/i.test(message)) {
    return t('The database has not granted this app permission to write to that table. Run migration 009_restore_table_grants.sql in the Supabase SQL editor.');
  }
  if (/row-level security|violates row-level/i.test(message)) return t(NOT_STAFF_REASON);
  return message;
}

/**
 * Nudge the email dispatcher.
 *
 * Emails are QUEUED by the database on the event itself (migration 043) —
 * this only asks the server to send what is waiting now rather than at the
 * next scheduled run. It carries no template, recipient or text, so there is
 * nothing for a caller to steer. Never throws, never blocks: the change the
 * email describes has already been made.
 */
export function kickEmail(): void {
  if (!isSupabaseConfigured) return;
  void (async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      await fetch('/api/email/dispatch', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } });
    } catch { /* the scheduled run will send it */ }
  })();
}

export async function approveRegistration(
  registrationId: string,
  userId: string | null,
  reviewedBy: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  if (!userId) return { ok: false, reason: t('This registration has no linked account to approve.') };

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
    return { ok: false, reason: t(NOT_STAFF_REASON) };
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

  // The approval email is queued by the database with the approval (043).
  kickEmail();

  return { ok: true };
}

export async function rejectRegistration(
  registrationId: string,
  userId: string | null,
  reviewedBy: string,
  notes?: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  if (!userId) return { ok: false, reason: t('This registration has no linked account to reject.') };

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
    return { ok: false, reason: t(NOT_STAFF_REASON) };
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
  /** Every niche selected. `niche` is the first of these (migration 018). */
  niches?: string[];
}): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: false, reason: t('Not connected to the Signal database.') };
  /**
   * The handle, which is also the media kit's public address.
   *
   * This used to be the email's local part plus four random digits. The
   * digits dodged collisions and made every creator's public link
   * unguessable — /kit/luxenovastudios said "Creator not found" for an
   * account that plainly existed, and nothing ever showed them the real one.
   *
   * Taken from the social handle they just gave, because that is the name
   * they are already known by and the one they will read out to a brand.
   * Collisions are checked against the handles already taken and resolved
   * readably (`-2`), not with noise.
   */
  const { data: nearby } = await supabase
    .from('profiles')
    .select('username')
    .ilike('username', `${slugifyHandle(reg.instagram_handle || reg.tiktok_handle || reg.youtube_handle || reg.full_name || reg.email.split('@')[0])}%`);

  const username = suggestHandle(
    {
      socialHandle: reg.instagram_handle || reg.tiktok_handle || reg.youtube_handle,
      fullName: reg.full_name,
      email: reg.email,
    },
    ((nearby ?? []) as { username: string }[]).map(r => r.username),
  );

  // What the person actually filled in. NOT role, NOT approval_status.
  //
  // This was an upsert that asserted role:'creator' and
  // approval_status:'pending' every time. The `handle_new_user` trigger has
  // ALREADY created the profile row by the time anyone reaches this form, so
  // the upsert lands as an UPDATE — and an update that moves approval_status
  // is exactly what prevent_self_privilege_escalation (007) exists to refuse.
  // Anyone whose row was not already 'pending' got "You cannot change your
  // own approval status" and could not complete registration at all.
  //
  // The trigger is right and stays. Who somebody is, and whether they have
  // been approved, are the database's to decide — a client that states them
  // is either redundant or wrong.
  const details = {
    full_name: reg.full_name,
    email: reg.email,
    instagram_handle: reg.instagram_handle ?? null,
    tiktok_handle: reg.tiktok_handle ?? null,
    youtube_handle: reg.youtube_handle ?? null,
    niche: reg.niche ?? null,
    niches: reg.niches?.length ? reg.niches : null,
  };

  const { data: updated, error: updateErr } = await supabase
    .from('profiles').update(details).eq('id', authUserId).select('id');

  if (updateErr) {
    console.error('[db] createPendingProfile update:', updateErr.message);
    return { ok: false, reason: explainWriteFailure(updateErr.message) };
  }
  if (updated && updated.length > 0) return { ok: true };

  // No row yet — the signup trigger is missing or did not fire. Insert it,
  // and only HERE are role and approval_status stated, because there is no
  // existing value to contradict. The self-insert policy (010) pins both to
  // 'creator'/'pending' anyway, so a tampered client gains nothing.
  const { error: insertErr } = await supabase.from('profiles').insert({
    id: authUserId,
    username,
    role: 'creator',
    approval_status: 'pending',
    joined_at: new Date().toISOString(),
    ...details,
  });
  if (insertErr) {
    console.error('[db] createPendingProfile insert:', insertErr.message);
    return { ok: false, reason: explainWriteFailure(insertErr.message) };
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
  /** Who wrote it. Lets a creator's thread show which manager answered. */
  sender_id?: string | null;
}

/** Who welcomes this account: the manager who approved it (053). */
export interface MyWelcome { approver_name: string | null; approver_avatar: string | null; approver_title: string | null; approved_at: string | null }

export async function getMyWelcome(): Promise<MyWelcome | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('my_welcome');
  if (error) { console.error('[db] getMyWelcome:', error.message); return null; }
  return (Array.isArray(data) ? data[0] : data) as MyWelcome | null;
}

/** The welcome has been seen — on this account, so no other device shows it again. */
export async function markWelcomed(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.rpc('mark_welcomed');
  if (error) console.error('[db] markWelcomed:', error.message);
}

/** A manager as a creator sees them in support: photo, name, title. Nothing else. */
export interface SupportStaffCard { id: string; name: string; avatar_url: string | null; title: string }

/** The staff who have written in this thread (052: creators cannot read staff profiles directly). */
export async function getSupportStaffCards(threadId: string): Promise<Record<string, SupportStaffCard>> {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase.rpc('support_staff_cards', { p_thread: threadId });
  if (error) { console.error('[db] getSupportStaffCards:', error.message); return {}; }
  const out: Record<string, SupportStaffCard> = {};
  for (const c of (data ?? []) as SupportStaffCard[]) out[c.id] = c;
  return out;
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
  // The database chooses (060): creators may not read staff profiles, so the
  // query below returns nothing for them. It stays as the fallback for staff
  // and for a database that hasn't run 060 yet.
  const viaRpc = await supabase.rpc('support_recipient');
  if (!viaRpc.error && typeof viaRpc.data === 'string') return viaRpc.data;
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
      sender_id: m.sender_id,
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
    // No embed: comms_messages.thread_id has no foreign key to profiles, so
    // `profiles!thread_id` fails outright ("could not find a relationship")
    // and the inbox showed "Inbox zero" beside an unread count of 1. Names
    // are fetched in a second query instead.
    .select('thread_id, body, created_at, is_read, sender_id')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) { console.error('[db] listSupportThreads:', error.message); return []; }
  const ids = [...new Set(((data ?? []) as { thread_id: string }[]).map(r => r.thread_id))];
  const people = new Map<string, { full_name: string | null; avatar_url: string | null }>();
  if (ids.length) {
    const { data: ps } = await supabase.from('profiles').select('id, full_name, avatar_url').in('id', ids);
    for (const p of (ps ?? []) as { id: string; full_name: string | null; avatar_url: string | null }[]) people.set(p.id, p);
  }

  const byThread = new Map<string, SupportThread>();
  for (const row of (data ?? []) as any[]) {
    const id = row.thread_id as string;
    const fromCreator = row.sender_id === id;
    const existing = byThread.get(id);
    if (!existing) {
      byThread.set(id, {
        creator_id: id,
        creator_name: people.get(id)?.full_name ?? t('Creator'),
        creator_avatar: people.get(id)?.avatar_url ?? null,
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
  bio?: string | null;
  linkedin_handle?: string | null;
}

/** Everyone with a staff role. */
export async function getTeam(): Promise<TeamMember[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, avatar_url, last_active, joined_at, bio, linkedin_handle')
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
  /**
   * The campaign row this belongs to (016). Optional only so the legacy
   * brief-based path keeps working; new submissions should always pass it,
   * or the staff queue cannot tell which campaign the work is for.
   */
  campaignCreatorId?: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const url = contentUrl.trim();
  if (!url) return { ok: false, error: t('Add a link to your content.') };
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, error: t('The link needs to start with http:// or https://') };
  }
  if (!isSupabaseConfigured) return { ok: true };

  // A revision is a NEW row, never an edit of the one that was sent back, so
  // the version is one past whatever is already there. Read-then-write races
  // only matter if one creator submits twice in the same instant, and the
  // worst case is two rows sharing a version number — not lost work.
  let version = 1;
  if (campaignCreatorId) {
    const { data: prior } = await supabase
      .from('content_approvals')
      .select('version')
      .eq('campaign_creator_id', campaignCreatorId)
      .order('version', { ascending: false })
      .limit(1);
    version = ((prior?.[0]?.version as number) ?? 0) + 1;
  }

  const { error } = await supabase.from('content_approvals').insert({
    creator_id: creatorId,
    brief_id: briefId,
    campaign_creator_id: campaignCreatorId ?? null,
    content_url: url,
    caption: caption.trim() || null,
    status: 'pending',
    version,
  });
  if (error) {
    console.error('[db] submitContent:', error.message);
    return { ok: false, error: t("That didn't submit. Try again.") };
  }
  track('content_submitted', { campaign_id: campaignCreatorId ?? undefined, version });
  return { ok: true };
}

export interface FeedbackHistory {
  /** Oldest first — the order the brand actually said these things in. */
  notes: string[];
  /** The brief body, so the assistant can tell in-scope from out-of-scope. */
  brief: string | null;
}

/**
 * Every note already sent back on this piece of work.
 *
 * A revision is a NEW row rather than an edit (see ContentApproval), so the
 * rounds are siblings: same creator, same brief, earlier than the one being
 * reviewed. Read in submission order, because "they asked for X, then changed
 * their mind and asked for Y" only makes sense in sequence.
 *
 * A null brief_id means a legacy submission with nothing to group on, so this
 * returns nothing rather than sweeping up an unrelated creator's history.
 */
export async function getFeedbackHistory(
  creatorId: string,
  briefId: string | null | undefined,
  beforeIso: string,
): Promise<FeedbackHistory> {
  const empty: FeedbackHistory = { notes: [], brief: null };
  if (!isSupabaseConfigured || !briefId) return empty;

  const [rounds, brief] = await Promise.all([
    supabase
      .from('content_approvals')
      .select('feedback, created_at')
      .eq('creator_id', creatorId)
      .eq('brief_id', briefId)
      .lt('created_at', beforeIso)
      .not('feedback', 'is', null)
      .order('created_at', { ascending: true })
      .limit(20),
    supabase.from('briefs').select('content').eq('id', briefId).maybeSingle(),
  ]);

  if (rounds.error) { console.error('[db] getFeedbackHistory:', rounds.error.message); return empty; }

  return {
    notes: (rounds.data ?? [])
      .map(r => (r.feedback ?? '').trim())
      .filter(Boolean),
    brief: brief.data?.content ?? null,
  };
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
    creator_name: r.creator?.full_name ?? t('Creator'),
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
    return { ok: false, error: t('Say what needs changing.') };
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
    return { ok: false, error: t("That didn't save. Try again.") };
  }
  // The creator is notified by a trigger (migration 014) rather than from
  // here, so a review always notifies — including one made outside this UI.
  kickEmail();
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Campaign lifecycle (migration 016)
//
//  THE JOINT THAT WAS MISSING. `opportunities` handled matching and `deals`
//  handled delivery, and nothing connected them — a creator could be invited
//  and express interest, and the trail stopped. Everything below is the path
//  from "interested" to "paid", which is where Signal actually earns.
// ─────────────────────────────────────────────────────────────────────────────

/** A creator who has responded to a campaign, with their shortlist state. */
export interface CampaignCandidate {
  creator_id: string;
  full_name: string;
  username: string;
  avatar_url: string | null;
  niche: string | null;
  signal_stage: SignalStage | null;
  instagram_followers?: number | null;
  tiktok_followers?: number | null;
  youtube_subscribers?: number | null;
  /** Their answer to the invitation. */
  interest_status: 'interested' | 'declined' | 'withdrawn' | null;
  decline_reason: string | null;
  /** Present once staff have shortlisted them. */
  campaign_creator: CampaignCreator | null;
}

/**
 * Everyone who has responded to a campaign, plus where they sit on it.
 *
 * Staff-facing: this deliberately joins the creator's private fields, so it
 * must never back a brand view. `getShortlistForBrand` is the brand one.
 */
export async function getCampaignCandidates(opportunityId: string): Promise<CampaignCandidate[]> {
  if (!isSupabaseConfigured) return [];

  const [interests, placed] = await Promise.all([
    supabase
      .from('opportunity_interests')
      .select('creator_id, status, decline_reason, profiles!inner(id, full_name, username, avatar_url, niche, signal_stage, instagram_followers, tiktok_followers, youtube_subscribers)')
      .eq('opportunity_id', opportunityId),
    // The staff lineup, so the manager keeps their own notes on each deal.
    supabase
      .from('staff_campaign_creators')
      .select('*')
      .eq('opportunity_id', opportunityId),
  ]);

  if (interests.error) { console.error('[db] getCampaignCandidates:', interests.error.message); return []; }

  const byCreator = new Map<string, CampaignCreator>();
  for (const row of (placed.data ?? []) as CampaignCreator[]) byCreator.set(row.creator_id, row);

  const out: CampaignCandidate[] = (interests.data ?? []).map((r: Record<string, unknown>) => {
    const p = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as Record<string, unknown>;
    return {
      creator_id: String(r.creator_id),
      full_name: String(p?.full_name ?? t('Unknown')),
      username: String(p?.username ?? ''),
      avatar_url: (p?.avatar_url as string) ?? null,
      niche: (p?.niche as string) ?? null,
      signal_stage: (p?.signal_stage as SignalStage) ?? null,
      instagram_followers: (p?.instagram_followers as number) ?? null,
      tiktok_followers: (p?.tiktok_followers as number) ?? null,
      youtube_subscribers: (p?.youtube_subscribers as number) ?? null,
      interest_status: (r.status as CampaignCandidate['interest_status']) ?? null,
      decline_reason: (r.decline_reason as string) ?? null,
      campaign_creator: byCreator.get(String(r.creator_id)) ?? null,
    };
  });

  // A creator can be shortlisted without having been through the invitation
  // flow at all — just-in-time sourcing is the normal case now, not the
  // exception. Those rows have no interest record, so they are added here or
  // they would be invisible on the very campaign they were sourced for.
  for (const [creatorId, cc] of byCreator) {
    if (out.some(c => c.creator_id === creatorId)) continue;
    out.push({
      creator_id: creatorId,
      full_name: cc.creator_name ?? t('Sourced creator'),
      username: cc.creator_username ?? '',
      avatar_url: cc.creator_avatar ?? null,
      niche: cc.creator_niche ?? null,
      signal_stage: null,
      interest_status: null,
      decline_reason: null,
      campaign_creator: cc,
    });
  }
  return out;
}

export interface MutationResult { ok: boolean; error?: string }

/** Not staff → the database refuses. Said in words a person can act on. */
function rlsMessage(raw: string): string {
  if (/row-level security|permission denied|violates/i.test(raw)) {
    return t('The database refused this change because your account is not Signal staff.');
  }
  // A dropped connection arrives as "TypeError: Failed to fetch", which was
  // being rendered verbatim into the UI — caught driving the fee form with
  // the network unreachable. It tells a staff member nothing and reads like
  // the page is broken rather than the connection.
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(raw)) {
    return t("Couldn't reach the server. Check your connection and try again.");
  }
  return raw;
}

/**
 * Put a creator in front of the brand.
 *
 * Idempotent on (opportunity, creator) — re-shortlisting updates the existing
 * row rather than creating a second one, so a creator's history on a campaign
 * stays a single thread.
 */
export async function shortlistCreator(
  opportunityId: string,
  creatorId: string,
  staffId: string,
  matchRationale?: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  // Through the RPC, not a direct upsert. `campaign_creators` grants UPDATE
  // on nine columns (live_url and the metrics) and `state` is not one of
  // them, so the on-conflict branch of the old upsert failed with
  // "permission denied for table campaign_creators" — for staff too.
  const res = await setDealState(opportunityId, creatorId, 'shortlisted', matchRationale, staffId);
  if (!res.ok) { console.error('[db] shortlistCreator:', res.error); return res; }
  track('creator_shortlisted', { opportunity_id: opportunityId, creator_id: creatorId });
  return { ok: true };
}

/** Remove from the shortlist. Only before selection — see the guard. */
export async function unshortlistCreator(
  opportunityId: string,
  creatorId: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  // Deleting a SELECTED creator would erase the record of a commitment that
  // was made, along with any content and payment state hanging off it. Those
  // get `withdrawn`, which keeps the history.
  const { error } = await supabase
    .from('campaign_creators')
    .delete()
    .eq('opportunity_id', opportunityId)
    .eq('creator_id', creatorId)
    .eq('state', 'shortlisted');
  if (error) { console.error('[db] unshortlistCreator:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

/**
 * The brand said yes.
 *
 * The commercially significant moment, and the reason shortlisted and
 * selected are separate states. The notification to the creator is fired by a
 * database trigger, not from here, so it cannot be skipped by a caller.
 */
export async function selectCreator(
  opportunityId: string,
  creatorId: string,
  staffId: string,
  terms?: { feePence?: number; commissionPct?: number; paidDirectByBrand?: boolean },
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  // Two calls, because they are two different permissions and two different
  // facts: the state change is the commitment, the terms are the money. The
  // direct UPDATE this replaces could write neither — `state`, `fee_pence`
  // and `commission_pct` are all outside the granted column list.
  const moved = await setDealState(opportunityId, creatorId, 'selected', undefined, staffId);
  if (!moved.ok) { console.error('[db] selectCreator:', moved.error); return moved; }

  const hasTerms = terms?.feePence !== undefined
    || terms?.commissionPct !== undefined
    || terms?.paidDirectByBrand !== undefined;
  if (hasTerms) {
    const { data: row } = await supabase
      .from('campaign_creators').select('id')
      .eq('opportunity_id', opportunityId).eq('creator_id', creatorId).maybeSingle();
    if (row?.id) {
      const priced = await setDealTerms(
        row.id,
        terms?.feePence ?? null,
        terms?.commissionPct ?? null,
        terms?.paidDirectByBrand ?? null,
      );
      // The selection stands even if the terms are refused (a sent payout
      // locks the fee). Reporting it is better than rolling back a
      // commitment that was legitimately made.
      if (!priced.ok) return priced;
    }
  }
  // A BAND, never the fee. What a named creator was paid is commercially
  // sensitive and stays in Supabase.
  track('creator_selected', {
    opportunity_id: opportunityId, creator_id: creatorId,
    fee_band: feeBand(terms?.feePence),
  });
  return { ok: true };
}

/** The brand passed. Kept rather than deleted — who was shown matters. */
export async function declineCreatorForCampaign(
  opportunityId: string,
  creatorId: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const res = await setDealState(opportunityId, creatorId, 'declined_by_brand');
  if (!res.ok) { console.error('[db] declineCreatorForCampaign:', res.error); return res; }
  return { ok: true };
}

/** Edit a campaign's details, visibility and status (staff; RLS enforces it). */
export async function updateCampaign(opportunityId: string, patch: Record<string, unknown>): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const body: Record<string, unknown> = { ...patch, updated_at: new Date().toISOString() };
  const { error } = await supabase.from('opportunities').update(body).eq('id', opportunityId);
  if (error) { console.error('[db] updateCampaign:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

/** Delete a campaign (staff). The database refuses once a creator is selected (064). */
export async function deleteCampaign(opportunityId: string): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  // Files first: the rows cascade, the stored objects don't.
  const { data: files } = await supabase.from('campaign_files').select('path').eq('opportunity_id', opportunityId);
  const paths = ((files ?? []) as { path: string }[]).map(f => f.path);
  const { error } = await supabase.from('opportunities').delete().eq('id', opportunityId);
  if (error) { console.error('[db] deleteCampaign:', error.message); return { ok: false, error: friendlyDbError(error.message, rlsMessage(error.message)) }; }
  if (paths.length) await supabase.storage.from('campaign-files').remove(paths);
  return { ok: true };
}

/** Move the campaign along its one lifecycle. */
export async function setCampaignStage(
  opportunityId: string,
  stage: CampaignStage,
  staffId: string,
  reason?: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const patch: Record<string, unknown> = { stage };
  if (stage === 'cancelled') patch.cancelled_reason = reason?.trim() || null;

  const { error } = await supabase.from('opportunities').update(patch).eq('id', opportunityId);
  if (error) { console.error('[db] setCampaignStage:', error.message); return { ok: false, error: rlsMessage(error.message) }; }

  // campaign_creators writes its own history from a trigger; the campaign row
  // does not have one, so its stage changes are recorded here.
  await writeAudit({
    actor_id: staffId, action: `campaign.stage.${stage}`,
    entity_type: 'opportunity', entity_id: opportunityId,
    new_value: { stage }, reason: reason ?? null,
  });
  track('campaign_stage_changed', { opportunity_id: opportunityId, stage });
  if (stage === 'live')     track('campaign_live', { opportunity_id: opportunityId });
  if (stage === 'complete') track('campaign_completed', { opportunity_id: opportunityId });
  return { ok: true };
}

/** Record where the work went live and what it did. */
export async function setCampaignCreatorResult(
  campaignCreatorId: string,
  result: {
    liveUrl?: string | null;
    views?: number | null;
    reach?: number | null;
    impressions?: number | null;
    engagements?: number | null;
    clicks?: number | null;
    /** Required whenever any metric is set — an unsourced number is worse than none. */
    source?: string | null;
  },
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };

  const hasMetric = [result.views, result.reach, result.impressions, result.engagements, result.clicks]
    .some(v => v !== undefined && v !== null);
  if (hasMetric && !result.source?.trim()) {
    return { ok: false, error: t('Say where these numbers came from before saving them.') };
  }

  const { error } = await supabase
    .from('campaign_creators')
    .update({
      live_url: result.liveUrl ?? null,
      metric_views: result.views ?? null,
      metric_reach: result.reach ?? null,
      metric_impressions: result.impressions ?? null,
      metric_engagements: result.engagements ?? null,
      metric_clicks: result.clicks ?? null,
      metrics_source: result.source?.trim() || null,
      metrics_captured_at: hasMetric ? new Date().toISOString() : null,
    })
    .eq('id', campaignCreatorId);
  if (error) { console.error('[db] setCampaignCreatorResult:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

/** Move the money state. The creator is notified by a trigger. */
export async function setPaymentState(
  campaignCreatorId: string,
  state: PaymentState,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  // `payment_state` is not a granted column, so the direct update this
  // replaces failed for everyone, staff included — the dropdown moved on
  // screen and nothing was written.
  const res = await setDealPaymentState(campaignCreatorId, state);
  if (!res.ok) { console.error('[db] setPaymentState:', res.error); return res; }
  track('payment_state_changed', { campaign_id: campaignCreatorId, payment_state: state });
  kickEmail();
  return { ok: true };
}

/** Where a creator sits with Signal. Moved, never deleted. */
export async function setSignalStage(
  creatorId: string,
  stage: SignalStage | null,
  staffId: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.from('profiles').update({ signal_stage: stage }).eq('id', creatorId);
  if (error) { console.error('[db] setSignalStage:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  await writeAudit({
    actor_id: staffId, action: `creator.stage.${stage ?? 'cleared'}`,
    entity_type: 'profile', entity_id: creatorId, new_value: { signal_stage: stage },
  });
  return { ok: true };
}

/** Campaigns, newest first, for the staff list. */
export async function getCampaigns(stage?: CampaignStage): Promise<Opportunity[]> {
  if (!isSupabaseConfigured) return [];
  // staff_campaigns, not the table. This is the manager's view and it needs
  // the budget and the internal note — the two things 031 took away from
  // `authenticated`, which staff share with every creator. The view is
  // SECURITY DEFINER and checks is_agency_staff() itself, exactly as
  // staff_applications does for the approvals queue.
  let q = supabase.from('staff_campaigns').select('*').order('created_at', { ascending: false });
  if (stage) q = q.eq('stage', stage);
  const { data, error } = await q;
  if (error) { console.error('[db] getCampaigns:', error.message); return []; }
  return (data ?? []) as Opportunity[];
}

/**
 * A campaign as the creator sees it: their row, plus the campaign around it.
 *
 * REPLACES the `deals` query this page used to run. Nothing in the app has
 * ever written to `deals` — createDeal has no caller — so the creator
 * Campaigns page was reading a permanently empty table and rendering nothing,
 * for everyone, forever.
 */
export interface CreatorCampaignView extends CampaignCreator {
  campaign_title: string;
  campaign_brand: string;
  campaign_stage: CampaignStage;
  campaign_deadline: string | null;
  /** The brief's own words (016), for explaining briefs and checking drafts. */
  description?: string | null;
  objective?: string | null;
  required_messages?: string | null;
  prohibited_claims?: string | null;
  campaign_end?: string | null;
  /** Rights come from the campaign, where 006 already made them first-class. */
  usage_organic?: boolean | null;
  usage_paid_media?: boolean | null;
  usage_whitelisting?: boolean | null;
  usage_duration?: string | null;
  usage_territory?: string | null;
  exclusivity_category?: string | null;
  exclusivity_duration?: string | null;
  /** The creator's own submissions on this campaign, newest first. */
  submissions: ContentApproval[];
  /** The paperwork for THIS campaign (036), not the Signal agreement. */
  agreement_state?: 'not_sent' | 'sent' | 'signed' | 'not_required' | null;
  agreement_url?: string | null;
  agreement_signed_at?: string | null;
  payment_terms?: string | null;
}

export async function getCreatorCampaigns(creatorId: string): Promise<CreatorCampaignView[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('campaign_creators')
    // Named columns rather than `*`: 031 revoked internal_notes — Signal's
    // private notes on the deal, which a creator could read — and a `*` that
    // names a column the caller cannot read fails the whole query.
    .select(`id, opportunity_id, creator_id, state, shortlisted_at, selected_at,
      match_rationale, fee_pence, currency, commission_pct, paid_direct_by_brand,
      deliverables_json, content_deadline, live_date, live_url,
      metric_views, metric_reach, metric_impressions, metric_engagements,
      metric_clicks, metrics_source, metrics_captured_at,
      payment_state, payment_state_at, created_at, updated_at,
      agreement_state, agreement_url, agreement_signed_at, payment_terms,
      opportunities!inner(
      title, brand_name, stage, deadline,
      usage_organic, usage_paid_media, usage_whitelisting,
      usage_duration, usage_territory,
      exclusivity_category, exclusivity_duration,
      description, objective, required_messages, prohibited_claims,
      campaign_start, campaign_end
    )`)
    .eq('creator_id', creatorId)
    .order('created_at', { ascending: false });
  if (error) { console.error('[db] getCreatorCampaigns:', error.message); return []; }

  const rows = (data ?? []) as Record<string, unknown>[];
  if (rows.length === 0) return [];

  const { data: subs } = await supabase
    .from('content_approvals')
    .select('*')
    .eq('creator_id', creatorId)
    .in('campaign_creator_id', rows.map(r => String(r.id)))
    .order('version', { ascending: false });

  const byCampaign = new Map<string, ContentApproval[]>();
  for (const sub of (subs ?? []) as ContentApproval[]) {
    const k = String((sub as unknown as Record<string, unknown>).campaign_creator_id);
    if (!byCampaign.has(k)) byCampaign.set(k, []);
    byCampaign.get(k)!.push(sub);
  }

  return rows.map(r => {
    const o = (Array.isArray(r.opportunities) ? r.opportunities[0] : r.opportunities) as Record<string, unknown>;
    return {
      ...(r as unknown as CampaignCreator),
      campaign_title:    String(o?.title ?? t('Campaign')),
      // The brief's own words, for "Explain this brief" and the pre-submit
      // check (must include / avoid). Readable by the creator (031 grants).
      description:       (o?.description as string) ?? null,
      objective:         (o?.objective as string) ?? null,
      required_messages: (o?.required_messages as string) ?? null,
      prohibited_claims: (o?.prohibited_claims as string) ?? null,
      campaign_end:      (o?.campaign_end as string) ?? null,
      campaign_brand:    String(o?.brand_name ?? ''),
      campaign_stage:    (o?.stage as CampaignStage) ?? 'production',
      campaign_deadline: (o?.deadline as string) ?? null,
      usage_organic:       (o?.usage_organic as boolean) ?? null,
      usage_paid_media:    (o?.usage_paid_media as boolean) ?? null,
      usage_whitelisting:  (o?.usage_whitelisting as boolean) ?? null,
      usage_duration:      (o?.usage_duration as string) ?? null,
      usage_territory:     (o?.usage_territory as string) ?? null,
      exclusivity_category: (o?.exclusivity_category as string) ?? null,
      exclusivity_duration: (o?.exclusivity_duration as string) ?? null,
      submissions: byCampaign.get(String(r.id)) ?? [],
    };
  });
}

/** Every submission on a campaign, for the staff workspace. */
export async function getCampaignSubmissions(campaignCreatorId: string): Promise<ContentApproval[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('content_approvals')
    .select('*')
    .eq('campaign_creator_id', campaignCreatorId)
    .order('version', { ascending: false });
  if (error) { console.error('[db] getCampaignSubmissions:', error.message); return []; }
  return (data ?? []) as ContentApproval[];
}

/**
 * Record the BRAND's verdict, separately from Signal's QC.
 *
 * Collapsing the two is how "the brand approved it" gets said when only
 * Signal has looked. Silence is not approval: until this is called, the
 * brand's status stays NULL.
 */
export async function setBrandVerdict(
  submissionId: string,
  verdict: 'approved' | 'revision_requested',
  feedback: string,
  revisionKind?: 'correction' | 'scope_change',
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  if (verdict === 'revision_requested' && !feedback.trim()) {
    return { ok: false, error: t('Say what needs to change before sending it back.') };
  }
  const { error } = await supabase
    .from('content_approvals')
    .update({
      brand_status: verdict,
      brand_feedback: feedback.trim() || null,
      brand_reviewed_at: new Date().toISOString(),
      revision_kind: verdict === 'revision_requested' ? (revisionKind ?? 'correction') : null,
    })
    .eq('id', submissionId);
  if (error) { console.error('[db] setBrandVerdict:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  // The verdict and its KIND. The feedback text itself is never sent.
  track(verdict === 'approved' ? 'content_approved' : 'content_revision_requested',
        { campaign_id: submissionId, revision_kind: revisionKind });
  return { ok: true };
}

/** Move a creator along the delivery states. */
export async function setCampaignCreatorState(
  campaignCreatorId: string,
  state: CampaignCreatorState,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('set_deal_state_by_id', {
    p_campaign_creator: campaignCreatorId,
    p_state: state,
  });
  if (error) { console.error('[db] setCampaignCreatorState:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

/**
 * A creator's campaigns, projected into the legacy `Deal` shape.
 *
 * WHY A PROJECTION AND NOT A REWRITE. MyEarnings, MediaKit and SupportInbox
 * all call getDeals(), and `deals` is a table NOTHING IN THE APP HAS EVER
 * WRITTEN TO — createDeal has no caller. So the creator's money page showed
 * £0 to everyone, permanently, and the media kit showed no past brand work.
 *
 * The three buckets those pages already compute map cleanly onto payment
 * reality, so this is a faithful mapping rather than a shim that pretends:
 *
 *     paid                          -> closed            ("earned")
 *     invoiced/processing/overdue   -> payment_pending    ("pending")
 *     estimated/pending             -> contracted         ("pipeline")
 *     cancelled                     -> lost
 *
 * Note what it CANNOT say: money that has not arrived never lands in the
 * earned bucket. `deal_value` is the gross fee and `creator_payout` is the
 * creator's share after the rate agreed ON THAT CAMPAIGN — not today's band.
 *
 * Deal money is NUMERIC pounds, so pence are converted once, here.
 */
export async function getCreatorPayouts(creatorId: string): Promise<Deal[]> {
  if (!isSupabaseConfigured) return [];
  const campaigns = await getCreatorCampaigns(creatorId);

  const STAGE: Partial<Record<PaymentState, Deal['stage']>> = {
    paid:       'closed',
    invoiced:   'payment_pending',
    processing: 'payment_pending',
    overdue:    'payment_pending',
    estimated:  'contracted',
    pending:    'contracted',
    // `cancelled` is deliberately absent. It is not earned, not pending and
    // not pipeline, so it is dropped below rather than forced into a bucket
    // where it would inflate one of the three totals.
  };

  return campaigns.filter(c => c.payment_state !== 'cancelled').map((c): Deal => {
    const feePence = c.fee_pence ?? 0;
    const pct = c.commission_pct ?? 0;
    const netPence = feePence - Math.round((feePence * pct) / 100);
    return {
      id: c.id,
      brand_id: null,
      brand_name: c.campaign_brand,
      title: c.campaign_title,
      stage: STAGE[c.payment_state] ?? 'contracted',
      deal_value: feePence / 100,
      agency_commission_pct: pct,
      creator_payout: netPence / 100,
      platform: 'multi',
      deadline: c.content_deadline ?? c.campaign_deadline ?? null,
      created_at: c.created_at,
    } as Deal;
  });
}

/**
 * Creators who could be invited to a campaign.
 *
 * Reads `profiles` directly rather than the creator_roster view: the view is
 * built for the roster page and does not carry signal_stage or niches, both of
 * which are exactly what staff sort by when choosing who to approach.
 *
 * Anyone already on the campaign — invited, interested or shortlisted — is
 * filtered out by the caller, so the list is only people it is still useful
 * to contact.
 */
export async function getInvitableCreators(search?: string): Promise<Profile[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase
    .from('profiles')
    .select('id, full_name, username, avatar_url, niche, niches, signal_stage, instagram_followers, tiktok_followers, youtube_subscribers, approval_status')
    .eq('role', 'creator')
    // An unapproved creator has no account to receive an invitation into.
    .eq('approval_status', 'approved')
    .order('full_name')
    .limit(60);

  const term = search?.trim();
  if (term) {
    // Name OR handle: staff remember a creator by whichever they saw last.
    q = q.or(`full_name.ilike.%${term}%,username.ilike.%${term}%,niche.ilike.%${term}%`);
  }

  const { data, error } = await q;
  if (error) { console.error('[db] getInvitableCreators:', error.message); return []; }
  return (data ?? []) as Profile[];
}

// ─────────────────────────────────────────────────────────────────────────────
//  Share links — what a brand sees without an account
//
//  Every function here goes through an RPC rather than a table query. The
//  tables stay closed to `anon`; the database functions check the token and
//  return an explicit list of fields. See migration 021 for why that way round.
// ─────────────────────────────────────────────────────────────────────────────

export type ShareKind = 'lineup' | 'review';

export interface ShareLink {
  id: string;
  kind: ShareKind;
  token: string;
  label: string | null;
  expires_at: string;
  revoked_at: string | null;
  view_count: number;
  last_viewed_at: string | null;
  created_at: string;
}

export interface SharedCreator {
  name: string;
  username: string;
  avatar_url: string | null;
  niche: string | null;
  niches: string[] | null;
  bio: string | null;
  location: string | null;
  instagram_followers: number | null;
  tiktok_followers: number | null;
  youtube_subscribers: number | null;
  engagement_rate: number | null;
}

export interface SharedLineup {
  campaign: { title: string; description: string | null; deliverables: unknown };
  creators: SharedCreator[];
}

export interface SharedSubmission {
  id: string;
  creator: string;
  avatar_url: string | null;
  content_url: string | null;
  caption: string | null;
  version: number | null;
  brand_status: 'pending' | 'approved' | 'revision_requested' | null;
  submitted_at: string;
}

export interface SharedReview {
  campaign: { title: string; description: string | null };
  submissions: SharedSubmission[];
}

/** The public URL for a token, ready to paste into an email. */
export function shareUrl(kind: ShareKind, token: string): string {
  return `${window.location.origin}/${kind}/${token}`;
}

export async function createShareLink(
  opportunityId: string,
  kind: ShareKind,
  label?: string,
  days = 30,
): Promise<{ ok: boolean; token?: string; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: t('Not connected.') };
  const { data, error } = await supabase.rpc('create_share_link', {
    p_opportunity_id: opportunityId,
    p_kind: kind,
    p_label: label ?? null,
    p_days: days,
  });
  if (error) {
    console.error('[db] createShareLink:', error.message);
    return { ok: false, error: t('That link could not be created.') };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return row?.token ? { ok: true, token: row.token } : { ok: false, error: t('No token came back.') };
}

export async function getShareLinks(opportunityId: string): Promise<ShareLink[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('campaign_share_links')
    .select('id, kind, token, label, expires_at, revoked_at, view_count, last_viewed_at, created_at')
    .eq('opportunity_id', opportunityId)
    .order('created_at', { ascending: false });
  if (error) { console.error('[db] getShareLinks:', error.message); return []; }
  return (data ?? []) as ShareLink[];
}

/**
 * Revoke rather than delete.
 *
 * The row is the record that this brand was sent this campaign on this date
 * and opened it this many times. Deleting it would destroy that, and a
 * revoked link is already unusable — resolve_share_token ignores it.
 */
export async function revokeShareLink(id: string): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const { error } = await supabase
    .from('campaign_share_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id);
  if (error) { console.error('[db] revokeShareLink:', error.message); return false; }
  return true;
}

/** Null means unknown, revoked or expired — deliberately indistinguishable. */
export async function getSharedLineup(token: string): Promise<SharedLineup | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('shared_lineup', { p_token: token });
  if (error) { console.error('[db] getSharedLineup:', error.message); return null; }
  return (data as SharedLineup) ?? null;
}

export async function getSharedReview(token: string): Promise<SharedReview | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('shared_review', { p_token: token });
  if (error) { console.error('[db] getSharedReview:', error.message); return null; }
  return (data as SharedReview) ?? null;
}

export async function decideSharedReview(
  token: string,
  approvalId: string,
  decision: 'approved' | 'revision_requested',
  note?: string,
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const { data, error } = await supabase.rpc('shared_review_decide', {
    p_token: token,
    p_approval_id: approvalId,
    p_decision: decision,
    p_note: note ?? null,
  });
  if (error) { console.error('[db] decideSharedReview:', error.message); return false; }
  return data === true;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Money (022)
//
//  Every write here is an RPC. `campaign_creators` grants UPDATE on nine
//  columns only — live_url and the metrics, which are the creator's own
//  reporting — and PostgREST refuses everything else for staff as well as
//  creators. The functions check is_agency_staff() themselves.
// ─────────────────────────────────────────────────────────────────────────────

export type PayoutStatus = 'owed' | 'scheduled' | 'sent' | 'failed' | 'cancelled';
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'void';

export interface Payout {
  id: string;
  campaign_creator_id: string;
  creator_id: string;
  gross_fee_pence: number;
  commission_pct: number;
  commission_pence: number;
  net_pence: number;
  currency: string;
  status: PayoutStatus;
  reference: string | null;
  note: string | null;
  sent_at: string | null;
  /** When the creator is due to be paid, from their agreement (047). Null = not recorded. */
  due_on?: string | null;
  created_at: string;
}

export interface InvoiceRow {
  id: string;
  invoice_number: string | null;
  opportunity_id: string | null;
  bill_to: string;
  bill_to_address: string | null;
  status: InvoiceStatus;
  currency: string;
  subtotal_pence: number;
  adjustment_pence: number;
  adjustment_label: string | null;
  total_pence: number;
  notes: string | null;
  issue_date: string | null;
  due_date: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface InvoiceLineRow {
  id?: string;
  campaign_creator_id?: string | null;
  description: string;
  quantity: number;
  unit_pence: number;
  position: number;
}

/** Set the agreed fee and rate on a deal. The write that did not exist. */
export async function setDealTerms(
  campaignCreatorId: string,
  feePence: number | null,
  commissionPct?: number | null,
  paidDirectByBrand?: boolean | null,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { data, error } = await supabase.rpc('set_deal_terms', {
    p_campaign_creator: campaignCreatorId,
    p_fee_pence: feePence,
    p_commission_pct: commissionPct ?? null,
    p_paid_direct: paidDirectByBrand ?? null,
  });
  if (error) { console.error('[db] setDealTerms:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  // FALSE, not an error, when the deal is locked because a payout has already
  // been sent. Saying so is the whole point — silently doing nothing here is
  // how a fee appears to change and does not.
  if (data !== true) {
    return { ok: false, error: t('That fee is locked: a payout has already been sent against it.') };
  }
  return { ok: true };
}

export async function setDealState(
  opportunityId: string,
  creatorId: string,
  state: CampaignCreatorState,
  matchRationale?: string,
  staffId?: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('set_deal_state', {
    p_opportunity: opportunityId,
    p_creator: creatorId,
    p_state: state,
    p_rationale: matchRationale ?? null,
    p_staff: staffId ?? null,
  });
  if (error) { console.error('[db] setDealState:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  kickEmail();
  return { ok: true };
}

export async function setDealPaymentState(
  campaignCreatorId: string,
  state: PaymentState,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('set_deal_payment_state', {
    p_campaign_creator: campaignCreatorId,
    p_state: state,
  });
  if (error) { console.error('[db] setDealPaymentState:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  kickEmail();
  return { ok: true };
}

/**
 * Record what a creator is owed.
 *
 * Takes the deal, never the numbers — the split is computed in the database
 * from the fee and the rate on that deal, so a payout cannot disagree with
 * the thing it settles.
 */
export async function recordPayout(campaignCreatorId: string, note?: string): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('record_payout', {
    p_campaign_creator: campaignCreatorId,
    p_note: note ?? null,
  });
  if (error) { console.error('[db] recordPayout:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

/** Record when a payout is due. Overdue is judged against this date only. */
export async function setPayoutDue(payoutId: string, due: string | null): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('set_payout_due', { p_payout: payoutId, p_due: due });
  if (error) { console.error('[db] setPayoutDue:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

export async function setPayoutStatus(
  payoutId: string,
  status: PayoutStatus,
  reference?: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('set_payout_status', {
    p_payout: payoutId,
    p_status: status,
    p_reference: reference ?? null,
  });
  if (error) { console.error('[db] setPayoutStatus:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

export interface PayoutWithCreator extends Payout {
  creator_name: string;
  campaign_title: string | null;
}

export async function getPayouts(status?: PayoutStatus): Promise<PayoutWithCreator[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase
    .from('creator_payouts')
    .select('*, creator:profiles!creator_id(full_name), deal:campaign_creators!campaign_creator_id(opportunities(title))')
    .order('created_at', { ascending: false })
    .limit(200);
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) { console.error('[db] getPayouts:', error.message); return []; }
  return ((data ?? []) as any[]).map(r => ({
    ...r,
    creator_name: r.creator?.full_name ?? t('Creator'),
    campaign_title: r.deal?.opportunities?.title ?? null,
  })) as PayoutWithCreator[];
}

/** A creator's own payouts. RLS restricts this to them; no filter needed. */
export async function getMyPayouts(creatorId: string): Promise<Payout[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('creator_payouts')
    .select('*')
    .eq('creator_id', creatorId)
    .order('created_at', { ascending: false });
  if (error) { console.error('[db] getMyPayouts:', error.message); return []; }
  return (data ?? []) as Payout[];
}

// ── Invoices ────────────────────────────────────────────────────────────────

export async function getInvoices(): Promise<InvoiceRow[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) { console.error('[db] getInvoices:', error.message); return []; }
  return (data ?? []) as InvoiceRow[];
}

export async function getInvoiceLines(invoiceId: string): Promise<InvoiceLineRow[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('invoice_lines')
    .select('id, campaign_creator_id, description, quantity, unit_pence, position')
    .eq('invoice_id', invoiceId)
    .order('position', { ascending: true });
  if (error) { console.error('[db] getInvoiceLines:', error.message); return []; }
  return (data ?? []) as InvoiceLineRow[];
}

/**
 * Save a draft, header and lines together.
 *
 * Lines are replaced wholesale rather than diffed. An invoice is a small,
 * ordered list that a person edits as a unit, and matching up edits by id
 * would be more code guarding against a case — two people editing the same
 * draft simultaneously — that a two-person agency does not have.
 *
 * The TOTAL is never sent. The database computes it from the lines, so what
 * is stored cannot disagree with what the lines add up to.
 */
export async function saveInvoice(
  header: Partial<InvoiceRow> & { bill_to: string },
  lines: InvoiceLineRow[],
  createdBy: string,
): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!isSupabaseConfigured) return { ok: true };

  const patch = {
    bill_to: header.bill_to,
    bill_to_address: header.bill_to_address ?? null,
    opportunity_id: header.opportunity_id ?? null,
    adjustment_pence: header.adjustment_pence ?? 0,
    adjustment_label: header.adjustment_label ?? null,
    notes: header.notes ?? null,
    issue_date: header.issue_date || null,
    due_date: header.due_date || null,
    currency: header.currency ?? 'GBP',
  };

  let id = header.id;
  if (id) {
    const { error } = await supabase.from('invoices').update(patch).eq('id', id);
    if (error) { console.error('[db] saveInvoice update:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  } else {
    const { data, error } = await supabase
      .from('invoices').insert({ ...patch, created_by: createdBy }).select('id').single();
    if (error) { console.error('[db] saveInvoice insert:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
    id = data.id;
  }

  const { error: delErr } = await supabase.from('invoice_lines').delete().eq('invoice_id', id);
  if (delErr) { console.error('[db] saveInvoice clear lines:', delErr.message); return { ok: false, error: rlsMessage(delErr.message) }; }

  const keep = lines.filter(l => l.description.trim() || l.unit_pence > 0);
  if (keep.length > 0) {
    const { error: insErr } = await supabase.from('invoice_lines').insert(
      keep.map((l, i) => ({
        invoice_id: id,
        campaign_creator_id: l.campaign_creator_id ?? null,
        description: l.description.trim() || 'Item',
        quantity: l.quantity || 1,
        unit_pence: Math.max(0, Math.round(l.unit_pence)),
        position: i,
      })),
    );
    if (insErr) { console.error('[db] saveInvoice lines:', insErr.message); return { ok: false, error: rlsMessage(insErr.message) }; }
  }
  return { ok: true, id };
}

/** Assigns the number. Issuing twice returns the same one. */
export async function issueInvoice(invoiceId: string): Promise<{ ok: boolean; number?: string; error?: string }> {
  if (!isSupabaseConfigured) return { ok: true };
  const { data, error } = await supabase.rpc('issue_invoice', { p_invoice: invoiceId });
  if (error) { console.error('[db] issueInvoice:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true, number: data as string };
}

export async function setInvoiceStatus(
  invoiceId: string,
  status: InvoiceStatus,
  reason?: string,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const patch: Record<string, unknown> = { status };
  if (status === 'paid') patch.paid_at = new Date().toISOString();
  if (status === 'void') { patch.voided_at = new Date().toISOString(); patch.void_reason = reason ?? null; }
  const { error } = await supabase.from('invoices').update(patch).eq('id', invoiceId);
  if (error) { console.error('[db] setInvoiceStatus:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}

/**
 * Turn a campaign's selected creators into invoice lines.
 *
 * The reason the fee had to exist. Retyping figures that are already recorded
 * is how an invoice comes to disagree with the deal it bills for.
 */
export async function invoiceLinesFromCampaign(opportunityId: string): Promise<InvoiceLineRow[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('campaign_creators')
    .select('id, fee_pence, paid_direct_by_brand, state, profiles!creator_id(full_name)')
    .eq('opportunity_id', opportunityId)
    .in('state', ['selected', 'in_production', 'delivered', 'live', 'complete']);
  if (error) { console.error('[db] invoiceLinesFromCampaign:', error.message); return []; }
  return ((data ?? []) as any[])
    // Nothing to bill for a creator the brand pays directly, and a deal with
    // no fee yet would become a £0 line that looks like a decision.
    .filter(r => !r.paid_direct_by_brand && r.fee_pence != null)
    .map((r, i) => ({
      campaign_creator_id: r.id,
      description: `${r.profiles?.full_name ?? 'Creator'} — campaign fee`,
      quantity: 1,
      unit_pence: r.fee_pence,
      position: i,
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
//  Campaign reporting
// ─────────────────────────────────────────────────────────────────────────────

export interface CampaignCreatorResult {
  creator_name: string;
  avatar_url: string | null;
  live_url: string | null;
  views: number | null;
  reach: number | null;
  impressions: number | null;
  engagements: number | null;
  clicks: number | null;
  source: string | null;
  fee_pence: number | null;
}

export interface CampaignReport {
  title: string;
  brand_name: string | null;
  creators: CampaignCreatorResult[];
  totals: {
    creators: number;
    reported: number;
    views: number;
    reach: number;
    impressions: number;
    engagements: number;
    clicks: number;
    spendPence: number;
  };
  /**
   * Both are null until there is something real to divide.
   *
   * A campaign with two of five creators reported would otherwise show a CPM
   * computed from the WHOLE spend against a fifth of the delivery, which
   * reads as catastrophic and is simply incomplete. `reported` above is how a
   * reader knows which it is.
   */
  cpmPence: number | null;
  engagementRate: number | null;
}

export async function getCampaignReport(opportunityId: string): Promise<CampaignReport | null> {
  if (!isSupabaseConfigured) return null;

  const [campaign, rows] = await Promise.all([
    supabase.from('opportunities').select('title, brand_name').eq('id', opportunityId).maybeSingle(),
    supabase
      .from('campaign_creators')
      .select('live_url, metric_views, metric_reach, metric_impressions, metric_engagements, metric_clicks, metrics_source, fee_pence, state, profiles!creator_id(full_name, avatar_url)')
      .eq('opportunity_id', opportunityId)
      .in('state', ['selected', 'in_production', 'delivered', 'live', 'complete']),
  ]);

  if (campaign.error) { console.error('[db] getCampaignReport:', campaign.error.message); return null; }
  if (!campaign.data) return null;

  const creators: CampaignCreatorResult[] = ((rows.data ?? []) as any[]).map(r => ({
    creator_name: r.profiles?.full_name ?? t('Creator'),
    avatar_url: r.profiles?.avatar_url ?? null,
    live_url: r.live_url ?? null,
    views: r.metric_views, reach: r.metric_reach, impressions: r.metric_impressions,
    engagements: r.metric_engagements, clicks: r.metric_clicks,
    source: r.metrics_source ?? null,
    fee_pence: r.fee_pence ?? null,
  }));

  const sum = (pick: (c: CampaignCreatorResult) => number | null) =>
    creators.reduce((t, c) => t + (pick(c) ?? 0), 0);

  const totals = {
    creators: creators.length,
    // "Reported" means a metric was actually entered, not that the row exists.
    reported: creators.filter(c => c.views != null || c.reach != null || c.impressions != null).length,
    views: sum(c => c.views),
    reach: sum(c => c.reach),
    impressions: sum(c => c.impressions),
    engagements: sum(c => c.engagements),
    clicks: sum(c => c.clicks),
    spendPence: sum(c => c.fee_pence),
  };

  // Impressions where they exist, views otherwise — mixing the two in one
  // denominator would produce a number that means neither.
  const denominator = totals.impressions || totals.views;

  return {
    title: campaign.data.title,
    brand_name: campaign.data.brand_name ?? null,
    creators,
    totals,
    cpmPence: denominator > 0 && totals.spendPence > 0
      ? Math.round((totals.spendPence / denominator) * 1000)
      : null,
    engagementRate: denominator > 0 && totals.engagements > 0
      ? (totals.engagements / denominator) * 100
      : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Creator applications (023)
//
//  The application IS pending_registrations — the table already held the
//  submission, the status, the reviewer and the notes, and had RLS for
//  own-read and own-insert. 023 widened it from six fields to the forty a
//  manager needs. A second table would have meant two inboxes.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Just the status of my application, read straight from the table.
 *
 * `getMyApplication` goes through the my_application VIEW, and a view can
 * fail to return a row for reasons that are not "there is no application" —
 * a column it names that the caller cannot read, for one. PendingApproval was
 * treating that null as "no application yet" and rendering the five-step
 * form, while the database held a DECIDED row that refused every save. A form
 * that cannot be saved, shown because a read failed.
 *
 * `status` is plainly granted to the row's owner (025), so this is the
 * narrowest possible question and the least that can go wrong answering it.
 */
export async function getMyApplicationStatus(): Promise<ApplicationStatus | null> {
  if (!isSupabaseConfigured) return null;
  // No auth.getUser() and no user_id filter. RLS ("reg: own read") already
  // restricts this table to the caller's own row, so the filter would be
  // redundant — and calling getUser() first adds a second thing that can
  // fail and make a decided application look like no application at all,
  // which is the failure this function exists to prevent.
  const { data, error } = await supabase
    .from('pending_registrations')
    .select('status')
    .limit(1);
  if (error) { console.error('[db] getMyApplicationStatus:', error.message); return null; }
  return ((data?.[0]?.status) as ApplicationStatus) ?? null;
}

/** Everything an applicant may write. Decision fields are not here. */
export type ApplicationDraft = Partial<Omit<PendingRegistration,
  'id' | 'created_at' | 'reviewed_at' | 'reviewed_by' | 'internal_notes' |
  'review_notes' | 'info_requested' | 'info_requested_at'>>;

/**
 * The columns an applicant is actually GRANTED on pending_registrations.
 *
 * AN ALLOWLIST, NOT A DENYLIST, and that distinction is the whole bug it
 * fixes. Postgres refuses an UPDATE that NAMES any column outside the grant,
 * whatever the value — so one stray column makes the entire save fail, and
 * the applicant is stuck. The form used to strip four fields from the row it
 * had loaded and send everything else, which meant five ungrantable columns
 * (user_id, review_notes, info_requested, info_requested_at,
 * agreement_signed_at) rode along on every save after the first. Every
 * returning applicant was refused, and the error was reported to them as
 * "this application has already been decided" — on an untouched draft.
 *
 * A denylist has to be updated every time the table gains a column. An
 * allowlist fails the other way: a new field is ignored until it is added
 * here, which is visible in testing rather than fatal in production.
 *
 * This list mirrors the GRANT in 023 + 030. `applicationGrantMatches` below
 * is the test that keeps the two honest.
 */
export const WRITABLE_APPLICATION_FIELDS = [
  'adult_confirmed_at', 'audience_age_range', 'audience_countries', 'audience_gender_split',
  'available_for_paid', 'avatar_url', 'average_views', 'bio', 'city',
  'content_formats', 'country', 'creator_type', 'display_name', 'dream_brands',
  'email', 'excluded_categories', 'full_name', 'instagram_followers',
  'instagram_handle', 'instagram_url', 'languages', 'legal_name',
  'media_kit_url', 'niches', 'other_social_urls', 'phone', 'portfolio_url',
  'preferred_brand_categories', 'preferred_campaign_types', 'preferred_currency',
  'previous_brands', 'primary_niche', 'primary_platform', 'rate_card',
  'signal_need', 'support_interests', 'support_other',
  'review_consent_at', 'status', 'submitted_at', 'terms_accepted_at',
  'tiktok_followers', 'tiktok_handle', 'tiktok_url', 'timezone',
  'youtube_handle', 'youtube_subscribers', 'youtube_url',
  'upload_frequency', 'shorts_average_views',
] as const;

const WRITABLE = new Set<string>(WRITABLE_APPLICATION_FIELDS);

/** Whether migration 055 (what a creator needs) has run. Checked once. */
let needsReady: Promise<boolean> | null = null;
function needsColumnsReady(): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(true);
  needsReady ??= (async () => {
    const { error } = await supabase.from('my_application').select('signal_need').limit(1);
    return !(error && /signal_need|column/i.test(error.message));
  })();
  return needsReady;
}

/** Whether migration 068 (YouTube upload frequency, Shorts views) has run. */
let ytReady: Promise<boolean> | null = null;
function youtubeColumnsReady(): Promise<boolean> {
  if (!isSupabaseConfigured) return Promise.resolve(true);
  ytReady ??= (async () => {
    const { error } = await supabase.from('my_application').select('upload_frequency').limit(1);
    return !(error && /upload_frequency|column/i.test(error.message));
  })();
  return ytReady;
}

/** Drop anything the database will not accept, rather than being refused. */
function onlyWritable(draft: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(draft)) if (WRITABLE.has(k)) out[k] = v;
  return out;
}

/**
 * The applicant's own view of their application.
 *
 * Reads the `my_application` VIEW, not the table. A policy can restrict rows
 * but cannot hide a column, and `internal_notes` must never reach the person
 * being written about. The view omits it; the column grants are the backstop.
 */
/**
 * The handles sign-up saved on the profile, and the platform they imply
 * (sign-up asks for one platform and writes one handle).
 */
export async function getSignupHandles(userId: string): Promise<{ full_name: string | null; instagram_handle: string | null; tiktok_handle: string | null; youtube_handle: string | null; primary_platform: string | null }> {
  const none = { full_name: null, instagram_handle: null, tiktok_handle: null, youtube_handle: null, primary_platform: null };
  if (!isSupabaseConfigured) return none;
  const { data, error } = await supabase.from('profiles').select('full_name, instagram_handle, tiktok_handle, youtube_handle').eq('id', userId).maybeSingle();
  if (error || !data) return none;
  const d = data as { full_name: string | null; instagram_handle: string | null; tiktok_handle: string | null; youtube_handle: string | null };
  const given = ([['Instagram', d.instagram_handle], ['TikTok', d.tiktok_handle], ['YouTube', d.youtube_handle]] as const).filter(([, h]) => h);
  return { ...d, primary_platform: given.length === 1 ? given[0][0] : null };
}

export async function getMyApplication(): Promise<PendingRegistration | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.from('my_application').select('*').maybeSingle();
  if (error) { console.error('[db] getMyApplication:', error.message); return null; }
  return (data as PendingRegistration) ?? null;
}

/**
 * Save the application without submitting it.
 *
 * Upserted on user_id rather than email: a person can change the email on
 * their own application, and conflicting on email would then create a second
 * row rather than update theirs.
 */
export async function saveApplication(
  userId: string,
  draft: ApplicationDraft,
  submit: boolean,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: true };

  // Filtered HERE rather than at the call site, so no caller can reintroduce
  // a forbidden column — which is exactly how this broke: the form handed
  // over the row it had loaded, ungrantable columns and all.
  const patch: Record<string, unknown> = onlyWritable(draft as Record<string, unknown>);
  // 055's columns, only once the database has them — a deploy that lands
  // before the migration must not stop every applicant saving.
  if (!(await needsColumnsReady())) { delete patch.signal_need; delete patch.support_interests; delete patch.support_other; }
  if (!(await youtubeColumnsReady())) { delete patch.upload_frequency; delete patch.shorts_average_views; }
  if (submit) {
    patch.status = 'pending';
    patch.submitted_at = new Date().toISOString();
  } else if (!draft.status) {
    patch.status = 'draft';
  }

  // UPDATE first, and WITHOUT user_id.
  //
  // This was an upsert with user_id in the payload. Postgres refuses an
  // UPDATE that NAMES any column outside the grant, whatever the value — and
  // user_id is deliberately not grantable, because rewriting it means handing
  // your application to somebody else. So every save of an existing
  // application was refused, at every step, for everyone.
  //
  // user_id is only needed to CREATE the row, so it belongs on the insert
  // alone. RLS scopes the update to the caller's own row without it.
  let { data: updated, error: updateErr } = await supabase
    .from('pending_registrations')
    .update(patch)
    .eq('user_id', userId)
    .select('id');

  // ── A database that has not had every migration yet ──────────────────────
  //
  // This product's migrations are run BY HAND in a web SQL editor, so "the
  // schema is one or two migrations behind the code" is not a hypothetical,
  // it is a Tuesday. And the cost is brutally out of proportion: a single
  // column outside the grant fails the whole statement, so one missing
  // migration stops every applicant at step one.
  //
  // `email` is the field 030 added. If a save is refused, try once more
  // without it. The applicant's email is already on the row from sign-up, so
  // dropping it costs them nothing they typed — and the alternative is a form
  // that cannot be completed at all.
  //
  // Reported loudly, because this is a real gap that still needs closing;
  // it is just not the applicant's problem to be stuck on.
  if (updateErr && /permission denied/i.test(updateErr.message) && 'email' in patch) {
    const { email: _dropped, ...withoutEmail } = patch;
    const retry = await supabase
      .from('pending_registrations')
      .update(withoutEmail)
      .eq('user_id', userId)
      .select('id');
    if (!retry.error && retry.data && retry.data.length > 0) {
      console.warn(
        '[db] saveApplication: saved WITHOUT `email` — this database has not had migration 030. ' +
        'Run supabase/RUN_NEXT.sql. Until then a change of email address on the application is ignored.',
      );
      return { ok: true };
    }
    updated = retry.data;
    updateErr = retry.error;
  }

  // Same shape of problem for 040's adult_confirmed_at: code live before the
  // migration would otherwise stop EVERY submission. Retried without it —
  // the form has already insisted on the tick, and the database starts
  // enforcing it the moment 040 is run.
  if (updateErr && /adult_confirmed_at/i.test(updateErr.message) && 'adult_confirmed_at' in patch) {
    const { adult_confirmed_at: _dropped, ...withoutAdult } = patch;
    // Also off the insert below, for an applicant with no row yet.
    delete patch.adult_confirmed_at;
    console.warn('[db] saveApplication: this database has not had migration 040. Run supabase/RUN_NEXT.sql.');
    const retry = await supabase
      .from('pending_registrations')
      .update(withoutAdult)
      .eq('user_id', userId)
      .select('id');
    updated = retry.data;
    updateErr = retry.error;
  }
  if (updateErr && /confirm_adult/i.test(updateErr.message)) {
    return { ok: false, error: t('Tick the box to confirm you are 18 or over, then submit again.') };
  }
  if (updateErr && /signal_need:|support_other:/i.test(updateErr.message)) {
    return { ok: false, error: /support_other:/i.test(updateErr.message)
      ? t('You ticked Other — tell us briefly what it is, then submit again.')
      : t('Tell us the one thing you need most from Signal, then submit again.') };
  }

  if (!updateErr && updated && updated.length > 0) { if (submit) kickEmail(); return { ok: true }; }

  // CREATING the row is not the same as updating one, and this is where the
  // difference bit.
  //
  // `full_name` and `email` are NOT NULL on pending_registrations. The form
  // asks for a CREATOR NAME (display_name) and a FULL LEGAL NAME (legal_name)
  // and never sets full_name at all — so an applicant who already had a row
  // (the sign-up trigger creates one with full_name filled in) saved fine,
  // and an applicant with NO row could not get past step one, ever. Which is
  // every creator who signs up with email rather than Google.
  //
  // It is derived rather than demanded: their legal name if they gave one,
  // otherwise the name they go by, otherwise the local part of their address.
  // Asking for a third name on a form that already has two would be the wrong
  // answer to a database constraint.
  const insertRow: Record<string, unknown> = { ...patch, user_id: userId };
  if (!insertRow.full_name) {
    insertRow.full_name =
      (draft.legal_name || draft.display_name || String(draft.email ?? '').split('@')[0] || 'Creator');
  }
  if (!insertRow.email && draft.email) insertRow.email = draft.email;

  const error = updateErr ?? (await supabase
    .from('pending_registrations')
    .insert(insertRow)).error;

  if (error) {
    // The columns, not just the message. Postgres says "permission denied for
    // table pending_registrations" and never names which column was outside
    // the grant, so without this line a refusal is undiagnosable from a
    // screenshot — which is exactly the position this bug put us in twice.
    console.error('[db] saveApplication refused:', error.message,
      '\n  columns sent:', Object.keys(patch).sort().join(', '),
      '\n  if this says "permission denied", the database has not had migration 030/031 yet.');
    if (/confirm_adult/i.test(error.message)) {
      return { ok: false, error: t('Tick the box to confirm you are 18 or over, then submit again.') };
    }
    // A missing required field is the applicant's to fix, and naming it is
    // the difference between a form they can finish and one they cannot.
    // This was hidden inside the catch-all below for as long as it existed,
    // because "violates not-null constraint" matches /violates/.
    const notNull = error.message.match(/null value in column "([a-z_]+)"/i);
    if (notNull) {
      const FIELD_NAMES: Record<string, string> = {
        full_name: t('your name'), email: t('your email address'),
        display_name: t('the name you go by'), country: t('your country'),
      };
      return {
        ok: false,
        error: t('Signal needs {what} before this can be saved.', { what: FIELD_NAMES[notNull[1]] ?? notNull[1].replace(/_/g, ' ') }),
      };
    }
    // A duplicate email is the one failure an applicant can act on.
    if (/unique_email_registration|duplicate key/i.test(error.message)) {
      return { ok: false, error: t('There is already an application with that email address.') };
    }
    // NOT rlsMessage. That text — "your account is not Signal staff" — was
    // written for a STAFF action being refused. A creator saving their own
    // application is not attempting a staff action, so it is both confusing
    // and untrue, and it sends them looking for a permissions problem that
    // does not exist.
    //
    // The real cause is the own-update policy (023): it reads the EXISTING
    // row's status, so once an application is approved or declined its owner
    // can no longer edit it. Correct, but it produces a form that renders and
    // cannot save, which has to be said plainly and with a way out.
    if (/row-level security|permission denied|violates/i.test(error.message)) {
      // ASK THE DATABASE rather than assuming. This message used to be shown
      // for every refusal, so a stuck DRAFT was reported as "already decided"
      // — which is not true, sends the applicant to a page that cannot help,
      // and hid the real bug (a patch naming columns they cannot write) for
      // as long as it existed.
      const status = await getMyApplicationStatus();
      if (status === 'approved' || status === 'rejected') {
        return {
          ok: false,
          error: t('This application has already been decided, so it can no longer be edited. Reopen it from your application status page to start a fresh one.'),
        };
      }
      // SIGNAL_EMAIL, not a tenth hand-typed copy of the address — the one I
      // typed here was hello@, which does not exist, so the sentence offering
      // help sent people nowhere.
      return {
        ok: false,
        error: t('Signal could not save that. Nothing you typed has been lost — try once more, and if it happens again tell us at {email} and we will sort it out.', { email: SIGNAL_EMAIL }),
      };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Turn a synthetic queue entry into a real application row.
 *
 * getPendingRegistrations synthesises `profile-<uuid>` placeholders for
 * creators who have a profile but no application, so they still appear in
 * the queue. Those ids are not UUIDs, and handing one to a decision function
 * fails with "invalid input syntax for type uuid" — a person a manager could
 * open, read, and not decide on.
 *
 * Returns the real id, creating the row from the profile if needed.
 */
export async function ensureApplicationId(registrationId: string, userId?: string | null): Promise<string | null> {
  if (!registrationId.startsWith('profile-')) return registrationId;
  const uid = userId ?? registrationId.slice('profile-'.length);
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('ensure_application_for_user', { p_user: uid });
  if (error) { console.error('[db] ensureApplicationId:', error.message); return null; }
  return (data as string) ?? null;
}

/** Staff: approve, and copy the application onto the profile. */
export async function approveApplication(
  registrationId: string,
  internalNote?: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('approve_application', {
    p_registration: registrationId,
    p_internal: internalNote ?? null,
  });
  if (error) { console.error('[db] approveApplication:', error.message); return { ok: false, reason: rlsMessage(error.message) }; }

  // Tell them. The in-app notification is raised by a trigger, but somebody
  // who has been waiting on a decision is not sitting in the dashboard
  // refreshing — an approval they never hear about is an approval that did
  // not happen. The legacy approveRegistration path did this; this one, which
  // replaced it as the only route from the UI, did not.
  //
  // Not awaited into the result: the approval is already committed, and a
  // mail failure must not read as a failed approval.
  kickEmail(); // the approval email is queued by the database (043)
  return { ok: true };
}

/** Staff: move to under review, ask for more, or decline. */
export async function reviewApplication(
  registrationId: string,
  decision: 'under_review' | 'needs_more_info' | 'rejected',
  message?: string,
  internalNote?: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('review_application', {
    p_registration: registrationId,
    p_decision: decision,
    p_message: message ?? null,
    p_internal: internalNote ?? null,
  });
  if (error) { console.error('[db] reviewApplication:', error.message); return { ok: false, reason: rlsMessage(error.message) }; }

  // Only the two decisions the applicant needs to act on or hear about.
  // `under_review` is an internal step and emailing it would be noise.
  // The email for either decision is queued by the database (043).
  if (decision !== 'under_review') kickEmail();
  return { ok: true };
}

/**
 * Staff: put an application back to a draft the creator can edit.
 *
 * Resets BOTH the profile and the application. Resetting one and not the
 * other is how an account becomes unusable — the profile decides whether the
 * form renders, the application decides whether it can be saved — and doing
 * it by hand in the SQL editor is how that happened twice during testing.
 */
export async function staffResetApplication(userId: string, reason?: string): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('staff_reset_application', {
    p_user: userId, p_reason: reason ?? null,
  });
  if (error) { console.error('[db] staffResetApplication:', error.message); return { ok: false, reason: rlsMessage(error.message) }; }
  return { ok: true };
}

/**
 * Staff: remove the application entirely.
 *
 * The ACCOUNT survives — deleting the profile would orphan campaigns,
 * payouts and content that reference it. They become someone with no
 * application, and the next thing they see is a blank one.
 */
export async function staffDeleteApplication(userId: string): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('staff_delete_application', { p_user: userId });
  if (error) { console.error('[db] staffDeleteApplication:', error.message); return { ok: false, reason: rlsMessage(error.message) }; }
  return { ok: true };
}

/**
 * Staff: add a creator who never applied, and staff: delete an account outright.
 *
 * BOTH GO THROUGH THE SERVER, and they have to. Creating or deleting an auth
 * account needs the service-role key, which lives on the server and must never
 * be shipped to a browser — that is the whole reason there was no way to add a
 * creator by hand. The server re-checks that the caller is staff; the token
 * below proves who they are, not what they may do.
 */
async function staffApi(path: string, body: Record<string, unknown>): Promise<ReviewResult> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { ok: false, reason: t('Sign in again — your session has expired.') };
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ ...body, origin: window.location.origin }),
    });
    // Read as TEXT first. A crash on the server is answered by the platform
    // with an HTML page, and parsing that as JSON gave an empty object — so
    // the manager was shown a status code and nothing else, and so were we.
    const raw = await res.text();
    let json: { error?: string } = {};
    try { json = raw ? JSON.parse(raw) : {}; } catch { /* not JSON — see below */ }

    if (!res.ok) {
      if (json.error) return { ok: false, reason: json.error };
      if (res.status === 404) {
        return { ok: false, reason: t('This version of Signal does not have that feature yet — the site needs redeploying.') };
      }
      return {
        ok: false,
        reason: t('The server failed on that ({status}) and gave no reason. Open /api/health in a tab — if "serviceRole" is false, that is the cause.', { status: res.status }),
      };
    }
    return { ok: true };
  } catch (e) {
    console.error('[db] staffApi:', path, e);
    return { ok: false, reason: t('Could not reach the server. Check your connection and try again.') };
  }
}

export interface NewCreator {
  email: string;
  full_name: string;
  niche?: string;
  country?: string;
  instagram_handle?: string;
  tiktok_handle?: string;
  youtube_handle?: string;
  bio?: string;
  /** false leaves them pending, so they still go through review. */
  approved?: boolean;
}

/**
 * Add a creator Signal sourced rather than one who applied.
 *
 * They get an INVITE, not a password Signal chose for them: the email is both
 * how they set a password and how they find out they were added at all.
 */
export async function addCreator(c: NewCreator): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  return staffApi('/api/creators/add', c as unknown as Record<string, unknown>);
}

/**
 * Delete a creator's ACCOUNT — not just their application.
 *
 * For test accounts and mistakes. The server refuses staff accounts, and
 * refuses anyone on a campaign, because deleting them would orphan fees,
 * payouts and content and that is never what "remove this test account" means.
 */
export async function removeCreatorAccount(userId: string): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  return staffApi('/api/creators/remove', { userId });
}

/** An old application with no account behind it: nothing to open, so delete the row itself (052). */
export async function staffDeleteOrphanApplication(id: string): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { data, error } = await supabase.rpc('staff_delete_orphan_application', { p_id: id });
  if (error) { console.error('[db] staffDeleteOrphanApplication:', error.message); return { ok: false, reason: rlsMessage(error.message) }; }
  return data ? { ok: true } : { ok: false, reason: t('That application was already gone.') };
}

/**
 * The roster: every creator Signal has, as they are TODAY.
 *
 * Reads `profiles`, not `pending_registrations`, and that is the whole point.
 * An application is a snapshot of what somebody typed on the day they
 * applied; the profile is what is true now. Approving copies one into the
 * other (026), and every edit a creator makes in their own settings lands on
 * the profile — so a roster built from applications would show a phone number
 * from three months ago and a bio they have since rewritten.
 *
 * The application is still joined on, for the things only it holds: rates,
 * the categories somebody refuses, who they have worked with. Those are not
 * profile columns and a manager needs them in front of the person.
 */
export interface RosterEntry {
  id: string;
  full_name: string;
  username: string;
  email: string;
  avatar_url?: string | null;
  approval_status?: string | null;
  niche?: string | null;
  niches?: string[] | null;
  bio?: string | null;
  /** 'inactive' = taken off the roster but kept, because they are on a campaign. */
  signal_stage?: string | null;
  /** 055: what they need from Signal, in their words, and the support they want. */
  signal_need?: string | null;
  support_interests?: string[] | null;
  support_other?: string | null;
  location?: string | null;
  phone?: string | null;
  city?: string | null;
  instagram_handle?: string | null;
  tiktok_handle?: string | null;
  youtube_handle?: string | null;
  instagram_followers?: number | null;
  tiktok_followers?: number | null;
  youtube_subscribers?: number | null;
  joined_at?: string | null;
  /** From the application, which holds what the profile has no column for. */
  rate_card?: string | null;
  creator_type?: string | null;
  excluded_categories?: string[] | null;
  previous_brands?: string | null;
  dream_brands?: string | null;
  available_for_paid?: boolean | null;
  applied_at?: string | null;
  /** From the application: what a YouTube creator told us (068 adds the last two). */
  primary_platform?: string | null;
  content_formats?: string[] | null;
  preferred_campaign_types?: string[] | null;
  average_views?: number | null;
  upload_frequency?: string | null;
  shorts_average_views?: number | null;
  /** Campaign counts, so the roster answers "who is actually working". */
  live_campaigns: number;
  total_campaigns: number;
}

const ROSTER_APP_COLS = 'user_id, phone, city, rate_card, creator_type, excluded_categories, previous_brands, dream_brands, available_for_paid, submitted_at, primary_platform, content_formats, preferred_campaign_types, average_views';

/** YouTube upload frequency (068), stored as a code, read as words. */
export const UPLOAD_FREQUENCY_LABEL: Record<string, string> = {
  several_weekly: 'Several times a week', weekly: 'About once a week', fortnightly: 'Every couple of weeks',
  monthly: 'About once a month', less_than_monthly: 'Less than once a month',
};

export async function getRoster(): Promise<RosterEntry[]> {
  if (!isSupabaseConfigured) return [];

  const [profRes, appRes, workRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, username, email, avatar_url, approval_status, niche, niches, bio, location, instagram_handle, tiktok_handle, youtube_handle, instagram_followers, tiktok_followers, youtube_subscribers, joined_at, signal_stage, signal_need, support_interests, support_other')
      .eq('role', 'creator')
      .order('full_name'),
    // staff_applications, not the table: 025 removed internal_notes from the
    // table's SELECT grant, and a column the caller cannot read makes
    // select('*') fail for everyone, staff included.
    supabase
      .from('staff_applications')
      .select(`${ROSTER_APP_COLS}, upload_frequency, shorts_average_views`),
    supabase
      .from('staff_campaign_creators')
      .select('creator_id, state'),
  ]);

  // Before 055 runs, its columns don't exist yet: ask again without them
  // rather than showing an empty roster.
  let profResOk = profRes;
  if (profRes.error && /signal_need|support_/i.test(profRes.error.message)) {
    profResOk = await supabase.from('profiles')
      .select('id, full_name, username, email, avatar_url, approval_status, niche, niches, bio, location, instagram_handle, tiktok_handle, youtube_handle, instagram_followers, tiktok_followers, youtube_subscribers, joined_at, signal_stage')
      .eq('role', 'creator').order('full_name') as typeof profRes;
  }
  if (profResOk.error) { console.error('[db] getRoster:', profResOk.error.message); return []; }
  // Before 068, the two YouTube columns don't exist: ask again without them.
  let appResOk = appRes;
  if (appRes.error && /upload_frequency|shorts_average_views/i.test(appRes.error.message)) {
    appResOk = await supabase.from('staff_applications').select(ROSTER_APP_COLS) as typeof appRes;
  }

  const apps = new Map<string, Record<string, unknown>>();
  for (const a of (appResOk.data ?? []) as Record<string, unknown>[]) {
    if (a.user_id) apps.set(String(a.user_id), a);
  }

  const live = new Map<string, number>();
  const total = new Map<string, number>();
  for (const w of (workRes.data ?? []) as { creator_id: string; state: string }[]) {
    total.set(w.creator_id, (total.get(w.creator_id) ?? 0) + 1);
    if (['selected', 'in_production', 'delivered', 'live'].includes(w.state)) {
      live.set(w.creator_id, (live.get(w.creator_id) ?? 0) + 1);
    }
  }

  return ((profResOk.data ?? []) as Record<string, unknown>[]).map(p => {
    const a = apps.get(String(p.id)) ?? {};
    return {
      ...(p as unknown as RosterEntry),
      phone: (a.phone as string) ?? null,
      city: (a.city as string) ?? null,
      rate_card: (a.rate_card as string) ?? null,
      creator_type: (a.creator_type as string) ?? null,
      excluded_categories: (a.excluded_categories as string[]) ?? null,
      previous_brands: (a.previous_brands as string) ?? null,
      dream_brands: (a.dream_brands as string) ?? null,
      available_for_paid: (a.available_for_paid as boolean) ?? null,
      applied_at: (a.submitted_at as string) ?? null,
      primary_platform: (a.primary_platform as string) ?? null,
      content_formats: (a.content_formats as string[]) ?? null,
      preferred_campaign_types: (a.preferred_campaign_types as string[]) ?? null,
      average_views: (a.average_views as number) ?? null,
      upload_frequency: (a.upload_frequency as string) ?? null,
      shorts_average_views: (a.shorts_average_views as number) ?? null,
      live_campaigns: live.get(String(p.id)) ?? 0,
      total_campaigns: total.get(String(p.id)) ?? 0,
    };
  });
}

// ── Handles ───────────────────────────────────────────────────
/**
 * Is this handle free? Asked before the person presses save, using the same
 * rules the write enforces — rather than two implementations that disagree
 * at the worst moment.
 */
export async function isHandleAvailable(handle: string): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  const { data, error } = await supabase.rpc('handle_available', { p_handle: handle });
  if (error) { console.error('[db] isHandleAvailable:', error.message); return false; }
  return Boolean(data);
}

/**
 * Take a handle. Checked and written in ONE statement server-side, because
 * checking here and writing there is a race: two people registering in the
 * same second both see "free".
 */
export async function claimUsername(handle: string): Promise<{ ok: boolean; handle?: string; reason?: string }> {
  if (!isSupabaseConfigured) return { ok: true, handle };
  const { data, error } = await supabase.rpc('claim_username', { p_handle: handle });
  if (error) {
    console.error('[db] claimUsername:', error.message);
    // These come from RAISE EXCEPTION and are written for the person.
    return { ok: false, reason: error.message.replace(/^.*?:\s*/, '') };
  }
  return { ok: true, handle: data as string };
}

// ── The creator's own working data ────────────────────────────
/**
 * Membership, in the creator's terms.
 *
 * `signal_stage` already exists and is NOT this: that is the internal
 * pipeline (research_pool → core), which is what the agency thinks. This is
 * what the creator is, and what they are entitled to ask for.
 */
export type Membership = 'network' | 'active' | 'managed';

export const MEMBERSHIP_LABEL: Record<Membership, string> = {
  network: tk('Creator Network'),
  active:  tk('Active Creator'),
  managed: tk('Managed Creator'),
};

export const MEMBERSHIP_BLURB: Record<Membership, string> = {
  network: tk('You are on the books. Opportunities that match you come to you first.'),
  active:  tk('You are working campaigns with Signal. Rates, rights and payments run through here.'),
  managed: tk('You have a manager at Signal. Strategy, editing support and brand targeting are yours to ask for.'),
};

/**
 * Everything the Profile page edits.
 *
 * Deliberately NOT the whole Profile row: the page must not be able to write
 * role, approval_status, membership, health_score or anything else the
 * agency owns. This list IS the permission boundary, the same pattern as
 * WRITABLE_APPLICATION_FIELDS.
 */
export const WRITABLE_PROFILE_FIELDS = [
  'full_name', 'bio', 'location', 'city', 'country', 'timezone', 'phone',
  'niche', 'niches', 'languages', 'content_formats', 'creator_type',
  'instagram_handle', 'tiktok_handle', 'youtube_handle', 'twitter_handle',
  'threads_handle', 'linkedin_handle', 'website_url', 'portfolio_url',
  'instagram_followers', 'tiktok_followers', 'youtube_subscribers',
  'engagement_rate', 'average_views',
  'audience_age_range', 'audience_gender_split', 'audience_countries',
  'rate_card', 'min_rate_pence', 'preferred_currency',
  'preferred_campaign_types', 'preferred_brand_categories',
  'excluded_categories', 'restricted_categories',
  'previous_brands', 'worked_with_brands', 'dream_brands',
  'creator_goal', 'available_for_paid',
] as const;

export type WritableProfileField = typeof WRITABLE_PROFILE_FIELDS[number];

/**
 * Save the creator's own profile.
 *
 * Anything not on the allowlist is dropped rather than sent. A PATCH that
 * merely NAMES a column the caller cannot write is refused whole by
 * Postgres — the value is irrelevant — so one stray field would fail the
 * entire save with an error that points at the wrong thing. 030 was this
 * exact bug on the application form.
 */
export async function saveCreatorProfile(
  userId: string,
  updates: Partial<Record<WritableProfileField, unknown>>,
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const allowed = new Set<string>(WRITABLE_PROFILE_FIELDS);
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(updates)) if (allowed.has(k)) clean[k] = v;
  if (Object.keys(clean).length === 0) return true;

  const { error } = await supabase.from('profiles').update(clean).eq('id', userId);
  if (error) { console.error('[db] saveCreatorProfile:', error.message); return false; }
  return true;
}

// ── Deliverables, across every campaign ───────────────────────
/**
 * One piece of work a creator owes somebody.
 *
 * Deliverables live in `campaign_creators.deliverables_json` — per campaign,
 * which is right for the campaign page and wrong for the question a creator
 * actually asks, which is "what do I owe, and when". This flattens them.
 */
export interface DeliverableItem {
  campaignCreatorId: string;
  campaignTitle: string;
  brand: string;
  /** What it is: "IG Reel", "TikTok video". Free text from the brief. */
  label: string;
  quantity: number;
  dueDate: string | null;
  liveDate: string | null;
  liveUrl: string | null;
  /** Where it has got to, derived from the submissions on this campaign. */
  state: 'not_started' | 'in_review' | 'changes_requested' | 'approved' | 'live';
  /** The newest submission's note, when there is one to act on. */
  note: string | null;
  usage: { organic?: boolean | null; paid?: boolean | null; whitelisting?: boolean | null;
           duration?: string | null; territory?: string | null };
}

/** What a deliverables_json entry looks like once parsed. */
interface RawDeliverable { label?: string; type?: string; name?: string; quantity?: number; qty?: number; due?: string; due_date?: string }

export function flattenDeliverables(campaigns: CreatorCampaignView[]): DeliverableItem[] {
  const items: DeliverableItem[] = [];

  for (const c of campaigns) {
    // Shortlisted is not work: the brand has not chosen them yet, and a
    // deadline on something that may never happen is noise.
    if (c.state === 'shortlisted' || c.state === 'declined_by_brand' || c.state === 'withdrawn') continue;

    const newest = c.submissions[0];
    const anyApproved = c.submissions.some(s => s.status === 'approved');
    const needsWork = c.submissions.some(s => s.status === 'revision_requested');

    const state: DeliverableItem['state'] =
      c.live_url ? 'live'
      : needsWork ? 'changes_requested'
      : anyApproved ? 'approved'
      : c.submissions.length > 0 ? 'in_review'
      : 'not_started';

    const raw = Array.isArray(c.deliverables_json)
      ? (c.deliverables_json as unknown as RawDeliverable[])
      : [];

    // A campaign with no itemised brief is still work owed. One row standing
    // for the whole campaign is more honest than leaving it off the list.
    const parsed: RawDeliverable[] = raw.length > 0 ? raw : [{ label: t('Content'), quantity: 1 }];

    for (const d of parsed) {
      items.push({
        campaignCreatorId: c.id,
        campaignTitle: c.campaign_title,
        brand: c.campaign_brand,
        label: String(d.label ?? d.type ?? d.name ?? t('Content')),
        quantity: Number(d.quantity ?? d.qty ?? 1) || 1,
        dueDate: (d.due ?? d.due_date ?? c.content_deadline ?? c.campaign_deadline) ?? null,
        liveDate: c.live_date ?? null,
        liveUrl: c.live_url ?? null,
        state,
        note: needsWork ? (newest?.feedback ?? null) : null,
        usage: {
          organic: c.usage_organic, paid: c.usage_paid_media,
          whitelisting: c.usage_whitelisting,
          duration: c.usage_duration, territory: c.usage_territory,
        },
      });
    }
  }

  // Soonest first, and anything undated last — a missing date must not sort
  // to the top and read as urgent.
  return items.sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
}

// ── Performance ───────────────────────────────────────────────
export interface CreatorPerformance {
  campaignsCompleted: number;
  campaignsTotal: number;
  views: number;
  engagements: number;
  clicks: number;
  /** Engagements ÷ views, as a percentage. Null when there is nothing to divide. */
  engagementRate: number | null;
  earnedPence: number;
  /** Money by month, oldest first, for the chart. */
  byMonth: { month: string; pence: number }[];
  /** Views by platform, from the campaign's own deliverables. */
  byPlatform: { platform: string; views: number }[];
  best: { title: string; brand: string; views: number; url: string | null } | null;
  /** Delivered ÷ selected. Signal's own view of reliability. */
  completionRate: number | null;
  /** How many campaigns carry no figures at all. */
  missingMetrics: number;
}

/**
 * Roll up what a creator has actually done.
 *
 * Every figure here was typed in by somebody — 016 was explicit that there
 * is no API integration behind these columns and a number without provenance
 * is worse than no number. So `missingMetrics` is returned alongside, and
 * the page says how much of the picture is missing rather than presenting a
 * partial total as the whole.
 */
export function rollUpPerformance(campaigns: CreatorCampaignView[]): CreatorPerformance {
  const live = campaigns.filter(c =>
    ['in_production', 'delivered', 'live', 'complete'].includes(String(c.state)));

  let views = 0, engagements = 0, clicks = 0, earned = 0, missing = 0;
  const months = new Map<string, number>();
  const platforms = new Map<string, number>();
  let best: CreatorPerformance['best'] = null;

  for (const c of live) {
    const v = Number(c.metric_views ?? 0);
    const e = Number(c.metric_engagements ?? 0);
    views += v;
    engagements += e;
    clicks += Number(c.metric_clicks ?? 0);
    if (!c.metric_views && !c.metric_engagements) missing++;

    if (c.payment_state === 'paid') {
      const pence = Number(c.fee_pence ?? 0);
      earned += pence;
      const when = c.payment_state_at ?? c.live_date ?? c.created_at;
      if (when) {
        const m = String(when).slice(0, 7);
        months.set(m, (months.get(m) ?? 0) + pence);
      }
    }

    // Platform comes from the deliverable labels, which is where the brief
    // put it. "IG Reel" and "Instagram Story" both mean Instagram.
    const raw = Array.isArray(c.deliverables_json) ? c.deliverables_json as unknown as RawDeliverable[] : [];
    const labels = raw.map(d => String(d.label ?? d.type ?? '')).join(' ').toLowerCase();
    const platform =
      /tiktok|tik tok/.test(labels) ? 'TikTok'
      : /youtube|yt\b/.test(labels) ? 'YouTube'
      : /instagram|\big\b|reel|story/.test(labels) ? 'Instagram'
      : 'Other';
    platforms.set(platform, (platforms.get(platform) ?? 0) + v);

    if (v > 0 && (!best || v > best.views)) {
      best = { title: c.campaign_title, brand: c.campaign_brand, views: v, url: c.live_url ?? null };
    }
  }

  const selected = campaigns.filter(c =>
    ['selected', 'in_production', 'delivered', 'live', 'complete'].includes(String(c.state))).length;
  const completed = campaigns.filter(c => String(c.state) === 'complete').length;

  return {
    campaignsCompleted: completed,
    campaignsTotal: campaigns.length,
    views, engagements, clicks,
    engagementRate: views > 0 ? (engagements / views) * 100 : null,
    earnedPence: earned,
    byMonth: [...months.entries()].sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, pence]) => ({ month, pence })),
    byPlatform: [...platforms.entries()].filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]).map(([platform, v]) => ({ platform, views: v })),
    best,
    completionRate: selected > 0 ? (completed / selected) * 100 : null,
    missingMetrics: missing,
  };
}

// ── Growth requests ───────────────────────────────────────────
export interface GrowthRequest {
  id: string;
  creator_id: string;
  kind: 'editing' | 'media_kit_review' | 'strategy' | 'content_ideas' | 'brand_target' | 'support_fund' | 'other';
  message: string;
  status: 'open' | 'in_progress' | 'answered' | 'closed';
  response: string | null;
  responded_at: string | null;
  created_at: string;
}

export const GROWTH_KINDS: { id: GrowthRequest['kind']; label: string; blurb: string }[] = [
  { id: 'content_ideas',    label: tk('Content ideas'),     blurb: tk('What to make next, for your niche.') },
  { id: 'strategy',         label: tk('Strategy'),          blurb: tk('Where to take the account over the next few months.') },
  { id: 'media_kit_review', label: tk('Media kit review'),  blurb: tk('Someone at Signal reads your kit and says what to change.') },
  { id: 'editing',          label: tk('Editing support'),   blurb: tk('Help cutting a piece of content.') },
  { id: 'brand_target',     label: tk('A brand you want'),  blurb: tk('Tell us who to go after for you.') },
  { id: 'support_fund',     label: tk('Creator Support Fund'), blurb: tk('Apply for help with a cost — kit, travel, production.') },
  { id: 'other',            label: tk('Something else'),    blurb: '' },
];

/** THROWS on failure, so an empty list means none — see getOpportunities. */
export async function getGrowthRequests(creatorId: string): Promise<GrowthRequest[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('growth_requests')
    .select('id, creator_id, kind, message, status, response, responded_at, created_at')
    .eq('creator_id', creatorId)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('[db] getGrowthRequests:', error.message);
    throw new Error(t('Your requests could not be loaded.'));
  }
  return (data ?? []) as GrowthRequest[];
}

/**
 * Ask Signal for something.
 *
 * `creator_id` is set from the signed-in id and the policy checks it again
 * server-side, so this cannot be used to file in somebody else's name even
 * if the argument were wrong.
 */
export async function createGrowthRequest(
  creatorId: string, kind: GrowthRequest['kind'], message: string,
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  if (!message.trim()) return false;
  const { error } = await supabase
    .from('growth_requests')
    .insert({ creator_id: creatorId, kind, message: message.trim() });
  if (error) { console.error('[db] createGrowthRequest:', error.message); return false; }

  // Staff need to know somebody asked, or the programme is a form that goes
  // nowhere. Best-effort: a failed notification must not fail the request.
  try {
    const staff = await supabase.from('profiles').select('id').in('role', ['owner', 'admin']);
    for (const s of (staff.data ?? []) as { id: string }[]) {
      await createNotification({
        user_id: s.id,
        type: 'growth',
        title: 'Growth request',
        message: `${GROWTH_KINDS.find(k => k.id === kind)?.label ?? kind}: ${message.trim().slice(0, 120)}`,
        is_read: false,
      });
    }
  } catch { /* the request is filed either way */ }

  return true;
}

/** A request as staff see it: with the creator attached. */
export interface GrowthRequestWithCreator extends GrowthRequest {
  creator_name: string;
  creator_username: string | null;
  creator_avatar: string | null;
  creator_membership: Membership | null;
}

/**
 * Every creator's requests, for the staff workspace.
 *
 * Staff-only by policy, not by this function — `growth: staff all` on the
 * table is what decides. A creator calling this gets their own rows back and
 * nothing else, which is the right failure: no leak, no error to explain.
 */
export async function getAllGrowthRequests(): Promise<GrowthRequestWithCreator[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('growth_requests')
    .select(`id, creator_id, kind, message, status, response, responded_at, created_at,
             profiles!growth_requests_creator_id_fkey(full_name, username, avatar_url, membership)`)
    .order('created_at', { ascending: false });
  if (error) { console.error('[db] getAllGrowthRequests:', error.message); return []; }

  return ((data ?? []) as Record<string, unknown>[]).map(r => {
    const p = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as Record<string, unknown> | null;
    return {
      ...(r as unknown as GrowthRequest),
      creator_name: String(p?.full_name ?? 'Creator'),
      creator_username: (p?.username as string) ?? null,
      creator_avatar: (p?.avatar_url as string) ?? null,
      creator_membership: (p?.membership as Membership) ?? null,
    };
  });
}

/**
 * Answer one, or move it along.
 *
 * The answer and the status move together because they are one act: a reply
 * that leaves the request reading "With Signal" tells the creator nothing
 * happened, and a status change with no words is a silent close.
 */
export async function answerGrowthRequest(
  id: string,
  patch: { status?: GrowthRequest['status']; response?: string },
  staffId?: string,
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const update: Record<string, unknown> = {};
  if (patch.status) update.status = patch.status;
  if (patch.response !== undefined) {
    update.response = patch.response.trim() || null;
    update.responded_at = new Date().toISOString();
    if (staffId) update.responded_by = staffId;
    // Answering without saying so leaves the creator looking at "With
    // Signal" next to a reply. One act, one state.
    if (!patch.status && update.response) update.status = 'answered';
  }
  if (Object.keys(update).length === 0) return true;

  const { error } = await supabase.from('growth_requests').update(update).eq('id', id);
  if (error) { console.error('[db] answerGrowthRequest:', error.message); return false; }

  // The creator's notification is raised by the database (042), once.
  return true;
}

// ── The Signal account behind a CRM record ────────────────────
export interface LinkedAccount {
  id: string;
  username: string | null;
  full_name: string | null;
  approval_status: string | null;
  membership: Membership | null;
}

/**
 * Find the Signal account for an Airtable creator, if there is one.
 *
 * MOST CRM RECORDS HAVE NO ACCOUNT — they are leads, and will be until they
 * sign. So "not found" is the ordinary answer, not an error.
 *
 * Matched on the explicit link first (037), then on email. The link is
 * deliberate and survives somebody changing their email; the email match is
 * the fallback that makes the link worth having in the first place, since it
 * is how the two records are recognised as the same person before anybody
 * has connected them.
 *
 * The media kit URL must come from the Signal USERNAME, never from the
 * Airtable handle. They are different things: the handle is what they are
 * called on Instagram, the username is what /kit/<name> resolves. Guessing
 * one from the other produces a link that 404s for the brand it was sent to.
 */
export async function findSignalAccount(
  opts: { airtableId?: string | null; email?: string | null },
): Promise<LinkedAccount | null> {
  if (!isSupabaseConfigured) return null;

  const cols = 'id, username, full_name, approval_status, membership';

  if (opts.airtableId) {
    const { data } = await supabase
      .from('profiles').select(cols)
      .eq('airtable_creator_record_id', opts.airtableId)
      .maybeSingle();
    if (data) return data as LinkedAccount;
  }

  if (opts.email) {
    const { data } = await supabase
      .from('profiles').select(cols)
      .ilike('email', opts.email.trim())
      .eq('role', 'creator')
      .maybeSingle();
    if (data) return data as LinkedAccount;
  }

  return null;
}

/** Point a Signal account at its CRM record. Staff only, enforced in 037. */
export async function linkAirtableCreator(profileId: string, recordId: string | null): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const { error } = await supabase.rpc('link_airtable_creator', {
    p_profile: profileId, p_record: recordId,
  });
  if (error) { console.error('[db] linkAirtableCreator:', error.message); return false; }
  return true;
}

// ── Bug reports ───────────────────────────────────────────────
/**
 * File a report, from anywhere, signed in or not.
 *
 * Goes through `report_bug` (migration 032), which is SECURITY DEFINER: the
 * caller may be a signed-out visitor on the public site with rights to
 * nothing, and writing one notification per staff member is not something a
 * creator should be able to do directly.
 *
 * NEVER THROWS. This is the thing that runs when something has already gone
 * wrong; a reporter that can itself fail loudly turns one fault into two.
 */
export interface BugReportInput {
  kind?: 'crash' | 'error' | 'feedback';
  message: string;
  stack?: string | null;
  componentStack?: string | null;
  note?: string | null;
  context?: Record<string, unknown>;
}

export async function reportBug(input: BugReportInput): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase.rpc('report_bug', {
      p_kind: input.kind ?? 'crash',
      p_message: input.message,
      p_stack: input.stack ?? null,
      p_component_stack: input.componentStack ?? null,
      p_url: typeof window !== 'undefined' ? window.location.href : null,
      p_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      p_note: input.note ?? null,
      p_context: input.context ?? {},
    });
    if (error) { console.error('[db] reportBug:', error.message); return null; }
    return (data as string) ?? null;
  } catch (e) {
    console.error('[db] reportBug failed:', e);
    return null;
  }
}

export interface BugReport {
  id: string;
  user_id?: string | null;
  user_email?: string | null;
  user_role?: string | null;
  kind: 'crash' | 'error' | 'feedback';
  message: string;
  stack?: string | null;
  component_stack?: string | null;
  url?: string | null;
  user_agent?: string | null;
  note?: string | null;
  context?: Record<string, unknown> | null;
  status: 'new' | 'seen' | 'resolved' | 'wont_fix';
  created_at: string;
  resolved_at?: string | null;
  resolution?: string | null;
}

/** Staff: every report, newest first. RLS returns nothing to anybody else. */
export async function getBugReports(): Promise<BugReport[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('bug_reports').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) { console.error('[db] getBugReports:', error.message); return []; }
  return (data ?? []) as BugReport[];
}

/**
 * Ask the assistant what a crash means.
 *
 * Returns null rather than throwing when the assistant is unavailable: the
 * explanation is a convenience on top of the report, and the report is the
 * thing that matters. A page that breaks because the AI is rate limited
 * would be a worse product than one that quietly shows the stack.
 */
export async function explainCrash(report: {
  message: string; stack?: string | null; url?: string | null;
  note?: string | null; kind?: string; role?: string | null;
}): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    const res = await fetch('/api/explain-crash', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        message: report.message,
        stack: report.stack ?? undefined,
        url: report.url ?? undefined,
        note: report.note ?? undefined,
        kind: report.kind,
        role: report.role ?? undefined,
      }),
    });
    if (!res.ok) return null;
    const json = await res.json() as { text?: string };
    return json.text?.trim() || null;
  } catch {
    return null;
  }
}

export async function setBugStatus(
  id: string,
  status: BugReport['status'],
  resolution?: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('set_bug_status', {
    p_id: id, p_status: status, p_resolution: resolution ?? null,
  });
  if (error) { console.error('[db] setBugStatus:', error.message); return { ok: false, reason: rlsMessage(error.message) }; }
  return { ok: true };
}

/** Staff: add a note without making a decision. */
export async function addApplicationNote(
  registrationId: string,
  note: string,
): Promise<ReviewResult> {
  if (!isSupabaseConfigured) return { ok: true };
  // 'under_review' with only an internal note: the note is the point, and
  // moving an untouched application into review is the honest side effect of
  // a manager having started to look at it.
  return reviewApplication(registrationId, 'under_review', undefined, note);
}

/**
 * Reopen a declined application.
 *
 * The decline email tells the creator, in Signal's own words, that it "is not
 * permanent — you're welcome to apply again". Until 027 the software gave
 * them a dead end, so the only route back was emailing Shayne to have a row
 * edited by hand.
 *
 * The database checks all of it: own row, only from declined, only back to
 * pending. Nothing here is trusted.
 */
export async function reapplyToSignal(): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { ok: true };
  const { error } = await supabase.rpc('reapply_to_signal');
  if (error) { console.error('[db] reapplyToSignal:', error.message); return { ok: false, error: rlsMessage(error.message) }; }
  return { ok: true };
}
