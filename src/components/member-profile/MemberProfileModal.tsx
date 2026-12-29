import { useSiteLocale } from '../../contexts/LocaleContext';
import React, { useMemo, useState, useRef, useEffect } from 'react';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { Camera, Loader2 } from 'lucide-react';
import BookingSheet from '../booking/BookingSheet';
import sheet from '../booking/sheet.module.css';
import area from '../account/area.module.css';
import { useLocale } from '../../contexts/LocaleContext';
import {
  formatPostalCode,
  getPhoneInvalidMessage,
  getPostalInputMode,
  getPostalInvalidMessage,
  listCountryOptions,
  normalizePhone,
  resolveCountryMeta,
  validatePhone,
  validatePostalCode,
  withCountryPrefix,
} from '../../lib/country-utils';

type Props = {
  visible: boolean;
  userId: string;
  initialData?: Record<string, any>;
  onClose?: () => void;
  onSaved?: () => void;
  onAvatarUpdated?: () => void;
};

const countryOptions = listCountryOptions();

export default function MemberProfileModal({
  visible,
  userId,
  initialData = {},
  onClose,
  onSaved,
  onAvatarUpdated,
}: Props) {
    const isEs = useSiteLocale().locale === 'es';
  const { locale } = useLocale();
  const isEn = locale === 'en';

  const hydrateFromInitialData = (data: Record<string, any>) => {
    setNome(data.nome || '');
    setTelefone(data.telefone || '');
    setAddress(data.address || data.morada || '');
    setPostalCode(data.postal_code || data.postalCode || '');
    setCity(data.city || data.cidade || '');

    const countryRaw = data.country || data.pais || 'PT';
    const countryInfo = resolveCountryMeta(countryRaw);
    setCountry(countryInfo?.code || countryInfo?.name || countryRaw);

    setNif(data.nif || data.nif_number || '');
    setAvatarUrl(data.avatar_url || '');
  };

  // Form State
  const [nome, setNome] = useState(initialData.nome || '');
  const [telefone, setTelefone] = useState(initialData.telefone || '');
  const [address, setAddress] = useState(initialData.address || initialData.morada || '');
  const [postalCode, setPostalCode] = useState(initialData.postal_code || initialData.postalCode || '');
  const [city, setCity] = useState(initialData.city || initialData.cidade || '');

  const initialCountryRaw = initialData.country || initialData.pais || 'PT';
  const initialCountryMeta = resolveCountryMeta(initialCountryRaw);
  const [country, setCountry] = useState(initialCountryMeta?.code || initialCountryMeta?.name || initialCountryRaw);

  const [nif, setNif] = useState(initialData.nif || initialData.nif_number || '');

  // Avatar State
  const [avatarUrl, setAvatarUrl] = useState(initialData.avatar_url || '');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Sync incoming data while form is pristine. Prevents "typing gets erased".
  useEffect(() => {
    if (!visible) return;
    if (!dirty && initialData) {
      hydrateFromInitialData(initialData);
    }
  }, [visible, initialData, dirty]);

  useEffect(() => {
    if (!visible) {
      setDirty(false);
      setError(null);
      setPreviewUrl(null);
    }
  }, [visible]);

  // Normalize country naming to codes if possible, or keep as is
  const countryMeta = useMemo(() => resolveCountryMeta(country), [country]);

  const validate = () => {
    if (!nome || nome.trim().length < 3) return isEn ? 'Provide full name.' : 'Indica o nome completo.';

    if (postalCode && country && !validatePostalCode(country, postalCode)) {
      return getPostalInvalidMessage(country);
    }
    if (telefone && country && !validatePhone(telefone, country)) {
      return getPhoneInvalidMessage(country);
    }
    return null;
  };

  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];

    if (file.size > 5 * 1024 * 1024) {
      setError(isEn ? 'Image must be less than 5MB.' : "A imagem deve ter no máximo 5MB.");
      return;
    }

    if (!supabaseBrowser) {
      setError(isEn ? 'Supabase configuration error.' : "Erro de configuração do Supabase.");
      return;
    }

    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);
    setError(null);
    setUploadingAvatar(true);

    try {
      if (!userId) {
        throw new Error(isEn ? 'Invalid session. Please login again and try.' : 'Sessão inválida. Faz login novamente e volta a tentar.');
      }
      const fileExt = file.name.split('.').pop() || 'jpg';
      const filePath = `${userId}/avatar.${fileExt}`;

      const { error: uploadError } = await supabaseBrowser.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true, contentType: file.type || 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data } = supabaseBrowser.storage
        .from('avatars')
        .getPublicUrl(filePath);
      const publicUrl = `${data.publicUrl}?v=${Date.now()}`;

      const { error: dbError } = await supabaseBrowser
        .from('membros')
        .upsert({
          id: userId,
          avatar_url: publicUrl,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' })
        .select();

      if (dbError) throw dbError;

      if (avatarUrl && avatarUrl !== publicUrl && avatarUrl.includes('avatars')) {
        try {
          const oldPath = avatarUrl
            .split('/avatars/')[1]
            ?.split('?')[0];
          // Com a mesma extensão, o caminho é o mesmo: apagá-lo apagava a foto nova.
          if (oldPath && oldPath !== filePath) {
            await supabaseBrowser.storage.from('avatars').remove([oldPath]);
          }
        } catch (cleanupErr) {
          console.error("Avatar cleanup failed:", cleanupErr);
        }
      }

      setAvatarUrl(publicUrl);
      setPreviewUrl(null); 
      await onAvatarUpdated?.();

    } catch (err: any) {
      console.error(err);
      setError(err?.message || (isEn ? 'Error loading image. Try again.' : "Erro ao carregar a imagem. Tenta novamente."));
      setPreviewUrl(null);
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSave = async () => {
    setError(null);
    const message = validate();
    if (message) {
      setError(message);
      return;
    }
    if (!supabaseBrowser) {
      setError(isEn ? 'Supabase not configured.' : 'Supabase não configurado.');
      return;
    }
    if (!userId) {
      setError(isEn ? 'Invalid session. Please login again and try.' : 'Sessão inválida. Faz login novamente.');
      return;
    }

    setSaving(true);

    try {
      let finalAvatarUrl = avatarUrl;

      const payload = {
        id: userId,
        nome: nome.trim(),
        telefone: normalizePhone(withCountryPrefix(telefone, country)),
        address: address.trim() || null,
        postal_code: postalCode.trim() || null,
        city: city.trim() || null,
        country: country.trim() || null,
        nif: nif.trim() || null,
        avatar_url: finalAvatarUrl,
        updated_at: new Date().toISOString(),
      };

      const { error: upsertError } = await supabaseBrowser
        .from('membros')
        .upsert(payload, { onConflict: 'id' });

      if (upsertError) {
        setError(upsertError.message || (isEn ? 'Could not save.' : 'Não foi possível gravar.'));
        return;
      }

      onSaved?.();
    } catch (err: any) {
      console.error(err);
      setError(err?.message || (isEn ? 'Error saving data.' : 'Erro ao gravar dados.'));
    } finally {
      setSaving(false);
    }
  };

  const displayImage = previewUrl || avatarUrl;
  const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
  const edit = (set: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setDirty(true);
    set(event.target.value);
  };

  return (
    <BookingSheet
      open={visible}
      onClose={() => onClose?.()}
      isEn={isEn}
      title={t('Os teus dados', 'Your details', 'Tus datos')}
      foot={(
        <>
          {error && <p role="alert" className={sheet.problem} style={{ margin: '0 0 12px' }}>{error}</p>}
          <button type="button" className={sheet.solid} onClick={handleSave} disabled={saving || uploadingAvatar}>
            {saving && <Loader2 size={19} className="animate-spin" />}{t('Guardar', 'Save', 'Guardar')}
          </button>
        </>
      )}
    >
      <div className={area.photo}>
        <button type="button" className={area.avatar} onClick={() => fileInputRef.current?.click()} disabled={uploadingAvatar} aria-label={t('Mudar foto', 'Change photo', 'Cambiar foto')}>
          {displayImage
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={displayImage} alt="" />
            : <span>{(nome || '?').charAt(0)}</span>}
          <span className={area.camera}>{uploadingAvatar ? <Loader2 size={17} className="animate-spin" /> : <Camera size={17} />}</span>
        </button>
        <input type="file" ref={fileInputRef} className="hidden" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarChange} />
      </div>
      <div className={sheet.fields}>
        <label className={`${sheet.field} ${sheet.wide}`}>
          <span>{t('Nome completo', 'Full name', 'Nombre completo')}</span>
          <input value={nome} onChange={edit(setNome)} autoComplete="name" />
        </label>
        <label className={`${sheet.field} ${sheet.wide}`}>
          <span>{t('Telefone', 'Phone', 'Teléfono')}</span>
          <input
            type="tel"
            value={telefone}
            onChange={edit((value) => setTelefone(withCountryPrefix(value, country)))}
            onBlur={() => setTelefone(normalizePhone(withCountryPrefix(telefone, country)))}
            placeholder={countryMeta?.phoneExample}
            autoComplete="tel"
          />
        </label>
        <label className={`${sheet.field} ${sheet.wide}`}>
          <span>{countryMeta?.code === 'BR' ? 'CPF' : countryMeta?.code === 'PT' ? 'NIF' : t('NIF ou CPF', 'Tax ID', 'NIF o CPF')}</span>
          <input value={nif} onChange={edit(setNif)} />
        </label>
      </div>
      <h3 className={area.group}>{t('Morada', 'Address', 'Dirección')}</h3>
      <div className={sheet.fields}>
        <label className={`${sheet.field} ${sheet.wide}`}>
          <span>{t('País', 'Country', 'País')}</span>
          <select value={country} onChange={edit(setCountry)}>
            <option value="">{t('Escolhe o país', 'Choose a country', 'Elige el país')}</option>
            {countryOptions.map((opt) => <option key={opt.code} value={opt.code}>{opt.label}</option>)}
          </select>
        </label>
        <label className={`${sheet.field} ${sheet.wide}`}>
          <span>{t('Rua e número', 'Street and number', 'Calle y número')}</span>
          <input value={address} onChange={edit(setAddress)} autoComplete="street-address" />
        </label>
        <label className={sheet.field}>
          <span>{countryMeta?.code === 'BR' ? 'CEP' : t('Código postal', 'Postal code', 'Código postal')}</span>
          <input
            value={postalCode}
            onChange={edit((value) => setPostalCode(formatPostalCode(value, country)))}
            inputMode={getPostalInputMode(country)}
            placeholder={countryMeta?.postalPlaceholder}
            autoComplete="postal-code"
          />
        </label>
        <label className={sheet.field}>
          <span>{t('Cidade', 'City', 'Ciudad')}</span>
          <input value={city} onChange={edit(setCity)} autoComplete="address-level2" />
        </label>
      </div>
    </BookingSheet>
  );
}
