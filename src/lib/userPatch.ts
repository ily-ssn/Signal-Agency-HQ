/**
 * Tell the app the signed-in person's profile changed (a new kit handle, a
 * new photo), so every page shows it at once rather than after a reload.
 * App listens and merges the patch into the user it hands every page.
 */
import type { Profile } from '../types';

export const USER_PATCH_EVENT = 'signal:user-patch';

export function patchCurrentUser(patch: Partial<Profile>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<Partial<Profile>>(USER_PATCH_EVENT, { detail: patch }));
}
