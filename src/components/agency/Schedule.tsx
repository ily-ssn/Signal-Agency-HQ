/**
 * Staff calendar: every creator's bookings, with the CRM's follow-ups as an
 * optional layer — so the two calendars are one place to look.
 */
import { useCallback, useEffect, useState } from 'react';
import SignalCalendar from '../shared/SignalCalendar';
import { getRoster } from '../../lib/db';
import { listAllRecords } from '../../lib/crm';
import { toEvents } from './crm/Calendar';
import type { CalEvent } from '../../lib/calendar';

export default function Schedule({ onNavigate }: { onNavigate: (page: string, id?: string | null) => void }) {
  const [creators, setCreators] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    void getRoster().then(r => setCreators(
      r.filter(c => c.approval_status === 'approved' && c.signal_stage !== 'inactive')
       .map(c => ({ id: c.id, name: c.full_name || c.username })),
    ));
  }, []);
  const crmLayer = useCallback(async (): Promise<CalEvent[]> => {
    const [c, b] = await Promise.all([listAllRecords('creators'), listAllRecords('brands')]);
    return toEvents(c.records, b.records).map(e => ({
      kind: 'crm', starts_on: e.day, ends_on: e.day, creator_id: null, creator_name: null,
      title: `${e.who} — ${e.what}`, detail: e.kind === 'brand' ? 'Brand follow-up' : 'Creator follow-up',
      booked: false, page: e.kind === 'brand' ? 'crm-brands' : 'crm-creators', ref_id: e.id,
    }));
  }, []);
  return <SignalCalendar staff onNavigate={onNavigate} creators={creators} crmLayer={crmLayer} />;
}
