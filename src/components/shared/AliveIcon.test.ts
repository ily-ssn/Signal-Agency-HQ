import { describe, expect, it } from 'vitest';
import { Wallet, DollarSign, BellRing, BarChart3, Sparkles, Inbox, Megaphone, Bug, CalendarClock, Users, Search, Palette } from 'lucide-react';
import { aliveKindOf } from './AliveIcon';

describe('AliveIcon picks the motion that means something for the icon', () => {
  it('maps real lucide icons (including renamed ones) to their motion', () => {
    expect(aliveKindOf(Wallet)).toBe('coin');
    expect(aliveKindOf(DollarSign)).toBe('coin');
    expect(aliveKindOf(BellRing)).toBe('ring');
    expect(aliveKindOf(BarChart3)).toBe('bars');
    expect(aliveKindOf(Sparkles)).toBe('twinkle');
    expect(aliveKindOf(Inbox)).toBe('bob');
    expect(aliveKindOf(Megaphone)).toBe('tilt');
    expect(aliveKindOf(Bug)).toBe('wiggle');
    expect(aliveKindOf(CalendarClock)).toBe('flip');
    expect(aliveKindOf(Users)).toBe('pulse');
    expect(aliveKindOf(Search)).toBe('sweep');
  });
  it('falls back to a gentle float for anything else', () => {
    expect(aliveKindOf(Palette)).toBe('float');
  });
});
