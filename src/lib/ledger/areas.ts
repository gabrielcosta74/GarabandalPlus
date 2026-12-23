import type { CategoryCode } from './classify';

/**
 * The 8 fixed areas every accounting year has. Pure, shared by server and page.
 * Names mirror ledger_ensure_year() in the database (a test compares them).
 */
export const AREAS = [
  { code: 'viagens', name: 'Viagens e peregrinações', hint: 'Hotéis, restaurantes, aviões, autocarros' },
  { code: 'casa', name: 'Casa de S. Mamés', hint: 'Água, luz, obras e manutenção' },
  { code: 'software', name: 'Software e comunicações', hint: 'Site, aplicações, telefone e internet' },
  { code: 'pessoas', name: 'Pessoas', hint: 'Vencimentos, recibos verdes e seguros' },
  { code: 'impostos', name: 'Contabilidade e impostos', hint: 'Contabilista, IVA, IRS e Segurança Social' },
  { code: 'banco', name: 'Banco e pagamentos', hint: 'Reduniq e documentos do banco' },
  { code: 'compras', name: 'Compras e outros', hint: 'Fornecedores e o que não cabe nas outras' },
  { code: 'doacoes', name: 'Doações e devoluções', hint: 'Leilões, notas de crédito e devoluções' },
] as const;

export type AreaCode = (typeof AREAS)[number]['code'];

/** Every category has an area, so a new category can't be forgotten here. */
const AREA_OF: Record<CategoryCode, AreaCode> = {
  viagem: 'viagens', alojamento: 'viagens', peregrinacao: 'viagens',
  software: 'software', comunicacoes: 'software',
  remuneracao: 'pessoas', recibos_verdes: 'pessoas',
  contabilidade: 'impostos', impostos: 'impostos',
  comissao_bancaria: 'banco', comissao_reduniq: 'banco', imposto_selo: 'banco',
  liquidacao_reduniq: 'banco', liquidacao_stripe: 'banco', fecho_tpa: 'banco', transferencia_interna: 'banco',
  fornecedores: 'compras', outra_despesa: 'compras', loja: 'compras', outra_entrada: 'compras',
  doacao: 'doacoes', quota: 'doacoes', devolucao: 'doacoes',
};

export function areaForCategory(code: string | null | undefined): AreaCode | null {
  return (code && AREA_OF[code as CategoryCode]) || null;
}

/** Every bank month in the app starts here; older papers can't have a movement. */
export const BANK_STARTS = '2026-08';

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const two = (value: number) => String(value).padStart(2, '0');

/**
 * The month a document is about, from its date or its file name. Null when
 * nothing says so for sure: a guess here would send the admin looking for a
 * movement that does not exist.
 */
export function documentPeriod(fileName: string | null, docDate: string | null, folderYear: number | null): string | null {
  if (docDate && /^\d{4}-\d{2}/.test(docDate)) return docDate.slice(0, 7);
  const text = (fileName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '');
  // Same separator twice, or eight digits together: «2026-0123» is an invoice number, not a date.
  const iso = text.match(/(?<!\d)(20\d{2})([-_. ])(0[1-9]|1[0-2])(?:\2(?:0[1-9]|[12]\d|3[01]))?(?!\d)/);
  if (iso) return `${iso[1]}-${iso[3]}`;
  const compact = text.match(/(?<!\d)(20\d{2})(0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?!\d)/);
  if (compact) return `${compact[1]}-${compact[2]}`;
  const day = text.match(/(?<!\d)(?:0?[1-9]|[12]\d|3[01])[-_./ ](0?[1-9]|1[0-2])[-_./ ](20\d{2})(?!\d)/);
  if (day) return `${day[2]}-${two(Number(day[1]))}`;
  const monthYear = text.match(/(?<!\d)(0?[1-9]|1[0-2])[-_./ ](20\d{2})(?!\d)/);
  if (monthYear) return `${monthYear[2]}-${two(Number(monthYear[1]))}`;
  const words = text.split(/[^a-z0-9]+/);
  const found = new Set(words.map(word => MONTHS.findIndex(month => word === month || word === month.slice(0, 3))).filter(index => index >= 0));
  if (found.size !== 1) return null;
  const year = words.map(Number).find(value => value >= 2000 && value <= 2100) ?? folderYear;
  return year ? `${year}-${two([...found][0] + 1)}` : null;
}

/** One state per file, in the order of the colour key. */
export type FileState = 'complete' | 'link' | 'archive';

export function fileState(input: { links: number; imported: boolean; period: string | null }): FileState {
  if (input.links > 0) return 'complete';
  if (input.period && input.period < BANK_STARTS) return 'archive';
  // The old archive has papers with no readable date: kept, not chased.
  return input.imported && !input.period ? 'archive' : 'link';
}
