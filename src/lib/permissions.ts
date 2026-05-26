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
  | 'command' | 'roster' | 'pipeline' | 'brands' | 'training'
  | 'financials' | 'analytics' | 'comms' | 'calendar' | 'pitch' | 'contracts';

export type CreatorPage =
  | 'home' | 'deals' | 'academy' | 'opportunities' | 'growth' | 'resources'
  | 'earnings' | 'media-kit' | 'notifications';

export const AGENCY_NAV: Array<{ id: AgencyPage; label: string; section?: string }> = [
  { id: 'command',   label: 'Command Centre', section: 'Overview'      },
  { id: 'roster',    label: 'Creator Roster', section: 'Management'    },
  { id: 'pipeline',  label: 'Deal Pipeline'                            },
  { id: 'brands',    label: 'Brand Vault'                              },
  { id: 'pitch',     label: 'Pitch Builder'                            },
  { id: 'contracts', label: 'Contracts'                                },
  { id: 'training',  label: 'Academy',        section: 'Content'       },
  { id: 'calendar',  label: 'Content Calendar'                         },
  { id: 'analytics', label: 'Analytics',      section: 'Intelligence'  },
  { id: 'financials',label: 'Financials'                               },
  { id: 'comms',     label: 'Comms',          section: 'Team'          },
];

export const CREATOR_NAV: Array<{ id: CreatorPage; label: string }> = [
  { id: 'home',          label: 'Home'            },
  { id: 'academy',       label: 'Academy'         },
  { id: 'deals',         label: 'My Deals'        },
  { id: 'earnings',      label: 'Earnings'        },
  { id: 'opportunities', label: 'Opportunities'   },
  { id: 'growth',        label: 'My Growth'       },
  { id: 'media-kit',     label: 'Media Kit'       },
  { id: 'resources',     label: 'Resources'       },
  { id: 'notifications', label: 'Notifications'   },
];

export function getRoleLabel(role: UserRole): string {
  return { owner: 'Founder', admin: 'Manager', ops: 'Coordinator', creator: 'Creator' }[role];
}
