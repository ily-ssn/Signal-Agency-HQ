import { describe, it, expect } from 'vitest';
import {
  deriveNextAction, deriveUpcoming, deriveMoney, pendingActionCount,
  type PriorityInput,
} from './priority';
import type { Deal, Brief, ContentApproval, Opportunity, Profile } from '../types';

// ── Fixtures ──────────────────────────────────────────────────

const NOW = new Date('2026-09-16T10:00:00Z');

const creator: Profile = {
  id: 'creator-1', username: 'maya', full_name: 'Maya Thompson',
  email: 'maya@example.com', role: 'creator',
  instagram_handle: '@maya', niche: 'beauty',
};

function deal(over: Partial<Deal>): Deal {
  return {
    id: 'd1', brand_name: 'GlowSkin', title: 'Summer Campaign',
    stage: 'contracted', deal_value: 1000, agency_commission_pct: 20,
    creator_payout: 800, deliverables: '1 Reel', platform: 'instagram',
    creator_ids: ['creator-1'], creator_names: ['Maya Thompson'],
    created_at: '2026-09-01T00:00:00Z', currency: 'GBP',
    ...over,
  };
}

function brief(over: Partial<Brief>): Brief {
  return {
    id: 'b1', creator_id: 'creator-1', title: 'GlowSkin Summer — Draft 01',
    deliverables: ['Instagram Reel'], deadline: '2026-09-17',
    status: 'sent', created_at: '2026-09-10T00:00:00Z',
    ...over,
  };
}

function approval(over: Partial<ContentApproval>): ContentApproval {
  return {
    id: 'a1', creator_id: 'creator-1', status: 'pending',
    created_at: '2026-09-14T00:00:00Z',
    ...over,
  };
}

function opp(over: Partial<Opportunity>): Opportunity {
  return {
    id: 'o1', brand_name: 'Nike', title: 'Running Creator Campaign',
    description: '', platform: 'instagram', pay_min: 450, pay_max: 450,
    deadline: '2026-09-30', spots_available: 3, spots_taken: 0,
    created_at: '2026-09-10T00:00:00Z', status: 'published', currency: 'GBP',
    ...over,
  };
}

function input(over: Partial<PriorityInput>): PriorityInput {
  return { profile: creator, deals: [], briefs: [], approvals: [], opportunities: [], now: NOW, ...over };
}

// ── deriveNextAction ──────────────────────────────────────────

describe('deriveNextAction', () => {
  it('returns null when there is nothing actionable', () => {
    expect(deriveNextAction(input({}))).toBeNull();
  });

  it('revision requested outranks everything else', () => {
    const a = deriveNextAction(input({
      approvals: [approval({ status: 'revision_requested' })],
      briefs: [brief({ deadline: '2026-09-16' })],           // due today
      deals: [deal({ contract_url: 'https://x/contract' })], // agreement
      opportunities: [opp({ deadline: '2026-09-17' })],      // expiring
    }));
    expect(a?.kind).toBe('revision');
  });

  it('overdue brief outranks an agreement awaiting signature', () => {
    const a = deriveNextAction(input({
      briefs: [brief({ deadline: '2026-09-14' })],           // overdue
      deals: [deal({ contract_url: 'https://x/contract' })],
    }));
    expect(a?.kind).toBe('upload');
    expect(a?.dueLabel).toMatch(/Overdue/);
  });

  it('surfaces a contracted deal with an agreement to sign', () => {
    const a = deriveNextAction(input({
      deals: [deal({ stage: 'contracted', contract_url: 'https://x/contract' })],
    }));
    expect(a?.kind).toBe('agreement');
    expect(a?.cta.page).toBe('deals');
  });

  it('never tells the creator to act on states awaiting Brand or Signal', () => {
    const a = deriveNextAction(input({
      // draft under review (Signal/brand actor), payment processing (agency actor),
      // brief still in draft (staff actor)
      approvals: [approval({ status: 'pending' })],
      deals: [deal({ stage: 'payment_pending' })],
      briefs: [brief({ status: 'draft' })],
    }));
    expect(a).toBeNull();
  });

  it('an expiring opportunity becomes the action when nothing is urgent', () => {
    const a = deriveNextAction(input({
      opportunities: [opp({ deadline: '2026-09-17' })], // tomorrow
    }));
    expect(a?.kind).toBe('opportunity');
    expect(a?.dueLabel).toBe('Respond by tomorrow');
  });

  it('ignores expired opportunities and already-answered ones', () => {
    expect(deriveNextAction(input({
      opportunities: [
        opp({ deadline: '2026-09-10' }),                          // expired
        opp({ id: 'o2', has_expressed_interest: true }),          // answered
        opp({ id: 'o3', status: 'draft' }),                       // not published
      ],
    }))).toBeNull();
  });

  it('falls back to profile completion when the creator has no handles', () => {
    const bare: Profile = { ...creator, instagram_handle: null, tiktok_handle: null, youtube_handle: null };
    const a = deriveNextAction(input({ profile: bare }));
    expect(a?.kind).toBe('profile');
  });
});

