import Image from 'next/image';
import type { Cover } from '../../lib/library/curation';
import { cn } from '../../lib/utils';

// Grão de película: dá textura e disfarça a falta de definição das fotografias antigas.
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 1.1 0"/></filter><rect width="180" height="180" filter="url(#n)"/></svg>',
)}")`;

const MELT = {
  /** Começa no topo da página e desfaz-se em baixo. */
  down: '[mask-image:linear-gradient(to_bottom,black_52%,rgb(0_0_0/0.55)_76%,transparent)]',
  /** Por trás de uma fila: a fotografia acaba antes de as capas começarem a tapá-la toda. */
  row: '[mask-image:linear-gradient(to_bottom,transparent,rgb(0_0_0/0.22)_8%,rgb(0_0_0/0.75)_20%,black_31%,black_42%,rgb(0_0_0/0.5)_54%,rgb(0_0_0/0.16)_65%,transparent_74%)]',
  /** Nasce do escuro e volta ao escuro, com a fotografia inteira. */
  both: '[mask-image:linear-gradient(to_bottom,transparent,rgb(0_0_0/0.3)_8%,rgb(0_0_0/0.8)_18%,black_28%,black_60%,rgb(0_0_0/0.4)_85%,transparent)]',
};

/**
 * Fundo de cinema: a fotografia nítida à direita, a mesma desfocada a encher o
 * resto, luz a entrar de cima, escuro do lado do texto e grão. O pai tem de ser
 * `relative isolate`.
 */
export function LibraryScene({ cover, melt = 'both', light = '30% 0%', shade = 'normal', narrow = false, phone, priority = false, className }: {
  cover: Cover;
  melt?: keyof typeof MELT;
  /** De onde vem a luz. */
  light?: string;
  /** `deep` para fotografias claras, onde o texto precisa de mais escuro. */
  shade?: 'normal' | 'deep';
  /** Para fotografias pequenas: ocupa menos largura, para não perder nitidez. `small` para as mais pequenas. */
  narrow?: boolean | 'small';
  /** Onde fica a fotografia no telemóvel, quando não ocupa a cena toda. */
  phone?: 'below-search' | 'above-title';
  /** A fotografia do topo da página: carrega primeiro e aproxima-se devagar. */
  priority?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 top-0 -z-10 overflow-hidden', MELT[melt], className)}>
      <LibraryGlow src={cover.src} className="opacity-60" />
      <div className={cn(
        'absolute inset-0 lg:[mask-image:linear-gradient(to_right,transparent,rgb(0_0_0/0.5)_22%,black_48%)]',
        melt === 'row' && 'bottom-1/4',
        // No telemóvel a cara tem de ficar fora do texto: por baixo da pesquisa, ou acima do título.
        phone === 'below-search' && 'max-lg:top-[5.75rem] max-lg:[mask-image:linear-gradient(to_bottom,transparent,black_24%)]',
        phone === 'above-title' && 'max-lg:bottom-auto max-lg:h-[25rem] max-lg:[mask-image:linear-gradient(to_bottom,black_58%,transparent)]',
        narrow === 'small' ? 'lg:left-[54%]' : narrow ? 'lg:left-[44%]' : 'lg:left-[26%]',
        // No tablet, um retrato pequeno a toda a largura só mostrava os olhos: fica do lado direito.
        narrow && phone === 'above-title' && 'md:max-lg:left-[40%] md:max-lg:[mask-composite:intersect] md:max-lg:[mask-image:linear-gradient(to_right,transparent,black_45%),linear-gradient(to_bottom,black_62%,transparent)]',
      )}>
        <Image
          src={cover.src}
          alt=""
          fill
          priority={priority}
          sizes="(max-width: 1023px) 100vw, 75vw"
          style={{ objectPosition: cover.focus }}
          className={cn('object-cover', priority && 'origin-[60%_30%] animate-[auth-photo_9s_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none')}
        />
      </div>
      <span className="absolute inset-0 mix-blend-screen" style={{ background: `radial-gradient(75% 60% at ${light}, rgb(214 226 255 / 0.26), transparent 70%)` }} />
      <span className={cn('absolute inset-0 bg-gradient-to-t to-transparent lg:bg-gradient-to-r', shade === 'deep' ? 'from-[#0a0b0d] via-[#0a0b0d]/60 lg:via-[#0a0b0d]/45' : 'from-[#0a0b0d]/95 via-[#0a0b0d]/40 lg:from-[#0a0b0d]/85 lg:via-[#0a0b0d]/25')} />
      <span className="absolute inset-0 bg-[radial-gradient(120%_90%_at_60%_35%,transparent_45%,rgb(10_11_13/0.65))]" />
      {/* O menu do topo tem de se ler, mesmo sobre um céu claro. */}
      {priority && <span className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-[#0a0b0d]/75 via-[#0a0b0d]/40 to-transparent" />}
      <span className="absolute inset-0 opacity-[0.16] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
    </div>
  );
}

/** Só a cor da fotografia, como luz numa parede. Usa a versão mais pequena da imagem. */
function LibraryGlow({ src, className }: { src: string; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <Image src={src} alt="" fill sizes="48px" className="scale-125 object-cover blur-2xl saturate-150 lg:blur-3xl" />
    </div>
  );
}
