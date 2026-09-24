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

/**
 * Staff surfaces.
 *
 * Creators, Brands, Deals, Campaign tracking and Finance are kept in
 * Airtable, so the platform deliberately does not mirror them: two systems
 * of record for the same entity is how they drift. What remains here is the
 * work Airtable cannot do, because it is the work creators take part in —
 * they have no Airtable login.
 */
export type AgencyPage =
  | 'overview' | 'registrations' | 'roster' | 'campaigns' | 'approval' | 'comms' | 'invoices' | 'payouts' | 'email' | 'documents' | 'team' | 'security' | 'bugs';

export const isPending  = (u: { approval_status?: string } | null): boolean => u?.approval_status === 'pending';
export const isRejected = (u: { approval_status?: string } | null): boolean => u?.approval_status === 'rejected';
export const isApproved = (u: { approval_status?: string } | null): boolean =>
  !u?.approval_status || u.approval_status === 'approved';

/**
 * Creator surfaces — the product the public site actually promises.
 *
 * These stay in the platform precisely because Airtable holds the staff
 * side: a creator cannot be given an Airtable login, so this is the only
 * place the work is visible to them.
 */
export type CreatorPage =
  | 'home' | 'opportunities' | 'deals' | 'earnings'
  | 'media-kit' | 'notifications' | 'support' | 'settings';

export const AGENCY_NAV: Array<{ id: AgencyPage; label: string; section?: string }> = [
  { id: 'overview',      label: 'Dashboard',       section: 'Overview'  },
  { id: 'campaigns',     label: 'Campaigns',       section: 'Campaigns' },
  { id: 'registrations', label: 'Applications',    section: 'Creators' },
  { id: 'roster',        label: 'Roster'                                },
  { id: 'approval',      label: 'Content Approval'                     },
  { id: 'comms',         label: 'Messages'                             },
  { id: 'email',         label: 'Email',           section: 'Studio'   },
  { id: 'invoices',      label: 'Invoices'                            },
  { id: 'payouts',       label: 'Payouts'                             },
  { id: 'documents',     label: 'Documents'                           },
  { id: 'team',          label: 'Team',            section: 'Access'   },
  { id: 'security',      label: 'Security'                            },
];

export const CREATOR_NAV: Array<{ id: CreatorPage; label: string; section?: string }> = [
  { id: 'home',          label: 'Home',          section: 'Overview' },
  { id: 'notifications', label: 'Notifications'                      },
  { id: 'opportunities', label: 'Opportunities', section: 'Work'     },
  { id: 'deals',         label: 'Campaigns'                          },
  { id: 'earnings',      label: 'Money'                              },
  { id: 'media-kit',     label: 'Media Kit',     section: 'Profile'  },
  { id: 'support',       label: 'Support'                            },
  { id: 'settings',      label: 'Settings'                           },
];

// Nav items always visible in the creator sidebar; the rest sit behind "More".
// Shared with AppShellSkeleton so the pre-paint matches the live sidebar.
export const CREATOR_PRIMARY_NAV_IDS: CreatorPage[] = [
  'home', 'notifications', 'opportunities', 'deals', 'earnings', 'media-kit', 'support',
];

export function getRoleLabel(role: UserRole): string {
  return { owner: 'Founder', admin: 'Manager', ops: 'Coordinator', creator: 'Creator' }[role];
}
