import { AREAS, type AreaCode } from '../../../lib/ledger/areas';
import { DOCUMENT_KIND_LABELS, type DocumentKind } from '../../../lib/ledger/document-rules';
import { descendantIds, folderPath } from '../../../lib/ledger/files-rules';
import type { FileRow, FilesApi, FolderRow, Movement, TrashedRow, Tree } from './files/shared';

/*
 * Invented folders and files for the example page. Every supplier, amount and
 * file name is made up; nothing is read from or written to the server.
 */

type Seed = {
  area: AreaCode; sub?: string; name: string; kind?: DocumentKind; email?: boolean;
  /** Payment day, supplier and amount. Without it the file is still to be linked, or is an old paper. */
  paid?: [day: string, who: string, amount: number][];
  old?: boolean; month?: string;
};

const SEEDS: Seed[] = [
  { area: 'viagens', sub: 'Hotéis e restaurantes', name: 'fatura_hotel_miradouro.pdf', paid: [['2026-11-11', 'Hotel Miradouro', -420]] },
  { area: 'viagens', sub: 'Transportes terrestres', name: 'autocarros-serra-2026-11.pdf', month: '2026-11' },
  { area: 'viagens', sub: 'Aéreo', name: 'bilhetes_sol.pdf', paid: [['2026-11-04', 'Companhia Aérea Sol', -188.2]] },
  { area: 'viagens', sub: 'Hotéis e restaurantes', name: 'restaurante_da_praca.jpg', paid: [['2026-10-28', 'Restaurante da Praça', -96]] },
  { area: 'viagens', sub: 'Hotéis e restaurantes', name: 'hotel_colina_sinal_viagem_2027.pdf', kind: 'recibo', paid: [['2026-10-15', 'Hotel Colina', -500]] },
  { area: 'viagens', sub: 'Hotéis e restaurantes', name: 'pousada_antiga_fev26.pdf', old: true, month: '2026-02' },
  { area: 'casa', name: 'eletricidade_nov.pdf', paid: [['2026-11-09', 'Energia do Vale', -64.31]] },
  { area: 'casa', name: 'canalizador.jpg', paid: [['2026-10-06', 'Reparações Silveira', -120]] },
  { area: 'software', sub: 'Internet', name: 'internet_norte_dez.pdf', email: true, paid: [['2027-01-05', 'Internet Norte', -21]], month: '2026-12' },
  { area: 'software', sub: 'Site', name: 'alojamento-novembro.pdf', email: true, paid: [['2026-11-03', 'Alojamento do Site', -14.9]] },
  { area: 'software', sub: 'Site', name: 'alojamento-outubro.pdf', email: true, paid: [['2026-10-03', 'Alojamento do Site', -14.9]] },
  { area: 'pessoas', sub: 'Recibos verdes', name: 'recibo_verde_31.pdf', kind: 'recibo', paid: [['2026-10-30', 'Tradução de textos', -150]] },
  { area: 'impostos', sub: 'Contabilidade', name: 'avenca_novembro.pdf', paid: [['2026-11-10', 'Gabinete de Contas', -90]] },
  { area: 'impostos', sub: 'IVA', name: 'iva_1_trimestre.pdf', old: true },
  { area: 'banco', sub: 'Reduniq', name: 'extrato_terminal_outubro.pdf', kind: 'outro', old: true, month: '2026-07' },
  { area: 'compras', name: 'papelaria_central.jpg', month: '2026-11' },
];

const TRASHED: TrashedRow[] = [
  { id: 'demo-trash-1', fileName: 'canalizador-repetida.jpg', kindLabel: 'Fatura', mimeType: 'image/jpeg', sizeBytes: 214_000, folderPath: ['2026', 'Casa e Centro'], links: 0, trashedAt: '2026-11-11T10:00:00Z', daysLeft: 29 },
  { id: 'demo-trash-2', fileName: 'agua_setembro.pdf', kindLabel: 'Fatura', mimeType: 'application/pdf', sizeBytes: 88_000, folderPath: ['2026', 'Casa e Centro'], links: 1, trashedAt: '2026-10-14T10:00:00Z', daysLeft: 1 },
];

