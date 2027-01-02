"use client";

import { AnimatePresence, motion } from 'framer-motion';
import { useState, type ReactNode } from 'react';

import { formatDay } from '../../../lib/ledger/format';
import { isSalary, monthNote } from '../../../lib/ledger/salary';
import { needsWork, proposalFor, workGroup, type WorkGroup } from './proposal';
import type { LedgerMovement } from './types';
import { ActionButton, Amount, Button, EmptyState, MovementMark, movementTitle } from './ui';

/** The outcome of an approval; `commit` refreshes the page once the tick was seen. */
export type Approval = { done: number; commit: () => void };

const ROW = 'grid grid-cols-[46px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-3 py-4 md:grid-cols-[46px_minmax(0,1fr)_minmax(0,1.05fr)_8.5rem_9.5rem] md:gap-x-4 md:py-3.5';

/** What stands between the admin and a closed month: first what only needs a yes, then what needs a decision. */
export default function PorTratarTab({ movements, only = null, query, readOnlyReason, onOpen, onApprove, onQuickCapture, notices, ready }: {
  movements: LedgerMovement[];
  /** One group alone; without it, the three. */
  only?: WorkGroup | null;
  query: string;
  readOnlyReason: string | null;
  onOpen: (movement: LedgerMovement) => void;
  onApprove: (rows: LedgerMovement[], onProgress?: (done: number) => void) => Promise<Approval>;
  /** Opens the one-at-a-time photo mode for expenses missing their invoice. */
  onQuickCapture?: () => void;
  /** Bank checks, under the lists. */
  notices?: ReactNode;
  /** Shown when nothing is left. */
  ready: ReactNode;
}) {
  // Rows just confirmed leave at once. They are remembered as the object they
  // were: when the page is read again (or the action undone) they are new ones.
  const [gone, setGone] = useState<Set<LedgerMovement>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);

  const all = movements.filter(movement => needsWork(movement) && !gone.has(movement));
  const inView = only ? all.filter(movement => workGroup(movement) === only) : all;
  const open = query ? inView.filter(movement => matches(movement, query)) : inView;
  const of = (group: WorkGroup) => open.filter(movement => workGroup(movement) === group);
  const found = of('confirm');
  const attach = of('attach');
  const choose = of('choose');

  const approval = (rows: LedgerMovement[]) => {
    let result: Approval | null = null;
    return {
      action: async () => {
        result = await onApprove(rows, rows.length > 1 ? done => setProgress(`A guardar ${done} de ${rows.length}`) : undefined);
        if (result.done < rows.length) {
          if (result.done) result.commit();
          return false;
        }
        return true;
      },
      onDone: () => { setProgress(null); setGone(previous => new Set([...previous, ...rows])); result?.commit(); },
    };
  };

  if (movements.length === 0) return <EmptyState title="Ainda não há movimentos">Aparecem aqui assim que o banco os enviar.</EmptyState>;

  const row = (movement: LedgerMovement) => {
    const proposal = proposalFor(movement);
    const settles = proposal.action === 'confirm' || proposal.action === 'link';
    const { action, onDone } = approval([movement]);
    return (
      <motion.li
        key={movement.id}
        layout="position"
        exit={{ opacity: 0, x: 16, height: 0, transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] } }}
        className="overflow-hidden border-b border-zinc-200/70"
      >
        <div className={ROW}>
          <MovementMark movement={movement} />
          <div className="min-w-0">
            <button type="button" onClick={() => onOpen(movement)} className="block max-w-full truncate rounded-sm text-left font-semibold! text-zinc-900 underline-offset-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand">
              {movementTitle(movement)}
            </button>
            <p className="truncate text-sm text-zinc-500" title={movement.description}>{formatDay(movement.bookingDate)}, {monthNote(movement) || movement.description}</p>
          </div>
          <Amount value={movement.amount} className="text-right text-base md:order-1" />
          <div className="col-span-3 min-w-0 md:col-span-1">
            <p className="font-medium text-zinc-900">{proposal.what}</p>
            <p className="truncate text-sm text-zinc-500" title={proposal.why}>{proposal.why}</p>
          </div>
          <div className="col-span-3 md:order-2 md:col-span-1">
            {settles ? (
              <ActionButton
                className="w-full" action={action} onDone={onDone} disabled={!!readOnlyReason} title={readOnlyReason || undefined}
                label="Confirmar" done="Confirmado"
                aria-label={`Confirmar ${movementTitle(movement)}`}
              />
            ) : (
              <Button variant="outline" className="w-full" onClick={() => onOpen(movement)}>{proposal.action === 'attach' ? (isSalary(movement) ? 'Juntar recibo' : 'Juntar fatura') : 'Abrir'}</Button>
            )}
          </div>
        </div>
      </motion.li>
    );
  };

  const everything = approval(found);
  return (
    <div className="flex flex-col gap-10">
      {all.length === 0 ? ready : open.length === 0 && (query && inView.length
        ? <EmptyState title="Nada corresponde ao que procuras">Experimenta outro nome, valor ou fatura.</EmptyState>
        : <EmptyState title="Este grupo está feito">{all.length === 1 ? 'Ainda falta 1' : `Ainda faltam ${all.length}`} nos outros.</EmptyState>)}

      {found.length > 0 && (
        <section aria-labelledby="found-title">
          <Heading id="found-title" title="Só confirmar" text="O sistema já encontrou. Confirmar não emite nada.">
            {found.length > 1 && (
              <ActionButton
                variant="primary" action={everything.action} onDone={everything.onDone} disabled={!!readOnlyReason} title={readOnlyReason || undefined}
                label={`Confirmar os ${found.length}`} saving={progress || 'A guardar'} done="Confirmados"
              />
            )}
          </Heading>
          <ul className="mt-3 border-t border-zinc-200/70"><AnimatePresence initial={false}>{found.map(row)}</AnimatePresence></ul>
        </section>
      )}

      {attach.length > 0 && (
        <section aria-labelledby="attach-title">
          <Heading id="attach-title" title="Falta a fatura" text="Junta o PDF ou uma fotografia.">
            {onQuickCapture && attach.length > 1 && <Button onClick={onQuickCapture}>Fotografar uma a uma</Button>}
          </Heading>
          <ul className="mt-3 border-t border-zinc-200/70"><AnimatePresence initial={false}>{attach.map(row)}</AnimatePresence></ul>
        </section>
      )}

      {choose.length > 0 && (
        <section aria-labelledby="choose-title">
          <Heading id="choose-title" title="Dizer o que é" text="O sistema não tem a certeza. Abre cada um e escolhe." />
          <ul className="mt-3 border-t border-zinc-200/70"><AnimatePresence initial={false}>{choose.map(row)}</AnimatePresence></ul>
        </section>
      )}

      {notices}
    </div>
  );
}

/** Name, words of the bank, invoice or amount ("23,50"). */
export function matches(movement: LedgerMovement, query: string): boolean {
  const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const text = plain([
    movementTitle(movement), movement.description, monthNote(movement), movement.appInvoiceRef, movement.suggestion?.invoiceRef, ...movement.invoiceRefs,
    ...(movement.close?.payments || []).flatMap(payment => [payment.name, payment.invoiceRef]), movement.linkedPaymentLabel,
    Math.abs(movement.amount).toFixed(2), Math.abs(movement.amount).toFixed(2).replace('.', ','),
  ].filter(Boolean).join(' '));
  return plain(query.trim()).split(/\s+/).every(word => text.includes(word));
}

function Heading({ id, title, text, children }: { id: string; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id={id} className="text-xl font-bold tracking-[-0.02em] text-zinc-900">{title}</h2>
        <p className="text-zinc-500">{text}</p>
      </div>
      {children}
    </div>
  );
}
