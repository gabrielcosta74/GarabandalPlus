/* eslint-disable @next/next/no-img-element */
type Logo = { src: string; name: string; size: string; text?: string };

const METHODS = {
    mbway: { src: '/payment-icons/mbway.svg', name: 'MB WAY', size: 'h-9 -mx-1.5' },
    multibanco: { src: '/payment-icons/multibanco.svg', name: 'Multibanco', size: 'h-11 -mx-1.5' },
    // O logótipo oficial tem letra cinzenta fina que não se lê neste tamanho.
    pix: { src: '/payment-icons/pix-mark.png', name: '', size: 'h-6', text: 'Pix' },
    visa: { src: '/payment-icons/visa.svg', name: 'Visa', size: 'h-4' },
    mastercard: { src: '/payment-icons/mastercard-mark.svg', name: 'Mastercard', size: 'h-6' },
} satisfies Record<string, Logo>;

export type Method = keyof typeof METHODS;

export default function PaymentMethods({ methods, label, className = '' }: { methods: Method[]; label: string; className?: string }) {
    return (
        <ul aria-label={label} className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${className}`}>
            {methods.map((key) => {
                const logo: Logo = METHODS[key];
                return (
                    <li key={key} className="flex h-8 items-center gap-1.5">
                        <img src={logo.src} alt={logo.name} className={`${logo.size} w-auto max-w-none`} />
                        {logo.text && <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink">{logo.text}</span>}
                    </li>
                );
            })}
        </ul>
    );
}
