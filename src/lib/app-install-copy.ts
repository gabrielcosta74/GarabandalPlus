export type AppInstallAudience = 'membership' | 'booking';

export const APP_INSTALL_ICON = '/images/app-icon-512.png';

export function getAppInstallCopy(locale: 'pt' | 'en', audience: AppInstallAudience) {
  const isEn = locale === 'en';
  const isBooking = audience === 'booking';

  return {
    title: isBooking
      ? (isEn ? 'Your pilgrimage in Garabandal+' : 'A sua peregrinação na Garabandal+')
      : (isEn ? 'Your member area in Garabandal+' : 'A sua área de membro na Garabandal+'),
    description: isBooking
      ? (isEn ? 'Find your booking, what you’ve paid and when your next payment is due.' : 'Consulte a sua inscrição, os pagamentos feitos e quando vence a próxima parcela.')
      : (isEn ? 'Use Garabandal+ to check and pay your membership fee whenever you need to.' : 'Com a Garabandal+, você pode consultar e pagar sua anuidade pelo celular.'),
    button: isEn ? 'Install Garabandal+' : 'Instalar Garabandal+',
    steps: [
      isEn
        ? 'Install the app from the App Store or Google Play.'
        : 'Instale a app pela App Store ou pelo Google Play.',
      isBooking
        ? (isEn ? 'Open the app. Sign in with the same email address used for this registration.' : 'Abra a app. Entre com o mesmo email usado nesta inscrição.')
        : (isEn ? 'Open the app. Sign in with the same email address you used to become a member.' : 'Abra a app. Entre com o mesmo email usado na sua adesão.'),
      isEn
        ? 'If asked for a code, enter the one sent to your email.'
        : 'Se a app pedir um código, use o que foi enviado ao seu email.',
    ],
  };
}
