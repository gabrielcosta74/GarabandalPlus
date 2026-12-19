import { useMemo, type InputHTMLAttributes, type ReactNode } from 'react';
import { getPostalInputMode, listCountryOptions, resolveCountryMeta } from '../../../lib/country-utils';
import type { FiscalBillingField } from '../../../lib/fiscal-billing';
import type { FlowCopy } from './copy';
import type { DetailField, Details } from './types';
import styles from './flow.module.css';

type StepProps = {
    copy: FlowCopy;
    formId: string;
    details: Details;
    invalid: FiscalBillingField[];
    onChange: (field: DetailField, value: string) => void;
};

function Field({ id, label, error, children }: { id: string; label: string; error: string | null; children: ReactNode }) {
    return (
        <div>
            <label htmlFor={id} className="mb-2 block text-base font-semibold tracking-[-0.01em]">{label}</label>
            <div className="text-lg">{children}</div>
            {error && <p id={`${id}-error`} className="mt-2 text-[15px] font-medium text-red-700">{error}</p>}
        </div>
    );
}

const taxIdLabel = (country: string, fallback: string) => (country === 'BR' ? 'CPF' : country === 'PT' ? 'NIF' : fallback);

function useTextField({ formId, details, invalid, onChange }: StepProps) {
    return function textField(field: Exclude<DetailField, 'country'>, label: string, error: string, props: InputHTMLAttributes<HTMLInputElement>) {
        const id = `${formId}-${field}`;
        const wrong = invalid.includes(field);
        return (
            <Field id={id} label={label} error={wrong ? error : null}>
                <input
                    id={id}
                    value={details[field]}
                    onChange={(event) => onChange(field, event.target.value)}
                    aria-invalid={wrong}
                    aria-describedby={wrong ? `${id}-error` : undefined}
                    enterKeyHint="next"
                    className={styles.input}
                    {...props}
                />
            </Field>
        );
    };
}

export function PersonStep(props: StepProps) {
    const { copy } = props;
    const textField = useTextField(props);
    return (
        <div className="space-y-5">
            {textField('name', copy.person.name, copy.errors.name, { autoComplete: 'name', autoCapitalize: 'words' })}
            {textField('email', copy.person.email, copy.errors.email, { type: 'email', inputMode: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false })}
        </div>
    );
}

export function AddressStep({ isEn, onTaxId, ...props }: StepProps & { isEn: boolean; onTaxId: (requested: boolean) => void }) {
    const { copy, details, formId, invalid, onChange } = props;
    const textField = useTextField(props);
    const countries = useMemo(() => listCountryOptions(isEn ? 'en' : 'pt-PT'), [isEn]);
    const taxLabel = taxIdLabel(details.country, copy.address.taxLabel);

    return (
        <div className="space-y-5">
            <Field id={`${formId}-country`} label={copy.address.country} error={invalid.includes('country') ? copy.errors.country : null}>
                <select id={`${formId}-country`} value={details.country} onChange={(event) => onChange('country', event.target.value)} autoComplete="country" className={`${styles.input} ${styles.select}`}>
                    {countries.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
            </Field>
            {textField('address', copy.address.address, copy.errors.address, { autoComplete: 'street-address' })}
            <div className="grid grid-cols-2 items-start gap-4">
                {textField('postalCode', copy.address.postalCode, copy.errors.postalCode, {
                    autoComplete: 'postal-code',
                    inputMode: getPostalInputMode(details.country) as 'text' | 'numeric',
                    placeholder: resolveCountryMeta(details.country)?.postalPlaceholder,
                })}
                {textField('city', copy.address.city, copy.errors.city, { autoComplete: 'address-level2' })}
            </div>
            <label className="flex min-h-12 cursor-pointer items-center gap-3.5 text-[17px]">
                <input type="checkbox" checked={details.taxIdRequested} onChange={(event) => onTaxId(event.target.checked)} className="h-6 w-6 shrink-0 cursor-pointer accent-brand" />
                {copy.address.taxToggle(taxLabel)}
            </label>
            {details.taxIdRequested && textField('nif', taxLabel === copy.address.taxLabel && isEn ? 'Tax number' : taxLabel, copy.errors.nif(taxLabel), { inputMode: 'numeric', autoComplete: 'off' })}
        </div>
    );
}
