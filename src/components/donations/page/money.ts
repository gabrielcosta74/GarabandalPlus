export type Currency = 'EUR' | 'BRL' | 'USD';

/**
 * Moeda em que a pessoa escolhe o valor. A cobrança é sempre em euros:
 * `rate` é quanto vale 1 € nesta moeda.
 */
export type Unit = { currency: Currency; rate: number };

export const EUROS: Unit = { currency: 'EUR', rate: 1 };

/**
 * Valores redondos em cada moeda, escolhidos à mão e parecidos com os de euros.
 * Não são conversões: 1 000 € não aparece como R$ 6.147.
 */
export const PRESETS: Record<Currency, { once: readonly number[]; monthly: readonly number[] }> = {
    EUR: { once: [100, 250, 500, 1000, 2500, 5000], monthly: [25, 50, 100, 200, 300, 500] },
    USD: { once: [100, 250, 500, 1000, 2500, 5000], monthly: [25, 50, 100, 200, 300, 500] },
    BRL: { once: [500, 1500, 3000, 6000, 15000, 30000], monthly: [150, 300, 600, 1200, 1800, 3000] },
};

const EURO_STEPS = [5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 2000, 5000];

/** Paragens dos botões − e +. Qualquer outro valor escreve-se no número. */
export const STEPS: Record<Currency, readonly number[]> = {
    EUR: EURO_STEPS,
    USD: EURO_STEPS,
    BRL: [30, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 6000, 10000, 15000, 30000],
};

/** Lê o que a pessoa escreveu. «1.500» e «1,500» são mil e quinhentos, não um e meio. */
export function parseAmount(value: string): number {
    const plain = /^\d{1,3}([.,]\d{3})+$/.test(value) ? value.replace(/[.,]/g, '') : value.replace(',', '.');
    const parsed = Number(plain);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 0;
}

/** Euros a cobrar. A partir de 50 € fica um número inteiro; abaixo, ao cêntimo. 0 se não chegar a 1 €. */
export function toEuros(amount: number, { currency, rate }: Unit): number {
    if (currency === 'EUR') return amount;
    const euros = amount / rate;
    const rounded = euros >= 50 ? Math.round(euros) : Math.round(euros * 100) / 100;
    return rounded >= 1 ? rounded : 0;
}

/** Sem casas decimais quando o valor é inteiro: «50 €», «€50», «R$ 500», «$500». */
export function formatMoney(value: number, currency: Currency, isEn: boolean) {
    const locale = currency === 'BRL' ? 'pt-BR' : currency === 'USD' ? 'en-US' : isEn ? 'en-IE' : 'pt-PT';
    const decimals = Number.isInteger(value) ? 0 : 2;
    return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}
