"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Repeat } from 'lucide-react';
import { invoiceState, paymentGroup, paymentState, whatWasPaid, type AdminTransaction, type FactptDocumentSummary } from '../../lib/admin-transactions';
import type { MonthlyTransactionInfo } from '../../lib/donation-monthly-transactions';
import { supabaseBrowser } from '../../lib/supabase-browser';
import PaymentMark from './PaymentMark';
import { BUTTON, FONT, TONES, money } from './transaction-style';

type Action = 'enqueue' | 'prepare' | 'approve' | 'retry' | 'resend' | 'download';

const PRIMARY = 'h-11 flex-1 cursor-pointer whitespace-nowrap rounded-[10px] bg-ink px-4 font-semibold! text-white outline-none transition-colors hover:bg-ink-soft focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60';
const LINK = 'cursor-pointer font-semibold! text-brand-700 underline-offset-4 hover:underline';

const SOURCES = {
  shop: ['store', 'store_orders'], donation: ['donation', 'donations'], quota: ['quota', 'pagamentos_quotas'], pilgrimage: ['pilgrimage', 'pilgrimage_payments'],
} as const;

const DONE: Partial<Record<Action, string>> = {
  enqueue: 'Guardado para teste. Nenhuma fatura foi emitida.', prepare: 'Dados preparados. Confirma tudo antes de aprovar.',
  approve: 'Aprovada. A fatura vai ser emitida.', retry: 'A fatura voltou à fila para ser emitida.', resend: 'Email reenviado.',
};

