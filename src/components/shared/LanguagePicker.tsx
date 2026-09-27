/**
 * Choose the interface language. Switches the whole dashboard at once and,
 * when signed in, saves it to the account so every device matches.
 *
 *   compact  a small select for corners (sign-in, the application form)
 *   full     a labelled row for Settings and the welcome screen
 */
import { useState } from 'react';
import { Globe, Loader2 } from 'lucide-react';
import { UI_LANGS, currentLang, setLanguage, t, useLanguage, type LangCode } from '../../lib/i18n';
import { saveUiPrefs } from '../../lib/uiPrefs';

export default function LanguagePicker({ userId, compact = false, id = 'ui-language' }: { userId?: string; compact?: boolean; id?: string }) {
  const lang = useLanguage();
  const [busy, setBusy] = useState(false);

  async function choose(code: LangCode) {
    if (code === currentLang()) return;
    setBusy(true);
    await setLanguage(code);
    if (userId) await saveUiPrefs(userId, { lang: code });
    setBusy(false);
  }

  const select = (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <Globe size={compact ? 14 : 16} aria-hidden style={{ position: 'absolute', insetInlineStart: 12, color: 'var(--text-secondary)', pointerEvents: 'none' }} />
      <select id={id} value={lang} disabled={busy} aria-label={t('Language')}
        onChange={e => void choose(e.target.value as LangCode)}
        style={{
          minHeight: compact ? 36 : 44, paddingInlineStart: 34, paddingInlineEnd: 12, borderRadius: compact ? 999 : 12,
          border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)',
          fontSize: compact ? 13 : 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
        }}>
        {UI_LANGS.map(l => (
          <option key={l.code} value={l.code}>{l.native}{l.native !== l.name ? ` — ${l.name}` : ''}</option>
        ))}
      </select>
      {busy && <Loader2 size={14} className="animate-spin" aria-hidden style={{ marginInlineStart: 8, color: 'var(--text-secondary)' }} />}
    </span>
  );

  if (compact) return select;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <label htmlFor={id} style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Language')}</label>
      {select}
      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        {t('The whole dashboard switches straight away. What you have written stays exactly as you wrote it.')}
      </span>
    </div>
  );
}
