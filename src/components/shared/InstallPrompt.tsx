/**
 * "Install Signal" — one small card. In Settings it is simply available;
 * elsewhere (`nudge`) it appears only after a few visits, and once dismissed
 * it stays gone. See lib/install for when each platform can install.
 */
import { Download, Share, X } from 'lucide-react';
import { useInstall, promptInstall, dismissInstall } from '../../lib/install';
import { haptic } from '../../lib/haptics';
import { t } from '../../lib/i18n';

export default function InstallPrompt({ variant = 'settings' }: { variant?: 'settings' | 'nudge' }) {
  const { mode, dismissed, visits } = useInstall();
  if (!mode) return null;
  if (variant === 'nudge' && (dismissed || visits < 3)) return null;

  return (
    <div role="region" aria-label={t('Install Signal')} style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px',
      borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--surface-card)',
    }}>
      <img src="/brand/generated/icon-192.png" alt="" width={36} height={36}
        style={{ width: 36, height: 36, borderRadius: 'var(--r-inner)', flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Install Signal')}</p>
        <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.5 }}>
          {mode === 'ios'
            ? <>{t('Tap')} <Share size={12} strokeWidth={2.2} aria-label={t('Share')} style={{ verticalAlign: '-1px' }} /> {t('then “Add to Home Screen” to open Signal like an app.')}</>
            : t('Open Signal from your home screen or dock, full screen, like an app.')}
        </p>
      </div>
      {mode === 'prompt' && (
        <button type="button" onClick={() => { haptic('light'); void promptInstall(); }} style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px', borderRadius: 'var(--r-pill)',
          border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 13, fontWeight: 700,
          fontFamily: 'inherit', cursor: 'pointer', flexShrink: 0,
        }}>
          <Download size={14} strokeWidth={2.4} aria-hidden /> {t('Install')}
        </button>
      )}
      {variant === 'nudge' && (
        <button type="button" onClick={dismissInstall} aria-label={t('Not now')} style={{
          width: 32, height: 32, display: 'grid', placeItems: 'center', borderRadius: 'var(--r-pill)', flexShrink: 0,
          border: 'none', background: 'transparent', color: 'var(--text-faint)', cursor: 'pointer',
        }}>
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
