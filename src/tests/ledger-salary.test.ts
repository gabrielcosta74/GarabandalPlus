import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ notify: vi.fn(), tables: {} as Record<string, unknown[]> }));
vi.mock('server-only', () => ({}));
vi.mock('../lib/admin-notifications', () => ({ createAdminNotification: mocks.notify }));
vi.mock('../lib/ledger/server', () => ({
  db: () => ({
    from: (table: string) => {
      const query: Record<string, unknown> = { then: (done: (value: unknown) => void) => done({ data: mocks.tables[table] || [], error: null }) };
      for (const step of ['select', 'eq', 'gte', 'lt', 'in', 'or', 'not', 'order']) query[step] = () => query;
      return query;
    },
  }),
}));

import { notificationItem } from '../lib/admin-dashboard/activity';
import { buildSalaries, fileMonth, monthNote, paperKind, salaryKeys, type SalaryRow, salaryMonth, shiftPeriod, socialSecurityMonth } from '../lib/ledger/salary';
import { announceSalaries } from '../lib/ledger/salary-server';

describe('which month a salary is about', () => {
  it('is the month it was paid in, or the one before in the first days', () => {
    expect(salaryMonth('2026-12-27')).toBe('2026-12');
    expect(salaryMonth('2026-12-02')).toBe('2026-11');
    expect(salaryMonth('2027-01-04')).toBe('2026-12');
    expect(shiftPeriod('2026-11', 3)).toBe('2027-02');
  });

  it('reads the month in the social security reference', () => {
    expect(socialSecurityMonth('PAGAMENTO TSU - TRANSFERENCIA 123456789202611')).toBe('2026-11');
    expect(socialSecurityMonth('PAGAMENTO TSU - TRANSFERENCIA')).toBeNull();
    expect(socialSecurityMonth('PAG. NET24 DUC 123456789202611')).toBeNull();
  });

  it('reads the month in the names of the papers', () => {
    expect(fileMonth('CP_vencimento_NOV26.pdf', '2026-12-10')).toBe('2026-11');
    expect(fileMonth('Recibo_vencimento_outubro.pdf', '2026-11-10')).toBe('2026-10');
    expect(fileMonth('Recibo_vencimento_dezembro.pdf', '2027-01-05')).toBe('2026-12');
    expect(fileMonth('Recibos março e abril.pdf', '2026-05-05')).toBeNull();
    expect(fileMonth('Recibo_vencimento.pdf', '2026-05-05')).toBeNull();
    expect(paperKind('Recibo_Vencimento_set26.pdf')).toBe('salary');
    expect(paperKind('Fatura_acidentes_trabalho.pdf')).toBeNull();
    expect(paperKind('IRS_Nov26.pdf')).toBe('tax');
    expect(paperKind('Seguranca_Social_nov26.pdf')).toBe('social');
    expect(paperKind('CP_Retenção_fonte_set26_reciboverde.pdf')).toBeNull();
  });

  it('says it in the list', () => {
    const line = { amount: -900, description: 'TRF.IPS P/ PESSOA EXEMPLO', bookingDate: '2026-12-27', categoryCode: null, suggestedCategoryCode: 'remuneracao' };
    expect(monthNote(line)).toBe('Salário de dezembro');
    expect(monthNote({ ...line, suggestedCategoryCode: 'outra_despesa' })).toBeNull();
    expect(monthNote({ ...line, categoryCode: 'impostos', description: 'PAGAMENTO TSU - TRANSFERENCIA 123456789202611' })).toBe('Salários de novembro');
  });
});

const row = (id: string, date: string, amount: number, category: string | null, over: Partial<SalaryRow> = {}): SalaryRow => ({
  id, booking_date: date, amount, description_raw: 'TRF.IPS P/', counterparty_name: 'Pessoa Exempl', category_code: category,
  status: category ? 'reconciled' : 'unreviewed', paper_document: false, ...over,
});
const state = (id: string, date: string, amount: number, description: string) => row(id, date, amount, 'impostos', { counterparty_name: null, description_raw: description });

