import { tk } from './lib/i18n';

// ── Roles ──────────────────────────────────────────────────────
export type UserRole = 'owner' | 'admin' | 'ops' | 'creator';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type CreatorTier = 'nano' | 'micro' | 'macro' | 'mega';
export type XPLevel = 'emerging' | 'rising' | 'established' | 'power' | 'icon';
export type DealStage =
  | 'prospecting' | 'pitched' | 'negotiating' | 'contracted'
  | 'brief_delivered' | 'content_live' | 'payment_pending' | 'closed';
export type Platform = 'instagram' | 'tiktok' | 'youtube' | 'x' | 'linkedin';
export type LessonType = 'video' | 'written' | 'assignment' | 'quiz' | 'download';
export type RelationshipStatus = 'prospect' | 'active' | 'inactive';
export type AssignmentStatus = 'submitted' | 'approved' | 'needs_revision';

// ── Core user/profile ──────────────────────────────────────────
export interface Profile {
  id: string;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  avatar_url?: string | null;
  /** Media kit header image (migration 020). Public by intent. */
  banner_url?: string | null;
  // creator-specific
  niche?: string | null;
  /**
   * Every niche a creator works in (migration 018). `niche` above is the
   * FIRST of these and stays the one-word label; this is what matching reads.
   */
  niches?: string[] | null;
  tier?: CreatorTier | null;
  instagram_handle?: string | null;
  tiktok_handle?: string | null;
  youtube_handle?: string | null;
  // Added in migration 011 — Settings offered these fields with no column
  // behind them, so they could be typed and never saved.
  twitter_handle?: string | null;
  threads_handle?: string | null;
  linkedin_handle?: string | null;
  /** Staff only (052): the title creators see beside replies. NULL shows "Manager". */
  staff_title?: string | null;
  /** 053: when this account saw its welcome. NULL shows it (once per account). */
  welcomed_at?: string | null;
  /** 055: what they need from Signal (their words), updatable from their profile. */
  signal_need?: string | null;
  support_interests?: string[] | null;
  support_other?: string | null;
  signal_need_updated_at?: string | null;
  /** 057: their own dashboard look. */
  ui_prefs?: { accent?: string | null; font?: string | null; lang?: string | null } | null;
  website_url?: string | null;
  instagram_followers?: number;
  tiktok_followers?: number;
  youtube_subscribers?: number;
  engagement_rate?: number;
  manager_id?: string | null;
  manager_name?: string | null;
  xp?: number;
  level?: XPLevel;
  health_score?: number;
  bio?: string | null;
  location?: string | null;
  // Added in migration 015. Onboarding collected all four and had nowhere to
  // put them, so they were concatenated into the bio — words the creator
  // never wrote, on the page that carries their name.
  tenure?: string | null;
  content_types?: string[] | null;
  // Added in migration 016. Demand-first sourcing means most creator records
  // are NOT represented talent, and the old relationship_status
  // (prospect/active/inactive) was too coarse to say whether someone has
  // actually delivered for Signal.
  signal_stage?: SignalStage | null;
  sourced_from?: string | null;
  restricted_categories?: string[] | null;
  min_rate_pence?: number | null;
  /** STAFF ONLY — must never reach a brand-facing shortlist view. */
  reliability_notes?: string | null;
  worked_with_brands?: boolean | null;
  creator_goal?: string | null;
  joined_at?: string;
  last_active?: string;
  // approval workflow
  approval_status?: ApprovalStatus;
  approved_at?: string | null;
  approved_by?: string | null;
  // legacy compat
  access_level?: string;
}

// ── Pending Registration ───────────────────────────────────────
export interface PendingRegistration {
  id: string;
  user_id?: string | null;
  email: string;
  full_name: string;
  instagram_handle?: string | null;
  tiktok_handle?: string | null;
  youtube_handle?: string | null;
  // Added in migration 011 — Settings offered these fields with no column
  // behind them, so they could be typed and never saved.
  twitter_handle?: string | null;
  threads_handle?: string | null;
  linkedin_handle?: string | null;
  website_url?: string | null;
  primary_platform?: string | null;
  oauth_provider: 'google' | 'email';
  status: ApplicationStatus;
  review_notes?: string | null;
  created_at: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;

