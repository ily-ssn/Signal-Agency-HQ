import { describe, it, expect } from 'vitest';
import { groupNotifications } from './groupNotifications';
const n = (id: string, page: string, read = false) => ({ id, title: `T${id}`, message: '', is_read: read, action_page: page, action_id: id, type: 'info', created_at: '' }) as never;
describe('groupNotifications', () => {
  it('collapses three unread of the same kind into one line that opens the list', () => {
    const out = groupNotifications([n('1', 'registrations'), n('2', 'registrations'), n('3', 'registrations'), n('4', 'roster')]);
    expect(out).toHaveLength(2);
    expect(out[0].title).toBe('3 new applications');
    expect(out[0].groupIds).toEqual(['1', '2', '3']);
    expect(out[0].action_id).toBeNull();
  });
  it('leaves two alone, and never groups read ones', () => {
    expect(groupNotifications([n('1', 'registrations'), n('2', 'registrations')])).toHaveLength(2);
    expect(groupNotifications([n('1', 'registrations', true), n('2', 'registrations', true), n('3', 'registrations', true)])).toHaveLength(3);
  });
});
