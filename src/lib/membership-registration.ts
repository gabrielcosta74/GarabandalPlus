import {
    normalizePhone,
    resolveCountryMeta,
    validatePhone,
    validatePostalCode,
    withCountryPrefix,
} from './country-utils';
import { isValidFiscalTaxId, normalizeFiscalTaxId } from './fiscal-billing';

export const membershipTaxIdInputPattern = /^[0-9 .-]*$/;

export const isValidMembershipTaxId = (value: string, country: string) => {
    const raw = value.trim();
    if (!raw) return true;
    const digits = normalizeFiscalTaxId(raw);
    return membershipTaxIdInputPattern.test(raw)
        && raw.replace(/\D/g, '').length <= 15
        && Boolean(digits && !/^(\d)\1+$/.test(digits) && isValidFiscalTaxId(digits, country));
};

export const isValidMembershipCity = (city: string) => /\p{L}/u.test(city);

export const isValidMembershipPostalCode = (country: string, postalCode: string) =>
    /\d/.test(postalCode) && validatePostalCode(country, postalCode);

export const normalizeMembershipPhone = (value: string, country: string) =>
    withCountryPrefix(normalizePhone(value), country).replace(/ /g, '');

export const isValidMembershipPhone = (value: string, country: string) => {
    if (!/^(?:\+|00)?[\d ().-]+$/.test(value.trim())) return false;
    const phone = normalizeMembershipPhone(value, country);
    const prefix = resolveCountryMeta(country)?.phonePrefix;
    return /^\+[1-9]\d+$/.test(phone) && validatePhone(phone, prefix && phone.startsWith(prefix) ? country : undefined);
};
