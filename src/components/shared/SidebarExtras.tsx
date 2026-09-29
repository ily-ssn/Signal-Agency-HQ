/**
 * Two small things at the foot of the sidebar:
 *
 *   HelpCard     "Questions? Message Shayne" — the creator's own manager (the
 *                person who approved them), photo and all, opening Support.
 *                Staff get "Stuck? Ask the team", opening Team chat.
 *   FlagButton   the interface language as a round flag. A real <select> sits
 *                invisibly on top, so it works with keyboard and screen
 *                readers and opens the phone's native picker.
 */
import { useEffect, useState } from 'react';
import { MessageCircle, Users } from 'lucide-react';
import { getMyWelcome } from '../../lib/db';
import { UI_LANGS, currentLangInfo, setLanguage, t, useLanguage, type LangCode } from '../../lib/i18n';
import { saveUiPrefs } from '../../lib/uiPrefs';

export function HelpCard({ staff, onOpen }: { staff: boolean; onOpen: () => void }) {
  const [manager, setManager] = useState<{ name: string | null; avatar: string | null } | null>(null);
  useEffect(() => {
    if (staff) return;
    let live = true;
    void getMyWelcome().then(w => { if (live && w) setManager({ name: w.approver_name, avatar: w.approver_avatar }); });
    return () => { live = false; };
  }, [staff]);
  const first = manager?.name?.split(' ')[0];
  return (
    <button type="button" onClick={onOpen} className="help-card"
      style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: 12, borderRadius: 'var(--r-card)', cursor: 'pointer', textAlign: 'start',
        border: '1px solid var(--border)', fontFamily: 'inherit', color: 'var(--text-primary)',
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 22%, transparent), color-mix(in srgb, var(--accent) 6%, transparent))',
      }}>
      <span aria-hidden style={{ width: 36, height: 36, borderRadius: 'var(--r-pill)', flexShrink: 0, overflow: 'hidden', display: 'grid', placeItems: 'center', background: 'var(--bg-base)', border: '2px solid var(--accent)' }}>
        {manager?.avatar ? <img src={manager.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : staff ? <Users size={16} /> : <MessageCircle size={16} />}
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 800 }}>{staff ? t('Stuck on something?') : t('Questions?')}</span>
        <span style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {staff ? t('Ask the team') : first ? t('Message {name}', { name: first }) : t('Message your manager')}
        </span>
      </span>
    </button>
  );
}

export function FlagButton({ userId }: { userId?: string }) {
  useLanguage();
  const info = currentLangInfo();
  return (
    <span className="icon-btn icon-btn--sm" style={{ overflow: 'hidden', position: 'relative' }} title={t('Language: {name}', { name: info.native })}>
      <img src={`/flags/${info.flag}.svg`} alt="" aria-hidden style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'var(--r-pill)' }} />
      <select aria-label={t('Language')} value={info.code}
        onChange={e => { const code = e.target.value as LangCode; void setLanguage(code).then(() => { if (userId) void saveUiPrefs(userId, { lang: code }); }); }}
        style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }}>
        {UI_LANGS.map(l => <option key={l.code} value={l.code}>{l.native}</option>)}
      </select>
    </span>
  );
}
