// Keep these invitations in server code. Members receive them in their welcome
// email or from the confirmation page after the server verifies their first
// paid fee. English-speaking members have their own group.
export const MEMBER_WHATSAPP_INVITE_URLS = {
  pt: 'https://chat.whatsapp.com/BSySuoG58B19kendWrH7Iv?mode=gi_t',
  en: 'https://chat.whatsapp.com/Ceo3mmaZCsYEMozZasBJTV?mode=gi_t',
} as const;

export const memberWhatsAppInviteUrl = (locale: string | null | undefined) =>
  locale === 'en' ? MEMBER_WHATSAPP_INVITE_URLS.en : MEMBER_WHATSAPP_INVITE_URLS.pt;
