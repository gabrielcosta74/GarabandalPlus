"use client";

import { useEffect, useState } from 'react';
import { LoaderCircle, Search, Send, UserPen, UserRound, X } from 'lucide-react';

import { missingDonorFields, type DonorCandidate, type DonorIdentity } from '../../../lib/ledger/factpt-mirror-rules';
import { seriesCode } from '../../../lib/factpt/series';
import { formatEur } from '../../../lib/ledger/format';
import { ChoiceCard, Pill, Step, Steps, type StepState } from './Steps';
import { adminFetch } from './useLedger';
import { Button, cx } from './ui';

type Gate = {
  available: boolean;
  blockedReason: string | null;
  nearbyManual: string[];
  /** Set while the emission is stopped. */
  notice?: string | null;
  /** Up to the legal limit an FR can go to "Consumidor final", with no personal data. */
  genericAllowed?: boolean;
  /** Everyone the bank name may belong to, best first: FACT.pt clients, then site donations. */
  candidates?: DonorCandidate[];
  /** Pre-chosen only when exactly one person has every word of the bank name. */
  suggestedKey?: string | null;
  payerName?: string | null;
};

const MANUAL = 'manual';
const GENERIC = 'generic';

const FIELDS: { key: keyof DonorIdentity; label: string; half?: boolean; placeholder?: string }[] = [
  { key: 'name', label: 'Nome' },
  { key: 'email', label: 'Email', placeholder: 'A fatura-recibo é enviada para aqui' },
  { key: 'nif', label: 'NIF (opcional)', half: true },
  { key: 'country', label: 'País', half: true, placeholder: 'PT' },
  { key: 'address', label: 'Morada' },
  { key: 'zip', label: 'Código postal', half: true },
  { key: 'city', label: 'Cidade', half: true },
];

const identityOf = (candidate: DonorCandidate): Partial<DonorIdentity> => ({
  name: candidate.name, email: candidate.email, nif: candidate.nif, address: candidate.address,
  zip: candidate.zip, city: candidate.city, country: candidate.country || 'PT',
});

const formatDay = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('pt-PT') : null);

