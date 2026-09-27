/**
 * Signal — what a creator still needs to do to be ready for brands.
 *
 * One list, read by the Home checklist and the Media Kit's profile strength,
 * so the two can never disagree about what "done" means. Each step points at
 * the page where it is done.
 */
import type { Profile } from '../types';
import type { CreatorPage } from './permissions';
import type { CreatorMetric } from './metrics';
import { t } from './i18n';

export interface SetupStep { id: string; label: string; hint: string; done: boolean; page: CreatorPage }

const KIT_SHARED = (id: string) => `signal_kit_shared_${id}`;

/** Remember that the creator has previewed, copied or shared their kit. */
export function markKitShared(userId: string) {
  try { localStorage.setItem(KIT_SHARED(userId), '1'); } catch { /* private mode: the step just stays open */ }
}

export function setupSteps(user: Profile, metrics: CreatorMetric[] | null): SetupStep[] {
  const u = user as unknown as Record<string, unknown>;
  const rates = (u.media_kit as { rates?: Record<string, number> } | null)?.rates ?? {};
  let shared = false;
  try { shared = localStorage.getItem(KIT_SHARED(user.id)) === '1'; } catch { /* ignore */ }
  const platformFigures = (metrics ?? []).filter(m => m.platform !== 'all');

  return [
    {
      id: 'profile', page: 'profile', label: t('Finish your profile'),
      hint: t('A photo, a short bio, your category and where you are.'),
      done: Boolean(user.avatar_url && user.bio && user.niche && user.location
        && (user.instagram_handle || user.tiktok_handle || user.youtube_handle)),
    },
    {
      id: 'analytics', page: 'profile', label: t('Add your analytics'),
      hint: t('Followers, views and audience for the platforms you post on.'),
      done: platformFigures.length >= 2,
    },
    {
      id: 'verified', page: 'profile', label: t('Get a figure verified'),
      hint: t('Send one screenshot — verified figures carry more weight with brands.'),
      done: (metrics ?? []).some(m => m.status === 'verified'),
    },
    {
      id: 'rates', page: 'media-kit', label: t('Set your rates'),
      hint: t('Without them your kit says “rates on request”.'),
      done: Object.values(rates).some(v => typeof v === 'number' && v > 0),
    },
    {
      id: 'kit', page: 'media-kit', label: t('Preview or share your media kit'),
      hint: t('See it the way a brand does.'),
      done: shared,
    },
  ];
}

export function strength(steps: SetupStep[]): number {
  return steps.length ? Math.round((steps.filter(s => s.done).length / steps.length) * 100) : 0;
}
