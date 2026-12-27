import { CreditCard, Landmark, PencilLine } from 'lucide-react';
import type { PaymentMethodKey } from '../../lib/payment-method';

const LOGOS: Partial<Record<PaymentMethodKey, [src: string, size: string]>> = {
  visa: ['/payment-icons/visa.svg', 'w-[31px]'],
  mastercard: ['/payment-icons/mastercard-mark.svg', 'w-[27px]'],
  mbway: ['/payment-icons/mbway-mark.svg', 'h-[23px]'],
  multibanco: ['/payment-icons/multibanco-mark.svg', 'h-[22px]'],
  pix: ['/payment-icons/pix-mark.png', 'h-[21px]'],
  reduniq: ['/payment-icons/reduniq.png', 'w-[37px]'],
};

/** Maçã da Apple Pay: Font Awesome Free, CC BY 4.0. */
function ApplePay() {
  return (
    <span className="flex items-center gap-[2px] text-[12.5px] font-semibold tracking-tight text-black">
      <svg viewBox="0 0 384 512" className="h-[13px] fill-current"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" /></svg>
      Pay
    </span>
  );
}

/** O logótipo do método, sempre na mesma moldura. O nome vem escrito ao lado. */
export default function PaymentMark({ method }: { method: PaymentMethodKey }) {
  const logo = LOGOS[method];
  const Icon = method === 'transfer' ? Landmark : method === 'manual' ? PencilLine : CreditCard;
  return (
    <span aria-hidden="true" className="flex h-8 w-[46px] shrink-0 items-center justify-center rounded-[7px] border border-line bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo ? <img src={logo[0]} alt="" className={logo[1]} /> : method === 'apple_pay' ? <ApplePay /> : <Icon className="h-[18px] w-[18px] text-muted" strokeWidth={1.75} />}
    </span>
  );
}
