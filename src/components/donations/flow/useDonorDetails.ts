import { useEffect, useState } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { formatPostalCode, resolveCountryMeta } from '../../../lib/country-utils';
import { fiscalBillingMissingFields } from '../../../lib/fiscal-billing';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { useCurrency } from '../../providers/CurrencyProvider';
import type { Details } from './types';

const STORAGE_KEY = 'garabandal.donor-details.v1';
const EMPTY: Details = { name: '', email: '', address: '', postalCode: '', city: '', country: '', taxIdRequested: false, nif: '' };

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** O que a pessoa já escreveu nesta aba (menos o NIF), para não repetir se o pagamento falhar. */
const readSaved = (): Partial<Details> => {
    try {
        const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || '{}') as Record<string, unknown>;
        return { name: text(saved.name), email: text(saved.email), address: text(saved.address), postalCode: text(saved.postalCode), city: text(saved.city), country: text(saved.country) };
    } catch {
        return {};
    }
};

export const rememberDetails = ({ name, email, address, postalCode, city, country }: Details) => {
    try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ name, email, address, postalCode, city, country }));
    } catch {
        // Sem armazenamento, a pessoa só volta a escrever.
    }
};

const LAST_KEY = 'garabandal.last-donation.v1';
export type LastDonation = { amount: number; firstName: string; email: string };

/** O que a pessoa acabou de mandar pagar nesta aba, para lhe agradecer pelo nome quando voltar. */
export const rememberDonation = (amount: number, { name, email }: Details) => {
    try {
        window.sessionStorage.setItem(LAST_KEY, JSON.stringify({ amount, firstName: name.trim().split(/\s+/)[0] ?? '', email: email.trim() }));
    } catch {
        // Sem armazenamento, o agradecimento fica sem nome.
    }
};

export const readLastDonation = (): LastDonation | null => {
    try {
        const saved = JSON.parse(window.sessionStorage.getItem(LAST_KEY) || 'null') as Record<string, unknown> | null;
        return saved && typeof saved.amount === 'number' ? { amount: saved.amount, firstName: text(saved.firstName), email: text(saved.email) } : null;
    } catch {
        return null;
    }
};

const keepFilled = (current: Details, incoming: Partial<Details>): Details => ({
    ...current,
    ...Object.fromEntries(Object.entries(incoming).filter(([key, value]) => value && !current[key as keyof Details])),
});

/** Dados para a fatura: conta do membro, depois o que ficou nesta aba, depois o país provável. */
export function useDonorDetails(isEn: boolean) {
    const { user } = useAuth();
    const { currency } = useCurrency();
    const [typed, setTyped] = useState<Details>(EMPTY);
    const likelyCountry = currency === 'BRL' ? 'BR' : currency === 'USD' || isEn ? 'US' : 'PT';

    useEffect(() => {
        setTyped((current) => keepFilled(current, readSaved()));
    }, []);

    useEffect(() => {
        if (!user) return;
        let active = true;
        supabaseBrowser
            .from('membros')
            .select('nome, email, nif, address, postal_code, city, country')
            .eq('id', user.id)
            .maybeSingle()
            .then(({ data }) => {
                if (!active) return;
                const country = resolveCountryMeta(data?.country)?.code || '';
                setTyped((current) => keepFilled(current, {
                    name: text(data?.nome),
                    email: text(data?.email) || text(user.email),
                    address: text(data?.address),
                    postalCode: formatPostalCode(text(data?.postal_code), country),
                    city: text(data?.city),
                    country,
                    nif: text(data?.nif),
                }));
            });
        return () => { active = false; };
    }, [user]);

    const details: Details = { ...typed, country: typed.country || likelyCountry };
    const complete = fiscalBillingMissingFields(details).length === 0;
    const update = (changes: Partial<Details>) => setTyped((current) => ({ ...current, ...changes }));

    return { details, complete, update };
}

const MONTHLY_CHECKOUT_KEY = 'garabandal.monthly-checkout.v1';

/** Marca que a pessoa saiu para pagar o mensal: no regresso, a confirmação aparece logo. */
export function rememberMonthlyCheckout() {
    try {
        window.sessionStorage.setItem(MONTHLY_CHECKOUT_KEY, '1');
    } catch {
        // Sem armazenamento, a confirmação abre só quando houver resposta.
    }
}

/** `true` uma só vez, ao voltar da página de pagamento. */
export function takeMonthlyCheckout() {
    try {
        const returned = window.sessionStorage.getItem(MONTHLY_CHECKOUT_KEY) === '1';
        window.sessionStorage.removeItem(MONTHLY_CHECKOUT_KEY);
        return returned;
    } catch {
        return false;
    }
}
