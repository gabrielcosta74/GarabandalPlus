import { ChevronRight } from 'lucide-react';
import { buildWhatsAppLink } from '../../lib/chat-config';
import { GUTTER } from '../library/LibraryCards';

/** O contacto, numa linha. O email e as redes estão no rodapé, logo a seguir. */
export default function HomeLinks({ locale }: { locale: 'pt' | 'en' }) {
  const isEn = locale === 'en';
  return (
    <section aria-label={isEn ? 'Contact' : 'Contacto'} className="bg-white pb-12 text-ink lg:pb-24">
      <div className={GUTTER}>
        <a href={buildWhatsAppLink(undefined, isEn ? 'Hello, I have a question.' : 'Olá, tenho uma dúvida.')} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-4 border-t border-line py-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold leading-snug underline-offset-4 group-hover:underline">{isEn ? 'Talk to us on WhatsApp' : 'Falar connosco no WhatsApp'}</span>
            <span className="block text-[17px] leading-snug text-muted">{isEn ? 'Every day, 9 am to 7 pm' : 'Todos os dias, das 9h às 19h'}</span>
          </span>
          <ChevronRight size={24} aria-hidden="true" className="shrink-0 text-muted" />
        </a>
      </div>
    </section>
  );
}
