import { useState } from 'react';
import { useCurrency } from '../../providers/CurrencyProvider';
import { EUROS, type Unit } from '../page/money';

/**
 * Quem está na Europa dá em euros, mesmo com o telemóvel em português do Brasil
 * ou inglês americano. Uma moeda escolhida à mão no site conta sempre.
 */
const defaultsToEuros = () => {
    try {
        if (window.localStorage.getItem('gplus_preferred_currency')) return false;
    } catch {
        // Sem armazenamento, decide só o fuso horário.
    }
    return /^(Europe\/|Atlantic\/(Madeira|Azores|Canary))/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
};

/** A moeda em que se escolhe o valor. Enquanto o câmbio não chega, são euros. */
export function useDonationUnit() {
    const { currency, exchangeRate } = useCurrency();
    const [choice, setChoice] = useState<'euros' | 'local' | null>(null);
    const local: Unit | null = currency !== 'EUR' && exchangeRate ? { currency, rate: exchangeRate } : null;
    const useLocal = local && (choice ? choice === 'local' : !defaultsToEuros());

    return { unit: useLocal ? local : EUROS, local, setChoice };
}
