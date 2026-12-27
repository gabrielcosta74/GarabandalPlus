/** Regras dos donativos mensais partilhadas entre a página e o servidor. */
export const MONTHLY_CONSENT_VERSION = 'donation-monthly-v1';
export const MONTHLY_MIN_CENTS = 100;
export const MONTHLY_MAX_CENTS = 500_000;
export const MONTHLY_PATH = { pt: '/donations/mensal', en: '/en/donations/monthly' } as const;

export type MonthlyCardInfo = { brand: string | null; suffix: string | null; expires: string | null } | null;

/** «Mastercard final 2270»; `null` se a Reduniq não disse qual é o cartão. */
export function monthlyCardName(card: MonthlyCardInfo) {
  if (!card?.suffix) return null;
  const brand = card.brand ? card.brand[0].toUpperCase() + card.brand.slice(1).toLowerCase() : 'Cartão';
  return `${brand} final ${card.suffix}`;
}

/** «no dia 16 de cada mês», já a contar com os meses mais curtos. */
export function monthlyDayLabel(isEn: boolean, date = new Date()) {
  const day = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', day: 'numeric' }).format(date));
  if (isEn) return `on day ${day} of each month${day > 28 ? ', or on the last day of shorter months' : ''}`;
  return `no dia ${day} de cada mês${day > 28 ? ', ou no último dia dos meses mais curtos' : ''}`;
}

/** Dia da cobrança seguinte, «2027-01-27»: a mesma conta de `billingQuote`, que só corre no servidor. */
export function nextMonthlyDate(date = new Date()) {
  const [year, month, day] = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date).split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(lastDay, day))).toISOString().slice(0, 10);
}
