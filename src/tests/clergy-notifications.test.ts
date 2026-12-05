import { describe, expect, it } from 'vitest';
import { clergyPushCopy, guessClergyKindFromName, inviteKindFor } from '../lib/clergy-notifications';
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

describe('clergy push copy', () => {
  it('greets the verified priest by title and first name', () => {
    expect(clergyPushCopy('verified', 'pt-BR', { kind: 'priest', title: 'Pe.', publicName: 'Pedro Paulo Alexandre' }))
      .toEqual({ title: 'Conta verificada, Pe. Pedro', body: 'Toque em Rezar → Ministério e crie a página da sua paróquia.' });
  });

  it('never puts the rejection reason on the lock screen', () => {
    const copy = clergyPushCopy('rejected', 'pt-PT', { kind: 'priest' });
    expect(copy.body).toBe('Falta acertar um detalhe. Veja o motivo no seu perfil.');
  });

  it('addresses deacons as deacons', () => {
    expect(clergyPushCopy('invite', 'pt-BR', { kind: 'deacon' }).title).toBe('Diácono, falta um passo');
    expect(clergyPushCopy('invite', 'en-US', { kind: 'priest' }).title).toBe('Father, one step left');
  });
});

describe('clergy emails', () => {
  it('shows the reason and escapes it', () => {
    const email = renderClergyEmail({ kind: 'rejected', clergyKind: 'priest', name: 'Pe. Rui', note: 'Foto <ilegível>' });
    expect(email.subject).toBe('O seu pedido de verificação');
    expect(email.html).toContain('Foto &lt;ilegível&gt;');
  });

  it('welcomes the verified priest with the three taps', () => {
    const email = renderClergyEmail({ kind: 'verified', clergyKind: 'priest', name: 'Pe. Pedro Paulo Alexandre', shortName: 'Pe. Pedro' });
    expect(email.subject).toBe('Pe. Pedro, sua conta está verificada');
    expect(email.html).toContain('Olá, Pe. Pedro,');
    expect(email.html).toContain('Página da paróquia');
    expect(email.html).toContain('https://wa.me/351915206815');
    expect(email.html).not.toContain('responder a este email');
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