  // ── The application proper (023) ──────────────────────────────
  // Identity
  legal_name?: string | null;
  display_name?: string | null;
  phone?: string | null;
  country?: string | null;
  city?: string | null;
  timezone?: string | null;
  avatar_url?: string | null;
  // Creator identity
  bio?: string | null;
  primary_niche?: string | null;
  niches?: string[] | null;
  languages?: string[] | null;
  content_formats?: string[] | null;
  creator_type?: CreatorType | null;
  portfolio_url?: string | null;
  media_kit_url?: string | null;
  // Socials
  instagram_url?: string | null;
  tiktok_url?: string | null;
  youtube_url?: string | null;
  other_social_urls?: string[] | null;
  // Business
  rate_card?: string | null;
  preferred_currency?: string | null;
  preferred_campaign_types?: string[] | null;
  preferred_brand_categories?: string[] | null;
  excluded_categories?: string[] | null;
  previous_brands?: string | null;
  dream_brands?: string | null;
  available_for_paid?: boolean | null;
  // Audience — SELF-REPORTED at application time. Do not present these as
  // verified; a provider-backed figure arrives separately.
  instagram_followers?: number | null;
  tiktok_followers?: number | null;
  youtube_subscribers?: number | null;
  average_views?: number | null;
  /** YouTube: how often they upload (068). several_weekly | weekly | fortnightly | monthly | less_than_monthly */
  upload_frequency?: string | null;
  /** YouTube: typical views on recent Shorts (068); average_views is long-form. */
  shorts_average_views?: number | null;
  audience_countries?: string[] | null;
  audience_age_range?: string | null;
  audience_gender_split?: string | null;
  // Consent — timestamps, not booleans
  terms_accepted_at?: string | null;
  /** When the applicant confirmed they are 18 or over (migration 040). */
  adult_confirmed_at?: string | null;
  /** 055: the one thing they need most from Signal, and the support they want. */
  signal_need?: string | null;
  support_interests?: string[] | null;
  support_other?: string | null;
  review_consent_at?: string | null;
  agreement_signed_at?: string | null;
  // Review
  submitted_at?: string | null;
  /** STAFF ONLY. Never rendered on a creator-facing surface. */
  internal_notes?: string | null;
  /** Applicant-visible: what the manager still needs. */
  info_requested?: string | null;
  info_requested_at?: string | null;
}

/**
 * The application lifecycle.
 *
 * `pending` IS the submitted state — it predates the others and
 * profiles.approval_status mirrors it, so renaming it would be a data
 * migration for a synonym. See migration 023.
 */
export type ApplicationStatus =
  | 'draft' | 'pending' | 'under_review' | 'approved' | 'rejected' | 'needs_more_info';

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  draft:           tk('Draft'),
  pending:         tk('Submitted'),
  under_review:    tk('Under review'),
  approved:        tk('Approved'),
  rejected:        tk('Declined'),
  needs_more_info: tk('More information needed'),
};

export type CreatorType = 'ugc' | 'influencer' | 'both';

export const CREATOR_TYPE_LABEL: Record<CreatorType, string> = {
  ugc:        tk('UGC creator'),
  influencer: tk('Influencer'),
  both:       tk('Both'),
};

// ── Brand ─────────────────────────────────────────────────────
export interface Brand {
  id: string;
  name: string;
  logo_url?: string | null;
  industry: string;
  niche_tags: string[];
  typical_budget_min?: number;
  typical_budget_max?: number;
  contact_name?: string | null;
  contact_email?: string | null;
  instagram_handle?: string | null;
  notes?: string | null;
  relationship_status: RelationshipStatus;
  deals_count?: number;
  created_at: string;
}

