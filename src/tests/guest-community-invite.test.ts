import { describe, expect, it } from 'vitest';
import { guestCommunityCopy, pickGuestCommunityInvites, type GuestInviteRow } from '../lib/guest-community-invite';

// 15:00 UTC = 12h em São Paulo, 15h em Lisboa.
const now = new Date('2026-12-09T15:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

function row(patch: Partial<GuestInviteRow> = {}): GuestInviteRow {
    return {
        install_id: 'install-0001',
        expo_push_token: 'ExponentPushToken[aaaaaaaaaaaaaaaa]',
        timezone: 'America/Sao_Paulo',
        locale: 'pt-BR',
        last_seen_at: daysAgo(2),
        account_push_count: 0,
        last_account_push_at: null,
        ...patch,
    };
}

describe('convite semanal a quem não tem conta', () => {
    it('chega às 12h no fuso de cada um', () => {
        expect(pickGuestCommunityInvites([row()], now)).toHaveLength(1);
        expect(pickGuestCommunityInvites([row({ timezone: 'Europe/Lisbon' })], now)).toHaveLength(0);
    });

    it('nunca passa de 1 por semana nem de 3 no total', () => {
        expect(pickGuestCommunityInvites([row({ last_account_push_at: daysAgo(6) })], now)).toHaveLength(0);
        expect(pickGuestCommunityInvites([row({ last_account_push_at: daysAgo(8), account_push_count: 2 })], now)).toHaveLength(1);
        expect(pickGuestCommunityInvites([row({ account_push_count: 3 })], now)).toHaveLength(0);
    });

    it('deixa em paz quem não abre a app há mais de 60 dias', () => {
        expect(pickGuestCommunityInvites([row({ last_seen_at: daysAgo(61) })], now)).toHaveLength(0);
    });

    it('não repete o mesmo token', () => {
        expect(pickGuestCommunityInvites([row(), row({ install_id: 'install-0002' })], now)).toHaveLength(1);
    });

    it('textos curtos, com o número real, sem Rezar+', () => {
        for (const locale of ['pt-BR', 'en']) {
            const copy = guestCommunityCopy(locale, 15);
            expect(copy.title.length).toBeLessThanOrEqual(25);
            expect(copy.body.length).toBeLessThanOrEqual(90);
            expect(copy.body).toContain('15');
            expect(copy.body).not.toMatch(/rezar\+/i);
        }
    });
});