const SUBFOLDERS: Partial<Record<AreaCode, string[]>> = {
  viagens: ['Aéreo', 'Hotéis e restaurantes', 'Transportes terrestres'], software: ['Internet', 'Site'],
  pessoas: ['Recibos verdes', 'Seguro de trabalho'], impostos: ['Contabilidade', 'IVA'], banco: ['Reduniq'],
};

const row = (id: string, parentId: string | null, name: string, year: number | null, area: AreaCode | null): FolderRow =>
  ({ id, parentId, name, year, area, fileCount: 0, unlinkedCount: 0, archiveCount: 0, locked: false });

function build(): { folders: FolderRow[]; files: FileRow[] } {
  const folders = [2026, 2027].flatMap(year => [
    row(`${year}`, null, String(year), year, null),
    ...AREAS.flatMap(area => [
      row(`${year}-${area.code}`, `${year}`, area.name, year, area.code),
      ...(SUBFOLDERS[area.code] || []).map(name => row(`${year}-${area.code}-${name}`, `${year}-${area.code}`, name, null, null)),
    ]),
  ]);
  const byId = new Map(folders.map(folder => [folder.id, folder]));
  const files = SEEDS.map((seed, index): FileRow => {
    const year = seed.paid?.[0][0].slice(0, 4) || '2026';
    const folderId = `${year}-${seed.area}${seed.sub ? `-${seed.sub}` : ''}`;
    const kind = seed.kind || 'fatura';
    const links = (seed.paid || []).map(([date, who, amount], position) => {
      const movement: Movement = { id: `demo-paid-${index}-${position}`, date, period: date.slice(0, 7), who, description: who, amount, category: '', status: 'reconciled' };
      return { type: 'bank_transaction', targetId: movement.id, label: who, movement };
    });
    const state = links.length ? 'complete' : seed.old ? 'archive' : 'link';
    const folder = byId.get(folderId)!;
    folder.fileCount += 1;
    if (state === 'link') folder.unlinkedCount += 1;
    if (state === 'archive') folder.archiveCount += 1;
    return {
      id: `demo-file-${index}`, fileName: seed.name, kind, kindLabel: DOCUMENT_KIND_LABELS[kind],
      mimeType: seed.name.endsWith('.jpg') ? 'image/jpeg' : 'application/pdf', sizeBytes: 90_000 + index * 23_000,
      createdAt: `${seed.paid?.[0][0] || '2026-11-12'}T10:00:00Z`, source: seed.email ? 'email' : 'upload', docNumber: null, folderId,
      folderPath: folderPath(byId, folderId), links, period: seed.month || seed.paid?.[0][0].slice(0, 7) || null, state,
      missing: state === 'link' ? 'Falta ligar a um movimento do banco' : null,
    };
  });
  return { folders, files };
}

/** Answers like the server would, from memory. Nothing can be changed here. */
export const demoFilesApi: FilesApi = async (path, init) => {
  if (init?.method && init.method !== 'GET') throw new Error('Isto é um exemplo: nada é guardado.');
  const { folders, files } = build();
  const url = new URL(path, 'http://exemplo');
  if (url.pathname.endsWith('/pastas')) {
    const unlinked = files.filter(file => file.state === 'link').length;
    return { ready: true, years: true, folders, unfiled: 0, unlinked, total: files.length, trashed: TRASHED.length } satisfies Tree;
  }
  if (url.pathname.endsWith('/lixo')) return { files: TRASHED };
  if (url.pathname.endsWith('/movimentos')) return { movements: [] };
  const view = url.searchParams.get('view');
  const q = (url.searchParams.get('q') || '').toLowerCase();
  if (view === 'search') return { files: files.filter(file => `${file.fileName} ${file.links.map(link => link.label).join(' ')}`.toLowerCase().includes(q)) };
  if (view === 'unlinked') return { files: files.filter(file => file.state === 'link') };
  const inside = descendantIds(folders, url.searchParams.get('folderId') || '');
  const found = files.filter(file => file.folderId && inside.has(file.folderId));
  return { files: view === 'recent' ? found.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6) : found };
};
