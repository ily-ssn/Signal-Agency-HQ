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

export function MetricState({ m, compact = false }: { m?: Pick<CreatorMetric, 'status' | 'source' | 'verified_at'> | null; compact?: boolean }) {
  const base: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: compact ? 12 : 12.5,
    fontWeight: 600, whiteSpace: 'nowrap', lineHeight: 1.3,
  };
  if (!m) return <span style={{ ...base, color: D.faint }}><CircleDashed size={13} aria-hidden />Not added</span>;
  if (m.status === 'verified') {
    const stale = isStale(m);
    return (
      <span style={{ ...base, color: stale ? D.warn : D.ok }} title={`Verified ${relTime(m.verified_at)}${stale ? ' — worth refreshing' : ''}`}>
        <ShieldCheck size={13} aria-hidden />
        {compact ? 'Verified' : 'Signal verified'}
        <span style={{ color: D.faint, fontWeight: 500 }}>· {formatDay(m.verified_at)}{stale ? ' · due a refresh' : ''}</span>
      </span>
    );
  }
  if (m.status === 'pending') return <span style={{ ...base, color: D.warn }}><Clock size={13} aria-hidden />Waiting for review</span>;
  if (m.status === 'needs_update') return <span style={{ ...base, color: D.bad }}><AlertCircle size={13} aria-hidden />Needs updating</span>;
  if (m.source === 'public') return <span style={{ ...base, color: D.dim }}><Globe size={13} aria-hidden />Public data</span>;
  return <span style={{ ...base, color: D.faint }}>Creator provided · not yet verified</span>;
}
