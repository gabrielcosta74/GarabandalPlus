'use client';

import { useAuth } from '../../contexts/AuthContext';
import { useSiteLocale } from '../../contexts/LocaleContext';
import type { LibraryLocale } from '../../lib/library/curation';
import { cn } from '../../lib/utils';
import { GUTTER } from './LibraryCards';
import { LibraryLink } from './LibraryLink';
import { LibraryScene } from './LibraryScene';

/** Convite para a parte dos membros. Nunca mostra títulos nem capas do que é reservado. */
export function LibraryMembers({ locale }: { locale: LibraryLocale }) {
  const { t } = useSiteLocale();
  const { memberData } = useAuth();
  const isMember = !!memberData?.is_membro;
  const en = locale === 'en';

  return (
    <LibraryLink
      href={isMember ? t.urls.member : t.urls.becomeMember}
      area="members"
      className={cn('group relative isolate mt-14 flex min-h-[32rem] items-end pb-14 text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white lg:mt-20 lg:min-h-[40rem] lg:pb-24', GUTTER)}
    >
      <LibraryScene cover={{ src: '/images/peregrinacoes/garabandal-pinheiros-grupo.webp', focus: '50% 45%' }} light="70% 0%" className="h-full" />
      <span className="block lg:max-w-[32rem]">
        <span className="block text-[2rem] font-semibold leading-[1.08] tracking-[-0.035em] text-balance [text-shadow:0_2px_24px_rgb(0_0_0/0.5)] lg:text-[3.25rem] lg:leading-[1.04]">
          {isMember ? (locale === 'es' ? 'Entra en tu área de miembro' : en ? 'Continue in the member area' : 'Continue na área de membro') : locale === 'es' ? 'Más contenidos para miembros' : en ? 'There is more for members' : 'Há mais para os membros'}
        </span>
        <span className="mt-2 block text-[17px] leading-snug text-white/90 lg:mt-4 lg:max-w-[27rem] lg:text-xl">
          {locale === 'es' ? 'Libros, documentos y audios sobre Garabandal en el área de miembros y en la aplicación.' : en ? 'Books, documents and audio about Garabandal, in the member area and in the app.' : 'Livros, documentos e áudios sobre Garabandal, na área de membro e na app.'}
        </span>
        <span className="mt-5 inline-flex h-[3.25rem] items-center rounded-full bg-white px-7 text-lg font-semibold text-ink transition-colors group-hover:bg-white/90">
          {isMember ? t.nav.memberArea : locale === 'es' ? t.nav.becomeMember : en ? 'Become a member' : 'Ser membro'}
        </span>
      </span>
    </LibraryLink>
  );
}
