import { describe, expect, it } from 'vitest';
import {
  clergyPushCopy,
  emailVariantOf,
  guessClergyKindFromName,
  inviteKindFor,
  languageOf,
  nextGuideAction,
  type ParishState,
} from '../lib/clergy-notifications';
import { renderClergyEmail, renderClergyTeamEmail } from '../lib/email-renderer';

describe('who might be clergy', () => {
  it('reads the title at the start of the name only', () => {
    expect(guessClergyKindFromName('Pe. André Viana')).toBe('priest');
    expect(guessClergyKindFromName('Padre João')).toBe('priest');
    expect(guessClergyKindFromName('Frei Luís')).toBe('priest');
    expect(guessClergyKindFromName('Diác. Paulo Silva')).toBe('deacon');
    expect(guessClergyKindFromName('Diácono Paulo')).toBe('deacon');
    expect(guessClergyKindFromName('Pedro Paulo')).toBeNull();
    expect(guessClergyKindFromName('Domingos Pereira')).toBeNull();
    expect(guessClergyKindFromName('Maria do Padre')).toBeNull();
    expect(guessClergyKindFromName(null)).toBeNull();
  });

  it('prefers what the person answered over the name', () => {
    expect(inviteKindFor({ id: 'a', user_metadata: { vocation: 'deacon', full_name: 'Pe. Rui' } })).toBe('deacon');
    expect(inviteKindFor({ id: 'b', user_metadata: { full_name: 'Diác. Rui' } })).toBe('deacon');
    expect(inviteKindFor({ id: 'c', user_metadata: {} })).toBe('priest');
  });
});

describe('language', () => {
  it('writes Brazilian Portuguese unless the phone is in pt-PT', () => {
    expect(languageOf('pt-BR')).toBe('br');
    expect(languageOf('pt')).toBe('br');
    expect(languageOf(null)).toBe('br');
    expect(languageOf('pt-PT')).toBe('pt');
    expect(languageOf('pt_PT')).toBe('pt');
    expect(languageOf('en-GB')).toBe('en');
    expect(emailVariantOf('en-US')).toBe('br');
    expect(emailVariantOf('pt-PT')).toBe('pt');
  });
});

describe('clergy push copy', () => {
  it('greets the verified priest by title and first name', () => {
    expect(clergyPushCopy('verified', 'pt-BR', { kind: 'priest', title: 'Pe.', publicName: 'Pedro Paulo Alexandre' }))
      .toEqual({ title: 'Conta verificada, Pe. Pedro', body: 'Toque em Rezar → Ministério e crie a página da sua paróquia.' });
  });

  it('never puts the rejection reason on the lock screen', () => {
    expect(clergyPushCopy('rejected', 'pt-PT', { kind: 'priest' }).body).toBe('Falta acertar um detalhe. Veja o motivo no seu perfil.');
  });

  it('speaks to Brazil and Portugal in their own words', () => {
    expect(clergyPushCopy('invite', 'pt-BR', { kind: 'priest' }).body).toMatch(/^Verifique sua conta/);
    expect(clergyPushCopy('invite', 'pt-PT', { kind: 'priest' }).body).toMatch(/^Verifique a sua conta/);
    expect(clergyPushCopy('guide_parish', 'pt-BR', { kind: 'priest' }).title).toBe('Sua paróquia na app');
    expect(clergyPushCopy('guide_parish', 'pt-PT', { kind: 'priest' }).title).toBe('A sua paróquia na app');
    expect(clergyPushCopy('invite', 'pt-BR', { kind: 'deacon' }).title).toBe('Diácono, falta um passo');
    expect(clergyPushCopy('invite', 'en-US', { kind: 'priest' }).title).toBe('Father, one step left');
  });

  it('keeps every push short enough for the lock screen', () => {
    for (const stage of ['invite', 'verified', 'rejected', 'guide_parish', 'guide_schedule', 'guide_notice', 'guide_qr'] as const) {
      for (const locale of ['pt-BR', 'pt-PT', 'en']) {
        const copy = clergyPushCopy(stage, locale, { kind: 'priest', title: 'Pe.', publicName: 'Pedro Paulo' });
        expect(copy.title.length).toBeLessThanOrEqual(30);
        expect(copy.body.length).toBeLessThanOrEqual(105);
      }
    }
  });
});

