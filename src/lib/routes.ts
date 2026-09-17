/**
 * Signal — top-level route constants.
 *
 * These live in their own module rather than in App.tsx because App imports
 * Login, and Login needs the app's address for its OAuth redirect. Declaring
 * it in App would make that a circular import, which resolves inconsistently
 * depending on which module the bundler evaluates first.
 */

/**
 * Where the authenticated application lives.
 *
 * "/" is the marketing site and nothing else, so every signed-in surface
 * sits under this prefix. Anything sent to Supabase as a redirect target
 * must also be listed in the project's Redirect URLs: an unlisted redirect
 * is silently replaced with the project's Site URL, which is why sign-in
 * used to land on the vercel.app domain instead of withsignal.agency.
 */
export const APP_ROOT = '/dashboard';

/** The portal. Reachable signed out; sends you to APP_ROOT once you are in. */
export const LOGIN_ROUTE = '/login';

/** Absolute URL for APP_ROOT on the current origin, for OAuth redirects. */
export function appRootUrl(): string {
  return `${window.location.origin}${APP_ROOT}`;
}
