import { describe, expect, it } from 'vitest';
import { chooseCommunityPush, communityPushCopy, communityPushData, communitySenderBody, isPushFatigued, roomStartCopy } from '../lib/community-push';

const userId = '11111111-1111-4111-8111-111111111111';
const time = new Date('2026-10-22T12:00:00Z');
const activity = (kind: 'like' | 'comment' | 'friend_request', createdAt: string) => ({
  id: '22222222-2222-4222-8222-222222222222',
  recipient_id: userId,
  kind,
  post_id: null,
  intention_id: null,
  gathering_id: null,
  created_at: createdAt,
});

describe('community push selection', () => {
  it('waits twenty minutes before pushing a like', () => {
    expect(chooseCommunityPush([activity('like', '2026-10-22T11:45:00Z')], [], userId, 'Europe/Lisbon', time, 3)).toBeNull();
    expect(chooseCommunityPush([activity('like', '2026-10-22T11:39:00Z')], [], userId, 'Europe/Lisbon', time, 3)?.kind).toBe('like');
  });

  it('prefers a comment and delays it for moderation', () => {
    const rows = [activity('like', '2026-10-22T11:00:00Z'), activity('comment', '2026-10-22T11:54:00Z')];
    expect(chooseCommunityPush(rows, [], userId, 'Europe/Lisbon', time, 3)?.kind).toBe('comment');
    rows[1] = activity('comment', '2026-10-22T11:58:00Z');
    expect(chooseCommunityPush(rows, [], userId, 'Europe/Lisbon', time, 3)?.kind).toBe('like');
  });

  it('keeps quiet hours in the recipient timezone', () => {
    const rows = [activity('friend_request', '2026-10-22T11:00:00Z')];
    expect(chooseCommunityPush(rows, [], userId, 'Asia/Tokyo', time, 3)).not.toBeNull();
    expect(chooseCommunityPush(rows, [], userId, 'America/Sao_Paulo', new Date('2026-10-22T09:00:00Z'), 3)).toBeNull();
  });

  it('deduplicates by kind and day, limits frequency and caps a day', () => {
    const rows = [activity('comment', '2026-10-22T11:00:00Z')];
    const sentAt = '2026-10-22T09:00:00Z';
    expect(chooseCommunityPush(rows, [{ user_id: userId, reference: `${userId}:comment:2026-10-22`, sent_at: sentAt }], userId, 'Europe/Lisbon', time, 3)).toBeNull();
    expect(chooseCommunityPush(rows, [{ user_id: userId, reference: 'other', sent_at: '2026-10-22T11:00:00Z' }], userId, 'Europe/Lisbon', time, 3)).toBeNull();
    expect(chooseCommunityPush(rows, Array.from({ length: 3 }, (_, i) => ({ user_id: userId, reference: `other:${i}`, sent_at: sentAt })), userId, 'Europe/Lisbon', time, 3)).toBeNull();
  });

  it('does not remind about the same unread interaction on the next day', () => {
    const nextDay = new Date('2026-10-23T12:00:00Z');
    const previous = { user_id: userId, reference: `${userId}:comment:2026-10-22`, sent_at: '2026-10-22T09:00:00Z' };
    expect(chooseCommunityPush([activity('comment', '2026-10-22T08:00:00Z')], [previous], userId, 'Europe/Lisbon', nextDay, 3)).toBeNull();
    expect(chooseCommunityPush([activity('comment', '2026-10-22T10:00:00Z')], [previous], userId, 'Europe/Lisbon', nextDay, 3)?.kind).toBe('comment');
  });
});

