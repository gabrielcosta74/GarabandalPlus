"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, Eye, LoaderCircle, UserPlus, X } from 'lucide-react';

import { formatDay } from '../../../lib/ledger/format';
import { useToast } from './Toasts';
import { adminFetch } from './useLedger';
import { Button, IconButton } from './ui';

type Reader = { email: string; name: string | null; createdAt: string; lastSeenAt: string | null };

const ENDPOINT = '/api/admin/contabilidade/acessos';
const INPUT = 'h-10 w-full rounded-xl bg-zinc-900/[0.04] px-3.5 text-[14px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:bg-white focus:shadow-[0_0_0_1px_rgba(9,9,11,0.08),0_0_0_4px_rgba(9,9,11,0.05)]';

const send = (method: 'POST' | 'DELETE', body: unknown) => adminFetch(ENDPOINT, {
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

/** Who outside the team can read the Contabilidade (the accountant), and the link they use. */
export default function AccessDialog() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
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
  useEffect(() => { if (open) void load(); }, [open, load]);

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
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/admin/contabilista`);
      toast({ title: 'Link copiado', description: 'Envie-o à contabilista. Entra com o email dela e um código.' });
    } catch {
      setError(`Copie o link à mão: ${window.location.origin}/admin/contabilista`);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Acesso da contabilista"
        title="Acesso da contabilista"
        className="lg-pill flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 outline-none transition-[color,transform] duration-150 ease-out hover:text-zinc-900 active:scale-90 focus-visible:ring-[3px] focus-visible:ring-zinc-900/15"
      >
        <UserPlus className="h-[17px] w-[17px]" aria-hidden />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} className="relative z-50">
        <DialogBackdrop transition className="fixed inset-0 bg-zinc-950/25 transition-opacity duration-200 data-[closed]:opacity-0" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel transition className="lg-float max-h-full w-full max-w-[460px] overflow-y-auto rounded-[24px] p-6 transition duration-200 data-[closed]:scale-95 data-[closed]:opacity-0">
            <div className="flex items-start justify-between gap-3">
              <div>
                <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em] text-zinc-900">Acesso da contabilista</DialogTitle>
                <p className="mt-1 text-[13px] leading-relaxed text-zinc-500">Vê o que falta, os movimentos, as notas, os documentos e o fecho. Não altera nada nem entra no resto do admin.</p>
              </div>
              <IconButton label="Fechar" className="-mr-2 -mt-1.5" onClick={() => setOpen(false)}><X className="h-[18px] w-[18px]" aria-hidden /></IconButton>
            </div>

            {!readers && !error && <p className="mt-5 flex items-center gap-2 text-[13px] text-zinc-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> A ler…</p>}
            {!!readers?.length && (
              <ul className="mt-5 divide-y divide-zinc-900/[0.07] rounded-2xl bg-zinc-900/[0.035] px-4">
                {readers.map(reader => (
                  <li key={reader.email} className="flex items-center gap-3 py-3">
                    <Eye className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-zinc-900">{reader.name || reader.email}</span>
                      <span className="block truncate text-[12.5px] text-zinc-500">
                        {reader.name ? `${reader.email} · ` : ''}{reader.lastSeenAt ? `Entrou a ${formatDay(reader.lastSeenAt.slice(0, 10), true)}` : 'Ainda não entrou'}
                      </span>
                    </span>
                    {removing === reader.email ? (
                      <Button size="sm" variant="primary" disabled={busy} onClick={() => void run(() => send('DELETE', { email: reader.email }), 'Acesso retirado').then(() => setRemoving(null))}>Confirmar</Button>
                    ) : (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(reader.email)}>Retirar</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={add} className="mt-5 space-y-2">
              <input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="Email da contabilista" aria-label="Email da contabilista" className={INPUT} />
              <input value={name} onChange={event => setName(event.target.value)} placeholder="Nome (opcional)" aria-label="Nome" className={INPUT} />
              {error && <p role="alert" className="text-[13px] text-rose-700">{error}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit" variant="primary" disabled={busy || !email.trim()}>
                  {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />} Dar acesso
                </Button>
                {!!readers?.length && <Button onClick={() => void copyLink()}><Copy className="h-4 w-4" aria-hidden /> Copiar link</Button>}
              </div>
            </form>
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}
