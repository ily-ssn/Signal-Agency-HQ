/**
 * Signal — error monitoring and product analytics.
 *
 * Two services, one module, because they share the same hard rule and it is
 * easier to hold in one place:
 *
 *     SIGNAL'S DATA DOES NOT LEAVE SIGNAL.
 *
 * Creator emails, rates, private campaign notes, brand contacts, contracts and
 * payment state stay in Supabase. Sentry gets stack traces. PostHog gets the
 * fact that something happened, and an id — never the thing itself.
 *
 * Both are initialised from `VITE_`-prefixed variables, which means both keys
 * ship in the JavaScript bundle. That is correct and deliberate: a Sentry DSN
 * is an ingestion endpoint and a PostHog project token is write-only. Neither
 * can read anything back out. Nothing that CAN read, send or spend belongs in
 * this file.
 *
 * Every function here is a no-op when its key is absent, so local development
 * and preview builds run without either service and without special-casing.
 */

// Both libraries are fetched only when they will actually be used (a DSN is
// set; the visitor said yes to analytics), and never before the first paint:
// together they were ~100 KB of every visitor's start-up download.
type SentryLib = typeof import('@sentry/react');
type PostHogLib = typeof import('posthog-js')['default'];
let Sentry: SentryLib | null = null;
let posthog: PostHogLib | null = null;
const earlyErrors: [unknown, Record<string, string | number | boolean> | undefined][] = [];
import { analyticsConsented, onConsentChange } from './consent';

const DSN           = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const POSTHOG_KEY   = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
// EU Cloud. WITHOUT THIS THE SDK DEFAULTS TO US INGEST — events would land in
// the wrong region, which for a UK business holding creator data is a
// data-residency problem and not merely an empty dashboard.
const POSTHOG_HOST  = (import.meta.env.VITE_POSTHOG_HOST as string | undefined)
  ?? 'https://eu.i.posthog.com';

const PROD = import.meta.env.PROD;

export const sentryEnabled   = Boolean(DSN);

/**
 * PRODUCT ANALYTICS RUNS ONLY WITH CONSENT.
 *
 * PostHog stores an identifier in a cookie and localStorage and ties events
 * to the signed-in account — non-essential storage, which under PECR may
 * only be set after the visitor agrees. It once ran whenever the key was
 * set, while the policies said there was no analytics at all.
 *
 * Now: nothing starts until the visitor presses Accept on the consent
 * banner (src/lib/consent.ts). Decline, or a later withdrawal, stops it and
 * removes what it stored. The key being set is necessary, not sufficient.
 */
let analyticsRunning = false;

/** Is there anything to consent to? The banner stays away when there is not. */
export const analyticsConfigured = Boolean(POSTHOG_KEY);
/** For the staff health strip: whether each service is switched on in this build. */
export const isAnalyticsConfigured = analyticsConfigured;
export const isErrorReportingConfigured = Boolean(DSN && looksLikeDsn(DSN));

/** Is PostHog running right now? True only after consent AND a key. */
export function analyticsActive(): boolean {
  return analyticsRunning;
}

/**
 * The last identity asked for, kept so a visitor who accepts AFTER signing
 * in is identified then, rather than on their next visit. Held in memory
 * only; nothing is sent until consent.
 */
let pendingIdentity: { id: string; props?: { role?: string; signal_stage?: string } } | null = null;

/**
 * Remove what earlier releases stored, so a returning visitor's browser
 * matches the policy too. PostHog names its storage `ph_<token>_posthog`
 * (cookie and localStorage) plus a few `__ph_` keys.
 */
export function clearAnalyticsStorage(): void {
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('ph_') || k.startsWith('__ph')) localStorage.removeItem(k);
    }
  } catch { /* storage blocked: nothing to clear */ }
  try {
    for (const c of document.cookie.split(';')) {
      const name = c.split('=')[0].trim();
      if (!name.startsWith('ph_')) continue;
      // PostHog sets its cookie on the registrable domain (cross-subdomain),
      // so expire both the host-only and the parent-domain variants.
      const host = location.hostname;
      const parent = host.split('.').slice(-2).join('.');
      for (const domain of ['', `; domain=${host}`, `; domain=.${parent}`]) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
      }
    }
  } catch { /* no document (tests) or cookies blocked */ }
}

/**
 * Anything that looks like a person, stripped before it leaves the browser.
 *
 * Sentry captures request URLs, breadcrumbs and error messages, any of which
 * can pick up an email or a token from a query string. This is belt and
 * braces over `sendDefaultPii: false`.
 */
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/gi;
const TOKEN_RE = /(access_token|refresh_token|apikey|api_key|token|secret|password)=[^&\s]+/gi;

function scrub(value: string): string {
  return value.replace(EMAIL_RE, '[email]').replace(TOKEN_RE, '$1=[redacted]');
}

// ── Sentry ─────────────────────────────────────────────────────

