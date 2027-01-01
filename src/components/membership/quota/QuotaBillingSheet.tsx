"use client";

import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { useSiteLocale } from '../../../contexts/LocaleContext';
import { formatPostalCode, getPostalInputMode, listCountryOptions, resolveCountryMeta } from '../../../lib/country-utils';
import { invalidQuotaBilling, type QuotaBilling, type QuotaBillingField } from '../../../lib/quota-billing';
import BookingSheet from '../../booking/BookingSheet';
import sheet from '../../booking/sheet.module.css';

const countries = listCountryOptions();

/** Pede só o que falta no perfil para a fatura da quota, e segue para o pagamento. */
export default function QuotaBillingSheet({ isEn, member, fields, onClose, onSave }: {
    isEn: boolean;
    member: QuotaBilling;
    fields: QuotaBillingField[];
    onClose: () => void;
    /** Guarda no perfil e abre o pagamento. Devolve o erro, se houver. */
    onSave: (values: QuotaBilling) => Promise<string | null>;
}) {
    const isEs = useSiteLocale().locale === 'es';
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    const [values, setValues] = useState<QuotaBilling>({
        country: resolveCountryMeta(member.country || null)?.code || '',
        address: member.address || '',
        postal_code: member.postal_code || '',
        city: member.city || '',
    });
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const country = resolveCountryMeta(values.country || null);
    const set = (field: QuotaBillingField, value: string) => setValues((current) => ({ ...current, [field]: value }));

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const invalid = invalidQuotaBilling(values, fields);
        if (invalid) {
            setProblem({
                country: t('Escolhe o país.', 'Choose your country.', 'Elige el país.'),
                address: t('Escreve a rua e o número.', 'Enter your street and number.', 'Escribe la calle y el número.'),
                postal_code: t('Confirma o código postal.', 'Check your postal code.', 'Revisa el código postal.'),
                city: t('Escreve a tua cidade.', 'Enter your city.', 'Escribe tu ciudad.'),
            }[invalid]);
            return;
        }
        setSaving(true);
        setProblem(null);
        const failed = await onSave(Object.fromEntries(fields.map((field) => [field, values[field]?.trim()])));
        if (failed) {
            setProblem(failed);
            setSaving(false);
        }
    };

    return (
        <BookingSheet
            open
            onClose={onClose}
            isEn={isEn}
            title={t('Dados para a fatura', 'Invoice details', 'Datos para la factura')}
            intro={t('Completa o que falta. Fica guardado na tua conta.', 'Please add what is missing. We will save it in your account.', 'Completa lo que falta. Lo guardaremos en tu cuenta.')}
            foot={(
                <>
                    {problem && <p role="alert" className={sheet.problem} style={{ margin: '0 0 12px' }}>{problem}</p>}
                    <button type="submit" form="quota-billing" className={sheet.solid} disabled={saving}>
                        {saving && <Loader2 size={19} className="animate-spin" />}{t('Guardar e pagar', 'Save and pay', 'Guardar y pagar')}
                    </button>
                </>
            )}
        >
            <form id="quota-billing" className={sheet.fields} onSubmit={submit} noValidate>
                {fields.includes('country') && (
                    <label className={`${sheet.field} ${sheet.wide}`}>
                        <span>{t('País', 'Country', 'País')}</span>
                        <select value={values.country || ''} onChange={(event) => set('country', event.target.value)} autoComplete="country">
                            <option value="">{t('Escolhe o país', 'Choose a country', 'Elige el país')}</option>
                            {countries.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
                        </select>
                    </label>
                )}
                {fields.includes('address') && (
                    <label className={`${sheet.field} ${sheet.wide}`}>
                        <span>{t('Rua e número', 'Street and number', 'Calle y número')}</span>
                        <input value={values.address || ''} onChange={(event) => set('address', event.target.value)} autoComplete="street-address" />
                    </label>
                )}
                {fields.includes('postal_code') && (
                    <label className={`${sheet.field} ${fields.includes('city') ? '' : sheet.wide}`}>
                        <span>{country?.code === 'BR' ? 'CEP' : t('Código postal', 'Postal code', 'Código postal')}</span>
                        <input
                            value={values.postal_code || ''}
                            onChange={(event) => set('postal_code', formatPostalCode(event.target.value, values.country || ''))}
                            inputMode={getPostalInputMode(values.country || '')}
                            placeholder={country?.postalPlaceholder}
                            autoComplete="postal-code"
                        />
                    </label>
                )}
                {fields.includes('city') && (
                    <label className={`${sheet.field} ${fields.includes('postal_code') ? '' : sheet.wide}`}>
                        <span>{t('Cidade', 'City', 'Ciudad')}</span>
                        <input value={values.city || ''} onChange={(event) => set('city', event.target.value)} autoComplete="address-level2" />
                    </label>
                )}
            </form>
        </BookingSheet>
    );
}
