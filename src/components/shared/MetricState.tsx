/**
 * One figure's standing, in one short line. Shared by the creator panel and
 * the staff review so both describe a figure the same way. Deliberately
 * quiet: one small mark and a few words, never a badge wall.
 */
import type React from 'react';
import { ShieldCheck, Clock, AlertCircle, CircleDashed, Globe } from 'lucide-react';
import { D } from './dashKit';
import { formatDay, isStale, type CreatorMetric } from '../../lib/metrics';
import { relTime } from '../../lib/relTime';
import { t } from '../../lib/i18n';

export function MetricState({ m, compact = false }: { m?: Pick<CreatorMetric, 'status' | 'source' | 'verified_at'> | null; compact?: boolean }) {
  const base: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: compact ? 12 : 12.5,
    fontWeight: 600, whiteSpace: 'nowrap', lineHeight: 1.3,
  };
  if (!m) return <span style={{ ...base, color: D.faint }}><CircleDashed size={13} aria-hidden />{t('Not added')}</span>;
  if (m.status === 'verified') {
    const stale = isStale(m);
    return (
      <span style={{ ...base, color: stale ? D.warn : D.ok }} title={stale ? t('Verified {when} — worth refreshing', { when: relTime(m.verified_at) }) : t('Verified {when}', { when: relTime(m.verified_at) })}>
        <ShieldCheck size={13} aria-hidden />
        {compact ? t('Verified') : t('Signal verified')}
        <span style={{ color: D.faint, fontWeight: 500 }}>· {formatDay(m.verified_at)}{stale ? ` · ${t('due a refresh')}` : ''}</span>
      </span>
    );
  }
  if (m.status === 'pending') return <span style={{ ...base, color: D.warn }}><Clock size={13} aria-hidden />{t('Waiting for review')}</span>;
  if (m.status === 'needs_update') return <span style={{ ...base, color: D.bad }}><AlertCircle size={13} aria-hidden />{t('Needs updating')}</span>;
  if (m.source === 'public') return <span style={{ ...base, color: D.dim }}><Globe size={13} aria-hidden />{t('Public data')}</span>;
  return <span style={{ ...base, color: D.faint }}>{t('Creator provided · not yet verified')}</span>;
}