describe('first-week guide', () => {
  const verifiedAt = '2026-12-05T11:57:30Z';
  const noParish: ParishState = { parish: null, schedules: 0, notices: 0, members: 0 };
  const parish = (createdAt: string, extra: Partial<ParishState> = {}): ParishState =>
    ({ parish: { id: 'p', name: 'Paróquia São José', created_at: createdAt }, schedules: 0, notices: 0, members: 0, ...extra });
  const base = { verifiedAt, localHour: 9, sentTypes: new Set<string>(['clergy_verified', 'clergy_verified:email']), pushesSinceVerified: 1, emailsSinceVerified: 1 };

  it('waits for the next morning in the priest\'s time zone', () => {
    expect(nextGuideAction({ ...base, now: new Date('2026-12-05T20:00:00Z'), state: noParish })).toBeNull();
    expect(nextGuideAction({ ...base, now: new Date('2026-12-06T12:00:00Z'), localHour: 21, state: noParish })).toBeNull();
    expect(nextGuideAction({ ...base, now: new Date('2026-12-06T12:00:00Z'), state: noParish }))
      .toEqual({ channel: 'push', type: 'clergy_guide_parish', stage: 'guide_parish' });
  });

  it('sends the parish email on day 2 and never repeats a step', () => {
    const sent = new Set([...base.sentTypes, 'clergy_guide_parish']);
    expect(nextGuideAction({ ...base, now: new Date('2026-12-07T12:00:00Z'), state: noParish, sentTypes: sent, pushesSinceVerified: 2 }))
      .toEqual({ channel: 'email', type: 'clergy_guide_parish', kind: 'guide_parish' });
    const all = new Set([...sent, 'clergy_guide_parish:email']);
    expect(nextGuideAction({ ...base, now: new Date('2026-12-08T12:00:00Z'), state: noParish, sentTypes: all, pushesSinceVerified: 2, emailsSinceVerified: 2 })).toBeNull();
  });

  it('respects 3 pushes and 2 emails in the first week', () => {
    expect(nextGuideAction({ ...base, now: new Date('2026-12-06T12:00:00Z'), state: noParish, pushesSinceVerified: 3 })).toBeNull();
    expect(nextGuideAction({ ...base, now: new Date('2026-12-07T12:00:00Z'), state: noParish, sentTypes: new Set([...base.sentTypes, 'clergy_guide_parish']), emailsSinceVerified: 2 })).toBeNull();
  });

  it('stops talking about the parish after the first week', () => {
    expect(nextGuideAction({ ...base, now: new Date('2026-12-13T12:00:00Z'), state: noParish })).toBeNull();
  });

  it('nudges the first missing step the day after the parish exists', () => {
    const now = new Date('2026-12-07T12:00:00Z');
    expect(nextGuideAction({ ...base, now, state: parish('2026-12-06T12:00:00Z') })?.channel).toBe('push');
    expect(nextGuideAction({ ...base, now, state: parish('2026-12-06T12:00:00Z') })).toMatchObject({ stage: 'guide_schedule' });
    expect(nextGuideAction({ ...base, now, state: parish('2026-12-06T12:00:00Z', { schedules: 2 }) })).toMatchObject({ stage: 'guide_notice' });
    expect(nextGuideAction({ ...base, now, state: parish('2026-12-06T12:00:00Z', { schedules: 2, notices: 1 }) })).toMatchObject({ stage: 'guide_qr' });
    expect(nextGuideAction({ ...base, now, state: parish('2026-12-06T12:00:00Z', { schedules: 2, notices: 1, members: 4 }) })).toBeNull();
    expect(nextGuideAction({ ...base, now: new Date('2026-12-06T18:00:00Z'), state: parish('2026-12-06T12:00:00Z') })).toBeNull();
    expect(nextGuideAction({ ...base, now, state: parish('2026-12-06T12:00:00Z'), sentTypes: new Set(['clergy_guide_step']) })).toBeNull();
  });

  it('emails about bringing parishioners after 5 quiet days', () => {
    const state = parish('2026-12-06T12:00:00Z', { schedules: 2, notices: 1 });
    expect(nextGuideAction({ ...base, now: new Date('2026-12-11T12:00:00Z'), state, sentTypes: new Set(['clergy_guide_step']) }))
      .toEqual({ channel: 'email', type: 'clergy_guide_members', kind: 'guide_members' });
    expect(nextGuideAction({ ...base, now: new Date('2026-12-11T12:00:00Z'), state: { ...state, members: 1 }, sentTypes: new Set(['clergy_guide_step']) })).toBeNull();
  });
});