/**
 * Is this actually a DSN, or has a SECRET been pasted in by mistake?
 *
 * WHY THIS CHECK EXISTS. Production shipped with VITE_SENTRY_DSN set to a
 * value beginning `sntrys_`, and the browser console said so on every page:
 *
 *     Invalid Sentry Dsn: sntrys_<base64 payload redacted>
 *
 * `sntrys_` is a Sentry ORGANISATION AUTH TOKEN. It is not a DSN. A DSN is
 * public by design — it is meant to sit in client code and can only send
 * events in. An org auth token is a credential for the Sentry API: it can
 * read issues, manage projects and upload releases, and it is issued for
 * CI, not for browsers.
 *
 * Because the variable carries the VITE_ prefix, Vite inlined it into the
 * bundle every visitor downloads. Sentry rejected it, so error reporting was
 * silently off — but the token was published all the same, and the rejection
 * message printed it in full to anybody who opened the console.
 *
 * So this refuses to hand Sentry anything that is not shaped like a DSN, and
 * says why WITHOUT repeating the value — printing it is how it ends up in a
 * screenshot, a support ticket or a bug report.
 */
function looksLikeDsn(value: string): boolean {
  // https://<publicKey>@<host>/<projectId> — nothing else is a DSN.
  return /^https?:\/\/[^:@/\s]+@[^/\s]+\/\d+$/.test(value.trim());
}

export function initSentry(): void {
  if (!DSN) return;

  if (!looksLikeDsn(DSN)) {
    // Deliberately does not include DSN in the message.
    console.error(
      '[observability] VITE_SENTRY_DSN is not a DSN, so error reporting is off. '
      + 'A DSN looks like https://<key>@<org>.ingest.sentry.io/<project>. '
      + 'If the value starts "sntrys_" it is an organisation AUTH TOKEN, which is a '
      + 'secret and must not be in a VITE_ variable at all — revoke it in Sentry and '
      + 'replace it with the project DSN.',
    );
    return;
  }

  void import('@sentry/react').then(lib => {
  Sentry = lib;
  lib.init({
    dsn: DSN,
    environment: PROD ? 'production' : 'development',

    // Never send IPs, cookies or request bodies. Signal's whole value is
    // holding creator and brand data carefully; an error tracker is not a
    // reason to relax that.
    sendDefaultPii: false,

    // The onboarding snippet suggested 1.0. That traces EVERY navigation and
    // fetch, which on a paid plan is a bill and on a free one is a quota that
    // runs out in a week — and once it runs out nothing is captured at all.
    // 10% is plenty to see a pattern; errors are captured at 100% regardless,
    // because this rate only governs performance traces.
    tracesSampleRate: PROD ? 0.1 : 1.0,

    // Session Replay is deliberately NOT enabled. It records the DOM, which
    // here would mean creator rates, brand contacts and private campaign
    // notes. It can be turned on later behind proper masking; it must not be
    // turned on by default.
    integrations: [lib.browserTracingIntegration()],

    beforeSend(event) {
      if (event.request?.url) event.request.url = scrub(event.request.url);
      if (event.message) event.message = scrub(event.message);
      for (const ex of event.exception?.values ?? []) {
        if (ex.value) ex.value = scrub(ex.value);
      }
      return event;
    },

    beforeBreadcrumb(crumb) {
      if (typeof crumb.message === 'string') crumb.message = scrub(crumb.message);
      if (typeof crumb.data?.url === 'string') crumb.data.url = scrub(crumb.data.url);
      return crumb;
    },

    ignoreErrors: [
      // Browser extensions and bots, not Signal.
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
      'Non-Error promise rejection captured',
    ],
  });
  // Anything that broke while the library was on its way.
  for (const [e, ctx] of earlyErrors.splice(0)) lib.captureException(e, ctx ? { extra: ctx } : undefined);
  }).catch(() => { /* offline or blocked: reporting stays off */ });
}

/** Report something that went wrong, with context but never with content. */
export function captureError(error: unknown, context?: Record<string, string | number | boolean>): void {
  if (!DSN) { if (!PROD) console.error('[signal]', error, context); return; }
  if (Sentry) Sentry.captureException(error, context ? { extra: context } : undefined);
  else if (earlyErrors.length < 10) earlyErrors.push([error, context]);
}

// ── PostHog ────────────────────────────────────────────────────

/**
 * The events Signal actually cares about.
 *
 * A closed list, not a free string, so a typo becomes a build error rather
 * than a silently separate event that splits a funnel in two. These mirror the
 * campaign lifecycle: if an event is not a meaningful step in getting a
 * campaign from brief to paid, it does not belong here.
 */
export type SignalEvent =
  // Creator acquisition
  | 'creator_onboarding_started'
  | 'creator_onboarding_completed'
  | 'creator_onboarding_skipped'
  | 'creator_application_submitted'
  // Matching
  | 'opportunity_viewed'
  | 'opportunity_interest_expressed'
  | 'opportunity_declined'
  // Campaign lifecycle
  | 'brand_brief_created'
  | 'creator_shortlisted'
  | 'creator_selected'
  | 'campaign_stage_changed'
  // Delivery
  | 'content_submitted'
  | 'content_revision_requested'
  | 'content_approved'
  | 'campaign_live'
  | 'campaign_completed'
  // Money
  | 'payment_state_changed'
  // Analytics verification and the media kit
  | 'verification_submitted'
  | 'media_kit_viewed'
  | 'media_kit_link_copied'
  | 'media_kit_shared';