// ── Deal ──────────────────────────────────────────────────────
export interface Deal {
  id: string;
  brand_id?: string | null;
  brand_name: string;
  brand_logo?: string | null;
  title: string;
  stage: DealStage;
  deal_value: number;
  agency_commission_pct: number;
  creator_payout: number;
  deliverables: string;
  platform: Platform | 'multi';
  deadline?: string | null;
  brief_url?: string | null;
  contract_url?: string | null;
  notes?: string | null;
  creator_ids: string[];
  creator_names: string[];
  created_at: string;
  updated_at?: string;
  currency?: string; // ISO-4217, defaults to GBP for pre-005 rows
  // legacy compat
  payment_status?: string;
  campaign_status?: string;
  amount?: number;
  proof_required?: boolean;
}

// ── Training ──────────────────────────────────────────────────
export interface Program {
  id: string;
  title: string;
  description: string;
  thumbnail_color: string; // gradient CSS
  niche?: string | null;
  tier?: CreatorTier | null;
  is_mandatory: boolean;
  order_index: number;
  module_count: number;
  // computed for creator
  progress_pct?: number;
  is_enrolled?: boolean;
  is_completed?: boolean;
  next_lesson_id?: string | null;
}

export interface Module {
  id: string;
  program_id: string;
  title: string;
  description?: string | null;
  order_index: number;
  xp_reward: number;
  lesson_count: number;
  is_locked?: boolean;
  is_completed?: boolean;
}

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  type: LessonType;
  content?: string | null;
  video_url?: string | null;
  download_url?: string | null;
  duration_minutes?: number;
  order_index: number;
  is_required: boolean;
  xp_reward: number;
  is_completed?: boolean;
}

export interface Assignment {
  id: string;
  lesson_id: string;
  lesson_title: string;
  creator_id: string;
  creator_name: string;
  content?: string | null;
  file_url?: string | null;
  status: AssignmentStatus;
  feedback?: string | null;
  reviewed_by?: string | null;
  submitted_at: string;
  reviewed_at?: string | null;
}

// ── Opportunities ─────────────────────────────────────────────
export type OpportunityStatus = 'draft' | 'published' | 'closed' | 'archived';
export type OpportunityVisibility = 'roster' | 'matched' | 'invited' | 'private';

export interface Opportunity {
  id: string;
  brand_id?: string | null;
  brand_name: string;
  title: string;
  description: string;
  platform: Platform | 'multi';
  pay_min: number;
  pay_max: number;
  required_niche?: string[] | null;
  required_tier?: CreatorTier[] | null;
  deadline: string;
  spots_available: number;
  spots_taken: number;
  created_at: string;
  has_expressed_interest?: boolean;
  // provenance + lifecycle (005)
  created_by?: string | null;
  created_by_role?: UserRole | null;
  created_on_behalf_of_brand_id?: string | null;
  status?: OpportunityStatus;
  visibility?: OpportunityVisibility;
  published_at?: string | null;
  campaign_start?: string | null;
  campaign_end?: string | null;
  currency?: string;
  // The one user-facing lifecycle (016). `status` above is publication state
  // (draft/published/closed) and is a different axis — this is how far the
  // campaign has actually got.
  stage?: CampaignStage;
  objective?: string | null;
  target_audience?: string | null;
  target_market?: string | null;
  product_service?: string | null;
  required_messages?: string | null;
  prohibited_claims?: string | null;
  reporting_expected?: string | null;
  budget_total?: number | null;
  brand_approver_name?: string | null;
  brand_approver_email?: string | null;
  /** STAFF ONLY. */
  internal_notes?: string | null;
  cancelled_reason?: string | null;
  // display projection (opportunity_feed view)
  posted_by_name?: string | null;
  on_behalf_of_brand_name?: string | null;
  brand_logo_url?: string | null;
  is_invited?: boolean;
  invited_at?: string | null;
  // commercial detail (006)
  category?: string | null;
  campaign_type?: string | null;
  compensation_type?: 'paid' | 'gifted' | 'paid_gifted' | 'negotiable' | 'tbc' | null;
  deliverables_json?: unknown;         // JSONB array — parse via lib/opportunities
  content_deadline?: string | null;
  expected_live_date?: string | null;
  location?: string | null;
  usage_organic?: boolean | null;
  usage_paid_media?: boolean | null;
  usage_whitelisting?: boolean | null;
  usage_raw_files?: boolean | null;
  usage_editing?: boolean | null;
  usage_duration?: string | null;
  usage_territory?: string | null;
  exclusivity_category?: string | null;
  exclusivity_duration?: string | null;
  exclusivity_territory?: string | null;
  // This creator's own interest row, when loaded for a specific creator.
  // Shape lives in lib/opportunities (OpportunityInterest) — typed loosely
  // here to keep types.ts free of lib imports.
  interest?: {
    opportunity_id: string;
    creator_id: string;
    status: 'interested' | 'declined' | 'selected' | 'not_selected' | 'withdrawn';
    decline_reason?: string | null;
    expressed_at?: string;
    updated_at?: string;
  } | null;
}

