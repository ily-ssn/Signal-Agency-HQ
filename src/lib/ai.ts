/**
 * Signal — client side of the AI task endpoint.
 *
 * Thin by design. The system prompts, the rules about not inventing rights or
 * budgets, and the output validation all live on the SERVER, where a client
 * cannot rewrite them. This just carries data there and back.
 *
 * NEVER THROWS. Every caller is an assist on a form that works without it, so
 * a failure has to read as "no draft this time" and not as an exception that
 * takes a page down.
 */

import { supabase } from './supabaseClient';
import { t } from './i18n';

export interface AiTaskResult<T> {
  ok: boolean;
  data?: T;
  /** Which provider answered — OpenRouter, the fallback, or Anthropic. */
  provider?: string;
  error?: string;
}

export async function aiTask<T>(
  task: 'brief_from_notes' | 'match_rationale' | 'consolidate_feedback',
  input: Record<string, unknown>,
): Promise<AiTaskResult<T>> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { ok: false, error: t('Sign in to use this.') };

    const res = await fetch('/api/ai/task', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ task, input }),
    });

    if (!res.ok) {
      // 429 is the shared rate limiter, and saying so is more useful than a
      // generic failure — it tells the person to wait rather than retry.
      if (res.status === 429) return { ok: false, error: t('Too many requests just now. Give it a minute.') };
      return { ok: false, error: t('The assistant is unavailable right now.') };
    }
    return await res.json() as AiTaskResult<T>;
  } catch {
    return { ok: false, error: t('Could not reach the assistant.') };
  }
}
