import type { Profile, UserRole } from '../types';

export const isOwner   = (u: Profile | null): boolean => u?.role === 'owner';
export const isAdmin   = (u: Profile | null): boolean => u?.role === 'admin';
export const isOps     = (u: Profile | null): boolean => u?.role === 'ops';
export const isCreator = (u: Profile | null): boolean => u?.role === 'creator';

export const isLeadership = (u: Profile | null): boolean => isOwner(u) || isAdmin(u);
export const isStaff      = (u: Profile | null): boolean => isLeadership(u) || isOps(u);

export const canViewFinancials  = (u: Profile | null): boolean => isOwner(u);
export const canManageTraining  = (u: Profile | null): boolean => isLeadership(u);
export const canManageDeals     = (u: Profile | null): boolean => isStaff(u);
export const canManageCreators  = (u: Profile | null): boolean => isStaff(u);

export type AgencyPage =
  | 'command' | 'roster' | 'pipeline' | 'deal-kanban' | 'brands' | 'training'
  | 'financials' | 'analytics' | 'comms' | 'calendar' | 'pitch' | 'contracts'
  | 'smart-match' | 'invoices' | 'approval' | 'brand-crm' | 'whitelabel' | 'onboarding'
  | 'ai-assistant' | 'daily-brief' | 'brain-feed' | 'registrations';

export const isPending  = (u: { approval_status?: string } | null): boolean => u?.approval_status === 'pending';
export const isRejected = (u: { approval_status?: string } | null): boolean => u?.approval_status === 'rejected';
export const isApproved = (u: { approval_status?: string } | null): boolean =>
  !u?.approval_status || u.approval_status === 'approved';

export type CreatorPage =
  | 'home' | 'deals' | 'academy' | 'opportunities' | 'growth' | 'resources'
  | 'earnings' | 'media-kit' | 'notifications'
  | 'negotiate' | 'campaign-perf' | 'availability' | 'community'
  | 'ai-assistant' | 'daily-brief' | 'settings' | 'rate-calculator';

export const AGENCY_NAV: Array<{ id: AgencyPage; label: string; section?: string }> = [
  { id: 'command',    label: 'Command Centre',   section: 'Overview'      },
  { id: 'roster',     label: 'Creator Roster',   section: 'Management'    },
  { id: 'pipeline',    label: 'Deal Pipeline',    section: 'Deals'         },
  { id: 'deal-kanban', label: 'Deal Kanban'                               },
  { id: 'brands',     label: 'Brand Vault'                                },
  { id: 'brand-crm',  label: 'Brand CRM'                                  },
  { id: 'smart-match',label: 'Smart Match'                                },
  { id: 'approval',   label: 'Content Approval'                           },
  { id: 'invoices',   label: 'Invoices'                                   },
  { id: 'pitch',      label: 'Pitch Builder'                              },
  { id: 'contracts',  label: 'Contracts'                                  },
  { id: 'training',   label: 'Academy',          section: 'Content'       },
  { id: 'calendar',   label: 'Content Calendar'                           },
  { id: 'analytics',  label: 'Analytics',        section: 'Intelligence'  },
  { id: 'financials', label: 'Financials'                                 },
  { id: 'comms',      label: 'Comms',            section: 'Team'          },
  { id: 'whitelabel',    label: 'White-label',      section: 'Settings'      },
  { id: 'onboarding',   label: 'Agency Setup'                             },
  { id: 'ai-assistant',   label: 'AI Assistant',    section: 'AI Brain'     },
  { id: 'daily-brief',   label: 'Daily Brief'                             },
  { id: 'brain-feed',    label: 'Brain Feed'                              },
  { id: 'registrations', label: 'Registrations',   section: 'Access'      },
];

export const CREATOR_NAV: Array<{ id: CreatorPage; label: string; section?: string }> = [
  { id: 'home',          label: 'Home',             section: 'Overview'  },
  { id: 'daily-brief',   label: 'Daily Brief'                            },
  { id: 'notifications', label: 'Notifications'                          },
  { id: 'opportunities', label: 'Opportunities',    section: 'Career'    },
  { id: 'deals',         label: 'Campaigns'                              },
  { id: 'negotiate',     label: 'Negotiations'                           },
  { id: 'earnings',      label: 'Money'                                  },
  { id: 'campaign-perf', label: 'Campaign Results'                       },
  { id: 'academy',       label: 'Academy',          section: 'Growth'    },
  { id: 'growth',        label: 'Performance'                            },
  { id: 'availability',  label: 'Availability'                           },
  { id: 'community',     label: 'Community'                              },
  { id: 'media-kit',     label: 'Media Kit',        section: 'Profile'   },
  { id: 'resources',     label: 'Resources'                              },
  { id: 'settings',      label: 'Settings'                               },
  { id: 'ai-assistant',  label: 'AI Assistant',     section: 'AI Brain'  },
  { id: 'rate-calculator', label: 'Rate Calculator',  section: 'Tools'     },
];

// Nav items always visible in the creator sidebar; the rest sit behind "More".
// Shared with AppShellSkeleton so the pre-paint matches the live sidebar.
export const CREATOR_PRIMARY_NAV_IDS: CreatorPage[] = [
  'home', 'notifications', 'opportunities', 'deals', 'earnings', 'academy', 'community', 'ai-assistant',
];

export function getRoleLabel(role: UserRole): string {
  return { owner: 'Founder', admin: 'Manager', ops: 'Coordinator', creator: 'Creator' }[role];
}
