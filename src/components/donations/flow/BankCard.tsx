import { useId } from 'react';

/** Cartão bancário em miniatura: diz «só com cartão» antes de se ler. */
export function BankCard({ className }: { className?: string }) {
    const id = useId();
    return (
        <svg viewBox="0 0 64 42" className={className} aria-hidden>
            <defs>
                <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#7ea0ff" />
                    <stop offset="0.5" stopColor="#3563e9" />
                    <stop offset="1" stopColor="#2342b5" />
                </linearGradient>
            </defs>
            <rect width="64" height="42" rx="6.5" fill={`url(#${id})`} />
            <path d="M0 42V34C16 34 36 24 44 0h13.5a6.5 6.5 0 0 1 6.5 6.5v29a6.5 6.5 0 0 1-6.5 6.5z" fill="#fff" fillOpacity="0.1" />
            <rect x="0.5" y="0.5" width="63" height="41" rx="6" fill="none" stroke="#fff" strokeOpacity="0.5" />
            {/* chip */}
            <rect x="7" y="13" width="11" height="8.5" rx="2" fill="#fff" fillOpacity="0.92" />
            <path d="M7 17.25h3.5M14.5 17.25H18M10.5 13v8.5M14.5 13v8.5" stroke="#2342b5" strokeOpacity="0.45" strokeWidth="0.8" />
            {/* sem contacto */}
            <path d="M22.5 14.7a4.6 4.6 0 0 1 0 5.1M25.2 13.2a7.6 7.6 0 0 1 0 8.1" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.3" strokeLinecap="round" />
            {/* número */}
            <path d="M7.5 32h8M19 32h8M30.5 32h8M42 32h8" stroke="#fff" strokeOpacity="0.8" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.01 2.6" />
        </svg>
    );
}
