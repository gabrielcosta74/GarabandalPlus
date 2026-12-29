import { useSiteLocale } from '../../contexts/LocaleContext';
import React, { useState } from 'react';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { Loader2 } from 'lucide-react';
import BookingSheet from '../booking/BookingSheet';
import sheet from '../booking/sheet.module.css';
import { useLocale } from '../../contexts/LocaleContext';

type Props = {
    visible: boolean;
    onClose: () => void;
};

export default function ChangePasswordModal({ visible, onClose }: Props) {
    const isEs = useSiteLocale().locale === 'es';
    const { locale } = useLocale();
    const isEn = locale === 'en';

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading) return;
        setError(null);

        if (password.length < 6) {
            setError(isEn ? 'Password must be at least 6 characters long.' : 'A palavra-passe deve ter pelo menos 6 caracteres.');
            return;
        }

        if (password !== confirmPassword) {
            setError(isEn ? 'Passwords do not match.' : 'As palavras-passe não coincidem.');
            return;
        }

        setLoading(true);

        try {
            if (!supabaseBrowser) throw new Error('Supabase client not initialized');

            const { error: updateError } = await supabaseBrowser.auth.updateUser({
                password: password
            });

            if (updateError) {
                throw updateError;
            }

            setSuccess(true);
            setPassword('');
            setConfirmPassword('');
            setTimeout(() => {
                setSuccess(false);
                onClose();
            }, 2000);

        } catch (err: any) {
            console.error(err);
            setError(err.message || (isEn ? 'Error updating password.' : 'Erro ao mudar a palavra-passe.'));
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
            title={t('Nova palavra-passe', 'New password', 'Nueva contraseña')}
            foot={success ? undefined : (
                <button type="submit" form="change-password" className={sheet.solid} disabled={loading || !password || !confirmPassword}>
                    {loading && <Loader2 size={19} className="animate-spin" />}{t('Guardar', 'Save', 'Guardar')}
                </button>
            )}
        >
            {success ? <p role="status" className={sheet.note}>{t('Palavra-passe alterada.', 'Your password has been changed.', 'Contraseña actualizada.')}</p> : (
                <form id="change-password" onSubmit={handleSave}>
                    <div className={sheet.fields}>
                        <label className={`${sheet.field} ${sheet.wide}`}>
                            <span>{t('Escreve a nova', 'Type the new one', 'Escribe la nueva')}</span>
                            <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" disabled={loading} />
                        </label>
                        <label className={`${sheet.field} ${sheet.wide}`}>
                            <span>{t('Repete', 'Repeat it', 'Repite')}</span>
                            <input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" disabled={loading} />
                        </label>
                    </div>
                    <label className={sheet.switch}>
                        <b>{t('Mostrar o que escrevo', 'Show what I type', 'Mostrar lo que escribo')}</b>
                        <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
                    </label>
                    {error && <p role="alert" className={sheet.problem}>{error}</p>}
                </form>
            )}
        </BookingSheet>
    );
}
