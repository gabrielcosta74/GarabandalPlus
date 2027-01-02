import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/reduniq/quota-autopay', () => ({
  membersOnAutopay: async () => new Set(), quotaAutopayForAdmin: async () => null, syncQuotaAutopay: vi.fn(async () => undefined),
}));

const reminder = vi.hoisted(() => vi.fn(async (_payload: any) => true));
vi.mock('../lib/email', () => ({ sendQuotaReminderEmail: reminder }));

import { buildOverview, countryName, likelySame, memberKind, payableYears, reminderTargets, searchMembers, type MemberSource } from '../lib/admin-members/model';
import { deleteProfile, registerQuota, restoreMembership, sendReminders, updateMember } from '../lib/admin-members/server';
import { whatsappLink } from '../components/admin/members/text';
import { isFeeExempt } from '../lib/membership-status';
import { isActiveMember } from '../lib/store-discounts';
import { readQuota } from '../lib/quota-view';

const member = (extra: Partial<MemberSource> = {}): MemberSource => ({
  id: 'a', nome: 'Lúcia Amaral', email: 'lucia@example.com', telefone: '+351 912 000 111', country: 'PT', city: 'Braga', address: 'Rua 1',
  postal_code: '4700-001', numero_socio: '12', estado_quota: 'pago', proxima_quota: '2027-01-31', tipo_subscricao: 'regular',
  is_membro: true, data_adesao: '2024-03-01', ...extra,
});
const overview = (members: MemberSource[], extra: object = {}) =>
  buildOverview({ members, payments: [], reminders: [], autopay: new Set(), today: '2027-01-02', ...extra });

describe('a situação de cada membro', () => {
  it('quem pagou 2026 falta pagar 2027, mesmo que a base de dados diga «pago»', () => {
    expect(memberKind(member(), 2027)).toBe('due');
    expect(memberKind(member({ proxima_quota: '2028-01-31' }), 2027)).toBe('ok');
  });
  it('depois de vencer continua por pagar este ano e só no seguinte passa a ter saído', () => {
    const lapsed = member({ estado_quota: 'expirado', is_membro: false });
    expect(memberKind(lapsed, 2027)).toBe('due');
    expect(memberKind(lapsed, 2028)).toBe('left');
    expect(overview([lapsed], { today: '2027-02-03' }).rows[0].lapsed).toBe(true);
  });
  it('fundadores e honoríficos não pagam', () => {
    expect(memberKind(member({ tipo_subscricao: 'fundador', proxima_quota: null }), 2027)).toBe('exempt');
    expect(memberKind(member({ tipo_subscricao: 'honorifico' }), 2027)).toBe('exempt');
    expect(isFeeExempt("'anual'")).toBe(false);
    expect(readQuota({ ...member({ tipo_subscricao: 'honorifico' }) }, new Date('2027-01-02')).canPay).toBe(false);
  });
  it('terminar a adesão tira o acesso também a quem não paga quota', () => {
    for (const tipo_subscricao of ['fundador', 'honorifico']) {
      expect(isActiveMember(member({ tipo_subscricao, proxima_quota: '2026-01-31' }))).toBe(true);
      expect(isActiveMember(member({ tipo_subscricao, estado_quota: 'revogado', is_membro: false }))).toBe(false);
    }
  });
  it('separa quem saiu de quem só tem conta', () => {
    expect(memberKind(member({ estado_quota: 'suspenso', is_membro: false }), 2027)).toBe('left');
    expect(memberKind(member({ estado_quota: "'pendente'", is_membro: false, numero_socio: null, proxima_quota: null }), 2027)).toBe('account');
  });
  it('em dezembro já se recebe a quota do ano seguinte', () => {
    expect(overview([member()], { today: '2026-12-01' })).toMatchObject({ year: 2027, inSeason: true, deadline: '2027-01-31' });
    expect(overview([member()], { today: '2026-11-30' })).toMatchObject({ year: 2026, inSeason: false });
  });
  it('usa as datas dos lembretes automáticos', () => {
    const reminders = [{ user_id: 'a', type: 'quota_reminder_30d', sent_at: '2027-01-01T09:05:00Z', reference: 'a:quota_reminder_30d:2027-01-31' },
      { user_id: 'a', type: 'quota_reminder_30d', sent_at: '2026-01-01T09:05:00Z', reference: 'a:quota_reminder_30d:2026-01-31' }];
    const result = overview([member()], { reminders });
    expect(result.steps.map((step) => [step.on, step.sent])).toEqual([['2027-01-01', 1], ['2027-01-24', null], ['2027-01-30', null], ['2027-02-01', null]]);
    expect(result.rows[0].lastReminder).toContain('2027-01-01');
  });
  it('mostra a tentativa falhada só enquanto não houver pagamento depois', () => {
    const failed = { id: '1', user_id: 'a', valor: 25, metodo_pagamento: 'reduniq_pix', estado: 'failed', data_pagamento: '2026-12-31', created_at: '2026-12-31T10:00:00Z' };
    expect(overview([member()], { payments: [failed] }).rows[0].failed).toEqual({ on: '2026-12-31', method: 'PIX' });
    const paid = { ...failed, id: '2', estado: 'pago', created_at: '2026-12-31T11:00:00Z' };
    expect(overview([member()], { payments: [failed, paid] }).rows[0].failed).toBeNull();
  });
  it('esconde os emails internos e junta os nomes dos países', () => {
    expect(overview([member({ email: 'membro.1@sem-email.local' })]).rows[0].email).toBeNull();
    expect(new Set(['BR', 'Brasil', 'Brazil'].map(countryName))).toEqual(new Set(['Brasil']));
    expect(countryName('USA')).toBe(countryName('US'));
  });
});

