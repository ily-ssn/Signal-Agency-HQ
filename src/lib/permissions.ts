import type { Profile, UserRole } from '../types';
import { tk } from './i18n';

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
  | 'overview' | 'registrations' | 'roster' | 'campaigns' | 'approval' | 'comms'
  | 'invoices' | 'payouts' | 'email' | 'documents' | 'team' | 'security' | 'bugs'
  | 'growth-inbox' | 'deal-cards' | 'slot-inventory' | 'my-profile'
  // Signal Management — the Airtable CRM
  | 'crm-creators' | 'crm-brands' | 'crm-candidates' | 'crm-campaigns'
  | 'crm-deals' | 'crm-finance' | 'crm-applications'
  | 'followups' | 'calendar' | 'schedule' | 'playbook' | 'team-chat' | 'news';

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
  | 'home' | 'opportunities' | 'proposals' | 'slots' | 'deals' | 'content' | 'earnings'
  | 'performance' | 'media-kit' | 'profile' | 'growth'
  | 'notifications' | 'support' | 'settings' | 'schedule' | 'news';

/**
 * Signal Management, grouped the way the team actually works.
 *
 * CREATOR MANAGEMENT and PARTNERSHIPS are the two halves of the agency:
 * people Signal represents, and the companies who pay them. OPERATIONS is
 * the daily work that cuts across both — what is due, what is owed, what is
 * on the calendar. SYSTEM is everything you touch once a month.
 *
 * The CRM pages read Airtable, which is the operational source of truth.
 * The Signal-native pages (Applications, Content Approval, Invoices,
 * Payouts) read Supabase, which owns accounts, approvals and money. Both
 * appear in the same sidebar because a manager does not care which system a
 * screen is backed by.
 */
export const AGENCY_NAV: Array<{ id: AgencyPage; label: string; section?: string; system?: 'airtable' }> = [
  { id: 'overview',        label: tk('Overview'),         section: tk('Overview') },
  { id: 'playbook',        label: tk('Playbook')          },
  { id: 'news',            label: tk('News')          },

  // What is waiting on a person, in the order it goes cold.
  { id: 'registrations',   label: tk('Applications'),     section: tk('Inbox') },
  { id: 'deal-cards',      label: tk('Proposals')         },
  { id: 'approval',        label: tk('Content Approval')  },
  { id: 'comms',           label: tk('Messages')          },
  { id: 'team-chat',       label: tk('Team chat')          },
  { id: 'growth-inbox',    label: tk('Growth Requests')   },

  // Signal's own records: accounts, live campaigns and money.
  { id: 'roster',          label: tk('Roster'),           section: tk('Signal') },
  { id: 'campaigns',       label: tk('Campaign Workspace') },
  { id: 'schedule',        label: tk('Calendar')          },
  { id: 'slot-inventory',  label: tk('Slot Inventory')    },
  { id: 'payouts',         label: tk('Payouts')           },
  { id: 'invoices',        label: tk('Invoices')          },

  // The Airtable CRM. Its own section, and marked as Airtable wherever a
  // page title or search result names it, so nobody edits one system
  // believing it is the other.
  { id: 'crm-creators',    label: tk('Creators'),         section: tk('Airtable CRM'), system: 'airtable' },
  { id: 'crm-brands',      label: tk('Brands'),           system: 'airtable' },
  { id: 'crm-candidates',  label: tk('Candidates'),       system: 'airtable' },
  { id: 'crm-campaigns',   label: tk('Campaigns'),        system: 'airtable' },
  { id: 'crm-deals',       label: tk('Deals'),            system: 'airtable' },
  { id: 'crm-finance',     label: tk('Finance'),          system: 'airtable' },
  { id: 'followups',       label: tk('Follow-ups'),       system: 'airtable' },
  { id: 'calendar',        label: tk('CRM calendar'),     system: 'airtable' },

  { id: 'email',           label: tk('Email'),            section: tk('Studio') },
  { id: 'documents',       label: tk('Documents')         },

  { id: 'team',            label: tk('Team'),             section: tk('System') },
  { id: 'my-profile',      label: tk('My profile')        },
  { id: 'security',        label: tk('Security')          },
  { id: 'bugs',            label: tk('Bugs & Errors')     },
];

/**
 * The creator's working day, in the order they live it.
 *
 * WORK is the loop: something comes in, you accept it, you make the thing,
 * you get paid. CONTENT sits between Campaigns and Money because that is
 * where the actual labour is, and it used to be buried one level down inside
 * a campaign — so "what do I owe this week" meant opening four campaigns.
 *
 * WHAT IS DELIBERATELY NOT TOP-LEVEL. Contracts live inside a campaign,
 * because an agreement with no campaign around it is a document nobody can
 * act on. The calendar is Home and Campaigns. Rate guidance is Money and
 * Profile. The assistant is embedded where the numbers are rather than being
 * a room you visit. Academy and resources are Growth. Each of those was a
 * sidebar entry in an earlier sketch and each one cost more in navigation
 * than it returned.
 */
export const CREATOR_NAV: Array<{ id: CreatorPage; label: string; section?: string }> = [
  { id: 'home',          label: tk('Home'),          section: tk('Overview') },
  { id: 'opportunities', label: tk('Opportunities'), section: tk('Work')     },
  { id: 'proposals',     label: tk('Proposals')                          },
  { id: 'schedule',      label: tk('Calendar')                           },
  { id: 'slots',         label: tk('Slots')                              },
  { id: 'deals',         label: tk('Campaigns')                          },
  { id: 'content',       label: tk('Content')                            },
  { id: 'earnings',      label: tk('Money')                              },
  { id: 'performance',   label: tk('Performance')                        },
  { id: 'news',          label: tk('News')                        },
  { id: 'media-kit',     label: tk('Media Kit'),     section: tk('You')      },
  { id: 'profile',       label: tk('Profile')                            },
  { id: 'growth',        label: tk('Growth')                             },
  { id: 'notifications', label: tk('Notifications'), section: tk('Account')  },
  { id: 'support',       label: tk('Support')                            },
  { id: 'settings',      label: tk('Settings')                           },
];

// Nav items always visible in the creator sidebar; the rest sit behind "More".
// Shared with AppShellSkeleton so the pre-paint matches the live sidebar.
export const CREATOR_PRIMARY_NAV_IDS: CreatorPage[] = [
  'home', 'opportunities', 'deals', 'content', 'earnings',
  'performance', 'media-kit', 'profile', 'growth',
];

export function getRoleLabel(role: UserRole): string {
  return { owner: 'Founder', admin: 'Manager', ops: 'Coordinator', creator: 'Creator' }[role];
}
