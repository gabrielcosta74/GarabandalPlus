"use client";

import { Menu, MenuButton, MenuItems } from '@headlessui/react';
import { ArrowRightLeft, ArrowUpRight, Check, FileText, Image as ImageIcon, Link2, MoreHorizontal, Pencil, Tag, Trash2 } from 'lucide-react';

import { formatDay, formatEur } from '../../../../lib/ledger/format';
import { cx } from '../ui';
import { MenuAction } from './FileDialogs';
import { PickBox } from './GroupBar';
import { LINK_LABELS, isImage, mainMovement, sizeLabel, type FileRow, type Movement } from './shared';

export type FileActions = {
  onLink: () => void; onMove: () => void; onRename: () => void; onKind: () => void; onDelete: () => void;
};

/** One line per file and a single state. The line opens the file; the rest is in the menu. */
export default function FileItem({ file, path, onPreview, onOpenMovement, actions, pick }: {
  file: FileRow; /** Where it is kept, when the page does not say it already. */ path: string; onPreview: () => void; onOpenMovement: (movement: Movement) => void;
  /** Absent for the accountant and in a finished year. */
  actions?: FileActions;
  /** Choosing several: absent when nothing can be done to this file. */
  pick?: { picked: boolean; picking: boolean; onPick: (range: boolean) => void };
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
  ].filter(Boolean).join(', ');
  return (
    <li className="group/line flex items-center gap-1 border-b border-zinc-200/70 transition-colors last:border-0 hover:bg-zinc-50/70 sm:gap-2">
      {pick && <div className="self-start pl-3 pt-2.5 sm:self-center sm:pt-0"><PickBox picked={pick.picked} showing={pick.picking} name={file.fileName} onPick={pick.onPick} icon={<Icon className="h-5 w-5" strokeWidth={1.7} />} /></div>}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
        <button type="button" onClick={pick?.picking ? event => pick.onPick(event.shiftKey) : onPreview} className="flex min-h-11 min-w-0 flex-1 items-center gap-3.5 rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand" title={pick?.picking ? undefined : 'Ver o ficheiro'}>
          {!pick && <Icon className="h-5 w-5 shrink-0 text-zinc-500" strokeWidth={1.7} aria-hidden />}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-zinc-900">{movement?.who || file.fileName}</span>
            <span className="block truncate text-sm text-zinc-500">{meta}</span>
          </span>
          {movement && <span className="shrink-0 font-semibold text-zinc-900">{formatEur(Math.abs(movement.amount))}</span>}
        </button>
        <div className={cx('flex items-center gap-1.5 sm:w-44 sm:shrink-0 sm:justify-end sm:pl-0', !pick && 'pl-[34px]')}>
          {file.state === 'complete' ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-zinc-500" title={years.length > 1 ? 'O mesmo ficheiro aparece nos dois anos.' : undefined}>
              <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.75} aria-hidden /> {years.length > 1 ? `Pago em ${years.join(' e ')}` : years[0] && invoiceYear && invoiceYear !== years[0] ? `Completo, fatura de ${invoiceYear}` : 'Completo'}
            </span>
          ) : file.state === 'archive' ? (
            <span className="text-sm text-zinc-500" title="Anterior aos movimentos que a app conhece, ou sem data no nome. Nada a fazer.">Só arquivo</span>
          ) : actions ? (
            <button type="button" onClick={actions.onLink} className="h-11 rounded-sm font-semibold! text-rose-700 underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand">
              Ligar a um pagamento
            </button>
          ) : <span className="text-sm font-medium text-rose-700">Falta ligar</span>}
        </div>
      </div>
      {(actions || movements.length > 0) && !pick?.picking && (
        <Menu as="div" className="relative shrink-0 self-start pt-2.5 sm:self-center sm:pt-0">
          <MenuButton className="flex h-11 w-11 items-center justify-center rounded-[10px] text-zinc-500 outline-none hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-brand" aria-label={`Opções de ${file.fileName}`}>
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </MenuButton>
          <MenuItems anchor="bottom end" className="lg-float z-40 mt-1 w-72 rounded-[12px] p-1.5 outline-none">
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
                <MenuAction icon={<Trash2 className="h-4 w-4" />} danger onClick={actions.onDelete}>Apagar</MenuAction>
              </>
            )}
          </MenuItems>
        </Menu>
      )}
    </li>
  );
}
