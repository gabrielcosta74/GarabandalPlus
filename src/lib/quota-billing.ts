import { resolveCountryMeta } from './country-utils';
import { isValidMembershipCity, isValidMembershipPostalCode } from './membership-registration';

export type QuotaBilling = {
  country?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
};
export type QuotaBillingField = keyof QuotaBilling;

/** O que falta no perfil para a fatura da quota poder sair sozinha. */
export function missingQuotaBilling(member: QuotaBilling): QuotaBillingField[] {
  const missing: QuotaBillingField[] = [];
  if (!resolveCountryMeta(member.country || null)?.code) missing.push('country');
  if (!member.address?.trim()) missing.push('address');
  if (!member.postal_code?.trim()) missing.push('postal_code');
  if (!member.city?.trim()) missing.push('city');
  return missing;
}

/** Só se confere o que a pessoa acabou de escrever: o resto do perfil nunca impede o pagamento. */
export function invalidQuotaBilling(values: QuotaBilling, asked: QuotaBillingField[]): QuotaBillingField | null {
  return asked.find((field) => {
    const value = values[field]?.trim() || '';
    if (!value) return true;
    if (field === 'city') return !isValidMembershipCity(value);
    if (field === 'postal_code') return !isValidMembershipPostalCode(values.country || '', value);
    return false;
  }) ?? null;
}
