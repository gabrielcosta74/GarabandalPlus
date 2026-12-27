"use client";

import { useState } from 'react';
import { Plus } from 'lucide-react';

import SelectField from '../../SelectField';
import { ActionButton, Button } from '../ui';
import type { FolderRow } from './shared';

/** Creates a folder without leaving the list. */
export default function NewFolder({ parents, defaultParent, allowTop, onCreate }: {
  parents: { folder: FolderRow; depth: number }[];
  defaultParent: string | null;
  /** Only while the years do not exist: afterwards every folder sits in an area. */
  allowTop: boolean;
  onCreate: (name: string, parentId: string | null) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const start = () => { setName(''); setError(null); setParentId(defaultParent || (allowTop ? '' : parents[0]?.folder.id || '')); setOpen(true); };
  if (!open) {
    return (
      <button type="button" onClick={start} className="mt-1 flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left font-semibold! text-brand-700 outline-none hover:bg-zinc-50/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
        <Plus className="h-[18px] w-[18px]" aria-hidden /> Nova pasta
      </button>
    );
  }
  const create = async () => {
    const failure = await onCreate(name.trim(), parentId || null);
    setError(failure);
    return !failure;
  };
  return (
    <form
      className="mt-2 space-y-3 rounded-[12px] p-3 ring-1 ring-zinc-200"
      onSubmit={event => event.preventDefault()}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); } }}
    >
      <label className="block">
        <span className="font-medium text-zinc-900">Nome</span>
        <input autoFocus value={name} maxLength={120} onChange={event => setName(event.target.value)} className="mt-1 h-11 w-full rounded-[10px] bg-zinc-50 px-3.5 text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-brand" />
      </label>
      <div>
        <span className="mb-1 block font-medium text-zinc-900">Dentro de</span>
        <SelectField aria-label="Dentro de" value={parentId} onChange={event => setParentId(event.target.value)} block>
          {allowTop && <option value="">No topo</option>}
          {parents.map(({ folder, depth }) => <option key={folder.id} value={folder.id}>{'\u00a0\u00a0\u00a0'.repeat(depth)}{folder.name}</option>)}
        </SelectField>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-rose-700">{error}</p>}
      <div className="flex gap-2">
        <Button className="flex-1 px-3!" onClick={() => setOpen(false)}>Cancelar</Button>
        <ActionButton type="submit" variant="primary" className="flex-1 px-3!" disabled={!name.trim()} action={create} onDone={() => setOpen(false)} label="Criar" saving="A criar" done="Criada" />
      </div>
    </form>
  );
}
