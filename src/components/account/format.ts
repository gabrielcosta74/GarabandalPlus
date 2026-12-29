import { parseCivilDate } from '../../lib/utils';
import { resolvePaymentMethod, type PaymentMethodInfo } from '../../lib/payment-method';

const lang = (isEn: boolean) => (isEn ? 'en-GB' : 'pt-PT');

export const money = (value: number, isEn: boolean, currency = 'EUR') =>
    new Intl.NumberFormat(lang(isEn), { style: 'currency', currency }).format(value);

const day = (date: Date, isEn: boolean) =>
    Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(lang(isEn), { day: 'numeric', month: 'long', year: 'numeric' });

/** Um instante (com hora). */
export const longDate = (value: string, isEn: boolean) => day(new Date(value), isEn);
/** Um dia do calendário, sem fuso. */
export const civilDate = (value: string, isEn: boolean) => day(parseCivilDate(value), isEn);

/** O nome do método, ou `null` quando não se sabe ao certo. */
export const methodName = (input: Parameters<typeof resolvePaymentMethod>[0], isEn: boolean) => {
    const method: PaymentMethodInfo = resolvePaymentMethod(input);
    if (['other', 'manual', 'reduniq'].includes(method.key)) return null;
    if (isEn && method.key === 'transfer') return 'Transfer';
    if (isEn && method.key === 'card') return 'Card';
    return method.label;
};
