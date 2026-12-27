import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { FIELD } from './transaction-style';

/** Um `<select>` normal, só com a seta desenhada por nós. */
export default function SelectField({ className = '', block = false, ...props }: ComponentProps<'select'> & { /** Ocupa a largura toda. */ block?: boolean }) {
  return (
    <span className={`relative ${block ? 'flex w-full' : 'inline-flex'}`}>
      <select {...props} className={`${FIELD} w-full cursor-pointer appearance-none pr-10 ${className}`} />
      <ChevronDown className="pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-muted" aria-hidden="true" />
    </span>
  );
}
