/**
 * Signal Agency — Supabase data layer
 *
 * Every exported function first checks `isSupabaseConfigured`.
 * When Supabase is not configured (no env vars), it falls back to the
 * in-memory demo seed data so the dashboard keeps working with demo login.
 */

import { supabase, isSupabaseConfigured } from './supabaseClient';
import type {
  Profile, Deal, Brand, Program, Module, Lesson,
  AppNotification, Message, GrowthDataPoint, HealthFlag,
  Opportunity, Resource, Assignment, PendingRegistration,
} from '../types';
import {
  DEMO_CREATORS, DEMO_STAFF, DEMO_DEALS, DEMO_BRANDS,
  DEMO_NOTIFICATIONS_CREATOR, DEMO_NOTIFICATIONS_STAFF,
  DEMO_MESSAGES, DEMO_PROGRAMS,
  DEMO_OPPORTUNITIES, DEMO_RESOURCES, DEMO_HEALTH_FLAGS,
} from '../data/demoSeed';

// Combined notification list for demo fallback
const DEMO_NOTIFICATIONS = [...DEMO_NOTIFICATIONS_CREATOR, ...DEMO_NOTIFICATIONS_STAFF];

// ─────────────────────────────────────────────────────────────────────────────
//  Profiles
// ─────────────────────────────────────────────────────────────────────────────

export async function getProfile(userId: string): Promise<Profile | null> {
  if (!isSupabaseConfigured) {
    return (
      [...DEMO_STAFF, ...DEMO_CREATORS].find(p => p.id === userId) ?? null
    );
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) { console.error('[db] getProfile:', error.message); return null; }
  return data as Profile;
}

export async function getCreators(managerId?: string): Promise<Profile[]> {
  if (!isSupabaseConfigured) {
    return managerId
      ? DEMO_CREATORS.filter(c => c.manager_id === managerId)
      : DEMO_CREATORS;
  }
  let query = supabase.from('creator_roster').select('*');
  if (managerId) query = query.eq('manager_id', managerId);
  const { data, error } = await query;
  if (error) { console.error('[db] getCreators:', error.message); return DEMO_CREATORS; }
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
  if (!isSupabaseConfigured) {
    let deals = DEMO_DEALS;
    if (options?.creatorId) {
      deals = deals.filter(d => d.creator_ids.includes(options.creatorId!));
    }
    if (options?.stage) {
      deals = deals.filter(d => d.stage === options.stage);
    }
    return options?.limit ? deals.slice(0, options.limit) : deals;
  }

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
  if (error) { console.error('[db] getDeals:', error.message); return DEMO_DEALS; }
  return (data ?? []) as unknown as Deal[];
}

