import { describe, expect, it } from 'vitest';
import { guestReactivationCopy, pickGuestReactivations, type GuestDeviceRow } from '../lib/guest-reactivation';

// 13:00 UTC = 10h em São Paulo, 13h em Lisboa.
const now = new Date('2026-11-30T13:00:00Z');
const rules = { inactivity_days: 30, cooldown_days: 60, send_hour_local: 10 };
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

function row(patch: Partial<GuestDeviceRow> = {}): GuestDeviceRow {
    return {
        install_id: 'install-0001',
        expo_push_token: 'ExponentPushToken[aaaaaaaaaaaaaaaa]',
        timezone: 'America/Sao_Paulo',
        locale: 'pt-BR',
        last_seen_at: daysAgo(31),
        last_reactivation_at: null,
        ...patch,
    };
}

describe('reativação de quem não tem conta', () => {
    it('escolhe quem está ausente há mais de 30 dias, às 10h no fuso dele', () => {
        expect(pickGuestReactivations([row()], rules, now)).toHaveLength(1);
    });

    it('não fala com quem esteve cá há pouco', () => {
        expect(pickGuestReactivations([row({ last_seen_at: daysAgo(29) })], rules, now)).toHaveLength(0);
    });

    it('espera pela hora certa no fuso de cada um', () => {
        expect(pickGuestReactivations([row({ timezone: 'Europe/Lisbon' })], rules, now)).toHaveLength(0);
        expect(pickGuestReactivations([row({ timezone: null })], rules, now)).toHaveLength(0);
    });

    it('respeita o intervalo entre avisos', () => {
        expect(pickGuestReactivations([row({ last_reactivation_at: daysAgo(59) })], rules, now)).toHaveLength(0);
        expect(pickGuestReactivations([row({ last_reactivation_at: daysAgo(61) })], rules, now)).toHaveLength(1);
    });

    it('ignora tokens inválidos e nunca manda duas vezes ao mesmo token', () => {
        const picked = pickGuestReactivations([
            row({ expo_push_token: 'not-a-token' }),
            row({ install_id: 'install-0002' }),
            row({ install_id: 'install-0003' }),
        ], rules, now);
        expect(picked.map((item) => item.install_id)).toEqual(['install-0002']);
    });

    it('abre o Evangelho, que não pede conta, e fala inglês a quem usa inglês', () => {
        expect(guestReactivationCopy('pt-BR').title).toBe('Evangelho de hoje');
        expect(guestReactivationCopy('en-US').title).toBe('Today’s Gospel');
        expect(guestReactivationCopy('pt-BR').body.length).toBeLessThanOrEqual(90);
    });
});
