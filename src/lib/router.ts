/**
 * Signal — application routing.
 *
 * The URL is the source of truth for which page is open and which record is
 * being viewed. It used to be component state plus a `#opportunity=<id>`
 * fragment, which meant a campaign could not be linked to, the browser Back
 * button walked out of the app entirely, and a refresh landed on whichever
 * page happened to be remembered rather than the one on screen.
 *
 * No router library. The app already routes on `window.location.pathname` in
 * App.tsx, and the whole surface is eleven pages with two detail views —
 * a dependency would be more machinery than the problem needs, and it would
 * mean rewriting both layouts around a different mental model.
 *
 * URL SLUGS ARE NOT THE INTERNAL IDS. The page a creator calls "Campaigns"
 * is `deals` in the data model, and "Money" is `earnings`. Slugs are part of
 * the product — people read and share them — so they follow the label, and
 * the mapping lives here rather than being spelled differently in each
 * layout.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { trackPageView } from './observability';
import type { AgencyPage, CreatorPage } from './permissions';
import { APP_ROOT } from './routes';

export type AppPage = CreatorPage | AgencyPage;

/** Internal page id -> URL slug. Home is the bare APP_ROOT, so it has none. */
const SLUGS: Record<AppPage, string> = {
  // Creator
  home:            '',
  opportunities:   'opportunities',
  proposals:       'proposals',
  slots:           'slots',
  deals:           'campaigns',
  content:         'content',
  earnings:        'money',
  performance:     'performance',
  'media-kit':     'media-kit',
  profile:         'profile',
  growth:          'growth',
  notifications:   'notifications',
  settings:        'settings',
  support:         'support',
  news:            'news',
  // Staff
  overview:        'overview',
  registrations:   'applications',
  roster:          'roster',
  bugs:            'bugs',
  approval:        'approvals',
  'growth-inbox':  'growth-requests',
  'deal-cards':    'proposals-all',
  'slot-inventory': 'slot-inventory',
  'my-profile':    'my-profile',
  'crm-creators':     'creators',
  'crm-brands':       'brands',
  'crm-candidates':   'candidates',
  'crm-campaigns':    'crm-campaigns',
  'crm-deals':        'deals',
  'crm-finance':      'finance',
  'crm-applications': 'crm-applications',
  followups:          'follow-ups',
  calendar:           'calendar',
  schedule:           'schedule',
  playbook:           'playbook',
  'team-chat':        'team-chat',
  comms:           'messages',
  invoices:        'invoices',
  payouts:         'payouts',
  email:           'email',
  documents:       'documents',
  team:            'team',
  security:        'security',
  // NOT 'campaigns': the creator page `deals` already owns that slug. Two
  // pages mapping to one slug does not fail loudly — BY_SLUG is built by
  // iterating this map, so the last entry silently wins and the other page
  // becomes unreachable by URL. assertUniqueSlugs below now catches that.
  campaigns:       'manage-campaigns',
};

/**
 * Two pages must never share a slug.
 *
 * BY_SLUG is a reverse map, so a collision does not throw — the last entry
 * wins and the earlier page quietly stops being addressable. That is exactly
 * how the staff Campaigns page took `deals` off the creators: silently, and
 * only visible because a round-trip test happened to cover it. Exported so a
 * test can assert it rather than relying on one firing at import time.
 */
export function duplicateSlugs(): string[] {
  const seen = new Map<string, AppPage>();
  const dupes: string[] = [];
  for (const [page, slug] of Object.entries(SLUGS) as [AppPage, string][]) {
    if (seen.has(slug)) dupes.push(`${slug} (${seen.get(slug)} and ${page})`);
    else seen.set(slug, page);
  }
  return dupes;
}

if (import.meta.env?.DEV) {
  const dupes = duplicateSlugs();
  if (dupes.length) console.error('[router] duplicate slugs — a page is unreachable:', dupes);
}

const BY_SLUG: Record<string, AppPage> = Object.fromEntries(
  Object.entries(SLUGS).map(([page, slug]) => [slug, page as AppPage]),
) as Record<string, AppPage>;

