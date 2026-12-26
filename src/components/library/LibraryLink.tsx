'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { trackSiteEvent } from '../../lib/site-tracker';

/** Ligação que regista de que parte da página veio o toque. Na biblioteca o acontecimento é sempre o mesmo; o início usa o seu. */
export function LibraryLink({ area, event = 'library_clicked', onClick, ...props }: ComponentProps<typeof Link> & { area: string; event?: 'library_clicked' | 'home_clicked' }) {
  return (
    <Link
      {...props}
      onClick={(click) => {
        trackSiteEvent(event, { area, target: String(props.href) });
        onClick?.(click);
      }}
    />
  );
}
