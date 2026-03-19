export interface User {
  id: string;
  username: string;
  name: string;
  role: 'admin' | 'influencer';
  avatar?: string;
  email?: string;
}

export interface Influencer extends User {
  niche: string;
  location: string;
  bio?: string;
  status: 'Active' | 'Onboarding' | 'Paused' | 'Suspended';
  eligibility_score: number;
  eligible_for_brands: boolean;
  
  // Social Stats
  ig_handle?: string;
  ig_followers?: number;
  tiktok_handle?: string;
  tiktok_followers?: number;
  youtube_handle?: string;
  youtube_followers?: number;
  
  // New Analytics Tracking
  thirty_day_reach?: number;
  engagement_rate?: number;
  audience_top_cities?: string[];
  
  // Health/Status
  last_mood?: 'great' | 'good' | 'okay' | 'stressed' | 'burnt' | 'inspired';
  onboarded: boolean;
}

export interface BrandDeal {
  id: number;
  influencer_id: string;
  brand_name: string;
  brand_niche: string;
  deal_value: number;
  signal_commission: number;
  stage: 'Pitching' | 'In Talks' | 'Negotiating' | 'Closed';
  notes?: string;
  created_at: string;
}

export interface Task {
  id: number;
  influencer_id: string;
  text: string;
  type: 'daily' | 'weekly' | 'monthly' | 'one-time';
  priority: 'high' | 'medium' | 'low';
  due_date?: string;
  done: boolean;
  source?: 'admin' | 'ai';
}
