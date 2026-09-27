import { describe, it, expect } from 'vitest';
import {
  mergePresenceState, fromHeartbeat, idleStatus, parseMoment, pruneMoments, presenceTarget,
  createTypingThrottle, applyTyping, firstName, IDLE_MS, MOMENT_MS, TYPING_EXPIRE_MS,
} from './livePresence';

const meta = (o: Record<string, unknown>) => ({
  user_id: 'u1', full_name: 'Eirine Colleague', page: 'registrations', record_id: null, status: 'active', at: '2026-09-27T10:00:00Z', ...o,
});

describe('mergePresenceState', () => {
  it('excludes yourself and sorts by name', () => {
    const out = mergePresenceState({
      me: [meta({ user_id: 'me', full_name: 'Sam' })],
      u2: [meta({ user_id: 'u2', full_name: 'Zed' })],
      u1: [meta({})],
    }, 'me');
    expect(out.map(p => p.user_id)).toEqual(['u1', 'u2']);
  });

  it('shows two tabs as one person: active wins, newest active place', () => {
    const [p] = mergePresenceState({
      u1: [
        meta({ page: 'roster', status: 'away', at: '2026-09-27T10:05:00Z' }),
        meta({ page: 'approval', record_id: 'r1', status: 'active', at: '2026-09-27T10:01:00Z' }),
        meta({ page: 'comms', status: 'active', at: '2026-09-27T10:00:00Z' }),
      ],
    }, 'me');
    expect(p).toMatchObject({ page: 'approval', record_id: 'r1', status: 'active', seen_at: '2026-09-27T10:01:00Z' });
  });

  it('is away only when every tab is away', () => {
    const [p] = mergePresenceState({ u1: [meta({ status: 'away', page: 'roster', at: 'b' }), meta({ status: 'away', page: 'comms', at: 'a' })] }, null);
    expect(p).toMatchObject({ status: 'away', page: 'roster' });
  });

  it('drops malformed metas and falls back to the key for the id', () => {
    const out = mergePresenceState({ k1: [{ page: 'roster' }, { user_id: 'x' }, null as unknown as object] }, null);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ user_id: 'k1', full_name: 'A colleague', status: 'active' });
  });
});

describe('fromHeartbeat', () => {
  it('excludes yourself and marks everyone active', () => {
    const rows = [
      { user_id: 'me', full_name: 'Sam', page: 'x', record_id: null, seen_at: '' },
      { user_id: 'u1', full_name: 'Eirine', page: 'x', record_id: null, seen_at: '' },
    ];
    expect(fromHeartbeat(rows, 'me')).toEqual([{ ...rows[1], status: 'active' }]);
  });
});

describe('idleStatus', () => {
  it('is active until three quiet minutes pass', () => {
    expect(idleStatus(0, IDLE_MS - 1, false)).toBe('active');
    expect(idleStatus(0, IDLE_MS, false)).toBe('away');
    expect(IDLE_MS).toBe(180_000);
  });
  it('is away at once when the tab is hidden', () => {
    expect(idleStatus(1000, 1000, true)).toBe('away');
  });
});

describe('moments', () => {
  const did = { type: 'did', user_id: 'u1', name: 'Eirine Colleague', page: 'approval', record_id: 'r1', action: 'approved' };
  it('parses a did broadcast and rejects anything else', () => {
    expect(parseMoment(did, 5)).toEqual({ user_id: 'u1', name: 'Eirine Colleague', page: 'approval', record_id: 'r1', action: 'approved', at: 5 });
    expect(parseMoment({ ...did, type: 'other' }, 5)).toBeNull();
    expect(parseMoment({ ...did, record_id: '' }, 5)).toBeNull();
    expect(parseMoment(null, 5)).toBeNull();
  });
  it('keeps moments for two minutes, newest per person and record', () => {
    const a = parseMoment(did, 0)!;
    const b = parseMoment({ ...did, action: 'declined' }, 1000)!;
    expect(pruneMoments([a, b], 2000)).toEqual([b]);
    expect(pruneMoments([b], 1000 + MOMENT_MS)).toEqual([]);
  });
});

describe('presenceTarget', () => {
  it('puts the record in the URL where the page addresses one', () => {
    expect(presenceTarget('campaigns', 'abc')).toEqual({ page: 'campaigns', id: 'abc', open: null, path: '/dashboard/manage-campaigns/abc' });
  });
  it('opens in place where the page has no record route', () => {
    expect(presenceTarget('registrations', 'r1')).toEqual({ page: 'registrations', id: null, open: 'r1', path: '/dashboard/applications' });
    expect(presenceTarget('comms', null)).toEqual({ page: 'comms', id: null, open: null, path: '/dashboard/messages' });
  });
  it('ignores pages that do not exist', () => {
    expect(presenceTarget('command', 'x')).toBeNull();
  });
});

describe('createTypingThrottle', () => {
  function rig() {
    let now = 0;
    const sent: boolean[] = [];
    const timers: { fn: () => void; at: number; id: number }[] = [];
    let n = 0;
    const th = createTypingThrottle(v => sent.push(v), {
      now: () => now,
      setTimer: (fn, ms) => { const id = ++n; timers.push({ fn, at: now + ms, id }); return id; },
      clearTimer: id => { const i = timers.findIndex(x => x.id === id); if (i >= 0) timers.splice(i, 1); },
    });
    const advance = (ms: number) => {
      now += ms;
      for (const tm of [...timers].filter(x => x.at <= now)) { timers.splice(timers.indexOf(tm), 1); tm.fn(); }
    };
    return { th, sent, advance };
  }

  it('sends typing at most every 2 seconds while keys keep coming', () => {
    const { th, sent, advance } = rig();
    th.input();
    for (let i = 0; i < 10; i++) { advance(500); th.input(); }
    expect(sent).toEqual([true, true, true]);
  });

  it('says stopped after 4 quiet seconds, once', () => {
    const { th, sent, advance } = rig();
    th.input();
    advance(3999);
    expect(sent).toEqual([true]);
    advance(1);
    expect(sent).toEqual([true, false]);
    advance(10_000);
    expect(sent).toEqual([true, false]);
  });

  it('says stopped on send, and not at all if never typing', () => {
    const { th, sent } = rig();
    th.stop();
    expect(sent).toEqual([]);
    th.input(); th.stop();
    expect(sent).toEqual([true, false]);
    th.input();
    expect(sent).toEqual([true, false, true]);
  });
});

describe('applyTyping', () => {
  const opts = { selfId: 'me', creatorId: 'c1', now: 1000 };
  it('adds and removes typists, ignoring yourself', () => {
    let list = applyTyping([], { user_id: 'u1', name: 'Eirine', typing: true }, opts);
    expect(list).toEqual([{ user_id: 'u1', name: 'Eirine', role: 'staff', until: 1000 + TYPING_EXPIRE_MS }]);
    list = applyTyping(list, { user_id: 'me', name: 'Sam', typing: true }, opts);
    expect(list).toHaveLength(1);
    list = applyTyping(list, { user_id: 'u1', typing: false }, opts);
    expect(list).toEqual([]);
  });
  it('decides the role from the thread, not the payload', () => {
    const [x] = applyTyping([], { user_id: 'c1', name: 'Bea', role: 'staff', typing: true }, opts);
    expect(x.role).toBe('creator');
  });
});

describe('firstName', () => {
  it('takes the first word', () => {
    expect(firstName('  Eirine  Colleague ')).toBe('Eirine');
    expect(firstName(null)).toBe('');
  });
});
