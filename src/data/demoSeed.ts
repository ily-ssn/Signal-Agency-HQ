export const DEMO_ADMINS = [
  {
    full_name: 'Shayne Lewis',
    username: 'shaynesignal',
    email: 'shayne@luxenovastudios.com',
    role: 'admin',
    access_level: 'owner',
  },
  {
    full_name: 'Craig Henderson',
    username: 'craigsignal',
    email: 'craigh859@gmail.com',
    role: 'admin',
    access_level: 'admin',
  },
];

export const DEMO_INFLUENCER = {
  full_name: 'Maya Thompson',
  username: 'mayasignal',
  email: 'maya.demo@signalagency.app',
  role: 'influencer',
  niche: 'Beauty / Lifestyle',
  location: 'London, UK',
  bio: 'Lifestyle creator focused on beauty routines, GRWM content, soft luxury visuals, and daily short-form content.',
  status: 'active',
  manager_name: 'Craig Henderson',
  instagram_handle: '@mayathompson',
  instagram_followers: 84200,
  tiktok_handle: '@mayaeditsdaily',
  tiktok_followers: 129000,
};

export const DEMO_DEALS = [
  {
    brand_name: 'Luma Skin',
    platform: 'Instagram Reel + Story Set',
    deliverables: '1 reel, 3 story frames, 2 edited product stills',
    deadline: '2026-04-05',
    amount: 1800,
    payment_status: 'pending',
    campaign_status: 'assigned',
    notes: 'Spring hydration campaign. Warm neutral visuals.',
    proof_required: true,
  },
  {
    brand_name: 'Veloura Active',
    platform: 'TikTok',
    deliverables: '2 TikToks with product tag and CTA',
    deadline: '2026-04-12',
    amount: 2400,
    payment_status: 'partial',
    campaign_status: 'in_progress',
    notes: 'Performancewear drop. Fast-paced daily-routine style.',
    proof_required: true,
  },
];

export const DEMO_TASKS = [
  {
    title: 'Review campaign brief',
    description: 'Read the Luma Skin brief and confirm visual direction.',
    priority: 'high',
    status: 'todo',
    requires_proof: false,
    due_date: '2026-04-01T10:00:00Z',
  },
  {
    title: 'Upload first content draft',
    description: 'Submit first reel draft for approval.',
    priority: 'high',
    status: 'in_progress',
    requires_proof: true,
    due_date: '2026-04-03T16:00:00Z',
  },
  {
    title: 'Confirm posting window',
    description: 'Reply with preferred publish slot for Veloura Active.',
    priority: 'medium',
    status: 'todo',
    requires_proof: false,
    due_date: '2026-04-02T12:00:00Z',
  },
];

export const DEMO_NOTIFICATIONS = [
  {
    title: 'New deal assigned',
    message: 'Luma Skin has been assigned to Maya Thompson.',
    type: 'success',
  },
  {
    title: 'Task due soon',
    message: 'Upload first content draft is due in 48 hours.',
    type: 'warning',
  },
  {
    title: 'New message',
    message: 'Craig Henderson sent a new message.',
    type: 'info',
  },
];