import { useSiteLocale } from '../../contexts/LocaleContext';
import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import BookingSheet from '../booking/BookingSheet';
import sheet from '../booking/sheet.module.css';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { useLocale } from '../../contexts/LocaleContext';

type Props = {
  visible: boolean;
  onClose: () => void;
  currentEmail?: string | null;
  onRequested?: () => void;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ChangeEmailModal({ visible, onClose, currentEmail, onRequested }: Props) {
    const isEs = useSiteLocale().locale === 'es';
  const { locale } = useLocale();
  const isEn = locale === 'en';

  const [newEmail, setNewEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setNewEmail('');
      setConfirmEmail('');
      setError(null);
      setSuccessMessage(null);
      setLoading(false);
    }
  }, [visible]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setSuccessMessage(null);

    const normalizedCurrent = (currentEmail || '').trim().toLowerCase();
    const normalizedNew = newEmail.trim().toLowerCase();
    const normalizedConfirm = confirmEmail.trim().toLowerCase();

    if (!normalizedNew || !EMAIL_REGEX.test(normalizedNew)) {
      setError(isEn ? 'Provide a valid new email.' : 'Indica um novo email válido.');
      return;
    }

    if (normalizedNew !== normalizedConfirm) {
      setError(isEn ? 'Email confirmation does not match.' : 'A confirmação do email não coincide.');
      return;
    }

    if (normalizedCurrent && normalizedNew === normalizedCurrent) {
      setError(isEn ? 'The new email is the same as the current.' : 'O novo email é igual ao atual.');
      return;
    }

    if (!supabaseBrowser) {
      setError(isEn ? 'Authentication client unavailable.' : 'Cliente de autenticação indisponível.');
      return;
    }

    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth-callback?next=/account/profile`;
      const { error: updateError } = await supabaseBrowser.auth.updateUser(
        { email: normalizedNew },
        { emailRedirectTo: redirectTo }
      );

      if (updateError) throw updateError;

      setSuccessMessage(isEn ? 'Request sent. Confirm the new email via the link received to complete the change.' : 'Pedido enviado. Confirma o novo email no link recebido para concluir a alteração.');
      onRequested?.();
    } catch (err: any) {
      console.error(err);
      setError(err?.message || (isEn ? 'Could not initiate email change.' : 'Não foi possível iniciar a alteração de email.'));
    } finally {
      setLoading(false);
    }
  };

  const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
  return (
    <BookingSheet
      open={visible}
      onClose={onClose}
      isEn={isEn}
      title={t('Mudar o email', 'Change your email', 'Cambiar el correo')}
      intro={currentEmail ? t(`Agora é ${currentEmail}`, `It is now ${currentEmail}`, `Actualmente es ${currentEmail}`) : undefined}
      foot={successMessage ? undefined : (
        <button type="submit" form="change-email" className={sheet.solid} disabled={loading || !newEmail || !confirmEmail}>
          {loading && <Loader2 size={19} className="animate-spin" />}{t('Enviar confirmação', 'Send confirmation', 'Enviar confirmación')}
        </button>
      )}
    >
      {successMessage ? <p role="status" className={sheet.note}>{successMessage}</p> : (
        <form id="change-email" onSubmit={handleSubmit}>
          <div className={sheet.fields}>
            <label className={`${sheet.field} ${sheet.wide}`}>
              <span>{t('Novo email', 'New email', 'Nuevo correo electrónico')}</span>
              <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email" disabled={loading} />
            </label>
            <label className={`${sheet.field} ${sheet.wide}`}>
              <span>{t('Repete o novo email', 'Repeat the new email', 'Repite el nuevo correo')}</span>
              <input type="email" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} autoComplete="email" disabled={loading} />
            </label>
          </div>
          <p className={sheet.note}>{t('Enviamos uma ligação para o novo email. A mudança só fica feita depois de a abrires.', 'We will send a link to the new email. The change is only made once you open it.', 'Te enviaremos un enlace al nuevo correo. El cambio se hará efectivo cuando lo abras.')}</p>
          {error && <p role="alert" className={sheet.problem}>{error}</p>}
        </form>
      )}
    </BookingSheet>
  );
}