describe('prayer invitation push', () => {
  const invite = (gatheringId: string, createdAt = '2026-10-22T11:00:00Z') => ({
    ...activity('friend_request', createdAt), kind: 'gathering_invite' as const, gathering_id: gatheringId,
  });
  const g1 = '33333333-3333-4333-8333-333333333333';
  const g2 = '44444444-4444-4444-8444-444444444444';

  it('sends each invitation once, even several on the same day', () => {
    const first = chooseCommunityPush([invite(g1), invite(g2)], [], userId, 'Europe/Lisbon', time, 3);
    expect(first?.reference).toBe(`${userId}:gathering_invite:${g1}`);
    const sent = [{ user_id: userId, reference: first!.reference, sent_at: '2026-10-22T09:00:00Z' }];
    expect(chooseCommunityPush([invite(g1), invite(g2)], sent, userId, 'Europe/Lisbon', time, 3)?.reference)
      .toBe(`${userId}:gathering_invite:${g2}`);
  });

  it('respects the daily cap and quiet hours, but not the two-hour gap', () => {
    const busy = Array.from({ length: 3 }, (_, i) => ({ user_id: userId, reference: `other:${i}`, sent_at: '2026-10-22T11:50:00Z' }));
    expect(chooseCommunityPush([invite(g1)], busy, userId, 'Europe/Lisbon', time, 3)).toBeNull();
    expect(chooseCommunityPush([invite(g1)], busy.slice(0, 1), userId, 'Europe/Lisbon', time, 3)?.kind).toBe('gathering_invite');
    expect(chooseCommunityPush([activity('comment', '2026-10-22T11:00:00Z')], busy.slice(0, 1), userId, 'Europe/Lisbon', time, 3)).toBeNull();
    expect(chooseCommunityPush([invite(g1)], [], userId, 'America/Sao_Paulo', new Date('2026-10-22T09:00:00Z'), 3)).toBeNull();
  });

  it('counts invitations toward the cap for other notifications', () => {
    const invites = [1, 2, 3].map((i) => ({ user_id: userId, reference: `${userId}:gathering_invite:g${i}`, sent_at: '2026-10-22T08:00:00Z' }));
    expect(chooseCommunityPush([activity('comment', '2026-10-22T11:00:00Z')], invites, userId, 'Europe/Lisbon', time, 3)).toBeNull();
  });
});

describe('prayer group join push', () => {
  const join = (createdAt: string) => ({
    ...activity('friend_request', createdAt), kind: 'gathering_join' as const, gathering_id: '33333333-3333-4333-8333-333333333333',
  });

  it('waits ten minutes to group joins, then sends once a day', () => {
    expect(chooseCommunityPush([join('2026-10-22T11:55:00Z')], [], userId, 'Europe/Lisbon', time, 3)).toBeNull();
    const choice = chooseCommunityPush([join('2026-10-22T11:45:00Z')], [], userId, 'Europe/Lisbon', time, 3);
    expect(choice?.reference).toBe(`${userId}:gathering_join:2026-10-22`);
    const sent = [{ user_id: userId, reference: choice!.reference, sent_at: '2026-10-22T08:00:00Z' }];
    expect(chooseCommunityPush([join('2026-10-22T11:30:00Z')], sent, userId, 'Europe/Lisbon', time, 3)).toBeNull();
  });

  it('tells the creator who joined', () => {
    expect(communityPushCopy('gathering_join', false, 'Ana G.', false)).toEqual({
      title: 'Vão rezar com você', body: 'Ana G. entrou no seu grupo de oração.',
    });
    expect(communityPushCopy('gathering_join', false, 'Ana G.', true).body).toBe('Ana G. e mais pessoas entraram no seu grupo de oração.');
  });
});

describe('community push copy', () => {
  it('uses a short title and identifies the commenter without quoting the comment', () => {
    expect(communityPushCopy('comment', false, 'Maria S.', false)).toEqual({
      title: 'Novo comentário', body: 'Maria S. comentou sua publicação.',
    });
    expect(communityPushCopy('comment', false, 'Maria S.', true)).toEqual({
      title: 'Novos comentários', body: 'Maria S. e mais pessoas comentaram.',
    });
  });

  it('names one person and groups several likes in one notification', () => {
    expect(communityPushCopy('like', false, 'João P.', false)).toEqual({
      title: 'Nova curtida', body: 'João P. curtiu sua publicação.',
    });
    expect(communityPushCopy('like', false, 'João P.', true)).toEqual({
      title: 'Novas curtidas', body: 'João P. e mais pessoas curtiram.',
    });
  });

  it('falls back when no safe short name is available', () => {
    expect(communityPushCopy('friend_request', false, '\n', false)).toEqual({
      title: 'Pedido de amizade', body: 'Alguém enviou um pedido de amizade.',
    });
  });

  it('keeps long names short so the notification is not cut', () => {
    expect(communityPushCopy('comment', false, 'Maria Aparecida Silva', false).body).toBe('Maria comentou sua publicação.');
    expect(communityPushCopy('comment', false, 'Ana Paula Costa', false).body).toBe('Ana Paula comentou sua publicação.');
  });
});

