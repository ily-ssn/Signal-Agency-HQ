/**
 * Turn a database error into something a person can act on.
 *
 * The one worth singling out: a feature whose database part hasn't been run
 * yet. PostgREST says "Could not find the function … in the schema cache"
 * (or the table doesn't exist) — which reads like a crash, when the fix is
 * simply to run the latest RUN_NEXT.sql.
 */
import { t } from './i18n';

export function needsDbUpdate(message: string | null | undefined): boolean {
  const m = String(message ?? '');
  return /Could not find the (function|table)|schema cache|does not exist|PGRST20[25]/i.test(m);
}

export function friendlyDbError(message: string | null | undefined, fallback: string): string {
  if (needsDbUpdate(message)) return t('This needs the latest database update. Ask the owner to run RUN_NEXT.sql in Supabase.');
  const m = String(message ?? '').replace(/^.*?:\s*/, '').trim();
  return m && m.length < 200 && !/syntax|violates|null value|permission denied|jwt/i.test(m) ? m : fallback;
}
