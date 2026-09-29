/**
 * "Language & display" — the interface language and one of two fonts.
 * Both apply instantly and save to the account, so phone and laptop match.
 * (Dark / light is the switch in the menu. Colours of your own go on your
 * media kit, which is what brands see.)
 */
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { Profile } from '../../types';
import { FONTS, applyAppearance, loadFont, type Appearance } from '../../lib/appearance';
import { saveUiPrefs } from '../../lib/uiPrefs';
import { t } from '../../lib/i18n';
import LanguagePicker from './LanguagePicker';
import { toast } from './Toaster';

export default function AppearancePicker({ user, onSaved }: { user: Profile; onSaved?: (a: Appearance) => void }) {
  const saved: Appearance = (user as Profile & { ui_prefs?: Appearance }).ui_prefs ?? {};
  const [font, setFont] = useState<string>(saved.font ?? 'montserrat');
  useEffect(() => { FONTS.forEach(loadFont); }, []); // so each option previews in itself

  async function pickFont(id: string) {
    setFont(id);
    const value = id === 'montserrat' ? null : id;
    applyAppearance({ font: value });
    const ok = await saveUiPrefs(user.id, { font: value });
    if (!ok) { toast(t('That didn’t save. Try again.'), 'error'); return; }
    onSaved?.({ ...saved, font: value });
  }

  return (
    <section aria-label={t('Language & display')} style={{ borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 20, display: 'grid', gap: 18 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Language & display')}</h2>
        <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {t('Saved to your account, so every device you use matches.')}
        </p>
      </div>

      <LanguagePicker userId={user.id} />

      <div role="radiogroup" aria-label={t('Font')} style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Font')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          {FONTS.map(f => {
            const on = font === f.id;
            return (
              <button key={f.id} type="button" role="radio" aria-checked={on} onClick={() => void pickFont(f.id)}
                style={{
                  display: 'grid', gap: 4, textAlign: 'start', padding: '12px 14px', borderRadius: 'var(--r-inner)', cursor: 'pointer',
                  border: on ? '2px solid var(--accent-text)' : '1px solid var(--border)', background: 'var(--bg-surface)',
                  color: 'var(--text-primary)', fontFamily: f.stack,
                }}>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 15, fontWeight: 800 }}>
                  {f.label}{on && <Check size={15} aria-hidden />}
                </span>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{f.id === 'montserrat' ? t('Signal’s own') : t('Plainer, very easy to read')}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
