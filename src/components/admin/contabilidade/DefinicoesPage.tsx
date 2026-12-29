"use client";

import type { ReactNode } from 'react';

import AccessSettings from './AccessSettings';
import AdminGuide from './AdminGuide';
import { BankPanel } from './BankSyncStatus';
import { useLedgerPage } from './LedgerShell';

/** What is set once and looked at now and then: who can see, the bank, and how each thing is done. */
export default function DefinicoesPage() {
  const { ledger, syncing, syncBank, importStatement } = useLedgerPage();
  return (
    <div className="max-w-[960px] divide-y divide-zinc-200">
      <Block title="Acesso da contabilista" text="Vê o que falta, os movimentos, os documentos e o fecho. Não altera nada nem entra no resto do admin.">
        <AccessSettings />
      </Block>
      <Block title="Banco" text="Os movimentos do Montepio entram sozinhos três vezes por dia.">
        <BankPanel
          bank={ledger.bank} connected={ledger.mode === 'bank' || !!ledger.bank} canSync={ledger.mode === 'bank' || ledger.mode === 'live'}
          loading={ledger.loading && !ledger.periods.length} syncing={syncing} onSync={syncBank} onImport={importStatement}
        />
      </Block>
      <Block title="Como se faz" text="Cada movimento precisa de um motivo e do seu documento.">
        <AdminGuide issuing={!!ledger.bank?.donationIssueFrom} />
      </Block>
    </div>
  );
}

function Block({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-12 gap-y-5 py-9 first:pt-3 lg:grid-cols-[264px_minmax(0,1fr)]">
      <div>
        <h2 className="text-xl font-bold tracking-[-0.02em] text-zinc-900">{title}</h2>
        <p className="mt-1 text-zinc-500">{text}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