function CandidateBody({ candidate }: { candidate: DonorCandidate }) {
  const details = [candidate.nif ? `NIF ${candidate.nif}` : 'Sem NIF', candidate.email, [candidate.city, candidate.country].filter(Boolean).join(', ')].filter(Boolean);
  return <>
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="font-semibold text-zinc-900">{candidate.name || 'Sem nome'}</span>
      <Pill tone={candidate.source === 'factpt' ? 'info' : 'neutral'}>
        {candidate.source === 'factpt' ? `Cliente FACT.pt${candidate.factptClientId ? ` #${candidate.factptClientId}` : ''}` : 'Doação no site'}
      </Pill>
      {candidate.match === 'partial' && <Pill tone="attention">Só parte do nome coincide</Pill>}
    </span>
    <span className="mt-0.5 block truncate text-xs text-zinc-500">{details.join(' · ')}</span>
    {(candidate.lastInvoice || candidate.lastDate) && (
      <span className="block text-xs text-zinc-400">
        {candidate.lastInvoice ? `Última ${candidate.lastInvoice}` : 'Última doação'}{candidate.lastDate ? ` · ${formatDay(candidate.lastDate)}` : ''}
      </span>
    )}
  </>;
}

/** Reports whether the app may issue, so the drawer only offers what will work. */
export function useDonationGate(movementId: string | null) {
  const [gate, setGate] = useState<Gate | null>(null);
  useEffect(() => {
    setGate(null);
    if (!movementId) return;
    let active = true;
    void adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/doacao`)
      .then((result: Gate) => { if (active) setGate(result); })
      .catch(checkError => {
        if (!active) return;
        const reason = checkError instanceof Error ? checkError.message : 'erro desconhecido';
        setGate({ available: false, blockedReason: `Não foi possível verificar se a app pode emitir (${reason}). Não emitas à mão sem confirmar.`, nearbyManual: [] });
      });
    return () => { active = false; };
  }, [movementId]);
  return gate;
}

export default function DonationInvoiceField({
  movementId,
  amount,
  gate,
  disabled,
  onIssued,
}: {
  movementId: string;
  amount: number;
  gate: Gate;
  disabled: boolean;
  onIssued: () => void;
}) {
  const candidates = gate.candidates || [];
  const suggested = candidates.find(candidate => candidate.key === gate.suggestedKey) || null;
  // With one clear match the first step is already answered; the admin can still change it.
  const [step, setStep] = useState<1 | 2 | 3>(suggested ? 2 : 1);
  const [selectedKey, setSelectedKey] = useState<string | null>(suggested?.key || null);
  const [donor, setDonor] = useState<Partial<DonorIdentity>>(suggested ? identityOf(suggested) : { country: 'PT' });
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<DonorCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Partial<DonorIdentity> | null>(null);

  // Debounced, read-only lookup in FACT.pt itself.
  useEffect(() => {
    const term = searchTerm.trim();
    setSearchError(null);
    if (term.length < 3) { setSearchResults([]); setSearching(false); return; }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      void adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/doacao?procurar=${encodeURIComponent(term)}`)
        .then((body: { results?: DonorCandidate[] }) => { if (active) setSearchResults(body.results || []); })
        .catch(cause => { if (active) setSearchError(cause instanceof Error ? cause.message : 'Falha ao procurar na FACT.pt.'); })
        .finally(() => { if (active) setSearching(false); });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [searchTerm, movementId]);

  const looking = searchTerm.trim().length >= 3;
  const selected = [...candidates, ...searchResults].find(candidate => candidate.key === selectedKey) || null;
  const generic = selectedKey === GENERIC;
  const missing = missingDonorFields(donor);
  const manualRuledOut = gate.nearbyManual.length === 0 || acknowledged;

  const reset = () => { setConflict(null); setError(null); };
  const choose = (candidate: DonorCandidate) => { setSelectedKey(candidate.key); setDonor(identityOf(candidate)); reset(); setStep(2); };
  const chooseManual = () => { setSelectedKey(MANUAL); setDonor({ country: 'PT' }); reset(); setStep(2); };
  const chooseGeneric = () => { setSelectedKey(GENERIC); reset(); setStep(3); };

  const issue = async () => {
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/contabilidade/movimentos/${movementId}/doacao`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(generic ? { generic: true, acknowledgeManual: acknowledged } : { donor, acknowledgeManual: acknowledged }),
      });
      onIssued();
    } catch (issueError) {
      setError(issueError instanceof Error ? issueError.message : 'Não foi possível registar a doação.');
      const found = (issueError as { body?: { conflict?: Partial<DonorIdentity> } }).body?.conflict ?? null;
      setConflict(found);
      // A name clash is fixed in the details, so take the admin back there.
      if (found) setStep(2);
    } finally {
      setBusy(false);
    }
  };

  const stateOf = (n: 1 | 2 | 3): StepState => {
    if (n === 2 && generic) return step === 3 ? 'done' : 'todo';
    return step === n ? 'active' : step > n ? 'done' : 'todo';
  };
  const whoSummary = generic ? 'Consumidor final (sem dados pessoais)'
    : selectedKey === MANUAL ? 'Pessoa nova'
      : selected ? <><span className="font-medium text-zinc-900">{selected.name}</span>{' '}<span className="text-xs text-zinc-500">· {selected.source === 'factpt' ? `cliente FACT.pt${selected.factptClientId ? ` #${selected.factptClientId}` : ''}` : 'doação no site'}</span></> : null;

  return (
    <Steps>
      {/* 1 — who */}
      <Step n={1} title="Quem fez esta doação?" state={stateOf(1)} onEdit={() => setStep(1)} editDisabled={busy} summary={whoSummary}>
        {gate.payerName && <p className="text-zinc-500">No extrato: <span className="font-semibold text-zinc-900">{gate.payerName}</span>. O banco pode cortar o nome.</p>}
        <label className="relative block">
          <span className="sr-only">Procurar cliente na FACT.pt</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden />
          <input
            value={searchTerm}
            onChange={event => setSearchTerm(event.target.value)}
            placeholder="Procurar cliente: nome, email ou NIF"
            disabled={disabled || busy}
            className="h-11 w-full rounded-[10px] bg-zinc-50 pl-10 pr-11 text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-brand"
          />
          {searching
            ? <LoaderCircle className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-zinc-500" aria-hidden />
            : searchTerm && <button type="button" onClick={() => setSearchTerm('')} aria-label="Limpar pesquisa" className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-[10px] text-zinc-500 outline-none hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-brand"><X className="h-4 w-4" aria-hidden /></button>}
        </label>

        {/* What was typed answers first; without a search, the people with the payer's name. */}
        {looking ? (
          <div className="space-y-2" aria-live="polite">
            {searchError && <p className="font-medium text-rose-700">{searchError}</p>}
            {!searching && !searchError && searchResults.length === 0 && <p className="text-zinc-500">Ninguém na FACT.pt com «{searchTerm.trim()}».</p>}
            {searchResults.map(result => (
              <ChoiceCard key={result.key} selected={selectedKey === result.key} disabled={disabled || busy} onSelect={() => choose(result)}>
                <CandidateBody candidate={result} />
              </ChoiceCard>
            ))}
          </div>
        ) : candidates.length > 0 ? (
          <div className="space-y-2">
            <p className="font-medium text-zinc-900">Pessoas com este nome</p>
            {candidates.map(candidate => (
              <ChoiceCard key={candidate.key} selected={selectedKey === candidate.key} disabled={disabled || busy} onSelect={() => choose(candidate)}>
                <CandidateBody candidate={candidate} />
              </ChoiceCard>
            ))}
            {!suggested && <p className="text-sm text-orange-700">Nenhuma tem o nome completo do extrato, por isso escolhe tu.</p>}
          </div>
        ) : <p className="text-zinc-500">Ninguém com este nome na FACT.pt nem nas doações do site. Procura outro nome ou cria uma pessoa nova.</p>}

        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={chooseManual} disabled={disabled || busy}
            className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-zinc-300 bg-white p-3 text-left outline-none transition hover:border-zinc-500 focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50">
            <UserPen className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
            <span><span className="block font-medium text-zinc-900">Pessoa nova</span><span className="text-xs text-zinc-500">Escrever os dados</span></span>
          </button>
          {gate.genericAllowed && (
            <button type="button" onClick={chooseGeneric} disabled={disabled || busy}
              className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-zinc-300 bg-white p-3 text-left outline-none transition hover:border-zinc-500 focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50">
              <UserRound className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
              <span><span className="block font-medium text-zinc-900">Não sabemos quem é</span><span className="text-xs text-zinc-500">Fatura a Consumidor final</span></span>
            </button>
          )}
        </div>
        {!gate.genericAllowed && <p className="text-xs text-zinc-400">Acima de 100 € a lei exige nome e morada: sem estes dados, peça-os à pessoa antes de emitir.</p>}
      </Step>

      {/* 2 — the details printed on the FR */}
      <Step
        n={2}
        title="Dados na fatura-recibo"
        state={stateOf(2)}
        onEdit={() => setStep(2)}
        editDisabled={busy}
        summary={generic ? 'Sem dados pessoais' : <span className="text-xs text-zinc-500">{[donor.nif ? `NIF ${donor.nif}` : 'Sem NIF', donor.email, [donor.city, donor.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span>}
      >
        {selected?.match === 'partial' && (
          <p className="rounded-[10px] bg-zinc-50 px-3.5 py-3 text-orange-700">
            Só parte do nome coincide com o extrato ({gate.payerName}). Confirma que é a mesma pessoa.
          </p>
        )}
        {selected?.source === 'factpt' && (
          <p className="text-xs text-zinc-500">
            {selected.nif
              ? `Dados da ficha FACT.pt. Com NIF, a FACT.pt usa sempre a ficha do cliente com o NIF ${selected.nif}.`
              : 'Dados da ficha FACT.pt deste cliente. Se mudar o nome ou o email, a FACT.pt pode criar outro cliente.'}
          </p>
        )}
        {selected?.source === 'donation' && <p className="text-xs text-zinc-500">Dados de uma doação feita no site. Confirma que continuam certos.</p>}
        {selectedKey === MANUAL && <p className="text-xs text-zinc-500">Será criado um cliente novo na FACT.pt com estes dados.</p>}

        <div className="grid grid-cols-2 gap-2">
          {FIELDS.map(field => (
            <label key={field.key} className={cx('block', !field.half && 'col-span-2')}>
              <span className="mb-1 block text-xs font-medium text-zinc-600">{field.label}</span>
              <input
                value={donor[field.key] || ''}
                onChange={event => { setDonor(previous => ({ ...previous, [field.key]: event.target.value })); setConflict(null); }}
                placeholder={field.placeholder}
                disabled={disabled || busy}
                className="h-11 w-full rounded-[10px] bg-zinc-50 px-3.5 text-zinc-900 outline-none placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-brand"
              />
            </label>
          ))}
        </div>

        {conflict && (
          <div className="rounded-[10px] bg-zinc-50 p-4 text-zinc-900">
            <p className="text-xs font-medium text-orange-800">Já existe na FACT.pt um cliente com este nome e outros dados:</p>
            <p className="mt-1 font-semibold">{conflict.name}</p>
            <p className="mt-0.5 text-xs text-zinc-600">{[conflict.email, conflict.address, conflict.zip, conflict.city, conflict.country].filter(Boolean).join(' · ')}</p>
            <p className="mt-2 text-xs text-zinc-500">Se for outra pessoa com o mesmo nome, emite esta fatura diretamente na FACT.pt.</p>
            <Button
              variant="secondary"
              className="mt-2 w-full"
              onClick={() => {
                // Blanks in FACT.pt never erase what was typed.
                const known = Object.fromEntries(Object.entries(conflict).filter(([, value]) => value));
                setDonor(previous => ({ ...previous, ...known }));
                reset();
              }}
            >
              É a mesma pessoa: usar estes dados
            </Button>
          </div>
        )}

        {missing.length > 0 && <p className="text-xs text-zinc-500">Falta: {missing.join(', ')}.</p>}
        <Button variant="primary" className="w-full" disabled={disabled || busy || missing.length > 0 || !!conflict} onClick={() => { setError(null); setStep(3); }}>
          Continuar
        </Button>
      </Step>

      {/* 3 — confirm */}
      <Step n={3} title="Confirmar e emitir" state={stateOf(3)}>
        {gate.nearbyManual.length > 0 && (
          <label className="flex cursor-pointer items-start gap-2 rounded-[10px] bg-zinc-50 p-3 text-orange-700">
            <input type="checkbox" className="mt-0.5" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />
            <span>Há faturas emitidas à mão com este valor e data próxima ({gate.nearbyManual.join(', ')}). Verifiquei que não {gate.nearbyManual.length > 1 ? 'pertencem' : 'pertence'} a esta transferência.</span>
          </label>
        )}
        <div className="rounded-[10px] bg-zinc-50 p-3 text-sm leading-relaxed text-zinc-700">
          {generic ? (
            <>Fatura-recibo da série {seriesCode('D')} de <strong className="text-zinc-900">{formatEur(amount)}</strong> para <strong className="text-zinc-900">Consumidor final</strong>, sem dados da pessoa. Não segue por email: fica guardada em Faturação.</>
          ) : (
            <>Fatura-recibo da série {seriesCode('D')} de <strong className="text-zinc-900">{formatEur(amount)}</strong> para <strong className="text-zinc-900">{donor.name}</strong>{donor.nif ? ` (NIF ${donor.nif})` : ''}, enviada para <strong className="text-zinc-900">{donor.email}</strong>.</>
          )}
          <span className="mt-1 block text-xs text-zinc-500">Uma fatura emitida não se apaga.</span>
        </div>
        {gate.notice && <p className="rounded-xl bg-orange-50 p-3 text-xs text-orange-800">{gate.notice}</p>}
        {error && !conflict && <p className="rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-700">{error}</p>}
        <Button variant="primary" size="lg" className="w-full" disabled={disabled || busy || !manualRuledOut || (!generic && missing.length > 0)} onClick={() => void issue()}>
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
          {busy ? 'A registar…' : gate.notice ? 'Pôr a fatura na fila' : 'Emitir fatura'}
        </Button>
      </Step>
    </Steps>
  );
}
