"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { post, type Address } from './mail-api';
import { cx } from './mail-style';

/** Fotografias por email. Chegam depois da lista e nunca a atrasam. */
export const Photos = createContext<Record<string, string>>({});

const OURS = '@apostoladodegarabandal.com';
const clean = (address: string) => address.trim().toLowerCase();

const initials = ({ name, address }: Address) => {
    const words = (name || address.split('@')[0]).split(/[\s._-]+/).filter((word) => /^\p{L}/u.test(word));
    const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || address || '?').slice(0, 1);
    return letters.toUpperCase();
};

/** Pede as fotografias dos endereços novos, uma vez cada um. */
export function usePhotos(people: Address[]) {
    const [photos, setPhotos] = useState<Record<string, string>>({});
    const asked = useRef(new Set<string>());
    const key = useMemo(() => [...new Set(people.map((p) => clean(p.address)))].filter((a) => a && !a.endsWith(OURS)).sort().join(' '), [people]);
    useEffect(() => {
        const emails = key.split(' ').filter((email) => email && !asked.current.has(email));
        if (!emails.length) return;
        emails.forEach((email) => asked.current.add(email));
        post({ action: 'photos', emails })
            .then((data) => setPhotos((prev) => ({ ...prev, ...data.photos })))
            // Sem fotografias ficam as iniciais; volta a tentar no próximo carregamento.
            .catch(() => emails.forEach((email) => asked.current.delete(email)));
    }, [key]);
    return photos;
}

export default function Avatar({ person, large, photo: given }: { person?: Address; large?: boolean; photo?: string }) {
    const photos = useContext(Photos);
    const [broken, setBroken] = useState('');
    const address = clean(person?.address || '');
    const found = address.endsWith(OURS) ? '/apple-touch-icon.png' : given || photos[address];
    // A Google manda uma imagem minúscula se não se pedir um tamanho.
    const photo = found?.replace(/=s\d+-c$/, '=s128-c');
    return (
        <span aria-hidden className={cx('relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#e9edf4] font-bold text-ink-soft', large ? 'h-12 w-12 text-[15px]' : 'h-9 w-9 text-[12.5px]')}>
            {person ? initials(person) : '?'}
            {photo && photo !== broken && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(photo)} className="absolute inset-0 h-full w-full object-cover" />
            )}
        </span>
    );
}