// ── Briefs / deliverable review (canonical workflow entities) ──
export type BriefStatus = 'draft' | 'sent' | 'approved' | 'rejected';
export type ContentApprovalStatus = 'pending' | 'approved' | 'revision_requested';

export interface Brief {
  id: string;
  deal_id?: string | null;
  creator_id: string;
  title: string;
  content?: string | null;
  deliverables: string[];
  deadline?: string | null;
  status: BriefStatus;
  created_at: string;
}

export interface ContentApproval {
  id: string;
  brief_id?: string | null;
  creator_id: string;
  content_url?: string | null;
  caption?: string | null;
  status: ContentApprovalStatus;
  feedback?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

// ── Audit (append-only, staff-readable) ───────────────────────
export interface AuditEntry {
  actor_id: string;
  actor_role?: UserRole;
  action: string;       // e.g. 'opportunity.create'
  entity_type: string;  // e.g. 'opportunity'
  entity_id?: string;
  previous_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  reason?: string;
}

// ── Resources ─────────────────────────────────────────────────
export interface Resource {
  id: string;
  title: string;
  description: string;
  preview_text?: string;
  category: 'rate-cards' | 'templates' | 'guides' | 'contracts' | 'media-kit';
  file_url: string;
  file_type: 'pdf' | 'doc' | 'xlsx' | 'zip';
  visible_to: 'all' | 'micro' | 'macro' | 'mega';
  created_at: string;
}

// ── XP / Gamification ─────────────────────────────────────────
export interface XPEvent {
  id: string;
  creator_id: string;
  event_type: string;
  xp_earned: number;
  description: string;
  created_at: string;
}

// ── Messaging ─────────────────────────────────────────────────
export interface Message {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_role: UserRole;
  recipient_id: string;
  body: string;
  is_read: boolean;
  is_pinned?: boolean;
  created_at: string;
}

// ── Notifications ─────────────────────────────────────────────
export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'deal' | 'payment' | 'content' | 'training' | 'growth' | 'negotiation' | 'info' | 'warning' | 'success';
  subtype?: string; // e.g. 'deal_opened', 'deal_approved', 'deal_closed', 'payment_received', 'content_approved', 'content_rejected', 'training_due', 'negotiation_offer', 'follower_milestone', 'rate_benchmark'
  is_read: boolean;
  created_at: string;
  action_label?: string;   // e.g. "View Deal", "Review Content", "Accept Offer"
  action_page?: string;    // e.g. 'deals', 'approval', 'negotiate'
  /**
   * The record action_page should open (migration 016).
   *
   * Database triggers write this; older notifications carry the same id in
   * metadata.opportunity_id instead. Readers must accept both, or every
   * notification raised before 016 stops deep-linking.
   */
  action_id?: string | null;
  priority?: 'urgent' | 'high' | 'normal';
  metadata?: Record<string, string | number>; // flexible extra data
  /** One-per-event key (042); announcements carry e.g. 'whats_new:2026-09-29'. */
  dedupe_key?: string | null;
}