describe('community push destination data', () => {
  it('includes the target and activity for a comment, with a fallback for older apps', () => {
    const choice = {
      kind: 'comment' as const,
      activity: { ...activity('comment', '2026-10-22T11:00:00Z'), intention_id: '33333333-3333-4333-8333-333333333333' },
      reference: 'comment',
    };
    expect(communityPushData(choice, '44444444-4444-4444-8444-444444444444')).toEqual({
      kind: 'community-activity', url: '/community', activityType: 'comment',
      activityId: choice.activity.id, actorId: '44444444-4444-4444-8444-444444444444',
      intentionId: choice.activity.intention_id,
    });
  });
});

describe('grouped friend pushes', () => {
  it('says there is more than one request in a single push', () => {
    expect(communityPushCopy('friend_request', false, 'Ana G.', true)).toEqual({
      title: 'Pedidos de amizade', body: 'Ana G. e mais pessoas querem ser seus amigos.',
    });
    expect(communityPushCopy('friend_accept', true, 'Ana G.', true).body).toBe('Ana G. and others accepted your friend invitation.');
  });
});

describe('iOS sender body', () => {
  it('drops the name that the system already shows as the title', () => {
    expect(communitySenderBody('Ana G. curtiu sua publicação.', 'Ana G.', false)).toBe('Curtiu sua publicação.');
    expect(communitySenderBody('Ana G. e mais pessoas curtiram.', 'Ana G.', true)).toBe('Ana G. e mais pessoas curtiram.');
    expect(communitySenderBody('Alguém curtiu.', 'Ana G.', false)).toBe('Alguém curtiu.');
  });
});

