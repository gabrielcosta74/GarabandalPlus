// Remembers, on this device, whether the member opened the WhatsApp group or
// chose not to join, so the member area stops insisting either way.
export type MemberWhatsAppChoice = 'joined' | 'declined';

const KEY = 'gp_member_whatsapp_choice';
const LEGACY_CLICKED_KEY = 'gp_member_whatsapp_clicked';

export function readMemberWhatsAppChoice(): MemberWhatsAppChoice | null {
  try {
    const value = window.localStorage.getItem(KEY);
    if (value === 'joined' || value === 'declined') return value;
    return window.localStorage.getItem(LEGACY_CLICKED_KEY) === '1' ? 'joined' : null;
  } catch {
    return null;
  }
}

export function saveMemberWhatsAppChoice(choice: MemberWhatsAppChoice) {
  try { window.localStorage.setItem(KEY, choice); } catch { /* private mode */ }
}
