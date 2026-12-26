'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { isArticlePath } from './header-surface';

/**
 * Diz se a barra está por cima da fotografia que abre um artigo. Antes de a página
 * carregar decide-se pelo endereço, para a barra não piscar; depois manda o que lá está.
 */
export function useOnArticleOpening() {
  const pathname = usePathname();
  const [state, setState] = useState<{ pathname: string | null; over: boolean } | null>(null);

  useEffect(() => {
    const update = () => {
      const opening = document.querySelector('[data-article-opening]');
      const over = !!opening && opening.getBoundingClientRect().bottom > 88;
      setState((previous) => (previous?.pathname === pathname && previous.over === over ? previous : { pathname, over }));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [pathname]);

  return state?.pathname === pathname ? state.over : isArticlePath(pathname);
}
