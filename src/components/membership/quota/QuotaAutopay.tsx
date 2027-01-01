"use client";

import { useState } from 'react';
import { AlertCircle, Loader2, Lock, RefreshCw } from 'lucide-react';
import type { QuotaAutopayView } from '../../../lib/quota-autopay-view';
import { cardName } from '../../booking/Autopay';
import BookingSheet from '../../booking/BookingSheet';
import card from '../../booking/autopay.module.css';
import base from '../../booking/booking.module.css';
import sheet from '../../booking/sheet.module.css';
import { BankCard } from '../../donations/flow/BankCard';
import s from './autopay.module.css';

type Locale = 'pt' | 'en' | 'es';
type Active = Extract<QuotaAutopayView, { status: 'active' }>;

const words = (locale: Locale) => {
  const tag = { pt: 'pt-PT', en: 'en-GB', es: 'es-ES' }[locale];
  return {
    t: (pt: string, en: string, es: string) => ({ pt, en, es })[locale],
    money: (value: number) => new Intl.NumberFormat(tag, { style: 'currency', currency: 'EUR' }).format(value),
    day: (date: string) => new Date(date).toLocaleDateString(tag, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
};

/** O que se aceita ao pagar a quota com cartão: o valor, o dia e que se pode cancelar têm de estar à vista antes de pagar. */
export function QuotaAutopayTerms({ locale, amount, nextOn }: {
  locale: Locale;
  /** O que sai em cada ano, já com a taxa. */
  amount: number;
  nextOn: string;
}) {
  const { t, money, day } = words(locale);
  return (
    <div className={s.terms}>
      <RefreshCw size={18} aria-hidden="true" />
      <p>
        <b>{t('Renova automaticamente', 'Renews automatically', 'Se renueva automáticamente')}</b>
        {t(
          `${money(amount)} todos os anos, a partir de ${day(nextOn)}. Cancelas quando quiseres.`,
          `${money(amount)} every year, from ${day(nextOn)}. Cancel at any time.`,
          `${money(amount)} todos los años, a partir del ${day(nextOn)}. Cancelas cuando quieras.`,
        )}
      </p>
    </div>
  );
}

/** O pedido para desligar está feito, mas a Reduniq ainda não confirmou: pagar agora podia sair a dobrar. */
export function QuotaAutopayStopping({ locale }: { locale: Locale }) {
  const { t } = words(locale);
  return (
    <section className={`${base.pay} ${card.status}`} role="status">
      <h2>{t('Estamos a cancelar', 'Cancelling', 'Lo estamos cancelando')}</h2>
      <p>{t(
        'Falta a confirmação da Reduniq. Não precisas de pedir outra vez: avisamos por email quando estiver cancelada.',
        'We are waiting for Reduniq to confirm. There is no need to ask again: we will email you once it is cancelled.',
        'Falta la confirmación de Reduniq. No hace falta que lo pidas otra vez: te avisaremos por correo cuando esté cancelada.',
      )}</p>
    </section>
  );
}

/** O cartão, a próxima cobrança, trocar e desligar. */
export function QuotaAutopayStatus({ locale, autopay, onAction }: {
  locale: Locale;
  autopay: Active;
  onAction: (action: 'change_card' | 'stop') => Promise<void>;
}) {
  const [asking, setAsking] = useState<'change_card' | 'stop' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { t, money, day } = words(locale);
  const isEn = locale === 'en';
  const amount = money(autopay.amountCents / 100);
  const open = (action: 'change_card' | 'stop') => { setProblem(null); setAsking(action); };

  const run = async (action: 'change_card' | 'stop') => {
    setBusy(true);
    setProblem(null);
    try {
      await onAction(action);
      setAsking(null);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : t('Não foi possível. Tenta outra vez.', 'That did not work. Please try again.', 'No ha sido posible. Vuelve a intentarlo.'));
    } finally {
      setBusy(false);
    }
  };
  const confirm = (action: 'change_card' | 'stop', label: string, keep: string) => (
    <div className={card.confirm}>
      <button type="button" className={sheet.solid} onClick={() => run(action)} disabled={busy}>
        {busy && <Loader2 size={19} className="animate-spin" />}{label}
      </button>
      <button type="button" className={sheet.small} onClick={() => setAsking(null)}>{keep}</button>
    </div>
  );

  return (
    <section className={`${base.pay} ${card.status}`} aria-labelledby="quota-autopay">
      <p className={s.badge}><RefreshCw size={15} aria-hidden="true" />{t('Renovação automática ligada', 'Automatic renewal is on', 'Renovación automática activada')}</p>
      <h2 id="quota-autopay">{t('Próxima quota', 'Next annual fee', 'Próxima cuota')}</h2>
      <p>{autopay.confirming
        ? t('Estamos a confirmar a cobrança com o banco. Não pagues outra vez.', 'We are confirming the charge with your bank. Please do not pay again.', 'Estamos confirmando el cobro con el banco. No vuelvas a pagar.')
        : autopay.chargeOn && t(`Sai do teu cartão a ${day(autopay.chargeOn)}`, `Charged to your card on ${day(autopay.chargeOn)}`, `Se cobrará en tu tarjeta el ${day(autopay.chargeOn)}`)}</p>
      <strong className={base.amount} data-long="true">{amount}</strong>

      <div className={card.saved}>
        <BankCard className={card.art} />
        <div>
          <b>{cardName(autopay.card ?? { brand: null, suffix: null, expires: null }, isEn)}</b>
          <span>{autopay.card?.expires
            ? `${t('Validade', 'Expires', 'Caduca')} ${autopay.card.expires}`
            : t('Cartão guardado', 'Saved card', 'Tarjeta guardada')}</span>
        </div>
        {!autopay.changeFrom && !autopay.confirming && (
          <button type="button" className={base.link} onClick={() => open('change_card')}>{t('Trocar', 'Change', 'Cambiar')}</button>
        )}
      </div>
      {autopay.cardExpiresEarly && (
        <p className={card.expires}><AlertCircle size={18} />{t(
          'Este cartão caduca antes da próxima cobrança. Sem um cartão novo, a quota não se renova sozinha.',
          'This card expires before the next charge. Without a new card, your fee will not renew by itself.',
          'Esta tarjeta caduca antes del próximo cobro. Sin una tarjeta nueva, la cuota no se renovará sola.',
        )}</p>
      )}
      {autopay.changeFrom && <p className={card.private}>{t(
        `Podes trocar de cartão a partir de ${day(autopay.changeFrom)}.`,
        `You can change your card from ${day(autopay.changeFrom)}.`,
        `Puedes cambiar de tarjeta a partir del ${day(autopay.changeFrom)}.`,
      )}</p>}
      <p className={card.private}>{t('Avisamos por email 15 dias antes de cada cobrança.', 'We email you 15 days before each charge.', 'Te avisamos por correo 15 días antes de cada cobro.')}</p>
      <p className={card.private}><Lock size={15} />{t('O cartão está guardado na Reduniq. Nós só vemos os últimos 4 algarismos.', 'Your card is stored by Reduniq. We only see the last 4 digits.', 'La tarjeta está guardada en Reduniq. Nosotros solo vemos los últimos 4 dígitos.')}</p>

      {!autopay.confirming && (
        <div className={card.actions}>
          <button type="button" className={base.link} onClick={() => open('stop')}>{t('Cancelar a renovação automática', 'Cancel automatic renewal', 'Cancelar la renovación automática')}</button>
        </div>
      )}

      <BookingSheet
        open={asking === 'stop'}
        onClose={() => setAsking(null)}
        isEn={isEn}
        isEs={locale === 'es'}
        title={t('Cancelar a renovação automática?', 'Cancel automatic renewal?', '¿Cancelar la renovación automática?')}
        foot={confirm('stop', t('Cancelar renovação', 'Cancel renewal', 'Cancelar renovación'), t('Manter', 'Keep it', 'Mantener'))}
      >
        <p>{t(
          'O teu cartão é apagado e a quota deixa de sair sozinha. Continuas a ser membro até ao fim da quota que já pagaste.',
          'Your card is deleted and your fee is no longer charged automatically. You are still a member until the end of the fee you have paid.',
          'Tu tarjeta se elimina y la cuota deja de cobrarse sola. Sigues siendo miembro hasta que termine la cuota que ya has pagado.',
        )}</p>
        {problem && <p role="alert" className={sheet.problem}>{problem}</p>}
      </BookingSheet>
      <BookingSheet
        open={asking === 'change_card'}
        onClose={() => setAsking(null)}
        isEn={isEn}
        isEs={locale === 'es'}
        title={t('Trocar de cartão', 'Change your card', 'Cambiar de tarjeta')}
        foot={confirm('change_card', t(`Pagar ${amount}`, `Pay ${amount}`, `Pagar ${amount}`), t('Manter este cartão', 'Keep this card', 'Mantener esta tarjeta'))}
      >
        <p>{t(
          'Para guardar outro cartão, pagas já com ele a próxima quota. O cartão antigo é apagado e não volta a ser cobrado.',
          'To save another card, you pay your next annual fee with it now. The old card is deleted and will not be charged again.',
          'Para guardar otra tarjeta, pagas ahora con ella la próxima cuota. La tarjeta antigua se elimina y no se volverá a cobrar.',
        )}</p>
        {problem && <p role="alert" className={sheet.problem}>{problem}</p>}
      </BookingSheet>
    </section>
  );
}
