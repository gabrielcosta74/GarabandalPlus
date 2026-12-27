"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

import { IconButton } from './ui';

export const VEIL = 'fixed inset-0 bg-[rgb(15_27_51/0.3)] transition-opacity duration-200 data-[closed]:opacity-0';
export const SLIDE = 'transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.3,1)] data-[closed]:translate-x-full motion-reduce:transition-none';

/** Slides in from the right over the page, which stays where it was. */
export default function SidePanel({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-50">
      <DialogBackdrop transition className={VEIL} />
      <div className="fixed inset-0 flex justify-end">
        <DialogPanel transition className={`lg-float h-full w-full max-w-[480px] overflow-y-auto px-5 pb-10 pt-5 sm:px-8 ${SLIDE}`}>
          <div className="flex justify-end"><IconButton label="Fechar" className="-mr-2" onClick={onClose}><X className="h-5 w-5" aria-hidden /></IconButton></div>
          <DialogTitle className="mt-1 text-[32px] font-bold leading-tight tracking-[-0.035em] text-zinc-900">{title}</DialogTitle>
          {children}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
