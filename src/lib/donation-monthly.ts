/** Regras dos donativos mensais partilhadas entre a página e o servidor. */
export const MONTHLY_CONSENT_VERSION = 'donation-monthly-v1';
export const MONTHLY_MIN_CENTS = 100;
export const MONTHLY_MAX_CENTS = 500_000;
export const MONTHLY_PATH = { pt: '/donations/mensal', en: '/en/donations/monthly' } as const;

/** «no dia 16 de cada mês», já a contar com os meses mais curtos. */
export function monthlyDayLabel(isEn: boolean, date = new Date()) {
  const day = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', day: 'numeric' }).format(date));
  if (isEn) return `on day ${day} of each month${day > 28 ? ', or on the last day of shorter months' : ''}`;
  return `no dia ${day} de cada mês${day > 28 ? ', ou no último dia dos meses mais curtos' : ''}`;
}
