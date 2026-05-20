export type Role = 'admin' | 'influencer';
export type AccessLevel = 'owner' | 'admin' | 'influencer';
export type ThemePreference = 'dark' | 'light' | 'system';
export type InfluencerStatus = 'lead' | 'active' | 'negotiating' | 'paused';
export type PaymentStatus = 'pending' | 'partial' | 'paid';
export type CampaignStatus = 'draft' | 'assigned' | 'in_progress' | 'submitted' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type NotificationType = 'info' | 'success' | 'warning';

export interface Profile {
  id: string;
  full_name: string;
  username: string;
  email: string;
  role: Role;
  access_level: AccessLevel;
  avatar_url?: string | null;
  theme_preference?: ThemePreference;
}

export interface InfluencerProfile {
  id: string;
  profile_id: string;
  niche?: string | null;
  location?: string | null;
  bio?: string | null;
  status: InfluencerStatus;
  manager_name?: string | null;
  instagram_handle?: string | null;
  instagram_followers?: number | null;
  tiktok_handle?: string | null;
  tiktok_followers?: number | null;
  youtube_handle?: string | null;
  youtube_followers?: number | null;
}

export interface Deal {
  id: string;
  influencer_id?: string | null;
  brand_name: string;
  platform: string;
  deliverables: string;
  deadline?: string | null;
  amount: number;
  payment_status: PaymentStatus;
  campaign_status: CampaignStatus;
  notes?: string | null;
  proof_required: boolean;
}

export interface Task {
  id: string;
  assigned_to: string;
  assigned_by?: string | null;
  related_deal_id?: string | null;
  title: string;
  description?: string | null;
  due_date?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  requires_proof: boolean;
  completed_at?: string | null;
  is_ai_generated?: boolean;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  is_read: boolean;
  related_entity_type?: string | null;
  related_entity_id?: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface UploadFile {
  id: string;
  uploader_id: string;
  related_type?: string | null;
  related_id?: string | null;
  file_name: string;
  file_url: string;
  file_category: 'contract' | 'brief' | 'proof' | 'invoice' | 'media_kit' | 'general';
  created_at: string;
}

export interface TrainingModule {
  id: string;
  title: string;
  description: string;
  category: 'content_creation' | 'brand_deals' | 'analytics' | 'mindset' | 'platform_growth';
  duration_minutes: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  emoji: string;
  content_type: 'video' | 'article' | 'quiz' | 'challenge';
  is_completed: boolean;
  completed_at?: string | null;
  points: number;
  order_index: number;
  content_url?: string | null;
  tips?: string[];
}

export interface BrandDealScore {
  total: number;
  follower_score: number;
  engagement_score: number;
  task_completion_score: number;
  training_score: number;
  consistency_score: number;
  tier: 'starter' | 'rising' | 'established' | 'elite';
  next_milestone: string;
  next_milestone_threshold: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  emoji: string;
  category: 'milestone' | 'consistency' | 'deals' | 'training';
  is_earned: boolean;
  earned_at?: string | null;
  progress: number;
  target: number;
}

export interface ContentAnalytics {
  date: string;
  ig_followers: number;
  tt_followers: number;
  engagement_rate: number;
  reach: number;
  impressions: number;
}

export interface EarningsRecord {
  id: string;
  deal_id: string;
  brand_name: string;
  amount: number;
  status: 'paid' | 'pending' | 'processing';
  date: string;
  platform: string;
}

export interface ContentEntry {
  id: string;
  date: string; // ISO date YYYY-MM-DD
  day_label: string; // 'Mon', 'Tue' etc.
  platform: 'instagram' | 'tiktok' | 'youtube' | 'multi';
  content_type: 'reel' | 'story' | 'post' | 'tiktok' | 'youtube' | 'live';
  title: string;
  hook?: string;
  caption?: string;
  status: 'idea' | 'filming' | 'editing' | 'scheduled' | 'posted';
  is_brand_deal?: boolean;
  brand_name?: string;
}

export interface Goal {
  id: string;
  label: string;
  emoji: string;
  current: number;
  target: number;
  unit: string;
  category: 'followers' | 'earnings' | 'deals' | 'engagement' | 'content';
  period: 'monthly' | 'weekly';
}

export interface PipelineBrief {
  id: string;
  brand_name: string;
  industry: string;
  budget_range: string;
  platform: string;
  deliverables: string;
  deadline: string;
  urgency: 'hot' | 'warm' | 'cold';
  matched_creators: string[];
  notes?: string;
}
