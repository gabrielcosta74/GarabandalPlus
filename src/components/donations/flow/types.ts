export type Frequency = 'once' | 'monthly';

export type StepName = 'amount' | 'person' | 'address' | 'payment' | 'transfer' | 'proof' | 'done';

export type Details = {
    name: string;
    email: string;
    address: string;
    postalCode: string;
    city: string;
    country: string;
    taxIdRequested: boolean;
    nif: string;
};

export type DetailField = Exclude<keyof Details, 'taxIdRequested'>;

/**
 * «Uma vez» ou «Todos os meses». Em desenvolvimento aparece sempre, e atenção:
 * cobra a sério. Ao público, só com esta variável a `1` (e depois de um novo
 * build). O servidor usa a mesma. Ver docs/DONATIVOS_MENSAIS.md.
 */
export const MONTHLY_VISIBLE =
    process.env.NEXT_PUBLIC_DONATION_MONTHLY_ENABLED === '1' || process.env.NODE_ENV === 'development';
