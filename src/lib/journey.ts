/**
 * "Your Signal journey": the moments that mattered, on one time axis.
 *
 * Only dates the records actually hold — welcomed, selected for a campaign,
 * agreement signed, content submitted and approved, gone live, paid. Major
 * moments (the first of each kind, payments) stand taller than routine ones.
 * Pure, so the rules are tested without a browser.
 */
export type JourneyKind = 'welcome' | 'selected' | 'signed' | 'submitted' | 'approved' | 'live' | 'paid';
export interface JourneyEvent { at: string; kind: JourneyKind; label: string; major: boolean }

interface CampaignLike {
  campaign_brand: string;
  selected_at?: string | null;
  shortlisted_at?: string | null;
  agreement_signed_at?: string | null;
  live_date?: string | null;
  submissions?: { created_at: string; reviewed_at?: string | null; status: string }[];
}
interface PayoutLike { sent_at: string | null; net_pence: number | null; currency?: string | null }

const money = (pence: number, currency = 'GBP') =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(pence / 100);

export function buildJourney(
  input: { welcomedAt?: string | null; campaigns: CampaignLike[]; payouts: PayoutLike[] },
  labels: Record<JourneyKind, (brand: string) => string>,
  now = new Date(),
): JourneyEvent[] {
  const out: JourneyEvent[] = [];
  const push = (at: string | null | undefined, kind: JourneyKind, label: string) => {
    if (!at) return;
    const t = new Date(at.length === 10 ? `${at}T12:00:00` : at).getTime();
    if (!Number.isFinite(t) || t > now.getTime()) return; // the journey so far, not the plan
    out.push({ at: new Date(t).toISOString(), kind, label, major: false });
  };
  push(input.welcomedAt, 'welcome', labels.welcome(''));
  for (const c of input.campaigns) {
    push(c.selected_at ?? c.shortlisted_at, 'selected', labels.selected(c.campaign_brand));
    push(c.agreement_signed_at, 'signed', labels.signed(c.campaign_brand));
    push(c.live_date, 'live', labels.live(c.campaign_brand));
    for (const s of c.submissions ?? []) {
      push(s.created_at, 'submitted', labels.submitted(c.campaign_brand));
      if (s.status === 'approved') push(s.reviewed_at, 'approved', labels.approved(c.campaign_brand));
    }
  }
  for (const p of input.payouts) {
    if (p.sent_at && p.net_pence) push(p.sent_at, 'paid', labels.paid(money(p.net_pence, p.currency ?? 'GBP')));
  }
  out.sort((a, b) => a.at.localeCompare(b.at));
  // The first of each kind is a milestone; every payment is.
  const seen = new Set<JourneyKind>();
  for (const e of out) {
    e.major = e.kind === 'paid' || e.kind === 'welcome' || !seen.has(e.kind);
    seen.add(e.kind);
  }
  return out;
}

/**
 * Stack labels into rows so none overlap: each event takes the lowest row
 * whose previous label ends before this one starts. Positions and widths
 * are fractions of the axis.
 */
export function stackRows(events: { x: number; w: number }[], gap = 0.01, maxRows = 4): number[] {
  const ends: number[] = [];
  return events.map(e => {
    const start = e.x - e.w / 2;
    let row = ends.findIndex(end => end + gap <= start);
    if (row === -1) row = ends.length < maxRows ? ends.length : ends.indexOf(Math.min(...ends));
    ends[row] = e.x + e.w / 2;
    return row;
  });
}
