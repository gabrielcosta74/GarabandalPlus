'use client';
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import { Check, ChevronDown } from 'lucide-react';
import type { Option } from './filters';
import s from './members.module.css';

const Options = ({ options }: { options: (Omit<Option, 'count'> & { count?: number })[] }) => (
  <ListboxOptions transition className={s.menu}>
    {options.map((option) => (
      <ListboxOption key={option.value} value={option.value}>
        <i><Check size={17} /></i><span>{option.label}</span>{option.count !== undefined && <small>{option.count}</small>}
      </ListboxOption>
    ))}
  </ListboxOptions>
);

/** Várias opções ao mesmo tempo. O menu fica aberto enquanto se escolhe. */
export function FilterMenu({ label, options, value, onChange }: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const names = value.map((item) => options.find((option) => option.value === item)?.label || item);
  return (
    <Listbox as="div" className={s.anchor} multiple value={value} onChange={onChange}>
      <ListboxButton className={s.filter} data-on={value.length > 0 || undefined} aria-label={names.length ? `${label}: ${names.join(', ')}` : label}>
        <span>{!names.length ? label : names.length < 3 ? names.join(', ') : `${names[0]} e mais ${names.length - 1}`}</span><ChevronDown size={16} />
      </ListboxButton>
      <Options options={options} />
    </Listbox>
  );
}

export function OrderMenu<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <Listbox as="div" className={s.anchor} data-end value={value} onChange={onChange}>
      <ListboxButton className={s.filter} aria-label={`Ordenar por: ${options.find(([key]) => key === value)?.[1]}`}>
        <span>Ordenar: {options.find(([key]) => key === value)?.[1].toLowerCase()}</span><ChevronDown size={16} />
      </ListboxButton>
      <Options options={options.map(([key, label]) => ({ value: key, label }))} />
    </Listbox>
  );
}