// ── pendingActionCount ────────────────────────────────────────

describe('pendingActionCount', () => {
  it('counts creator-actionable items only', () => {
    const n = pendingActionCount(input({
      approvals: [approval({ status: 'revision_requested' }), approval({ id: 'a2', status: 'pending' })],
      briefs: [brief({})],
      deals: [deal({ stage: 'payment_pending' })],
      opportunities: [opp({})], // opportunities are not "pending actions"
    }));
    expect(n).toBe(2); // one revision + one sent brief
  });
});

// ── deriveUpcoming ────────────────────────────────────────────

describe('deriveUpcoming', () => {
  it('projects future deadlines in chronological order, excluding the past', () => {
    const items = deriveUpcoming(input({
      briefs: [brief({ deadline: '2026-09-19' })],
      deals: [deal({ stage: 'brief_delivered', deadline: '2026-09-17' }), deal({ id: 'd2', stage: 'closed', deadline: '2026-09-25' })],
      opportunities: [opp({ deadline: '2026-09-21' }), opp({ id: 'o2', deadline: '2026-09-01' })],
    }));
    expect(items.map(i => i.kind)).toEqual(['campaign', 'deliverable', 'opportunity']);
    // closed deal and past opportunity excluded
    expect(items).toHaveLength(3);
  });
});

// ── deriveMoney ───────────────────────────────────────────────

describe('deriveMoney', () => {
  it('separates paid, pending and processing from authoritative stages', () => {
    const m = deriveMoney([
      deal({ stage: 'closed', creator_payout: 800, updated_at: '2026-09-05T00:00:00Z' }), // paid this month
      deal({ id: 'd2', stage: 'closed', creator_payout: 500, updated_at: '2026-07-01T00:00:00Z' }), // paid earlier
      deal({ id: 'd3', stage: 'payment_pending', creator_payout: 650 }),
      deal({ id: 'd4', stage: 'brief_delivered', creator_payout: 300 }),
      deal({ id: 'd5', stage: 'prospecting', creator_payout: 9999 }), // not creator money yet
    ], NOW);
    expect(m.earnedThisMonth).toBe(800);
    expect(m.earnedTotal).toBe(1300);
    expect(m.processing).toBe(650);
    expect(m.pending).toBe(950); // 650 processing + 300 active
  });

  it('never silently sums across currencies', () => {
    const m = deriveMoney([
      deal({ stage: 'closed', creator_payout: 800, currency: 'GBP', updated_at: '2026-09-05T00:00:00Z' }),
      deal({ id: 'd2', stage: 'closed', creator_payout: 700, currency: 'GBP', updated_at: '2026-09-06T00:00:00Z' }),
      deal({ id: 'd3', stage: 'closed', creator_payout: 1000, currency: 'USD', updated_at: '2026-09-07T00:00:00Z' }),
    ], NOW);
    expect(m.currency).toBe('GBP');
    expect(m.mixedCurrencies).toBe(true);
    expect(m.earnedThisMonth).toBe(1500); // USD row excluded, flagged instead
  });
});