/** Pages that address a single record, as /<slug>/<id>. */
const DETAIL_PAGES: AppPage[] = [
  'opportunities', 'deals', 'campaigns',
  // Signal Management. These address an AIRTABLE record, whose id is not a
  // UUID — see CRM_DETAIL_PAGES below.
  'crm-creators', 'crm-brands',
];

/** The detail pages whose record id comes from Airtable rather than Supabase. */
const CRM_DETAIL_PAGES: AppPage[] = ['crm-creators', 'crm-brands'];

// Airtable record ids look like recXXXXXXXXXXXXXX. Checked as strictly as the
// UUID below, because an id that fails validation is silently dropped and the
// detail page then opens on nothing — which reads as a broken link.
const AIRTABLE_ID_RE = /^rec[A-Za-z0-9]{14,}$/;

// A real UUID, not merely "hex-ish". Record ids are Supabase UUIDs, and the
// deep-link reader this replaces enforced exactly this — loosening it would
// quietly drop a check that was there on purpose.
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Whether a string names a page that still exists.
 *
 * Notification rows store `action_page` as free text, and rows written before
 * a surface was removed still name it. Without this a stale notification
 * navigates to a page that no longer renders.
 */
export function isAppPage(value: unknown): value is AppPage {
  return typeof value === 'string' && value in SLUGS;
}

export interface AppRoute {
  page: AppPage;
  /** The record being viewed, when the page addresses one. */
  id: string | null;
}

/** Build the path for a page, and optionally a record within it. */
export function appPath(page: AppPage, id?: string | null): string {
  const slug = SLUGS[page];
  const base = slug ? `${APP_ROOT}/${slug}` : APP_ROOT;
  return id && DETAIL_PAGES.includes(page) ? `${base}/${id}` : base;
}

/**
 * Read the current route out of a pathname.
 *
 * Unknown slugs fall back to Home rather than rendering nothing: a stale
 * bookmark from before the surfaces were cut should land somewhere real.
 */
export function parseAppPath(pathname = window.location.pathname): AppRoute {
  const rest = pathname.startsWith(APP_ROOT) ? pathname.slice(APP_ROOT.length) : '';
  const [slug = '', id = ''] = rest.replace(/^\/+|\/+$/g, '').split('/');
  const page = BY_SLUG[slug];
  if (!page) return { page: 'home', id: null };
  const valid = Boolean(
    id && DETAIL_PAGES.includes(page)
      && (CRM_DETAIL_PAGES.includes(page) ? AIRTABLE_ID_RE.test(id) : UUID_RE.test(id)),
  );
  return { page, id: valid ? id : null };
}

// ── Store ─────────────────────────────────────────────────────
// useSyncExternalStore rather than a useEffect + useState pair: it keeps
// every subscriber on the same route within a single render pass, so a
// sidebar and the page body can never disagree about where you are.

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', emit);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('popstate', emit);
  };
}

// The snapshot must be referentially stable between real navigations, or
// useSyncExternalStore re-renders forever comparing two equal-but-new objects.
let snapshot: AppRoute = typeof window === 'undefined'
  ? { page: 'home', id: null }
  : parseAppPath();
let snapshotPath = typeof window === 'undefined' ? '' : window.location.pathname;

function getSnapshot(): AppRoute {
  const path = window.location.pathname;
  if (path !== snapshotPath) {
    snapshotPath = path;
    snapshot = parseAppPath(path);
  }
  return snapshot;
}

/**
 * Go to a page.
 *
 * `replace` is for corrections that should not become a Back step — landing
 * on a page that no longer exists, for instance.
 */
export function navigate(page: AppPage, id?: string | null, opts?: { replace?: boolean }): void {
  const path = appPath(page, id);
  if (path === window.location.pathname) return;
  if (opts?.replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  emit();
}

/** The current route, plus a stable navigate for this component. */
export function useRoute(): [AppRoute, (page: AppPage, id?: string | null) => void] {
  const route = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  // Sent from here rather than PostHog's capture_pageview, which fires on
  // history changes and would report the raw path — and Signal's paths carry
  // record uuids. The page NAME is what a funnel needs; the id is not.
  useEffect(() => { trackPageView(route.page); }, [route.page]);
  const go = useCallback((page: AppPage, id?: string | null) => navigate(page, id), []);
  return [route, go];
}
