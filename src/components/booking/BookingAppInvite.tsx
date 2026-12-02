'use client';

import { useLocale } from '../../contexts/LocaleContext';
import AppInstallInvite from '../promo/AppInstallInvite';

export default function BookingAppInvite({ placement }: { placement: 'modal' | 'card' }) {
  const { locale } = useLocale();
  const source = placement === 'modal' ? 'booking_modal' : 'booking_card';
  return <AppInstallInvite audience="booking" locale={locale} source={source} />;
}