export async function getDeal(dealId: string): Promise<Deal | null> {
  if (!isSupabaseConfigured) {
    return DEMO_DEALS.find(d => d.id === dealId) ?? null;
  }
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
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Brands
// ─────────────────────────────────────────────────────────────────────────────

export async function getBrands(): Promise<Brand[]> {
  if (!isSupabaseConfigured) return DEMO_BRANDS;
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .order('name');
  if (error) { console.error('[db] getBrands:', error.message); return DEMO_BRANDS; }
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
  if (!isSupabaseConfigured) {
    return DEMO_NOTIFICATIONS.filter(n => n.user_id === userId).slice(0, limit);
  }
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
      payload => onNew(payload.new as AppNotification)
    )
    .subscribe();

  return () => { supabase.removeChannel(channel); };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Messages / Comms
// ─────────────────────────────────────────────────────────────────────────────

export async function getMessages(userId: string, limit = 50): Promise<Message[]> {
  if (!isSupabaseConfigured) {
    return DEMO_MESSAGES.filter(
      m => m.sender_id === userId || m.recipient_id === userId
    ).slice(0, limit);
  }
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
      payload => onNew(payload.new as Message)
    )
    .subscribe();

  return () => { supabase.removeChannel(channel); };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Training
// ─────────────────────────────────────────────────────────────────────────────

export async function getPrograms(creatorId?: string): Promise<Program[]> {
  if (!isSupabaseConfigured) return DEMO_PROGRAMS;

  const { data, error } = await supabase
    .from('training_programs')
    .select(`
      *,
      modules:training_modules(count),
      progress:creator_training_progress(progress_pct, is_enrolled, is_completed)
    `)
    .order('order_index');

  if (error) { console.error('[db] getPrograms:', error.message); return DEMO_PROGRAMS; }

  return (data ?? []).map(p => ({
    id: p.id,
    title: p.title,
    description: p.description,
    thumbnail_color: p.thumbnail_color,
    niche: p.niche,
    tier: p.tier,
    is_mandatory: p.is_mandatory,
    order_index: p.order_index,
    module_count: (p.modules as Array<{ count: number }>)?.[0]?.count ?? 0,
    progress_pct: (p.progress as Array<{ progress_pct: number }>)?.[0]?.progress_pct ?? 0,
    is_enrolled: (p.progress as Array<{ is_enrolled: boolean }>)?.[0]?.is_enrolled ?? false,
    is_completed: (p.progress as Array<{ is_completed: boolean }>)?.[0]?.is_completed ?? false,
  })) as Program[];
}

export async function getProgramModules(programId: string): Promise<Module[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('training_modules')
    .select('*, lessons:training_lessons(count)')
    .eq('program_id', programId)
    .order('order_index');
  if (error) { console.error('[db] getProgramModules:', error.message); return []; }
  return (data ?? []).map(m => ({
    id: m.id,
    program_id: m.program_id,
    title: m.title,
    description: m.description,
    order_index: m.order_index,
    xp_reward: m.xp_reward,
    lesson_count: (m.lessons as Array<{ count: number }>)?.[0]?.count ?? 0,
  })) as Module[];
}

export async function getLessons(moduleId: string): Promise<Lesson[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('training_lessons')
    .select('*')
    .eq('module_id', moduleId)
    .order('order_index');
  if (error) { console.error('[db] getLessons:', error.message); return []; }
  return (data ?? []) as Lesson[];
}

export async function markLessonComplete(
  creatorId: string,
  lessonId: string
): Promise<void> {
  if (!isSupabaseConfigured) return;
  await supabase.from('creator_lesson_completions').upsert(
    { creator_id: creatorId, lesson_id: lessonId },
    { onConflict: 'creator_id,lesson_id' }
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Growth / Analytics
// ─────────────────────────────────────────────────────────────────────────────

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
//  Health flags (agency overview)
// ─────────────────────────────────────────────────────────────────────────────

export async function getHealthFlags(): Promise<HealthFlag[]> {
  if (!isSupabaseConfigured) return DEMO_HEALTH_FLAGS;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, health_score')
    .eq('role', 'creator')
    .lt('health_score', 60)
    .order('health_score');
  if (error) { console.error('[db] getHealthFlags:', error.message); return DEMO_HEALTH_FLAGS; }
  return (data ?? []).map(p => ({
    creator_id: p.id,
    creator_name: p.full_name,
    flag: p.health_score < 40 ? 'Critical health score — immediate attention required' : 'Health score dropping — review engagement strategy',
    severity: p.health_score < 40 ? 'critical' : 'warning',
  })) as HealthFlag[];
}

// ─────────────────────────────────────────────────────────────────────────────
//  Opportunities
// ─────────────────────────────────────────────────────────────────────────────

export async function getOpportunities(
  creatorId?: string
): Promise<Opportunity[]> {
  if (!isSupabaseConfigured) return DEMO_OPPORTUNITIES;
  const { data, error } = await supabase
    .from('opportunities')
    .select('*, interests:opportunity_interests(creator_id)')
    .order('deadline');
  if (error) { console.error('[db] getOpportunities:', error.message); return DEMO_OPPORTUNITIES; }
  return (data ?? []).map(o => ({
    ...o,
    has_expressed_interest: creatorId
      ? (o.interests as Array<{ creator_id: string }>).some(i => i.creator_id === creatorId)
      : false,
  })) as Opportunity[];
}

export async function expressInterest(
  opportunityId: string,
  creatorId: string
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  const { error } = await supabase
    .from('opportunity_interests')
    .upsert({ opportunity_id: opportunityId, creator_id: creatorId });
  if (error) { console.error('[db] expressInterest:', error.message); return false; }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Resources
// ─────────────────────────────────────────────────────────────────────────────

export async function getResources(): Promise<Resource[]> {
  if (!isSupabaseConfigured) return DEMO_RESOURCES;
  const { data, error } = await supabase
    .from('resources')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) { console.error('[db] getResources:', error.message); return DEMO_RESOURCES; }
  return (data ?? []) as Resource[];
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
//  XP
// ─────────────────────────────────────────────────────────────────────────────

export async function awardXP(
  creatorId: string,
  xpEarned: number,
  eventType: string,
  description?: string
): Promise<void> {
  if (!isSupabaseConfigured) return;
  await supabase.from('xp_events').insert({
    creator_id: creatorId,
    xp_earned: xpEarned,
    event_type: eventType,
    description,
  });
  // Update cached XP on profile
  await supabase.rpc('increment_xp', { uid: creatorId, amount: xpEarned });
}

// ─────────────────────────────────────────────────────────────────────────────
//  Registration approval workflow
// ─────────────────────────────────────────────────────────────────────────────

// Demo pending registrations for when Supabase is not configured
const DEMO_PENDING: PendingRegistration[] = [
  {
    id: 'pending-1',
    user_id: null,
    email: 'zara.k@gmail.com',
    full_name: 'Zara Khalid',
    instagram_handle: 'zarakhalid',
    tiktok_handle: 'zaraklooks',
    primary_platform: 'Instagram',
    oauth_provider: 'google',
    status: 'pending',
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: 'pending-2',
    user_id: null,
    email: 'leo.fit@gmail.com',
    full_name: 'Leo Martins',
    tiktok_handle: 'leofitlife',
    primary_platform: 'TikTok',
    oauth_provider: 'email',
    status: 'pending',
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
];

export async function getPendingRegistrations(): Promise<PendingRegistration[]> {
  if (!isSupabaseConfigured) return DEMO_PENDING;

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

export async function approveRegistration(
  registrationId: string,
  userId: string | null,
  reviewedBy: string,
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  if (!userId) { console.error('[db] approveRegistration: no userId'); return false; }

  // Update profiles FIRST — this is the critical operation that unlocks access
  const { error: profError } = await supabase
    .from('profiles')
    .update({ approval_status: 'approved', approved_at: new Date().toISOString() })
    .eq('id', userId);
  if (profError) { console.error('[db] approveRegistration profile:', profError.message); return false; }

  // Update pending_registrations as audit trail (non-critical, don't block on failure)
  const { error: regError } = await supabase
    .from('pending_registrations')
    .update({ status: 'approved', reviewed_at: new Date().toISOString() })
    .eq('id', registrationId);
  if (regError) console.error('[db] approveRegistration reg record:', regError.message);

  return true;
}

export async function rejectRegistration(
  registrationId: string,
  userId: string | null,
  reviewedBy: string,
  notes?: string,
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  if (!userId) { console.error('[db] rejectRegistration: no userId'); return false; }
  // Update profiles FIRST
  const { error: profError } = await supabase
    .from('profiles')
    .update({ approval_status: 'rejected' })
    .eq('id', userId);
  if (profError) { console.error('[db] rejectRegistration profile:', profError.message); return false; }

  // Audit trail — non-blocking
  const { error: regError } = await supabase
    .from('pending_registrations')
    .update({ status: 'rejected', reviewed_at: new Date().toISOString(), review_notes: notes ?? null })
    .eq('id', registrationId);
  if (regError) console.error('[db] rejectRegistration reg record:', regError.message);
  return true;
}

export async function createPendingProfile(authUserId: string, reg: {
  full_name: string;
  email: string;
  instagram_handle?: string;
  tiktok_handle?: string;
  youtube_handle?: string;
  niche?: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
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
  if (error) { console.error('[db] createPendingProfile:', error.message); return false; }
  return true;
}