describe('the page of salaries', () => {
  const rows = [
    row('set', '2026-09-30', -800, 'outra_despesa'),
    row('out', '2026-10-30', -900, 'remuneracao'), row('nov', '2026-12-02', -1000.1, 'remuneracao'), row('dez', '2026-12-27', -1100, null),
    state('tsu', '2026-12-16', -300.2, 'PAGAMENTO TSU - TRANSFERENCIA 123456789202611'),
    state('irs', '2026-12-16', -50, 'PAG. NET24 DUC 1'), state('iva', '2026-12-16', -70, 'PAG. NET24 DUC 2'), state('irs-out', '2026-11-16', -40, 'PAG. NET24 DUC 3'),
    row('ign', '2026-12-28', -5, 'remuneracao', { status: 'ignored' }),
  ];
  const file = (id: string, fileName: string, movementId: string | null, kind = 'recibo') => ({ id, fileName, savedAt: '2026-12-20', kind, movementId });
  const files = [
    file('1', 'CP_vencimento_NOV26.pdf', 'nov', 'comprovativo'), file('2', 'IRS_Nov26.pdf', 'irs'), file('3', 'Recibo_vencimento_outubro.pdf', null),
    file('4', 'IRS_out26.pdf', null), file('5', 'Fatura_outubro.pdf', null),
  ];
  const result = buildSalaries(rows, files, new Map([['PESSOA EXEMPL', 'Pessoa Exemplo']]));
  const month = (period: string) => result.months.find(item => item.month === period)!;

  it('puts each payment in the month it is about', () => {
    expect(result.months.map(item => item.month)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(month('2026-11')).toMatchObject({ total: 1350.3, whole: true, socialSecurity: [{ id: 'tsu' }], tax: [{ id: 'irs' }] });
    expect(month('2026-12')).toMatchObject({ total: 1100, whole: false, salaries: [{ id: 'dez', confirmed: false }] });
  });

  it('never calls another tax the IRS of the salaries', () => {
    expect(result.months.flatMap(item => item.tax).map(item => item.id)).toEqual(['irs']);
  });

  it('shows the right name and tells a payslip from a proof of transfer', () => {
    expect(result.people).toEqual([{ key: 'PESSOA EXEMPL', name: 'Pessoa Exemplo', bankName: 'Pessoa Exempl' }]);
    expect(month('2026-11').salaries[0]).toMatchObject({ person: 'Pessoa Exemplo', paper: 'proof' });
    expect(month('2026-10').salaries[0].paper).toBe('missing');
  });

  it('points at what is filed wrong and at papers joined to nothing', () => {
    expect(result.misfiled.map(item => item.id)).toEqual(['set']);
    expect(result.loose).toMatchObject([
      { month: '2026-10', kind: 'salary', files: [{ id: '3' }], options: [{ id: 'out' }] },
      { month: '2026-10', kind: 'tax', files: [{ id: '4' }], options: [{ id: 'irs-out' }] },
    ]);
  });

  it('knows a person by the last payment, whatever is corrected later', () => {
    expect(salaryKeys(rows).size).toBe(1);
    expect(salaryKeys([...rows, row('fim', '2026-12-29', -10, 'devolucao')]).size).toBe(0);
  });
});

describe('telling the admin', () => {
  beforeEach(() => {
    mocks.notify.mockClear();
    mocks.tables.counterparty_aliases = [{ alias_normalized: 'PESSOA EXEMPL', display_name: 'Pessoa Exemplo' }];
  });

  it('tells once per salary, only of new ones, with the right name', async () => {
    mocks.tables.bank_transactions = [row('nov', '2026-12-02', -900, 'remuneracao'), row('a', '2026-12-27', -900.5, null), row('b', '2026-12-28', -20, null, { counterparty_name: 'Outra Pessoa' })];
    expect(await announceSalaries('2026-12-29')).toEqual({ salaries: 1 });
    expect(mocks.notify).toHaveBeenCalledExactlyOnceWith('salary', 'Salário pago', 'Pessoa Exemplo, dezembro - EUR 900.50', '/admin/contabilidade?mes=2026-12&movimento=a', 'salary:a');
  });

  it('shows as money that left, never as income', () => {
    const item = notificationItem({
      id: '1', type: 'salary', title: 'Salário pago', message: 'Pessoa Exemplo, dezembro - EUR 900.50',
      link: '/admin/contabilidade?mes=2026-12&movimento=a', read_at: null, created_at: '2026-12-29T10:00:00Z',
    });
    expect(item).toMatchObject({ title: 'Salário pago', detail: 'Pessoa Exemplo, dezembro', paid: false, href: '/admin/contabilidade?mes=2026-12&movimento=a' });
    expect(item.amount).toMatch(/^−900,50/);
  });
});
