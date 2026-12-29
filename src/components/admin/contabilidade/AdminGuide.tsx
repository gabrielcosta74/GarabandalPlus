"use client";

import type { ReactNode } from 'react';

function Step({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700" aria-hidden>{n}</span>
      <div>
        <p className="font-semibold text-zinc-900">{title}</p>
        <div className="mt-0.5 text-zinc-600">{children}</div>
      </div>
    </div>
  );
}

/** What the admin does with each kind of line. */
export default function AdminGuide({ issuing }: { issuing: boolean }) {
  return (
    <div>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          <Step n="1" title="Só confirmar">
            Vê o nome e o valor e confirma. Não emite nada, só liga.
          </Step>
          <Step n="2" title="Peregrinação por transferência">
            Abre o movimento e escolhe a reserva, mesmo que outra pessoa tenha pago. A fatura sai sozinha.
          </Step>
          <Step n="3" title="Doação por transferência">
            {issuing
              ? 'Escolhe a pessoa e emite a fatura aqui. Sem dados da pessoa, até 100 € pode sair como Consumidor final.'
              : 'Emite a fatura na FACT.pt, como sempre. O sistema encontra-a e só falta confirmar.'}
          </Step>
          <Step n="4" title="Quota ou loja">
            Emite a fatura na FACT.pt. Se o sistema não a encontrar, escreve o número no movimento.
          </Step>
          <Step n="5" title="Doação e quota na mesma transferência">
            Abre o movimento e usa «Dividir». Saem duas faturas e o movimento fecha quando as duas existirem.
          </Step>
          <Step n="6" title="Despesas">
            Junta o PDF ou a fotografia da fatura. Se só existir em papel, marca «Fatura em papel».
          </Step>
        </div>
        <div className="mt-7 border-t border-zinc-200/70 pt-5 text-zinc-600">
          <span className="font-semibold text-zinc-900">Cada pagamento tem uma só fatura.</span> Nunca a emitas nos dois sítios.
          Se está a ser emitida, espera. Se falhou, vê Faturação antes de emitir outra.
        </div>
    </div>
  );
}
