import type { Program, Module } from '../types';

// Signal Academy curriculum — mirrors supabase/training_programs.sql.
// Used as the in-app fallback whenever the training tables in Supabase are
// empty (the SQL seed hasn't been run) or unreachable, so the Academy is
// never blank. Once the DB is seeded, rows from Supabase take precedence
// and unlock per-creator progress tracking.

function grad(a: string, b: string) {
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export const CURRICULUM_PROGRAMS: Program[] = [
  {
    id: 'cur-brand-partnerships',
    title: 'Brand Partnerships 101',
    description: 'Learn how to find brands, write cold outreach that gets replies, and build a pitch deck that converts. The foundation every creator needs.',
    thumbnail_color: grad('#6366f1', '#8b5cf6'),
    is_mandatory: true,
    order_index: 1,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
  {
    id: 'cur-rate-negotiation',
    title: 'Rate Negotiation',
    description: 'Know your worth and prove it. Covers pricing frameworks, counter-offer tactics, and how to negotiate contracts without losing the deal.',
    thumbnail_color: grad('#f59e0b', '#f97316'),
    is_mandatory: false,
    order_index: 2,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
  {
    id: 'cur-content-converts',
    title: 'Content That Converts',
    description: 'Hook formulas, storytelling structures, and CTA strategies that turn views into clicks. Platform-specific tactics for IG, TikTok, and YouTube.',
    thumbnail_color: grad('#10b981', '#0ea5e9'),
    is_mandatory: false,
    order_index: 3,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
  {
    id: 'cur-growing-audience',
    title: 'Growing Your Audience',
    description: 'Algorithm playbooks for every major platform. Consistency systems, collaboration strategies, and how to convert followers into a loyal community.',
    thumbnail_color: grad('#38bdf8', '#6366f1'),
    is_mandatory: false,
    order_index: 4,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
  {
    id: 'cur-media-kit',
    title: 'Media Kit Mastery',
    description: 'Build a media kit that lands brand deals. What to include, how to design it, when to update it, and how to position your stats compellingly.',
    thumbnail_color: grad('#a78bfa', '#ec4899'),
    is_mandatory: false,
    order_index: 5,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
  {
    id: 'cur-legal-contracts',
    title: 'Legal & Contracts',
    description: 'Red flags to spot in brand contracts, IP ownership basics, exclusivity clauses, and what to always negotiate before you sign anything.',
    thumbnail_color: grad('#f43f5e', '#ec4899'),
    is_mandatory: false,
    order_index: 6,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
  {
    id: 'cur-analytics',
    title: 'Analytics & Reporting',
    description: 'Turn your numbers into a story brands want to pay for. How to read your data, build end-of-campaign reports, and use results to get rehired.',
    thumbnail_color: grad('#fb923c', '#f59e0b'),
    is_mandatory: false,
    order_index: 7,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
  {
    id: 'cur-ugc',
    title: 'UGC for Brands',
    description: 'The full UGC creator playbook: deliverable formats, usage rights pricing, how to structure packages, and landing retainer deals with brands.',
    thumbnail_color: grad('#34d399', '#10b981'),
    is_mandatory: false,
    order_index: 8,
    module_count: 3,
    progress_pct: 0,
    is_enrolled: true,
    is_completed: false,
  },
];

export const CURRICULUM_MODULES: Module[] = [
  // Brand Partnerships 101
  { id: 'cur-bp-1', program_id: 'cur-brand-partnerships', title: 'Finding the Right Brands', description: 'How to identify brands that match your niche, values, and audience — and where to find their contact details.', order_index: 1, xp_reward: 50, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-bp-2', program_id: 'cur-brand-partnerships', title: 'Cold Outreach That Gets Replies', description: 'Subject lines, email templates, and DM scripts that get brand managers to actually respond.', order_index: 2, xp_reward: 75, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-bp-3', program_id: 'cur-brand-partnerships', title: 'Building Your Pitch Deck', description: 'Slide-by-slide walkthrough of a pitch deck that has landed six-figure creator deals.', order_index: 3, xp_reward: 100, lesson_count: 0, is_locked: false, is_completed: false },
  // Rate Negotiation
  { id: 'cur-rn-1', program_id: 'cur-rate-negotiation', title: 'How to Price Your Content', description: 'CPM-based pricing, flat fee vs revenue share, and how to set your floor rate without underselling.', order_index: 1, xp_reward: 60, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-rn-2', program_id: 'cur-rate-negotiation', title: 'The Counter-Offer Playbook', description: 'Scripts and tactics for negotiating higher rates without killing the deal or damaging the relationship.', order_index: 2, xp_reward: 80, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-rn-3', program_id: 'cur-rate-negotiation', title: 'Contract Red Flags', description: 'The clauses that cost creators money — exclusivity traps, usage right grabs, and kill-fee gaps.', order_index: 3, xp_reward: 90, lesson_count: 0, is_locked: false, is_completed: false },
  // Content That Converts
  { id: 'cur-cc-1', program_id: 'cur-content-converts', title: 'The Hook Formula', description: '8 proven hook types with real examples from top creators. How to stop the scroll in the first 2 seconds.', order_index: 1, xp_reward: 50, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-cc-2', program_id: 'cur-content-converts', title: 'Storytelling for Creators', description: 'Story arcs that keep viewers watching to the end — and make sponsored content feel native.', order_index: 2, xp_reward: 70, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-cc-3', program_id: 'cur-content-converts', title: 'CTAs That Actually Convert', description: 'Placement, wording, and timing of CTAs across different content formats and platforms.', order_index: 3, xp_reward: 60, lesson_count: 0, is_locked: false, is_completed: false },
  // Growing Your Audience
  { id: 'cur-ga-1', program_id: 'cur-growing-audience', title: 'Instagram & TikTok Algorithms', description: 'How each algorithm ranks and distributes content — and how to post smarter, not just more.', order_index: 1, xp_reward: 70, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-ga-2', program_id: 'cur-growing-audience', title: 'Consistency Systems', description: 'Content calendars, batch filming, and weekly routines that prevent burnout while staying consistent.', order_index: 2, xp_reward: 60, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-ga-3', program_id: 'cur-growing-audience', title: 'Collabs & Cross-Promotion', description: 'How to find the right collaboration partners and structure collabs that grow both audiences.', order_index: 3, xp_reward: 80, lesson_count: 0, is_locked: false, is_completed: false },
  // Media Kit Mastery
  { id: 'cur-mk-1', program_id: 'cur-media-kit', title: 'What Goes in Your Media Kit', description: 'The 10 essential sections every brand looks for — and the 3 that most creators leave out.', order_index: 1, xp_reward: 50, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-mk-2', program_id: 'cur-media-kit', title: 'Positioning Your Stats', description: "How to frame your numbers even when they're small — engagement rate, niche authority, and audience quality.", order_index: 2, xp_reward: 70, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-mk-3', program_id: 'cur-media-kit', title: 'Design & Presentation', description: 'Tools, templates, and design principles to make your kit look agency-level without hiring a designer.', order_index: 3, xp_reward: 60, lesson_count: 0, is_locked: false, is_completed: false },
  // Legal & Contracts
  { id: 'cur-lc-1', program_id: 'cur-legal-contracts', title: 'Understanding Brand Contracts', description: 'Plain-English breakdown of the clauses brands include and what they actually mean for you.', order_index: 1, xp_reward: 80, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-lc-2', program_id: 'cur-legal-contracts', title: 'IP, Exclusivity & Usage Rights', description: 'Who owns the content you create — and how to price and protect your intellectual property.', order_index: 2, xp_reward: 90, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-lc-3', program_id: 'cur-legal-contracts', title: 'What to Always Negotiate', description: 'The 5 things you should always push back on before signing, and scripts to do it professionally.', order_index: 3, xp_reward: 100, lesson_count: 0, is_locked: false, is_completed: false },
  // Analytics & Reporting
  { id: 'cur-ar-1', program_id: 'cur-analytics', title: 'Reading Your Platform Analytics', description: 'Which metrics matter, which are vanity, and how to find the numbers brands actually care about.', order_index: 1, xp_reward: 60, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-ar-2', program_id: 'cur-analytics', title: 'Building Campaign Reports', description: 'A template for end-of-campaign reports that impress brands and increase repeat bookings.', order_index: 2, xp_reward: 80, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-ar-3', program_id: 'cur-analytics', title: 'Using Data to Upsell', description: 'How to use strong results to renegotiate rates, expand scope, and turn one-off deals into retainers.', order_index: 3, xp_reward: 90, lesson_count: 0, is_locked: false, is_completed: false },
  // UGC for Brands
  { id: 'cur-ugc-1', program_id: 'cur-ugc', title: 'UGC vs Influencer Content', description: 'The difference, why brands want both, and how to position yourself for UGC deals alongside influencer work.', order_index: 1, xp_reward: 50, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-ugc-2', program_id: 'cur-ugc', title: 'Pricing & Packages', description: 'How to structure UGC packages, charge for usage rights, and build recurring revenue with brand retainers.', order_index: 2, xp_reward: 80, lesson_count: 0, is_locked: false, is_completed: false },
  { id: 'cur-ugc-3', program_id: 'cur-ugc', title: 'Delivering Professional UGC', description: 'Briefs, revisions, file formats, and client communication that gets you 5-star feedback and rehires.', order_index: 3, xp_reward: 70, lesson_count: 0, is_locked: false, is_completed: false },
];