describe('friend, room and fatigue pushes (02-12-2026)', () => {
  const synthetic = (kind: 'friend_post' | 'friend_intention' | 'room_start', createdAt: string, extra: Record<string, unknown> = {}) => ({
    ...activity('like', createdAt), kind, actor_id: '33333333-3333-4333-8333-333333333333', ...extra,
  });

  it('a friend post waits ten minutes and comes after comments', () => {
    expect(chooseCommunityPush([synthetic('friend_post', '2026-10-22T11:55:00Z')], [], userId, 'Europe/Lisbon', time, 3)).toBeNull();
    expect(chooseCommunityPush([synthetic('friend_post', '2026-10-22T11:45:00Z')], [], userId, 'Europe/Lisbon', time, 3)?.kind).toBe('friend_post');
    const rows = [synthetic('friend_post', '2026-10-22T11:00:00Z'), activity('comment', '2026-10-22T11:00:00Z')];
    expect(chooseCommunityPush(rows, [], userId, 'Europe/Lisbon', time, 3)?.kind).toBe('comment');
  });

  it('a prayer request from a friend comes before a friend post', () => {
    const rows = [synthetic('friend_post', '2026-10-22T11:00:00Z'), synthetic('friend_intention', '2026-10-22T11:00:00Z')];
    expect(chooseCommunityPush(rows, [], userId, 'Europe/Lisbon', time, 3)?.kind).toBe('friend_intention');
  });

  it('a room starting skips the two-hour gap but not the daily cap, once per room day', () => {
    const room = synthetic('room_start', '2026-10-22T12:10:00Z', { id: '44444444-4444-4444-8444-444444444444', title: 'Terço do Advento' });
    const justSent = [{ user_id: userId, reference: 'x', sent_at: '2026-10-22T11:30:00Z' }];
    const choice = chooseCommunityPush([room], justSent, userId, 'Europe/Lisbon', time, 3);
    expect(choice?.reference).toBe(`${userId}:room_start:44444444-4444-4444-8444-444444444444:2026-10-22`);
    expect(chooseCommunityPush([room], [...justSent, { user_id: userId, reference: choice!.reference, sent_at: '2026-10-22T11:40:00Z' }],
      userId, 'Europe/Lisbon', time, 3)).toBeNull();
    const full = [1, 2, 3].map((n) => ({ user_id: userId, reference: `r${n}`, sent_at: '2026-10-22T09:00:00Z' }));
    expect(chooseCommunityPush([room], full, userId, 'Europe/Lisbon', time, 3)).toBeNull();
    expect(communityPushData(choice!, '')).toMatchObject({ kind: 'gathering-reminder', room: true, url: '/room/44444444-4444-4444-8444-444444444444' });
  });

  it('room copy: short title with the minutes, body with today\'s intention', () => {
    expect(roomStartCopy(false, 'Terço do Advento, com São José, pelos pais e trabalhadores', '2026-10-22T12:10:00Z', time)).toEqual({
      title: 'O terço começa em 10 min',
      body: 'Hoje rezamos com São José, pelos pais e trabalhadores. Traga alguém no coração e reze com a comunidade.',
    });
    expect(roomStartCopy(false, 'Terço de São José', '2026-10-22T12:10:00Z', time).body)
      .toBe('Hoje é o terço de São José. Traga alguém no coração e reze com a comunidade.');
    expect(roomStartCopy(false, 'Novena à Imaculada Conceição', '2026-10-22T12:15:00Z', time)).toEqual({
      title: 'A novena começa em 15 min',
      body: 'Novena à Imaculada Conceição. Cada dia conta: reze o de hoje com a comunidade.',
    });
    expect(roomStartCopy(true, 'Terço do Advento, pelas famílias', '2026-10-22T12:10:00Z', time)).toEqual({
      title: 'The rosary starts in 10 min',
      body: 'Bring someone in your heart and pray with the community.',
    });
    expect(roomStartCopy(false, 'Vigília', '2026-10-22T12:10:00Z', time).title).toBe('Rezar juntos em 10 min');
  });

  it('friend copy in pt-BR and English', () => {
    expect(communityPushCopy('friend_post', false, 'Ana', false)).toEqual({ title: 'Nova publicação', body: 'Ana publicou na comunidade.' });
    expect(communityPushCopy('friend_intention', false, 'Ana', true).body).toBe('Ana e mais amigos pediram oração.');
    expect(communityPushCopy('friend_intention', true, 'Ana', false)).toEqual({ title: 'Prayer request', body: 'Ana asked for prayer. Pray for this request.' });
  });

  it('after three unopened pushes only the essentials go out', () => {
    expect(isPushFatigued(['2026-10-20T10:00:00Z', '2026-10-21T10:00:00Z'], [])).toBe(false);
    const sent = ['2026-10-19T10:00:00Z', '2026-10-20T10:00:00Z', '2026-10-21T10:00:00Z', '2026-10-22T10:00:00Z'];
    expect(isPushFatigued(sent, [])).toBe(true);
    expect(isPushFatigued(sent, ['2026-10-20T11:00:00Z'])).toBe(false);
    expect(isPushFatigued(sent, ['2026-10-19T11:00:00Z'])).toBe(true);
    const rows = [synthetic('friend_post', '2026-10-22T11:00:00Z'), activity('like', '2026-10-22T11:00:00Z')];
    expect(chooseCommunityPush(rows, [], userId, 'Europe/Lisbon', time, 3, true)).toBeNull();
    expect(chooseCommunityPush([...rows, activity('friend_request', '2026-10-22T11:00:00Z')], [], userId, 'Europe/Lisbon', time, 3, true)?.kind)
      .toBe('friend_request');
  });

  it('friend pushes carry no activity id', () => {
    const choice = chooseCommunityPush([synthetic('friend_post', '2026-10-22T11:00:00Z', { post_id: '55555555-5555-4555-8555-555555555555' })],
      [], userId, 'Europe/Lisbon', time, 3)!;
    const data = communityPushData(choice, 'actor');
    expect(data).toMatchObject({ kind: 'community-activity', activityType: 'friend_post', postId: '55555555-5555-4555-8555-555555555555' });
    expect(data).not.toHaveProperty('activityId');
  });
});
