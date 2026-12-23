"use client";

import { Menu, MenuButton, MenuItems } from '@headlessui/react';
import { ArrowRightLeft, ArrowUpRight, Check, FileText, Image as ImageIcon, Link2, MoreHorizontal, Pencil, Tag, Trash2 } from 'lucide-react';

import { formatDay, formatEur } from '../../../../lib/ledger/format';
import { BADGE, cx } from '../ui';
import { MenuAction } from './FileDialogs';
import { LINK_LABELS, isImage, mainMovement, sizeLabel, type FileRow, type Movement } from './shared';

export type FileActions = {
  onLink: () => void; onMove: () => void; onRename: () => void; onKind: () => void; onDelete: () => void;
};

/** One line per file and a single state. The line opens the file; the rest is in the menu. */
export default function FileItem({ file, path, onPreview, onOpenMovement, actions }: {
  file: FileRow; /** Where it is kept, when the page does not say it already. */ path: string; onPreview: () => void; onOpenMovement: (movement: Movement) => void;
  /** Absent for the accountant and in a finished year. */
  actions?: FileActions;
}) {
  const Icon = isImage(file) ? ImageIcon : FileText;
  const movement = mainMovement(file);
  const movements = file.links.flatMap(link => (link.movement ? [link.movement] : []));
  const years = [...new Set(movements.map(item => item.period.slice(0, 4)))].sort();
  const invoiceYear = file.period?.slice(0, 4);
  const other = file.links.find(link => !link.movement);
  const meta = [
    file.kindLabel,
    movement ? formatDay(movement.date) : sizeLabel(file.sizeBytes),
    movement ? file.fileName : other ? `${LINK_LABELS[other.type] || other.type}: ${other.label}` : '',
    file.source === 'email' ? 'veio por email' : '',
    path,
  ].filter(Boolean).join(' · ');
  return (
    <li className="flex items-center gap-1 border-b border-zinc-900/[0.05] pr-1.5 transition-colors last:border-0 hover:bg-zinc-900/[0.02] sm:gap-2 sm:pr-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
        <button type="button" onClick={onPreview} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl pl-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-zinc-900/15" title="Ver o ficheiro">
          <span className="lg-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-600"><Icon className="h-4 w-4" aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14.5px] font-medium text-zinc-900">{movement?.who || file.fileName}</span>
            <span className="block truncate text-[12.5px] text-zinc-500">{meta}</span>
          </span>
          {movement && <span className="shrink-0 text-[14px] font-semibold tabular-nums text-zinc-900">{formatEur(Math.abs(movement.amount))}</span>}
        </button>
        <div className="flex items-center gap-1.5 pl-16 sm:w-52 sm:shrink-0 sm:pl-0">
          {file.state === 'complete' ? (
            <span className={cx(BADGE, 'bg-emerald-500/10 text-emerald-800')} title={years.length > 1 ? 'O mesmo ficheiro aparece nos dois anos.' : undefined}>
              <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.75} aria-hidden /> {years.length > 1 ? `Pago em ${years.join(' e ')}` : years[0] && invoiceYear && invoiceYear !== years[0] ? `Completo · fatura de ${invoiceYear}` : 'Completo'}
            </span>
          ) : file.state === 'archive' ? (
            <span className={cx(BADGE, 'bg-zinc-900/[0.06] text-zinc-600')} title="Anterior aos movimentos que a app conhece, ou sem data no nome. Nada a fazer.">Só arquivo</span>
          ) : actions ? (
            <button type="button" onClick={actions.onLink} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-orange-500/10 px-4 text-[13px] font-semibold text-orange-800 outline-none transition-colors hover:bg-orange-500/20 focus-visible:ring-[3px] focus-visible:ring-orange-500/30 sm:h-9">
              <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden /> Ligar ao pagamento
            </button>
          ) : <span className={cx(BADGE, 'bg-orange-500/10 text-orange-800')}>Falta ligar</span>}
        </div>
      </div>
      {(actions || movements.length > 0) && (
        <Menu as="div" className="relative shrink-0 self-start pt-2.5 sm:self-center sm:pt-0">
          <MenuButton className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-500 outline-none hover:bg-zinc-900/[0.06] hover:text-zinc-900 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15 sm:h-9 sm:w-9" aria-label={`Opções de ${file.fileName}`}>
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </MenuButton>
          <MenuItems anchor="bottom end" className="lg-float z-40 mt-1 w-72 rounded-2xl p-1.5 text-[14px] outline-none">
            {movements.map(item => (
              <MenuAction key={item.id} icon={<ArrowUpRight className="h-4 w-4" />} onClick={() => onOpenMovement(item)}>
                <span className="min-w-0 truncate">Pagamento de {formatDay(item.date)}, {formatEur(Math.abs(item.amount))}</span>
              </MenuAction>
            ))}
            {actions && (
              <>
                <MenuAction icon={<Link2 className="h-4 w-4" />} onClick={actions.onLink}>{file.links.length ? 'Ligar a outro pagamento' : 'Ligar a um pagamento'}</MenuAction>
                <MenuAction icon={<ArrowRightLeft className="h-4 w-4" />} onClick={actions.onMove}>Mudar de pasta</MenuAction>
                <MenuAction icon={<Tag className="h-4 w-4" />} onClick={actions.onKind}>Mudar o tipo ({file.kindLabel.toLowerCase()})</MenuAction>
                <MenuAction icon={<Pencil className="h-4 w-4" />} onClick={actions.onRename}>Mudar o nome</MenuAction>
                <MenuAction icon={<Trash2 className="h-4 w-4" />} danger onClick={actions.onDelete}>Apagar ficheiro</MenuAction>
              </>
            )}
          </MenuItems>
        </Menu>
      )}
    </li>
  );
}