/**
 * Properties allowed on an event.
 *
 * Deliberately narrow. Ids, counts, states and enums — the shape of what
 * happened. NOT names, emails, handles, rates, feedback text, campaign notes
 * or anything a person wrote.
 */
export interface EventProps {
  campaign_id?: string;
  opportunity_id?: string;
  creator_id?: string;
  stage?: string;
  state?: string;
  payment_state?: string;
  platform?: string;
  niche?: string;
  step?: number;
  version?: number;
  /** A BAND, never an amount. See feeBand(). */
  fee_band?: string;
  revision_kind?: string;
  source?: string;
}

/**
 * Start analytics if the visitor has agreed, and follow later changes of
 * mind. Called once at startup.
 */
export function initAnalytics(): void {
  if (analyticsConsented()) startAnalytics();
  else clearAnalyticsStorage();
  onConsentChange(rec => { if (rec.analytics) startAnalytics(); else stopAnalytics(); });
}

let consentEpoch = 0;
function startAnalytics(): void {
  if (analyticsRunning || !POSTHOG_KEY) return;
  const epoch = ++consentEpoch;
  void import('posthog-js').then(m => {
    // Withdrawn while it loaded: do nothing.
    if (epoch !== consentEpoch || analyticsRunning) return;
    posthog = m.default;
    runAnalytics(posthog);
  }).catch(() => { /* blocked by the browser: analytics stay off */ });
}

function runAnalytics(posthog: PostHogLib): void {
  posthog.init(POSTHOG_KEY!, {
    api_host: POSTHOG_HOST,
    // Every event is sent explicitly from a call site that has thought about
    // it. Autocapture would send every click and input name in the app, which
    // is how a rate field or a creator's name ends up in an analytics
    // property nobody intended to log.
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: true,
    disable_session_recording: true,
    // Emails, tokens and ids routinely appear in Signal's URLs; a campaign
    // page is literally /dashboard/campaigns/<uuid>.
    mask_all_text: true,
    mask_all_element_attributes: true,
    persistence: 'localStorage+cookie',
    // PostHog's own console noise is not useful in production.
    loaded: (ph) => { if (!PROD) ph.debug(false); },
  });
  // A withdrawal earlier in this visit left PostHog opted out and not
  // persisting; this is a fresh yes.
  posthog.set_config({ disable_persistence: false });
  posthog.opt_in_capturing();
  analyticsRunning = true;
  if (pendingIdentity) posthog.identify(pendingIdentity.id, pendingIdentity.props);
}

/** Withdrawal: stop sending, forget the identity, remove what was stored. */
function stopAnalytics(): void {
  consentEpoch++;
  if (analyticsRunning && posthog) {
    posthog.opt_out_capturing();
    posthog.reset();
    // opt_out and reset both WRITE PostHog's storage (a new anonymous id, an
    // opt-out flag), so clearing first would be undone. Stop it persisting,
    // then clear — and once more after anything it queued has run.
    posthog.set_config({ disable_persistence: true });
    analyticsRunning = false;
    setTimeout(clearAnalyticsStorage, 0);
  }
  clearAnalyticsStorage();
}

/**
 * Tie events to an account WITHOUT sending who it is.
 *
 * The id is the Supabase uuid, which is meaningless outside Signal's own
 * database. Role and stage are useful for funnels and are not personal. Name,
 * email, handles and location are all deliberately absent.
 */
export function identifyUser(userId: string, props?: { role?: string; signal_stage?: string }): void {
  pendingIdentity = { id: userId, props };
  if (!analyticsRunning) return;
  posthog?.identify(userId, props);
}

export function resetAnalytics(): void {
  pendingIdentity = null;
  if (!analyticsRunning) return;
  posthog?.reset();
}

export function track(event: SignalEvent, props?: EventProps): void {
  if (!analyticsRunning) return;
  posthog?.capture(event, props);
}

/** Page views, sent by the router rather than captured automatically. */
export function trackPageView(page: string): void {
  if (!analyticsRunning) return;
  posthog?.capture('$pageview', { page });
}

/**
 * A fee as a BAND, never an amount.
 *
 * Deal values are commercially sensitive and belong in Supabase. A band is
 * enough to answer "do bigger campaigns convert better?" without putting what
 * a specific creator was paid into a third-party analytics product.
 */
export function feeBand(pence: number | null | undefined): string | undefined {
  if (pence == null || !Number.isFinite(pence)) return undefined;
  if (pence < 25_000)   return 'under_250';
  if (pence < 100_000)  return '250_999';
  if (pence < 250_000)  return '1000_2499';
  if (pence < 1_000_000) return '2500_9999';
  return '10000_plus';
}
