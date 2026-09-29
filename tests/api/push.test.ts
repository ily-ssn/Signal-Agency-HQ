import { describe, it, expect } from 'vitest';
import { pushUrl, pushPayload } from '../../api/_lib/push.js';

describe('where a push opens', () => {
  it('goes to the page and record the notification names', () => {
    expect(pushUrl('opportunities', 'c0edf6ea-b508-4ea2-912d-1e8e80d57f2f')).toBe('/dashboard/opportunities/c0edf6ea-b508-4ea2-912d-1e8e80d57f2f');
    expect(pushUrl('support', null)).toBe('/dashboard/support');
  });
  it('never becomes a link somewhere else', () => {
    expect(pushUrl('https://evil.example', null)).toBe('/dashboard');
    expect(pushUrl('../../x', 'not-an-id')).toBe('/dashboard');
    expect(pushUrl(null, null)).toBe('/dashboard');
  });
});

describe('what a push carries', () => {
  it('title, a short line, the link and the notification id — nothing more', () => {
    const p = JSON.parse(pushPayload({ id: 'o1', endpoint: 'https://x', p256dh: 'k', auth: 'a', title: 'New opportunity: DORSYA', message: 'Take a look', action_page: 'opportunities', action_id: null, notification_id: 'n1' }));
    expect(p).toEqual({ title: 'New opportunity: DORSYA', body: 'Take a look', url: '/dashboard/opportunities', tag: 'n1' });
  });
});
