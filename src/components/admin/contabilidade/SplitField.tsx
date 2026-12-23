"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LoaderCircle, Search, Send, UserRound } from 'lucide-react';

import { missingDonorFields, type DonorIdentity } from '../../../lib/ledger/factpt-mirror-rules';
import { formatDay, formatEur } from '../../../lib/ledger/format';
import { USUAL_FEE, donationShare, feeYears, splitInvoiceTexts, type SplitKind, type SplitMember, type SplitPartState } from '../../../lib/ledger/split';
import { ChoiceCard, Pill, Step, Steps, type StepState } from './Steps';
import { adminFetch } from './useLedger';
import { Button, cx } from './ui';

export type SplitGateInfo = {
  available: boolean;
  blockedReason: string | null;
  nearbyManual: string[];
  members?: SplitMember[];
  suggestedId?: string | null;
  payerName?: string | null;
};

const KIND_NAME: Record<SplitKind, string> = { donation: 'Doação', quota: 'Quota' };

const FIELDS: { key: keyof DonorIdentity; label: string; half?: boolean }[] = [
  { key: 'name', label: 'Nome' },
  { key: 'email', label: 'Email' },
  { key: 'nif', label: 'NIF (opcional)', half: true },
  { key: 'country', label: 'País', half: true },
  { key: 'address', label: 'Morada' },
  { key: 'zip', label: 'Código postal', half: true },
  { key: 'city', label: 'Cidade', half: true },
];

const INPUT = 'h-10 w-full rounded-xl bg-zinc-50 px-3 text-sm text-zinc-900 ring-1 ring-transparent transition placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-zinc-300';

const payerOf = (member: SplitMember): Partial<DonorIdentity> => ({
  name: member.name, email: member.email, nif: member.nif, address: member.address,
  zip: member.zip, city: member.city, country: member.country || 'PT',
});

/** "25,00" → 25. Null when it is not an amount in euros and cents. */
function parseAmount(value: string): number | null {
  const text = value.trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(text) ? Number(text) : null;
}

function MemberBody({ member }: { member: SplitMember }) {
  return <>
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="font-semibold text-zinc-900">{member.name || 'Sem nome'}</span>
      <Pill tone="info">Membro n.º {member.number}</Pill>
      {member.match === 'partial' && <Pill tone="attention">Só parte do nome coincide</Pill>}
    </span>
    <span className="mt-0.5 block truncate text-xs text-zinc-500">
      {member.nextFee ? `Próxima quota: ${formatDay(member.nextFee, true)}` : 'Sem data de próxima quota'}
    </span>
  </>;
}

/**
 * One transfer, two payments: a donation and the annual fee. The admin says
 * who the member is, how much is the fee and which year it pays, and sees both
 * FRs before anything is registered.
 */
