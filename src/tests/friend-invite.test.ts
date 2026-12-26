import { describe, expect, it } from 'vitest';
import { friendInviteTitle, parseFriendInvite } from '../app/amigo/[codigo]/invite-copy';
import { buildAppLinks } from '../lib/app-links';

describe('friend invite page', () => {
  it('reads the first name and treats anything else as ended', () => {
    expect(parseFriendInvite({ name: ' Teresa ', user_id: null })).toEqual({ name: 'Teresa' });
    expect(parseFriendInvite({ name: null })).toEqual({ name: null });
    expect(parseFriendInvite(null)).toBeNull();
  });

  it('says who invites, or nothing invented', () => {
    expect(friendInviteTitle('Teresa', false)).toBe('Teresa convidou você para rezar');
    expect(friendInviteTitle(null, true)).toBe('You have been invited to pray');
  });

  it('carries the code to Google Play', () => {
    const { googlePlay } = buildAppLinks({ content: 'friend_K7QM4XPA92CD', country: 'BR', locale: 'pt', source: 'friend' });
    expect(new URLSearchParams(new URL(googlePlay).searchParams.get('referrer') ?? '').get('utm_content')).toBe('friend_K7QM4XPA92CD');
  });
});
