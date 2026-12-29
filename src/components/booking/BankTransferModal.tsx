"use client";

import { Check, Copy, Upload } from 'lucide-react';
import { useState } from 'react';
import { useLocale } from '../../contexts/LocaleContext';
import BookingSheet from './BookingSheet';
import s from './sheet.module.css';

interface BankTransferModalProps {
    isOpen: boolean;
    onClose: () => void;
    totalAmount: string | number; // Formatted amount or number
    formattedTotal?: string; // Explicit formatted string override
    iban: string;
    beneficiaryName?: string;
    bankName?: string;
    bicSwift?: string;
    addressStreet?: string;
    addressPostalCode?: string;
    addressCity?: string;
    addressCountry?: string;
    referenceNote?: string;
    supportEmail?: string;
    onUploadClick: () => void;
}

export default function BankTransferModal({
    isOpen,
    onClose,
    totalAmount,
    formattedTotal,
    iban,
    beneficiaryName,
    bankName,
    bicSwift,
    addressStreet,
    addressPostalCode,
    addressCity,
    addressCountry,
    referenceNote,
    supportEmail,
    onUploadClick,
}: BankTransferModalProps) {
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const [copied, setCopied] = useState<string | null>(null);

    const copy = (key: string, value: string) => {
        navigator.clipboard.writeText(value).then(() => {
            setCopied(key);
            setTimeout(() => setCopied((current) => (current === key ? null : current)), 2000);
        }, () => undefined);
    };

    const amount = formattedTotal || `${totalAmount}€`;
    const address = [addressStreet, [addressPostalCode, addressCity].filter(Boolean).join(' '), addressCountry]
        .filter((part) => part && part.trim().length > 0)
        .join(', ');
    const rows: { key: string; label: string; value?: string; big?: boolean; copies?: string }[] = [
        { key: 'amount', label: isEn ? 'Amount' : 'Valor', value: amount, big: true, copies: amount.replace(/[^\d,.]/g, '') },
        { key: 'iban', label: 'IBAN', value: iban, big: true, copies: iban },
        { key: 'name', label: isEn ? 'Account name' : 'Em nome de', value: beneficiaryName, copies: beneficiaryName },
        { key: 'bic', label: 'BIC/SWIFT', value: bicSwift, copies: bicSwift },
        { key: 'reference', label: isEn ? 'Reference' : 'Referência', value: referenceNote },
        { key: 'bank', label: isEn ? 'Bank' : 'Banco', value: bankName },
        { key: 'address', label: isEn ? 'Address' : 'Morada', value: address },
        { key: 'support', label: isEn ? 'Contact' : 'Contacto', value: supportEmail },
    ];

    return (
        <BookingSheet
            open={isOpen}
            onClose={onClose}
            isEn={isEn}
            title={isEn ? 'Bank transfer' : 'Transferência'}
            intro={isEn ? 'Transfer the exact amount and send us the receipt here.' : 'Transfere o valor exato e envia-nos aqui o comprovativo.'}
            foot={(
                <button type="button" className={s.solid} onClick={() => { onClose(); onUploadClick(); }}>
                    <Upload size={19} />
                    {isEn ? 'Send the receipt' : 'Enviar comprovativo'}
                </button>
            )}
        >
            <dl className={s.facts}>
                {rows.filter((row) => row.value).map((row) => (
                    <div key={row.key}>
                        <div>
                            <dt>{row.label}</dt>
                            <dd data-big={row.big}>{row.value}</dd>
                        </div>
                        {row.copies && (
                            <button type="button" className={s.copy} data-done={copied === row.key} onClick={() => copy(row.key, row.copies!)} aria-label={`${isEn ? 'Copy' : 'Copiar'} ${row.label}`}>
                                {copied === row.key ? <Check size={16} strokeWidth={3} /> : <Copy size={16} />}
                                {copied === row.key ? (isEn ? 'Copied' : 'Copiado') : (isEn ? 'Copy' : 'Copiar')}
                            </button>
                        )}
                    </div>
                ))}
            </dl>
            <p className={s.note}>
                {isEn
                    ? 'We only know about the transfer once you send the receipt (PDF or photo).'
                    : 'Só ficamos a saber da transferência quando enviares o comprovativo (PDF ou foto).'}
            </p>
        </BookingSheet>
    );
}