describe('clergy emails', () => {
  it('welcomes the verified priest with the three taps and WhatsApp', () => {
    const email = renderClergyEmail({ kind: 'verified', clergyKind: 'priest', name: 'Pe. Pedro Paulo Alexandre', shortName: 'Pe. Pedro' });
    expect(email.subject).toBe('Pe. Pedro, sua conta está verificada');
    expect(email.html).toContain('Olá, Pe. Pedro,');
    expect(email.html).toContain('Página da paróquia');
    expect(email.html).toContain('https://wa.me/351915206815');
  });

  it('never asks to reply to the email', () => {
    for (const kind of ['invite', 'received', 'verified', 'rejected', 'revoked', 'guide_parish', 'guide_members'] as const) {
      for (const variant of ['br', 'pt'] as const) {
        const { html } = renderClergyEmail({ kind, clergyKind: 'priest', name: 'Pe. Rui', note: 'x', variant });
        expect(html).not.toMatch(/respond(a|er) a este email/);
      }
    }
  });

  it('uses "Sua" in Brazil and "A sua" in Portugal', () => {
    expect(renderClergyEmail({ kind: 'invite', clergyKind: 'priest', name: null }).subject).toBe('Sua conta de padre está esperando');
    expect(renderClergyEmail({ kind: 'invite', clergyKind: 'priest', name: null, variant: 'pt' }).subject).toBe('A sua conta de padre está à espera');
    expect(renderClergyEmail({ kind: 'received', clergyKind: 'priest', name: null }).subject).toBe('Recebemos seu pedido');
    expect(renderClergyEmail({ kind: 'rejected', clergyKind: 'priest', name: null, variant: 'pt' }).subject).toBe('O seu pedido de verificação');
    expect(renderClergyEmail({ kind: 'revoked', clergyKind: 'priest', name: null }).subject).toBe('Sua conta de padre');
  });

  it('shows the reason and escapes it', () => {
    const email = renderClergyEmail({ kind: 'rejected', clergyKind: 'priest', name: 'Pe. Rui', note: 'Foto <ilegível>' });
    expect(email.html).toContain('Foto &lt;ilegível&gt;');
  });

  it('names the parish in the parishioners email', () => {
    const email = renderClergyEmail({ kind: 'guide_members', clergyKind: 'priest', name: null, shortName: 'Pe. Rui', parishName: 'São José' });
    expect(email.html).toContain('<strong>São José</strong>');
    expect(email.html).toContain('Mostrar QR');
    expect(email.html).toContain('Enviar link');
  });

  it('greets without a name', () => {
    expect(renderClergyEmail({ kind: 'invite', clergyKind: 'deacon', name: null }).html).toContain('Olá, Diácono,');
  });

  it('tells the team which request is waiting', () => {
    const email = renderClergyTeamEmail({
      stage: 'stale', name: 'Pe. Rui', clergyKind: 'priest', diocese: 'Braga', contact: '912 000 000',
      submittedAt: '2026-12-05T11:49:40Z', adminUrl: 'https://example.com/admin/padres',
    });
    expect(email.subject).toBe('Pedido de padre à espera há 2 dias: Pe. Rui');
    expect(email.html).toContain('https://example.com/admin/padres');
  });
});