// ── Analytics ─────────────────────────────────────────────────
export interface GrowthDataPoint {
  date: string;
  ig_followers: number;
  tt_followers: number;
  yt_subscribers: number;
  tw_followers?: number;
  th_followers?: number;
  engagement_rate: number;
  reach: number;
}

export interface HealthFlag {
  creator_id: string;
  creator_name: string;
  flag: string;
  severity: 'warning' | 'critical';
}

// ── XP config ─────────────────────────────────────────────────
export const XP_LEVELS: Record<XPLevel, { label: string; min: number; max: number; color: string; next?: XPLevel }> = {
  emerging:    { label: tk('Emerging'),      min: 0,    max: 499,  color: '#64748b', next: 'rising' },
  rising:      { label: tk('Rising'),        min: 500,  max: 1499, color: '#3b82f6', next: 'established' },
  established: { label: tk('Established'),   min: 1500, max: 3499, color: '#6366f1', next: 'power' },
  power:       { label: tk('Power Creator'), min: 3500, max: 7499, color: '#a78bfa', next: 'icon' },
  icon:        { label: tk('Icon'),          min: 7500, max: 99999, color: '#f59e0b' },
};

export const TIER_CONFIG: Record<CreatorTier, { label: string; min: string; max: string; color: string; bg: string }> = {
  nano:  { label: tk('Nano'),  min: '1K',   max: '10K',  color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' },
  micro: { label: tk('Micro'), min: '10K',  max: '100K', color: '#60a5fa', bg: 'rgba(96,165,250,0.12)'  },
  macro: { label: tk('Macro'), min: '100K', max: '1M',   color: '#a78bfa', bg: 'rgba(167,139,250,0.12)' },
  mega:  { label: tk('Mega'),  min: '1M',   max: '+',    color: '#fbbf24', bg: 'rgba(251,191,36,0.12)'  },
};

export const DEAL_STAGES: { key: DealStage; label: string; short: string }[] = [
  { key: 'prospecting',     label: tk('Prospecting'),     short: tk('Prospect') },
  { key: 'pitched',         label: tk('Pitched'),         short: tk('Pitched')  },
  { key: 'negotiating',     label: tk('Negotiating'),     short: tk('Negotiating') },
  { key: 'contracted',      label: tk('Contracted'),      short: tk('Contracted') },
  { key: 'brief_delivered', label: tk('Brief Delivered'), short: tk('Briefed')  },
  { key: 'content_live',    label: tk('Content Live'),    short: tk('Live')     },
  { key: 'payment_pending', label: tk('Payment Pending'), short: tk('Pending')  },
  { key: 'closed',          label: tk('Closed'),          short: tk('Closed')   },
];

export const PLATFORM_CONFIG = {
  instagram: { label: 'Instagram', color: '#e1306c', bg: 'linear-gradient(135deg,#833ab4,#fd1d1d,#fcb045)' },
  tiktok:    { label: 'TikTok',    color: '#ff0050', bg: '#010101' },
  youtube:   { label: 'YouTube',   color: '#ff0000', bg: '#ff0000' },
  x:         { label: 'X',         color: '#ffffff', bg: '#000000' },
  twitter:   { label: 'X',         color: '#ffffff', bg: '#000000' },
  threads:   { label: 'Threads',   color: '#ffffff', bg: '#000000' },
  linkedin:  { label: 'LinkedIn',  color: '#0A66C2', bg: '#0a66c2' },
  multi:     { label: tk('Multi'),     color: '#6366f1', bg: 'linear-gradient(135deg,#6366f1,#ec4899)' },
};

// ─────────────────────────────────────────────────────────────────────────────
//  Campaign lifecycle (migration 016)
//
//  Before 016 there were two disconnected halves: `opportunities` (matching)
//  and `deals` (delivery), with no key between them. A creator could be
//  invited and express interest, and the trail stopped — nothing turned an
//  interested creator into a selected one. `opportunities` is now the
//  canonical campaign and CampaignCreator is the join that carries a campaign
//  per creator.
// ─────────────────────────────────────────────────────────────────────────────

export type CampaignStage =
  | 'brief' | 'matching' | 'selection' | 'production' | 'review'
  | 'approved' | 'live' | 'reporting' | 'complete' | 'cancelled';

/** Ordered for progress display. `cancelled` is deliberately not on the line. */
export const CAMPAIGN_STAGE_ORDER: CampaignStage[] = [
  'brief', 'matching', 'selection', 'production',
  'review', 'approved', 'live', 'reporting', 'complete',
];

export const CAMPAIGN_STAGE_LABEL: Record<CampaignStage, string> = {
  brief:      tk('Brief'),
  matching:   tk('Matching'),
  selection:  tk('Creator selection'),
  production: tk('In production'),
  review:     tk('Review'),
  approved:   tk('Approved'),
  live:       tk('Live'),
  reporting:  tk('Reporting'),
  complete:   tk('Complete'),
  cancelled:  tk('Cancelled'),
};

/** Where a creator sits with Signal. Never deleted — moved to `inactive`. */
export type SignalStage =
  | 'research_pool' | 'campaign_candidate' | 'trial'
  | 'recurring' | 'core' | 'inactive';

export const SIGNAL_STAGE_LABEL: Record<SignalStage, string> = {
  research_pool:      tk('Research pool'),
  campaign_candidate: tk('Campaign candidate'),
  trial:              tk('Trial'),
  recurring:          tk('Recurring'),
  core:               tk('Core roster'),
  inactive:           tk('Inactive'),
};

export type CampaignCreatorState =
  | 'shortlisted' | 'selected' | 'declined_by_brand' | 'withdrawn'
  | 'in_production' | 'delivered' | 'live' | 'complete';

/**
 * Payment STATE, not a payout system.
 *
 * `estimated` is the default and is deliberately not `pending`: a figure
 * nobody has agreed yet must not read as money owed, and scheduled money must
 * never render as received.
 */
export type PaymentState =
  | 'estimated' | 'pending' | 'invoiced' | 'processing'
  | 'paid' | 'overdue' | 'cancelled';

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  estimated:  tk('Estimated'),
  pending:    tk('Pending'),
  invoiced:   tk('Invoiced'),
  processing: tk('Processing'),
  paid:       tk('Paid'),
  overdue:    tk('Overdue'),
  cancelled:  tk('Cancelled'),
};