describe('pesquisa', () => {
  const rows = overview([member(), member({ id: 'b', nome: 'João Prado', email: null, numero_socio: '120', telefone: '+55 11 98888 7777' })]).rows;
  it('encontra sem acentos, por número exato e por telefone', () => {
    expect(searchMembers(rows, 'amaral lucia').map((row) => row.id)).toEqual(['a']);
    expect(searchMembers(rows, '12').map((row) => row.id)).toEqual(['a']);
    expect(searchMembers(rows, '98888 7777').map((row) => row.id)).toEqual(['b']);
  });
  it('completa o indicativo do WhatsApp com o país e não adivinha sem ele', () => {
    expect(whatsappLink('+351 912 000 111', null)).toBe('https://wa.me/351912000111');
    expect(whatsappLink('912000111', 'Portugal')).toBe('https://wa.me/351912000111');
    expect(whatsappLink('351912000111', 'Portugal')).toBe('https://wa.me/351912000111');
    expect(whatsappLink('(55) 99888-7777', 'Brasil')).toBe('https://wa.me/5555998887777');
    expect(whatsappLink('5511988887777', 'Brasil')).toBe('https://wa.me/5511988887777');
    expect(whatsappLink('912000111', null)).toBeNull();
    expect(whatsappLink('123', 'Portugal')).toBeNull();
  });
  it('avisa quando a pessoa já tem ficha', () => {
    expect(likelySame(rows, { name: 'joao  prado', email: '', phone: '' }).map((row) => row.id)).toEqual(['b']);
    expect(likelySame(rows, { name: 'Ana', email: '', phone: '912000111' }).map((row) => row.id)).toEqual(['a']);
    expect(likelySame(rows, { name: '', email: '', phone: '' })).toEqual([]);
  });
});

describe('o ano que um pagamento cobre', () => {
  it('só dá escolha em dezembro e nunca repete um ano pago', () => {
    expect(payableYears('2027-01-02', '2027-01-31')).toEqual([2027]);
    expect(payableYears('2027-01-02', '2028-01-31')).toEqual([]);
    expect(payableYears('2026-12-29', null)).toEqual([2026, 2027]);
    expect(payableYears('2026-12-29', '2027-01-31')).toEqual([2027]);
  });
});

