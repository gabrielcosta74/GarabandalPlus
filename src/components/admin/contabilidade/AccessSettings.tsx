"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Copy, LoaderCircle } from 'lucide-react';

import { formatDay } from '../../../lib/ledger/format';
import { FIELD } from '../transaction-style';
import { useToast } from './Toasts';
import { adminFetch } from './useLedger';
import { Button } from './ui';

type Reader = { email: string; name: string | null; createdAt: string; lastSeenAt: string | null };

const ENDPOINT = '/api/admin/contabilidade/acessos';
const PAGE = '/admin/contabilista';

const send = (method: 'POST' | 'DELETE', body: unknown) => adminFetch(ENDPOINT, {
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

/** Who outside the team can read the Contabilidade (the accountant), and the link they use. */
export default function AccessSettings() {
  const toast = useToast();
  const [readers, setReaders] = useState<Reader[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setReaders((await adminFetch(ENDPOINT)).readers);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível ler os acessos.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (work: () => Promise<unknown>, title: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      toast({ title });
      await load();
      return true;
    } catch (workError) {
      setError(workError instanceof Error ? workError.message : 'Não foi possível guardar.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => send('POST', { email, name }), 'Acesso dado')) { setEmail(''); setName(''); }
  };

  const copyLink = async () => {
    const link = `${window.location.origin}${PAGE}`;
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: 'Link copiado', description: 'Envia-o à contabilista. Entra com o email dela e um código.' });
    } catch {
      setError(`Copia o link à mão: ${link}`);
    }
  };

  return (
    <div>
      {!readers && !error && <p className="flex items-center gap-2 text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler os acessos</p>}
      {readers?.length === 0 && <p className="font-medium text-zinc-900">Ainda ninguém de fora tem acesso.</p>}
      {!!readers?.length && (
        <ul className="border-t border-zinc-200/70">
          {readers.map(reader => (
            <li key={reader.email} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-zinc-200/70 py-3">
              <div className="min-w-0 flex-1 basis-52">
                <p className="truncate font-semibold text-zinc-900">{reader.name || reader.email}</p>
                <p className="break-words text-sm text-zinc-500">
                  {reader.name ? `${reader.email}, ` : ''}{reader.lastSeenAt ? `entrou a ${formatDay(reader.lastSeenAt.slice(0, 10), true)}` : 'ainda não entrou'}
                </p>
              </div>
              {removing === reader.email ? (
                <div className="flex gap-2">
                  <Button variant="ghost" disabled={busy} onClick={() => setRemoving(null)}>Cancelar</Button>
                  <Button variant="primary" disabled={busy} onClick={() => void run(() => send('DELETE', { email: reader.email }), 'Acesso retirado').then(() => setRemoving(null))}>Retirar o acesso</Button>
                </div>
              ) : <Button variant="ghost" disabled={busy} onClick={() => setRemoving(reader.email)} aria-label={`Retirar o acesso de ${reader.name || reader.email}`}>Retirar</Button>}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-5 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-56">
          <span className="mb-1.5 block font-semibold text-zinc-900">Email</span>
          <input type="email" required value={email} onChange={event => setEmail(event.target.value)} className={`${FIELD} w-full`} />
        </label>
        <label className="min-w-0 flex-1 basis-40">
          <span className="mb-1.5 block font-semibold text-zinc-900">Nome <span className="font-normal text-zinc-500">(opcional)</span></span>
          <input value={name} onChange={event => setName(event.target.value)} className={`${FIELD} w-full`} />
        </label>
        <Button type="submit" variant="primary" className="max-sm:w-full" disabled={busy || !email.trim()}>
          {busy && !removing && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />} Dar acesso
        </Button>
      </form>
      {error && <p role="alert" className="mt-3 font-medium text-rose-700">{error}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button onClick={() => void copyLink()}><Copy className="h-4 w-4" aria-hidden /> Copiar o link de entrada</Button>
        <a
          href={PAGE} target="_blank" rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-1.5 rounded-[10px] font-semibold text-brand-700 sm:px-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
        >
          Ver o que a contabilista vê <ArrowUpRight className="h-4 w-4" aria-hidden />
        </a>
      </div>
    </div>
  );
}
