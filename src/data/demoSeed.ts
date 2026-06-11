import type {
  Profile, Brand, Deal, Program, Module, Lesson,
  Assignment, Opportunity, Resource, AppNotification,
  Message, GrowthDataPoint, HealthFlag,
} from '../types';

// All demo/seed data has been removed. These empty exports remain so pages
// that haven't been wired to Supabase yet render their empty states instead
// of fake content. As each page gets real DB wiring, drop its import here.

export const DEMO_STAFF: Profile[] = [];
export const DEMO_CREATORS: Profile[] = [];
export const DEMO_BRANDS: Brand[] = [];
export const DEMO_DEALS: Deal[] = [];
export const DEMO_PROGRAMS: Program[] = [];
export const DEMO_MODULES: Module[] = [];
export const DEMO_LESSONS: Lesson[] = [];
export const DEMO_PENDING_ASSIGNMENTS: Assignment[] = [];
export const DEMO_OPPORTUNITIES: Opportunity[] = [];
export const DEMO_RESOURCES: Resource[] = [];
export const DEMO_NOTIFICATIONS_CREATOR: AppNotification[] = [];
export const DEMO_NOTIFICATIONS_STAFF: AppNotification[] = [];
export const DEMO_MESSAGES: Message[] = [];
export const DEMO_GROWTH_DATA: GrowthDataPoint[] = [];
export const DEMO_HEALTH_FLAGS: HealthFlag[] = [];

export const DEMO_FINANCIALS: {
  revenue_this_month: number;
  revenue_last_month: number;
  commission_earned: number;
  pipeline_value: number;
  outstanding_payments: number;
  total_paid_out: number;
  creator_payouts: { creator_id: string; creator_name: string; total_earned: number; ytd: number; commission_split: string }[];
} = {
  revenue_this_month: 0,
  revenue_last_month: 0,
  commission_earned: 0,
  pipeline_value: 0,
  outstanding_payments: 0,
  total_paid_out: 0,
  creator_payouts: [],
};
