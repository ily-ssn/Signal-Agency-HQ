/**
 * "What you need from Signal" — the creator's own answer from their
 * application, which they can change as they grow. Saved to their profile
 * (055); the team sees it on their record. No internal notes appear here.
 */
import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import type { Profile } from '../../types';
import { updateProfile } from '../../lib/db';
import { SUPPORT_INTERESTS, NEED_MIN, NEED_MAX, OTHER_MAX } from '../../lib/creatorNeeds';
import { toast } from '../shared/Toaster';
import { t } from '../../lib/i18n';

export default function NeedsEditor({ user, onSaved }: { user: Profile; onSaved?: (p: Partial<Profile>) => void }) {
  const [need, setNeed] = useState(user.signal_need ?? '');
  const [picked, setPicked] = useState<string[]>(user.support_interests ?? []);
  const [other, setOther] = useState(user.support_other ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = need !== (user.signal_need ?? '') || other !== (user.support_other ?? '')
    || picked.slice().sort().join() !== (user.support_interests ?? []).slice().sort().join();

  function toggle(k: string) { setPicked(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k])); }

  async function save() {
    if (need.trim() && need.trim().length < NEED_MIN) { setError(t('A little more, please — a sentence is plenty.')); return; }
    if (picked.includes('other') && !other.trim()) { setError(t('You ticked Other — tell us briefly what it is.')); return; }
    setBusy(true); setError('');
    const patch = { signal_need: need.trim() || null, support_interests: picked, support_other: picked.includes('other') ? other.trim() : null };
    const ok = await updateProfile(user.id, patch as Partial<Profile>);
    setBusy(false);
    if (!ok) { setError(t('That didn’t save. Try again.')); return; }
    onSaved?.(patch as Partial<Profile>);
    toast(t('Saved — your manager will see it'));
  }

  return (
    <section aria-label={t('What you need from Signal')} style={{ borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 20, display: 'grid', gap: 14 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text-primary)' }}>{t('What you need from Signal')}</h2>
        <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {t('It changes as you grow — keep it current, and your manager will know where to start.')}
        </p>
      </div>
      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{t('The one thing you need most from Signal right now')}</span>
        <textarea value={need} onChange={e => setNeed(e.target.value.slice(0, NEED_MAX))} rows={3}
          placeholder={t('e.g. I get views but not much engagement, and I’d love my first proper fashion brand deal.')}
          style={{ width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 15, lineHeight: 1.55, fontFamily: 'inherit', resize: 'vertical' }} />
      </label>
      <div role="group" aria-label={t('What you\'d most like Signal to help you with')}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>{t('What you’d most like help with')}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {SUPPORT_INTERESTS.map(i => {
            const on = picked.includes(i.key);
            return (
              <button key={i.key} type="button" aria-pressed={on} onClick={() => toggle(i.key)}
                style={{ minHeight: 38, padding: '0 12px', borderRadius: 'var(--r-pill)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                         border: `1px solid ${on ? 'var(--primary)' : 'var(--border)'}`, background: on ? 'var(--primary)' : 'transparent', color: on ? 'var(--on-primary)' : 'var(--text-secondary)' }}>
                {t(i.label)}
              </button>
            );
          })}
        </div>
        {picked.includes('other') && (
          <input value={other} onChange={e => setOther(e.target.value.slice(0, OTHER_MAX))} aria-label={t('Other — what is it?')} placeholder={t('Other — what is it?')}
            style={{ marginTop: 10, width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '0 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 15, fontFamily: 'inherit' }} />
        )}
        {picked.includes('production_support') && (
          <p style={{ margin: '10px 0 0', fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>
            {t('Signal sometimes supports production or costs for specific projects, where we think it’s right for both of us. It isn’t guaranteed and isn’t a fund, salary or loan.')}
          </p>
        )}
      </div>
      {error && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: 'var(--danger)' }}>{error}</p>}
      {dirty && (
        <div>
          <button type="button" onClick={() => void save()} disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 42, padding: '0 18px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {t('Save')}
          </button>
        </div>
      )}
    </section>
  );
}