/** Uma base de dados mínima: uma tabela de membros e uma de pagamentos. */
const store = { member: {} as Record<string, unknown>, payments: [] as Record<string, unknown>[], insertFails: false, account: false };
const db = {
  auth: { admin: { getUserById: async () => ({ data: { user: store.account ? { id: 'a' } : null }, error: store.account ? null : { status: 404 } }) } },
  from(table: string) {
    const filters: [string, unknown][] = [];
    let change: Record<string, unknown> | null = null;
    let action = 'select';
    const run = () => {
      if (table === 'pagamentos_quotas') {
        if (action === 'insert') {
          if (store.insertFails) return { data: null, error: new Error('sem ligação') };
          store.payments.push({ id: 'p1', ...change });
          return { data: { id: 'p1' }, error: null };
        }
        return { data: store.payments, count: store.payments.length, error: null };
      }
      const hit = filters.every(([key, value]) => store.member[key] === value);
      if (action === 'update' && hit) store.member = { ...store.member, ...change };
      if (action === 'delete' && hit) store.member = {};
      return { data: action === 'select' ? [store.member] : hit ? [{ id: 'a' }] : [], error: null };
    };
    const query: any = {
      select: () => query, not: () => query, order: () => query,
      range: async (from: number) => (from ? { data: [], error: null } : run()),
      eq: (key: string, value: unknown) => (filters.push([key, value]), query),
      is: (key: string, value: unknown) => (filters.push([key, value]), query),
      update: (values: Record<string, unknown>) => (action = 'update', change = values, query),
      insert: (values: Record<string, unknown>) => (action = 'insert', change = values, query),
      delete: () => (action = 'delete', query),
      maybeSingle: async () => ({ data: { ...store.member }, error: null }),
      single: async () => run(),
      then: (done: (value: unknown) => unknown) => Promise.resolve(run()).then(done),
    };
    return query;
  },
} as any;

describe('registar e corrigir', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-02T12:00:00Z'), toFake: ['Date'] });
    Object.assign(store, { member: { ...member() }, payments: [], insertFails: false, account: false });
    return () => vi.useRealTimers();
  });
  const input = { year: 2027, paidOn: '2027-01-02', amount: 25, method: 'bank_transfer' };

  it('regista a quota e renova até ao fim de janeiro seguinte', async () => {
    await expect(registerQuota(db, 'a', input)).resolves.toMatchObject({ year: 2027, paidUntil: '2028-01-31', isNew: false });
    expect(store.member).toMatchObject({ proxima_quota: '2028-01-31', estado_quota: 'pago', is_membro: true });
    expect(store.payments).toMatchObject([{ quota_year: 2027, metodo_pagamento: 'bank_transfer', estado: 'pago' }]);
    // Sem verificação, a base de dados não põe nada na fila da FACT.pt.
    expect(store.payments[0]).not.toHaveProperty('payment_verified_at');
  });
  it('dois cliques no mesmo instante contam uma vez', async () => {
    const results = await Promise.allSettled([registerQuota(db, 'a', input), registerQuota(db, 'a', input)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(store.payments).toHaveLength(1);
    await expect(registerQuota(db, 'a', input)).rejects.toThrow('A quota de 2027 já está paga.');
  });
  it('se o pagamento não ficar gravado, o membro volta ao que era', async () => {
    store.insertFails = true;
    await expect(registerQuota(db, 'a', input)).rejects.toThrow();
    expect(store.member).toMatchObject({ proxima_quota: '2027-01-31', is_membro: true, numero_socio: '12' });
  });
  it('dá número a quem entra agora', async () => {
    store.member = { ...member({ numero_socio: null, proxima_quota: null, is_membro: false, estado_quota: 'pendente' }) };
    const result = await registerQuota(db, 'a', input);
    expect(result.isNew).toBe(true);
    expect(store.member.numero_socio).toBe(result.number);
  });
  it('recusa dias futuros, valores e métodos inválidos', async () => {
    for (const wrong of [{ paidOn: '2027-01-03' }, { amount: 0 }, { method: 'Eu vou pagar depois' }, { year: 2030 }]) {
      await expect(registerQuota(db, 'a', { ...input, ...wrong })).rejects.toThrow();
    }
    expect(store.payments).toHaveLength(0);
  });
  it('repor uma adesão exige uma quota ainda válida', async () => {
    store.member = { ...member({ estado_quota: 'revogado', is_membro: false, proxima_quota: null }) };
    await expect(restoreMembership(db, 'a')).rejects.toThrow('Regista o pagamento');
    store.member.proxima_quota = '2027-01-31';
    await restoreMembership(db, 'a');
    expect(store.member).toMatchObject({ is_membro: true, estado_quota: 'pago' });
  });
  it('nunca apaga quem já foi membro ou pagou', async () => {
    await expect(deleteProfile(db, 'a')).rejects.toThrow('já foi membro');
    store.member = { ...member({ numero_socio: null, is_membro: false }) };
    store.payments = [{ id: 'p' }];
    await expect(deleteProfile(db, 'a')).rejects.toThrow('já foi membro');
  });
  it('corrige dados sem mexer no estado e protege o email da conta', async () => {
    await expect(updateMember(db, 'a', { city: ' Porto ', estado_quota: 'pago' })).resolves.toEqual({ city: 'Porto' });
    await expect(updateMember(db, 'a', { email: 'nova@example.com' })).resolves.toEqual({ email: 'nova@example.com' });
    store.account = true;
    await expect(updateMember(db, 'a', { email: 'outra@example.com' })).rejects.toThrow('Só ela o pode mudar');
  });
});

