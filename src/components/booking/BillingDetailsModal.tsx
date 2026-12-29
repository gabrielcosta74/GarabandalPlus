"use client";

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';

import {
  fiscalBillingErrorMessage,
  fiscalBillingMissingFields,
  normalizeFiscalBilling,
  type FiscalBillingDetails,
} from '../../lib/fiscal-billing';
import {
  formatPostalCode,
  getPostalInputMode,
  listCountryOptions,
  resolveCountryMeta,
} from '../../lib/country-utils';
import BookingSheet from './BookingSheet';
import s from './sheet.module.css';

type BillingDetailsModalProps = {
  isOpen: boolean;
  isEnglish: boolean;
  initialValue: FiscalBillingDetails | null;
  submitting?: boolean;
  description?: string;
  /** Defaults to "Confirm and continue", which only fits the pay/upload flows. */
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (billing: FiscalBillingDetails) => void;
};

const EMPTY_BILLING: FiscalBillingDetails = {
  name: '',
  email: '',
  address: '',
  postalCode: '',
  city: '',
  country: '',
  taxIdRequested: false,
  nif: null,
};

export default function BillingDetailsModal({
  isOpen,
  isEnglish,
  initialValue,
  submitting = false,
  description,
  confirmLabel,
  onClose,
  onConfirm,
}: BillingDetailsModalProps) {
  const [form, setForm] = useState<FiscalBillingDetails>(EMPTY_BILLING);
  const [error, setError] = useState<string | null>(null);
  const countryOptions = useMemo(
    () => listCountryOptions(isEnglish ? 'en' : 'pt-PT'),
    [isEnglish],
  );
  const countryMeta = useMemo(
    () => resolveCountryMeta(form.country),
    [form.country],
  );
  const taxLabel = form.country === 'BR'
    ? 'CPF'
    : form.country === 'PT'
      ? 'NIF'
      : isEnglish ? 'Tax ID' : 'NIF/CPF';

  useEffect(() => {
    if (!isOpen) return;
    setForm(initialValue || EMPTY_BILLING);
    setError(null);
  }, [initialValue, isOpen]);

  const update = <K extends keyof FiscalBillingDetails>(
    key: K,
    value: FiscalBillingDetails[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const handleConfirm = () => {
    const normalized = normalizeFiscalBilling(form);
    const missing = fiscalBillingMissingFields(normalized);
    if (missing.length > 0) {
      setError(fiscalBillingErrorMessage(missing, isEnglish, normalized.country));
      return;
    }
    onConfirm(normalized);
  };

  return (
    <BookingSheet
      open={isOpen}
      onClose={onClose}
      isEn={isEnglish}
      title={isEnglish ? 'Invoice details' : 'Dados da fatura'}
      intro={description || (isEnglish
        ? 'The invoice-receipt is always issued to the booking holder.'
        : 'A Fatura‑Recibo é sempre emitida ao titular da reserva.')}
      foot={(
        <button type="button" className={s.solid} onClick={handleConfirm} disabled={submitting}>
          {submitting && <Loader2 size={19} className="animate-spin" />}
          {confirmLabel || (isEnglish ? 'Confirm and continue' : 'Confirmar e continuar')}
        </button>
      )}
    >
      <div className={s.fields}>
        <label className={`${s.field} ${s.wide}`}>
          <span>{isEnglish ? 'Full name' : 'Nome completo'}</span>
          <input value={form.name} onChange={(event) => update('name', event.target.value)} autoComplete="name" />
        </label>
        <label className={`${s.field} ${s.wide}`}>
          <span>Email</span>
          <input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} autoComplete="email" />
        </label>
        <label className={`${s.field} ${s.wide}`}>
          <span>{isEnglish ? 'Billing address' : 'Morada'}</span>
          <input value={form.address} onChange={(event) => update('address', event.target.value)} autoComplete="street-address" />
        </label>
        <label className={s.field}>
          <span>{isEnglish ? 'Postal code' : 'Código postal'}</span>
          <input
            value={form.postalCode}
            onChange={(event) => update('postalCode', formatPostalCode(event.target.value, form.country))}
            inputMode={getPostalInputMode(form.country)}
            autoComplete="postal-code"
            placeholder={countryMeta?.postalPlaceholder}
          />
        </label>
        <label className={s.field}>
          <span>{isEnglish ? 'City' : 'Cidade'}</span>
          <input value={form.city} onChange={(event) => update('city', event.target.value)} autoComplete="address-level2" />
        </label>
        <label className={`${s.field} ${s.wide}`}>
          <span>{isEnglish ? 'Country' : 'País'}</span>
          <select
            value={form.country}
            onChange={(event) => {
              update('country', event.target.value);
              update('postalCode', '');
            }}
            autoComplete="country"
          >
            <option value="">{isEnglish ? 'Select country' : 'Seleciona o país'}</option>
            {countryOptions.map((country) => (
              <option key={country.code} value={country.code}>{country.label}</option>
            ))}
          </select>
        </label>
      </div>

      <label className={s.switch}>
        <span>
          <b>{isEnglish ? 'Include NIF/CPF on the invoice' : 'Incluir NIF/CPF na fatura'}</b>
          <small>
            {isEnglish
              ? 'Optional. Without it, the invoice-receipt is issued as Final Consumer.'
              : 'Opcional. Sem contribuinte, a Fatura‑Recibo é emitida a Consumidor final.'}
          </small>
        </span>
        <input type="checkbox" checked={form.taxIdRequested} onChange={(event) => update('taxIdRequested', event.target.checked)} />
      </label>
      {form.taxIdRequested && (
        <label className={s.field}>
          <span>{taxLabel}</span>
          <input value={form.nif || ''} onChange={(event) => update('nif', event.target.value)} inputMode="numeric" autoComplete="off" />
        </label>
      )}
      {error && <p role="alert" className={s.problem}>{error}</p>}
    </BookingSheet>
  );
}
