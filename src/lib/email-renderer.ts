/**
 * Porta de entrada dos emails. O código está em ./email, um ficheiro por família.
 */
export type {
  MembershipNotificationInput,
  EmailLocale,
  DonationNotificationInput,
  StoreItem,
  EmailAttachment,
  MemberReceiptInput,
  MemberDiplomaInput,
  DonationReceiptInput,
  QuotaReminderInput,
  PilgrimagePaymentReminderInput,
  FactPtFiscalDocumentRendererInput,
  GeneralLeadInput,
  AbandonmentRecoveryInput,
  BookingAdminNotificationInput,
  RegistrationRecoveryStep,
  BookingPaymentPlanUpdatedInput,
  DonationMonthlyEmailInput,
  BookingAutopayEmailInput,
  BookingAutopayEmailKind,
  MarketingTemplateKey,
  MarketingTemplateProduct,
  MarketingTemplateArticle,
  MarketingTemplatePayload,
  AuctionOutbidInput,
  AuctionWinnerInput,
  AuctionAdminNotificationInput,
  AuctionPaymentConfirmedInput,
  AuctionAnnouncementInput,
  ClergyEmailKind,
  ClergyVariant,
  ClergyEmailInput,
} from './email/types';
export {
  formatCurrency,
  formatDate,
} from './email/helpers';
export {
  renderBookingConfirmationEmail,
  renderPilgrimagePaymentReminderEmail,
  renderBookingAutopayEmail,
  renderBookingPaymentPlanUpdatedEmail,
  renderAbandonmentRecoveryEmail,
  renderBookingAccessLinkEmail,
} from './email/pilgrimages';
export {
  renderMemberReceiptEmail,
  renderWelcomeEmail,
  renderQuotaReminderEmail,
  renderMembershipRevokedEmail,
  renderMemberDiplomaEmail,
} from './email/members';
export {
  renderDonationReceiptEmail,
  renderDonationMonthlyEmail,
  renderStoreOwnerEmail,
  renderStoreBuyerEmail,
  renderStoreShippingEmail,
  renderStorePreparingEmail,
} from './email/donations-store';
export {
  renderMembershipEmail,
  renderFactPtFiscalDocumentEmail,
  renderGeneralLeadEmail,
  renderDonationNotification,
  renderAuctionAnnouncementEmail,
  renderAuctionOutbidEmail,
  renderAuctionWinnerEmail,
  renderAuctionAdminNotificationEmail,
  renderAuctionPaymentConfirmedEmail,
  renderBookingAdminNotification,
  renderAdminAccessEmail,
  renderAuthMagicLinkEmail,
  renderAuthRecoveryEmail,
  renderVolunteerApplicationEmail,
  renderIntentionReportsAlertEmail,
  renderAuthCodeEmail,
  renderClergyEmail,
  renderClergyTeamEmail,
} from './email/system';
export {
  renderMarketingTemplateEmail,
  MARKETING_EMAIL_TEMPLATES,
} from './email/marketing';