/** Only these mean money has actually arrived. */
export const PAYMENT_STATE_IS_RECEIVED: Record<PaymentState, boolean> = {
  estimated: false, pending: false, invoiced: false, processing: false,
  paid: true, overdue: false, cancelled: false,
};

export interface CampaignCreator {
  id: string;
  opportunity_id: string;
  creator_id: string;
  state: CampaignCreatorState;
  shortlisted_at?: string | null;
  shortlisted_by?: string | null;
  selected_at?: string | null;
  selected_by?: string | null;
  /** Why staff put this creator forward. Brand-visible: it is the argument. */
  match_rationale?: string | null;

  /** Integer pence. NUMERIC money elsewhere in this codebase has already drifted. */
  fee_pence?: number | null;
  currency?: string;
  /** The rate actually applied. The sliding bands live in lib/commission.ts. */
  commission_pct?: number | null;
  paid_direct_by_brand?: boolean;

  deliverables_json?: unknown[];
  content_deadline?: string | null;
  live_date?: string | null;

  live_url?: string | null;
  metric_views?: number | null;
  metric_reach?: number | null;
  metric_impressions?: number | null;
  metric_engagements?: number | null;
  metric_clicks?: number | null;
  /** Where the numbers came from. A metric with no provenance is worse than none. */
  metrics_source?: string | null;
  metrics_captured_at?: string | null;

  payment_state: PaymentState;
  payment_state_at?: string | null;

  /** STAFF ONLY. */
  internal_notes?: string | null;

  created_at: string;
  updated_at?: string;

  // Joined for display — never written back.
  creator_name?: string;
  creator_username?: string;
  creator_avatar?: string | null;
  creator_niche?: string | null;
}
