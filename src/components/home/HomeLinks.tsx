import type { SiteLanguage } from '../../i18n';
import { ChevronRight } from 'lucide-react';
import { buildWhatsAppLink } from '../../lib/chat-config';
import { GUTTER } from '../library/LibraryCards';

/** O contacto, numa linha. O email e as redes estão no rodapé, logo a seguir. */
export default function HomeLinks({ locale }: { locale: SiteLanguage }) {
  return (
    <section aria-label={{ pt: 'Contacto', en: 'Contact', es: 'Contacto' }[locale]} className="bg-white pb-12 text-ink lg:pb-24">
      <div className={GUTTER}>
        <a href={buildWhatsAppLink(undefined, { pt: 'Olá, tenho uma dúvida.', en: 'Hello, I have a question.', es: 'Hola, tengo una duda.' }[locale])} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-4 border-t border-line py-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold leading-snug underline-offset-4 group-hover:underline">{{ pt: 'Falar connosco no WhatsApp', en: 'Talk to us on WhatsApp', es: 'Escríbenos por WhatsApp' }[locale]}</span>
            <span className="block text-[17px] leading-snug text-muted">{{ pt: 'Todos os dias, das 9h às 19h', en: 'Every day, 9 am to 7 pm', es: 'Todos los días, de 9:00 a 19:00 (hora de Lisboa)' }[locale]}</span>
          </span>
          <ChevronRight size={24} aria-hidden="true" className="shrink-0 text-muted" />
        </a>
      </div>
    </section>
  );
}
