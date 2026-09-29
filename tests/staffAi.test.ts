/**
 * Staff AI: the Playbook reaches the model, gaps are logged for the owner,
 * reports can't invent numbers, and personal details never leave. Network mocked.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const sent: any[] = [];
let reply = '{}';
beforeEach(() => {
  vi.resetModules(); sent.length = 0;
  process.env.OPENROUTER_API_KEY = 'test-or';
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: any) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.OPENROUTER_API_KEY; });

const ctx = (playbook = '', log: string[] = []) => ({ playbook, logQuestion: async (q: string) => { log.push(q); } });

describe('numbers guard', () => {
  it('accepts only numbers that are in the facts', async () => {
    const { onlyKnownNumbers } = await import('../api/_lib/staff-ai');
    expect(onlyKnownNumbers('Reached 42,000 views at £1,200', 'views: 42000\nfee: 1200')).toBe(true);
    expect(onlyKnownNumbers('Reached 45,000 views', 'views: 42000')).toBe(false);
  });
  it('a report that invents a figure is discarded', async () => {
    reply = JSON.stringify({ summary: 'The campaign reached 50,000 people.', highlights: [] });
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    const r = await runStaffTask('report_writeup', { facts: { views: 42000, creators: 2 } }, ctx());
    expect(r.ok).toBe(false);
  });
  it('a report that uses the real figures is kept', async () => {
    reply = JSON.stringify({ summary: 'Two creators reached 42,000 views.', highlights: ['2 posts went live'] });
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    const r = await runStaffTask('report_writeup', { facts: { views: 42000, creators: 2 } }, ctx()) as any;
    expect(r.ok).toBe(true);
    expect(r.data.highlights).toEqual(['2 posts went live']);
  });
});

describe('the Playbook', () => {
  it('is sent with every task', async () => {
    reply = JSON.stringify({ summary: 'A beauty creator.', strengths: [], flags: [], playbook: [] });
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    await runStaffTask('application_readout', { application: { bio: 'hi' } }, ctx('## Judging an application\nWe need a rate card.'));
    expect(sent[0].messages[0].content).toContain('We need a rate card.');
  });
  it('an uncovered question is logged for the owner', async () => {
    reply = JSON.stringify({ answer: 'The Playbook doesn’t cover that — Shayne should decide.', covered: false, page: null });
    const log: string[] = [];
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    const r = await runStaffTask('ask_staff', { question: 'Do we allow perpetual usage?', snapshot: {} }, ctx('', log)) as any;
    expect(r.ok).toBe(true);
    expect(log).toEqual(['Do we allow perpetual usage?']);
  });
  it('a covered question is not logged', async () => {
    reply = JSON.stringify({ answer: 'Yes — within one working day.', covered: true, page: 'comms' });
    const log: string[] = [];
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    await runStaffTask('ask_staff', { question: 'How fast do we reply?', snapshot: {} }, ctx('## Answering creators\nWithin one working day.', log));
    expect(log).toEqual([]);
  });
});

describe('safety', () => {
  it('scrubs personal details from drafts', async () => {
    reply = JSON.stringify({ reply: 'Thanks!', needs_owner: false });
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    await runStaffTask('suggest_reply', { messages: [{ body: 'My number is 07700 900123, email a@b.co', from_staff: false }], context: {} }, ctx());
    expect(JSON.stringify(sent[0])).not.toMatch(/07700|a@b\.co/);
  });
  it('roster search keeps only valid filters', async () => {
    reply = JSON.stringify({ niches: ['Beauty'], countries: ['United Kingdom'], platforms: ['instagram', 'myspace'], max_followers: 50000, free_from: '2026-09-28', free_to: 'next week', text: null });
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    const r = await runStaffTask('roster_search', { query: 'UK beauty under 50k free next week', today: '2026-09-26' }, ctx()) as any;
    expect(r.data).toMatchObject({ niches: ['Beauty'], platforms: ['instagram'], max_followers: 50000, free_from: '2026-09-28', free_to: null });
  });
  it('unknown tasks are refused', async () => {
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    expect((await runStaffTask('approve_everyone', {}, ctx())).ok).toBe(false);
  });
});

describe('what the creator needs (055)', () => {
  it('the working summary starts from their words, with evidence winning', async () => {
    reply = JSON.stringify({ goal: 'First fashion deal', pain_point: 'Engagement is the blocker', focus: 'Hooks first' });
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    const r = await runStaffTask('support_summary', { need: 'I mainly want brand deals', interests: ['Brand deals / paid opportunities'], context: { engagement_rate: '0.8%' } }, ctx()) as any;
    expect(r.ok).toBe(true);
    const prompt = JSON.stringify(sent[0]);
    expect(prompt).toContain('I mainly want brand deals');
    expect(prompt).toMatch(/evidence wins/i);
    expect(prompt).toContain('0.8%');
  });
  it('no stated need: no summary is invented', async () => {
    const { runStaffTask } = await import('../api/_lib/staff-ai');
    expect((await runStaffTask('support_summary', { need: '', interests: [] }, ctx())).ok).toBe(false);
    expect(sent).toHaveLength(0);
  });
  it('creator suggestions take it as quiet context', async () => {
    reply = JSON.stringify({ ideas: [{ hook: 'Try this', angle: 'x' }] });
    const { runCreatorTask } = await import('../api/_lib/creator-ai');
    await runCreatorTask('hook_ideas', { niche: 'Fashion', brief: { title: 'x' }, priority: { need: 'I struggle with engagement', interests: ['Improving engagement'] } });
    const prompt = JSON.stringify(sent[0]);
    expect(prompt).toContain('I struggle with engagement');
    expect(prompt).toMatch(/don't quote it back/);
  });
});