const dateTime = (value: string) => new Date(value).toLocaleString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dayMonth = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' });
const shortMonth = (value: string) => new Date(`${value.slice(0, 7)}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');
const isWebAddress = (value: string | null | undefined): value is string => /^https?:\/\//i.test(value ?? '');

/** Painel lateral: o pagamento, a fatura e tudo o que o admin pode precisar. */
export default function TransactionDrawer({ transaction, onClose, onChanged }: { transaction: AdminTransaction; onClose: () => void; onChanged: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const document = transaction.factpt_document;
  const { monthly } = transaction;
  const state = paymentState(transaction.status);
  const fee = (transaction.charged_amount ?? transaction.amount) - transaction.amount;
  const address = [transaction.customer_address, [transaction.customer_zip, transaction.customer_city].filter(Boolean).join(' '), transaction.customer_country].filter(Boolean).join(', ');

  const copy = async (label: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 1600);
  };

  const run = async (next: Action) => {
    if (!supabaseBrowser || (next !== 'enqueue' && !document)) return;
    if (next === 'approve' && document?.environment === 'production'
      && !window.confirm('Isto emite uma Fatura-Recibo real na FACT.pt e envia o PDF por email. Os dados estão todos certos?')) return;
    setAction(next);
    setMessage(null);
    try {
      const { data: { session } } = await supabaseBrowser.auth.getSession();
      if (!session) throw new Error('A sessão acabou. Entra outra vez.');
      const headers = { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' };
      const [sourceType, sourceTable] = SOURCES[transaction.category];
      const response = next === 'enqueue'
        ? await fetch('/api/admin/factpt/enqueue', { method: 'POST', headers, body: JSON.stringify({ sourceType, sourceTable, sourceId: transaction.id, confirmFictitious: true }) })
        : next === 'download'
          ? await fetch(`/api/admin/factpt/documents/${document!.id}/download`, { headers })
          : await fetch(`/api/admin/factpt/documents/${document!.id}/${next}`, { method: 'POST', headers, body: JSON.stringify({ confirmProduction: next === 'approve' && document!.environment === 'production' }) });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || body?.message || 'Não foi possível concluir.');
      }
      if (next === 'download') {
        const url = URL.createObjectURL(await response.blob());
        const link = window.document.createElement('a');
        link.href = url;
        link.download = `${document!.factpt_number || transaction.reference}.pdf`.replace(/[^\w.-]+/g, '_');
        link.click();
        URL.revokeObjectURL(url);
      } else {
        setMessage({ ok: true, text: DONE[next]! });
        await onChanged();
      }
    } catch (problem) {
      setMessage({ ok: false, text: problem instanceof Error ? problem.message : 'Não foi possível concluir.' });
    } finally {
      setAction(null);
    }
  };

  const button = (next: Action, label: string, className: string) => (
    <button type="button" disabled={action !== null} onClick={() => run(next)} className={className}>{action === next ? 'Um momento…' : label}</button>
  );

  const field = (label: string, value: string | null | undefined, empty = 'Não tem') => (
    <div className="flex justify-between gap-5 py-2">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">
        {value ? <button type="button" title="Copiar" onClick={() => copy(label, value)} className="cursor-pointer text-right hover:text-brand-700">{copied === label ? 'Copiado' : value}</button> : <span className="font-normal text-muted">{empty}</span>}
      </dd>
    </div>
  );

  const billing = [
    `Nome: ${transaction.customer_name || ''}`, `NIF: ${transaction.customer_nif || 'N/A'}`, `Email: ${transaction.customer_email || ''}`, address && `Morada: ${address}`,
  ].filter(Boolean).join('\n');

  return (
    <dialog
      ref={dialog}
      aria-labelledby="transaction-name"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className={`${FONT} m-0 ml-auto h-dvh max-h-none w-full max-w-[480px] overflow-y-auto overscroll-contain bg-white p-0 text-[15px] leading-[1.45] text-ink tabular-nums shadow-[-20px_0_60px_rgba(15,27,51,0.14)] transition-transform duration-200 ease-out backdrop:bg-ink/30 motion-reduce:transition-none starting:open:translate-x-10`}
    >
      <div className="px-6 pb-10 pt-5 sm:px-8">
        <div className="flex justify-end"><button type="button" onClick={onClose} className={BUTTON}>Fechar</button></div>

        <p className={`mt-3 text-[44px] font-bold leading-[1.05] tracking-[-0.04em] ${paymentGroup(transaction.status) === 'failed' ? 'text-muted' : ''}`}>{money(transaction.amount, transaction.currency)}</p>
        <p className="mt-2 text-muted">
          <span className={state.tone === 'muted' ? 'font-semibold text-ink' : TONES[state.tone]}>{state.label}</span>, {transaction.date_is_approximate ? `data aproximada: ${new Date(transaction.created_at).getFullYear()}` : dateTime(transaction.created_at)}
        </p>
        {fee >= 0.01 && <p className="text-muted">Cobrado {money(transaction.charged_amount!, transaction.currency)}, com {money(fee, transaction.currency)} de taxa</p>}

        <h2 id="transaction-name" className="mt-6 text-xl font-bold leading-tight tracking-[-0.02em]">{transaction.customer_name || 'Anónimo'}</h2>
        <p className="mt-0.5 text-muted">{whatWasPaid(transaction)}</p>

        {monthly?.cardLast4 ? <Card monthly={monthly} /> : (
          <p className="mt-6 flex items-center gap-3 font-semibold"><PaymentMark method={transaction.payment_method.key} />{transaction.payment_method.label}</p>
        )}
        {monthly && <MonthlySection monthly={monthly} />}

        <Invoice transaction={transaction}>
          {document?.status === 'issued' || document?.status === 'email_failed'
            ? document.status === 'issued'
              ? <>{button('download', 'Descarregar PDF', PRIMARY)}{button('resend', 'Reenviar email', `${BUTTON} flex-1 whitespace-nowrap`)}</>
              : <>{button('resend', 'Reenviar email', PRIMARY)}{button('download', 'Descarregar PDF', `${BUTTON} flex-1 whitespace-nowrap`)}</>
            : document?.status === 'failed' ? button('retry', 'Emitir outra vez', PRIMARY)
              : document?.status === 'needs_data' ? <>{button('retry', 'Validar outra vez', PRIMARY)}{transaction.details_link && <a href={transaction.details_link} className={`${BUTTON} flex flex-1 items-center justify-center`}>Corrigir dados</a>}</>
                : document?.status === 'awaiting_approval' ? (document.review_prepared_at ? button('approve', 'Aprovar e emitir', PRIMARY) : button('prepare', 'Preparar para rever', PRIMARY))
                  : null}
        </Invoice>
        {message && <p role="status" className={`mt-3 font-semibold ${message.ok ? 'text-ink' : 'text-red-700'}`}>{message.text}</p>}

        {!!transaction.items?.length && (
          <section className="mt-7 border-t border-line pt-5">
            <h3 className="text-base font-bold">Encomenda</h3>
            {transaction.items.map((item, index) => (
              <p key={index} className="flex justify-between gap-5 pt-2"><span>{item.qty} × {item.name}</span><span className="shrink-0 font-medium">{money(item.total, transaction.currency)}</span></p>
            ))}
          </section>
        )}

        <dl className="mt-6 border-t border-line pt-3">
          {field('Email', transaction.customer_email === '—' ? null : transaction.customer_email)}
          {field('NIF', transaction.customer_nif, 'Não deu')}
          {address && field('Morada', address)}
          {field('Referência', transaction.external_reference || transaction.reference)}
          {transaction.gateway_transaction_id && field('ID na Reduniq', transaction.gateway_transaction_id)}
        </dl>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <button type="button" onClick={() => copy('billing', billing)} className={LINK}>{copied === 'billing' ? 'Copiado' : 'Copiar dados de faturação'}</button>
          {isWebAddress(transaction.proof_url) && <a href={transaction.proof_url} target="_blank" rel="noopener noreferrer" className={LINK}>Ver comprovativo</a>}
          {isWebAddress(document?.permanent_url) && <a href={document.permanent_url} target="_blank" rel="noopener noreferrer" className={LINK}>Abrir na FACT.pt</a>}
        </div>

        <details className="mt-6 border-t border-line pt-4">
          <summary className="cursor-pointer font-semibold">Dados técnicos</summary>
          <dl className="mt-2">
            {field('Descrição', transaction.subject)}
            {field('Método gravado', transaction.method)}
            {field('Descrição na Reduniq', transaction.gateway_description, 'Não passou pela Reduniq')}
            {field('Token', transaction.payment_token)}
            {document && <>
              {field('Documento', document.document_type === 'invoice_receipt' ? 'Fatura-Recibo' : document.document_type === 'simplified_invoice' ? 'Fatura Simplificada' : null, 'Por determinar')}
              {field('Série', `${document.series_code}${document.environment === 'sandbox' ? ', de teste' : ''}`)}
              {field('Cliente na FACT.pt', document.client_action && { created: 'Criado', updated: 'Atualizado', reused: 'Já existia', final_consumer: 'Consumidor final' }[document.client_action])}
              {document.approved_at && field('Aprovada', dateTime(document.approved_at))}
              {document.issued_at && field('Emitida', dateTime(document.issued_at))}
              {document.email_sent_at && field('Email enviado', dateTime(document.email_sent_at))}
            </>}
            {!document && transaction.legacy_invoice_sent_at && field('Fatura registada', dateTime(transaction.legacy_invoice_sent_at))}
            {field('Notas', transaction.notes)}
          </dl>
          {!document && paymentGroup(transaction.status) === 'paid' && (transaction.customer_email?.toLowerCase().endsWith('.test') || transaction.category === 'pilgrimage')
            && button('enqueue', 'Criar fatura de teste', `${BUTTON} mt-3`)}
        </details>
      </div>
    </dialog>
  );
}

function Card({ monthly }: { monthly: MonthlyTransactionInfo }) {
  const brand = monthly.cardBrand?.toLowerCase();
  return (
    <div className="mt-6 flex h-[166px] w-[272px] flex-col justify-between rounded-2xl bg-ink px-5 py-[18px] text-white">
      <div className="flex h-8 items-center justify-end">
        {/* eslint-disable @next/next/no-img-element */}
        {brand === 'mastercard' ? <img src="/payment-icons/mastercard-mark.svg" alt="Mastercard" className="w-12" />
          : brand === 'visa' ? <img src="/payment-icons/visa.svg" alt="Visa" className="w-14 brightness-0 invert" />
            : <span className="font-semibold capitalize">{brand ?? 'Cartão'}</span>}
        {/* eslint-enable @next/next/no-img-element */}
      </div>
      <p className="flex items-baseline justify-between text-[17px] font-semibold">
        <span><span aria-hidden="true">•••• </span><span className="sr-only">Final </span>{monthly.cardLast4}</span>
        {monthly.cardExpires && <span className="text-sm font-medium text-white/75"><span className="sr-only">Válido até </span>{monthly.cardExpires}</span>}
      </p>
    </div>
  );
}

function MonthlySection({ monthly }: { monthly: MonthlyTransactionInfo }) {
  const paid = monthly.paidMonths.slice(-5);
  return (
    <section className="mt-7 rounded-2xl bg-brand-50 px-5 py-[18px]">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-base font-bold text-brand-700"><Repeat className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />Donativo mensal</h3>
        <a href={`/admin/doacoes?ver=mensais&mensal=${monthly.subscriptionId}`} className={LINK}>Ver histórico</a>
      </div>
      <ol className="mt-4 flex flex-wrap gap-x-[18px] gap-y-3 text-center text-[13px]">
        {paid.map((month) => (
          <li key={month}><span className="mx-auto mb-1 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-brand text-white"><Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /></span>{shortMonth(month)}<span className="sr-only"> pago</span></li>
        ))}
        {monthly.nextChargeOn && <li><span className="mx-auto mb-1 block h-[30px] w-[30px] rounded-full border-2 border-brand/50 bg-white" />{shortMonth(monthly.nextChargeOn)}<span className="sr-only"> por cobrar</span></li>}
      </ol>
      <p className="mt-3.5">{monthly.nextChargeOn ? `Próxima cobrança a ${dayMonth(monthly.nextChargeOn)}, ${money(monthly.amountCents / 100)}.` : `${monthly.state}. Não há mais cobranças marcadas.`}</p>
    </section>
  );
}

function Invoice({ transaction, children }: { transaction: AdminTransaction; children: ReactNode }) {
  const document = transaction.factpt_document;
  const { label, note, tone } = invoiceState(transaction);
  const line = document?.status === 'issued' && document.email_sent_at && transaction.customer_email?.includes('@') ? `${note} para ${transaction.customer_email}` : note;
  return (
    <section className="mt-7">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-bold">Fatura</h3>
        <span className={tone === 'normal' ? 'font-semibold' : TONES[tone]}>{label}</span>
      </div>
      {line && <p className="mt-0.5 text-muted [overflow-wrap:anywhere]">{line}</p>}
      {document?.last_error && document.status !== 'issued' && <p className="mt-2 text-red-700 [overflow-wrap:anywhere]">{document.last_error}</p>}
      {document?.status === 'awaiting_approval' && document.review_prepared_at && <Review document={document} />}
      {children && <div className="mt-3.5 flex flex-wrap gap-2">{children}</div>}
    </section>
  );
}

/** O que vai sair na fatura, para confirmar antes de aprovar. */
function Review({ document }: { document: FactptDocumentSummary }) {
  const fiscal = document.fiscal_snapshot;
  const customer = fiscal?.customer;
  const total = fiscal?.total ?? document.amount;
  const facts: [string, string | null | undefined][] = [
    ['Titular', customer?.name], ['Email', customer?.email], ['NIF', customer?.nif || 'Consumidor final'],
    ['Morada', [customer?.address, [customer?.postalCode, customer?.city].filter(Boolean).join(' '), customer?.country?.toUpperCase()].filter(Boolean).join(', ')],
    ['Referência', fiscal?.reference], ['Pagamento', fiscal?.paymentMethod || document.payment_method],
    ['Total', typeof total === 'number' ? money(total, fiscal?.currency || 'EUR') : null], ['Observações', document.comments],
    ...(fiscal?.lines ?? []).map((line, index): [string, string] => [`Linha ${index + 1}`, `${line.quantity || 0} × ${line.description || line.reference || 'Sem descrição'}, IVA ${line.taxRate ?? 0}%`]),
  ];
  return (
    <dl className="mt-3 rounded-2xl bg-paper px-5 py-3">
      {facts.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-5 py-1.5"><dt className="shrink-0 text-muted">{name}</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{value || 'Falta'}</dd></div>
      ))}
    </dl>
  );
}
