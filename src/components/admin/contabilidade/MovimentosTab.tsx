"use client";

import { useMemo, useState } from 'react';

import SelectField from '../SelectField';
import CategoryBreakdown from './CategoryBreakdown';
import MovementRow from './MovementRow';
import { matches } from './PorTratarTab';
import type { LedgerMovement } from './types';
import { Card, EmptyState, isOpen, missingDocument, missingInvoice } from './ui';

type Filter = 'all' | 'in' | 'out' | 'open' | 'no_invoice' | 'no_document';

const FILTERS: { key: Filter; label: string; test: (m: LedgerMovement) => boolean }[] = [
  { key: 'all', label: 'Entradas e saídas', test: () => true },
  { key: 'in', label: 'Entradas', test: m => m.amount > 0 },
  { key: 'out', label: 'Saídas', test: m => m.amount < 0 },
  { key: 'open', label: 'Por confirmar', test: isOpen },
  { key: 'no_invoice', label: 'Sem fatura', test: missingInvoice },
  { key: 'no_document', label: 'Sem documento', test: missingDocument },
];

/** Every line of the bank in the month, newest first, and where the money came from and went. */
export default function MovimentosTab({ movements, query, selectedId, onOpen }: {
  movements: LedgerMovement[];
  query: string;
  selectedId: string | null;
  onOpen: (movement: LedgerMovement) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const rows = useMemo(() => {
    const { test } = FILTERS.find(item => item.key === filter)!;
    return movements.filter(movement => test(movement) && (!query || matches(movement, query))).sort((a, b) => b.bookingDate.localeCompare(a.bookingDate));
  }, [movements, filter, query]);

  return (
    <div className="flex flex-col gap-10">
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-zinc-500">{rows.length} {rows.length === 1 ? 'movimento' : 'movimentos'}</p>
          <SelectField aria-label="Mostrar" value={filter} onChange={event => setFilter(event.target.value as Filter)} className="font-semibold!">
            {FILTERS.map(item => <option key={item.key} value={item.key}>{item.label} ({movements.filter(item.test).length})</option>)}
          </SelectField>
        </div>
        {rows.length === 0 ? (
          <EmptyState title={query ? 'Nada corresponde ao que procuras' : 'Nenhum movimento aqui'} />
        ) : (
          <Card>{rows.map(movement => <MovementRow key={movement.id} movement={movement} onOpen={onOpen} active={movement.id === selectedId} />)}</Card>
        )}
      </section>
      {movements.length > 0 && <CategoryBreakdown movements={movements} />}
    </div>
  );
}
