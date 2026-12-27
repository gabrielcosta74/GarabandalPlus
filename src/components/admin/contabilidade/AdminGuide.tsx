"use client";

import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import type { ReactNode } from 'react';

function Step({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700" aria-hidden>{n}</span>
      <div>
        <p className="font-semibold text-zinc-900">{title}</p>
        <div className="mt-0.5 text-sm text-zinc-600">{children}</div>
      </div>
    </div>
  );
}

/** What the admin does with each kind of line. One click away, never in the way. */
export default function AdminGuide({ issuing }: { issuing: boolean }) {
  return (
    <Popover className="relative">
      <PopoverButton
        className="h-11 rounded-sm font-semibold! text-zinc-600 underline-offset-[3px] outline-none hover:text-zinc-900 hover:underline focus-visible:ring-2 focus-visible:ring-brand"
      >
        Como se faz
      </PopoverButton>
      <PopoverPanel
        transition
        anchor={{ to: 'bottom start', gap: 8 }}
        className="lg-float z-50 w-[min(40rem,calc(100vw-2rem))] origin-top-left rounded-[16px] p-6 transition duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0"
      >
        <p className="text-xl font-bold tracking-[-0.02em] text-zinc-900">Como se faz</p>
        <p className="mt-0.5 text-zinc-500">Cada movimento precisa de um motivo e do seu documento.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Step n="1" title="Já encontrado">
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
        <div className="mt-5 border-t border-zinc-200/70 pt-4 text-sm text-zinc-600">
          <span className="font-semibold text-zinc-900">Cada pagamento tem uma só fatura.</span> Nunca a emitas nos dois sítios.
          Se está a ser emitida, espera. Se falhou, vê Faturação antes de emitir outra.
        </div>
      </PopoverPanel>
    </Popover>
  );
}