export default function SplitField({ movementId, amount, bookingDate, gate, disabled, preview = false, onSplit }: {
  movementId: string;
  amount: number;
  bookingDate: string;
  gate: SplitGateInfo;
  disabled: boolean;
  /** Demo: shows every step and registers nothing. */
  preview?: boolean;
  onSplit: (parts: SplitPartState[]) => void;
}) {
  const members = gate.members || [];
  const suggested = members.find(member => member.id === gate.suggestedId) || null;
  const [step, setStep] = useState<1 | 2 | 3 | 4>(suggested ? 2 : 1);
  const [member, setMember] = useState<SplitMember | null>(suggested);
  const [payer, setPayer] = useState<Partial<DonorIdentity>>(suggested ? payerOf(suggested) : { country: 'PT' });
  const [quotaText, setQuotaText] = useState(amount > USUAL_FEE ? `${USUAL_FEE},00` : '');
  const [year, setYear] = useState<number | null>(suggested ? feeYears(bookingDate, suggested.nextFee).suggested : null);
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<SplitMember[]>([]);
  const [searching, setSearching] = useState(false);
  const [nearbyManual, setNearbyManual] = useState(gate.nearbyManual);
  const [acknowledged, setAcknowledged] = useState(false);
  const [conflict, setConflict] = useState<Partial<DonorIdentity> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Debounced, read-only lookup in the members list.
  useEffect(() => {
    const query = term.trim();
    setSearchError(null);
    if (!query || preview) { setResults([]); setSearching(false); return; }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      void adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/dividir?procurar=${encodeURIComponent(query)}`)
        .then((body: { results?: SplitMember[] }) => { if (active) setResults(body.results || []); })
        .catch(cause => { if (active) setSearchError(cause instanceof Error ? cause.message : 'Falha ao procurar.'); })
        .finally(() => { if (active) setSearching(false); });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [term, movementId, preview]);

  const quotaAmount = parseAmount(quotaText);
  const donationAmount = quotaAmount === null ? null : donationShare(amount, quotaAmount);
  const years = member ? feeYears(bookingDate, member.nextFee).years : [];
  const missing = missingDonorFields(payer);
  const partsReady = donationAmount !== null && year !== null && years.includes(year);

  const choose = (next: SplitMember) => {
    setMember(next);
    setPayer(payerOf(next));
    setYear(feeYears(bookingDate, next.nextFee).suggested);
    setError(null);
    setConflict(null);
    setStep(2);
  };

  const issue = async () => {
    if (!member || quotaAmount === null || donationAmount === null || year === null) return;
    const parts: SplitPartState[] = [
      { kind: 'donation', amount: donationAmount, label: `Doação · ${payer.name}`, targetId: 'nova-doacao', invoiceRef: null, state: 'processing' },
      { kind: 'quota', amount: quotaAmount, label: `Quota ${year} · ${payer.name}`, targetId: 'nova-quota', invoiceRef: null, state: 'processing' },
    ];
    if (preview) { onSplit(parts); return; }
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/dividir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: member.id, quotaAmount, quotaYear: year, payer, acknowledgeManual: acknowledged }),
      });
      onSplit(parts);
    } catch (issueError) {
      setError(issueError instanceof Error ? issueError.message : 'Não foi possível dividir o movimento.');
      const body = (issueError as { body?: { conflict?: Partial<DonorIdentity>; nearbyManual?: string[] } }).body;
      if (body?.nearbyManual) { setNearbyManual(body.nearbyManual); setAcknowledged(false); }
      if (body?.conflict) { setConflict(body.conflict); setStep(3); }
    } finally {
      setBusy(false);
    }
  };

  const stateOf = (n: number): StepState => (step === n ? 'active' : step > n ? 'done' : 'todo');
  const locked = disabled || busy;
  const texts = year === null ? null : splitInvoiceTexts(year);
  const extra = results.filter(result => !members.some(known => known.id === result.id));

  return (
    <Steps>
      <Step n={1} title="De quem é a quota?" state={stateOf(1)} onEdit={() => setStep(1)} editDisabled={busy}
        summary={member && <><span className="font-medium text-zinc-900">{member.name}</span> <span className="text-xs text-zinc-500">· membro n.º {member.number}</span></>}>
        {gate.payerName && (
          <p className="flex items-center gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
            <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>No extrato: <span className="font-semibold text-zinc-800">{gate.payerName}</span></span>
          </p>
        )}
        {members.map(option => (
          <ChoiceCard key={option.id} selected={member?.id === option.id} disabled={locked}
            tone={option.match === 'partial' ? 'attention' : 'neutral'} onSelect={() => choose(option)}>
            <MemberBody member={option} />
          </ChoiceCard>
        ))}
        {members.length === 0 && <p className="text-xs text-zinc-500">Nenhum membro com este nome. Procure abaixo.</p>}
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <input value={term} onChange={event => setTerm(event.target.value)} disabled={locked}
            placeholder="Nome, n.º de membro, email ou NIF" aria-label="Procurar membro" className={cx(INPUT, 'pl-9 pr-9')} />
          {searching && <LoaderCircle className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-zinc-400" aria-hidden />}
        </label>
        {searchError && <p className="text-xs text-rose-700">{searchError}</p>}
        {!searching && !searchError && !preview && term.trim().length >= 3 && results.length === 0 && <p className="text-xs text-zinc-500">Nenhum membro encontrado.</p>}
        {extra.map(option => (
          <ChoiceCard key={option.id} selected={member?.id === option.id} disabled={locked} onSelect={() => choose(option)}>
            <MemberBody member={option} />
          </ChoiceCard>
        ))}
      </Step>

      <Step n={2} title="Quanto é de cada?" state={stateOf(2)} onEdit={() => setStep(2)} editDisabled={busy}
        summary={donationAmount !== null && quotaAmount !== null && `${formatEur(donationAmount)} doação + ${formatEur(quotaAmount)} quota ${year ?? ''}`}>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-600">Quota (€)</span>
            <input value={quotaText} onChange={event => setQuotaText(event.target.value)} inputMode="decimal" disabled={locked} className={cx(INPUT, 'tabular-nums')} />
          </label>
          <div>
            <span className="mb-1 block text-xs font-medium text-zinc-600">Doação (o resto)</span>
            <p className="flex h-10 items-center rounded-xl px-3 text-sm font-semibold tabular-nums text-zinc-900" aria-live="polite">{formatEur(donationAmount)}</p>
          </div>
        </div>
        {donationAmount === null && <p className="text-xs text-orange-700">A quota tem de ser maior que zero e menor que {formatEur(amount)}.</p>}
        {years.length > 0 ? (
          <div>
            <span className="mb-1 block text-xs font-medium text-zinc-600">Ano da quota</span>
            <div className="flex gap-2">
              {years.map(option => (
                <button key={option} type="button" disabled={locked} aria-pressed={year === option} onClick={() => setYear(option)}
                  className={cx('h-10 flex-1 cursor-pointer rounded-xl text-sm font-medium tabular-nums transition', year === option ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200')}>
                  {option}
                </button>
              ))}
            </div>
            {year !== null && <p className="mt-2 text-xs text-zinc-500">A próxima quota passa para {formatDay(`${year + 1}-01-31`, true)}.</p>}
          </div>
        ) : <p className="rounded-xl bg-orange-50 px-3.5 py-3 text-xs text-orange-800">Este membro já tem a quota paga até {formatDay(member?.nextFee, true)}. Não é possível registar outra com esta transferência.</p>}
        <Button variant="primary" className="w-full" disabled={locked || !partsReady} onClick={() => setStep(3)}>Continuar</Button>
      </Step>

      <Step n={3} title="Dados nas duas faturas" state={stateOf(3)} onEdit={() => setStep(3)} editDisabled={busy}
        summary={<span className="text-xs text-zinc-500">{[payer.nif ? `NIF ${payer.nif}` : 'Sem NIF', payer.email].filter(Boolean).join(' · ')}</span>}>
        <p className="text-xs text-zinc-500">Dados da ficha do membro. O que mudar aqui só vale para estas duas faturas.</p>
        <div className="grid grid-cols-2 gap-2">
          {FIELDS.map(field => (
            <label key={field.key} className={cx('block', !field.half && 'col-span-2')}>
              <span className="mb-1 block text-xs font-medium text-zinc-600">{field.label}</span>
              <input value={payer[field.key] || ''} disabled={locked} className={INPUT}
                onChange={event => { setPayer(previous => ({ ...previous, [field.key]: event.target.value })); setConflict(null); }} />
            </label>
          ))}
        </div>
        {conflict && (
          <div className="rounded-xl bg-orange-50 p-3 text-sm text-zinc-800">
            <p className="text-xs font-medium text-orange-800">Já existe na FACT.pt um cliente com este nome e outros dados:</p>
            <p className="mt-1 font-semibold">{conflict.name}</p>
            <p className="mt-0.5 text-xs text-zinc-600">{[conflict.email, conflict.address, conflict.zip, conflict.city, conflict.country].filter(Boolean).join(' · ')}</p>
            <Button className="mt-2 w-full" onClick={() => {
              // Blanks in FACT.pt never erase what was typed.
              const known = Object.fromEntries(Object.entries(conflict).filter(([, value]) => value));
              setPayer(previous => ({ ...previous, ...known }));
              setConflict(null);
              setError(null);
            }}>É a mesma pessoa: usar estes dados</Button>
          </div>
        )}
        {missing.length > 0 && <p className="text-xs text-orange-700">Falta: {missing.join(', ')}.</p>}
        <Button variant="primary" className="w-full" disabled={locked || missing.length > 0 || !!conflict} onClick={() => { setError(null); setStep(4); }}>Ver as duas faturas</Button>
      </Step>

      <Step n={4} title="Conferir e emitir" state={stateOf(4)}>
        {texts && donationAmount !== null && quotaAmount !== null && (['donation', 'quota'] as const).map(kind => (
          <div key={kind} className="rounded-xl bg-zinc-50 p-3 text-[13px] leading-relaxed text-zinc-700">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold text-zinc-900">Fatura-recibo · {KIND_NAME[kind]}</span>
              <span className="text-[15px] font-semibold tabular-nums text-zinc-900">{formatEur(kind === 'donation' ? donationAmount : quotaAmount)}</span>
            </div>
            <p className="mt-1">{texts[kind].item}</p>
            <p>{texts[kind].comment}</p>
            <p className="mt-2 border-t border-zinc-900/[0.07] pt-2 text-xs text-zinc-500">
              {payer.name} · {payer.nif ? `NIF ${payer.nif}` : 'sem NIF'}<br />
              {payer.address}, {payer.zip} {payer.city}, {payer.country?.toUpperCase()}<br />
              Série {texts[kind].series} · pago em {formatDay(bookingDate, true)}
            </p>
          </div>
        ))}
        {nearbyManual.length > 0 && (
          <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-orange-50 p-3 text-xs text-orange-800">
            <input type="checkbox" className="mt-0.5" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />
            <span>Há FRs emitidas à mão com um destes valores e data próxima ({nearbyManual.join(', ')}). Verifiquei que não são desta transferência.</span>
          </label>
        )}
        <p className="text-xs text-zinc-500">Cada fatura segue num email para <span className="font-medium text-zinc-800">{payer.email}</span>. Uma fatura emitida não se apaga.</p>
        {error && !conflict && <p className="rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-700" role="alert">{error}</p>}
        <Button variant="primary" size="lg" className="w-full" disabled={locked || !partsReady || missing.length > 0 || (nearbyManual.length > 0 && !acknowledged)} onClick={() => void issue()}>
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
          {busy ? 'A registar…' : 'Emitir as duas faturas'}
        </Button>
      </Step>
    </Steps>
  );
}

const PART_STATE: Record<SplitPartState['state'], { tone: 'good' | 'info' | 'attention'; label: string }> = {
  issued: { tone: 'good', label: 'Emitida' },
  processing: { tone: 'info', label: 'A ser emitida' },
  failed: { tone: 'attention', label: 'Por resolver' },
};

/** A movement already split: what each part is and where its FR stands. */
export function SplitParts({ parts, open }: { parts: SplitPartState[]; open: boolean }) {
  const issued = parts.filter(part => part.state === 'issued').length;
  const failed = parts.some(part => part.state === 'failed');
  return (
    <section aria-label="Partes do movimento">
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-sm font-semibold text-zinc-900">Dividido em {parts.length}</p>
        <p className="text-xs text-zinc-500">{issued} de {parts.length} faturas emitidas</p>
      </div>
      <ul className="divide-y divide-zinc-900/[0.07] rounded-2xl bg-zinc-50 px-4">
        {parts.map(part => (
          <li key={part.targetId} className="flex items-center justify-between gap-3 py-3 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-medium text-zinc-900">{part.label || KIND_NAME[part.kind]}</span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500"><Pill tone={PART_STATE[part.state].tone}>{PART_STATE[part.state].label}</Pill>{part.invoiceRef}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-zinc-900">{formatEur(part.amount)}</span>
          </li>
        ))}
      </ul>
      {open && (
        <p className="mt-2 text-xs text-zinc-500">
          {failed
            ? <>Uma das faturas não saiu. Resolva-a em <Link href="/admin/faturacao" className="font-semibold underline">Faturação</Link>; a outra não se repete.</>
            : issued === parts.length ? 'As duas faturas já existem. Só falta fechar o movimento.' : 'As faturas saem dentro de minutos e o movimento fecha sozinho. Não as emita noutro sítio.'}
        </p>
      )}
    </section>
  );
}