describe('lembretes enviados pelo admin', () => {
  const now = Date.parse('2027-01-02T12:00:00Z');
  it('separa quem recebe de quem fica de fora', () => {
    const rows = overview([
      member({ id: 'pronto' }), member({ id: 'recente' }), member({ id: 'sem', email: 'membro.1@sem-email.local' }),
      member({ id: 'paga', proxima_quota: '2028-01-31' }), member({ id: 'sozinho' }),
    ], { autopay: new Set(['sozinho']), reminders: [{ user_id: null, type: 'quota_reminder_manual', sent_at: '2027-01-01T09:00:00Z', reference: 'recente:quota_reminder_manual:2027-01-31:2027-01-01' }] }).rows;
    const targets = reminderTargets(rows, now);
    const ids = Object.fromEntries(Object.entries(targets).map(([key, list]) => [key, list.map((row) => row.id)]));
    expect(ids).toEqual({ ready: ['pronto'], recent: ['recente'], noEmail: ['sem'], autopay: ['sozinho'], notDue: ['paga'] });
    expect(reminderTargets(rows, now + 3 * 86_400_000).ready).toHaveLength(2);
  });
  it('mostra a última nota de cada pessoa', () => {
    const notes = [{ member_id: 'a', body: 'Paga na sexta', created_at: '2027-01-02T10:00:00Z' }, { member_id: 'a', body: 'Antiga', created_at: '2026-12-20T10:00:00Z' }];
    expect(overview([member()], { notes }).rows[0].lastNote?.text).toBe('Paga na sexta');
  });

  const records = new Map<string, any>();
  const people: MemberSource[] = [];
  const mailDb = { from: (table: string) => {
    let change: any; let action = 'select';
    const query: any = {
      select: () => query, in: async () => ({ data: people, error: null }),
      insert: (row: any) => (action = 'insert', change = row, query),
      update: (row: any) => (action = 'update', change = row, query), delete: () => (action = 'delete', query),
      single: async () => {
        if (change.user_id === 'antigo') return { data: null, error: { code: '23503' } };
        if (records.has(change.reference)) return { data: null, error: { code: '23505' } };
        records.set(change.reference, { ...change });
        return { data: { id: change.reference }, error: null };
      },
      eq: async (_key: string, id: string) => {
        if (action === 'delete') records.delete(id); else records.set(id, { ...records.get(id), ...change });
        return { error: null };
      },
    };
    expect(['membros', 'email_notifications']).toContain(table);
    return query;
  } } as any;
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    records.clear(); people.length = 0; reminder.mockReset().mockResolvedValue(true);
    return () => vi.useRealTimers();
  });

  it('envia uma vez por dia, na língua da pessoa, e nunca a quem já pagou', async () => {
    people.push(member(), member({ id: 'antigo', country: 'US' }), member({ id: 'paga', proxima_quota: '2028-01-31' }), member({ id: 'sem', email: '' }));
    const ids = people.map((person) => person.id);
    expect((await sendReminders(mailDb, ids)).map((item) => item.result)).toEqual(['sent', 'sent', 'not_due', 'not_due']);
    expect(reminder.mock.calls.map(([mail]) => [mail.locale, mail.daysUntilDue])).toEqual([['pt', 29], ['en', 29]]);
    expect((await sendReminders(mailDb, ids)).map((item) => item.result)).toEqual(['already', 'already', 'not_due', 'not_due']);
    expect(reminder).toHaveBeenCalledTimes(2);
  });
  it('se o email não sair, pode tentar-se outra vez', async () => {
    people.push(member());
    reminder.mockResolvedValueOnce(false);
    expect(await sendReminders(mailDb, ['a'])).toEqual([{ id: 'a', result: 'failed' }]);
    expect(await sendReminders(mailDb, ['a'])).toEqual([{ id: 'a', result: 'sent' }]);
  });
  it('quem já perdeu o acesso recebe o texto de atraso', async () => {
    vi.setSystemTime(new Date('2027-02-03T12:00:00Z'));
    people.push(member({ estado_quota: 'expirado', is_membro: false }));
    await sendReminders(mailDb, ['a']);
    expect(reminder.mock.calls[0][0]).toMatchObject({ daysOverdue: 3 });
  });
});
