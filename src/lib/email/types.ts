/** Tipos dos emails. */


export type MembershipNotificationInput = {
  kind: "new" | "renewal";
  memberName?: string | null;
  memberEmail?: string | null;
  memberNumber?: number | null;
  amount: number;
  currency?: string;
  paymentMethod: string;
  paymentReference?: string | null;
  nextQuotaDate?: string | null;
  paidAt?: string | null;
};

export type EmailLocale = "pt" | "en";

export type DonationNotificationInput = {
  donorName?: string | null;
  donorEmail?: string | null;
  amount: number;
  currency?: string;
  paymentMethod: string;
  paymentReference?: string | null;
  description?: string | null;
  paidAt?: string | null;
  status: string;
};

export type StoreItem = {
  name: string;
  qty: number;
  unit_price: number;
};

export type EmailAttachment = {
  filename: string;
  content: string | Buffer;
  contentType?: string;
};

export type MemberReceiptInput = {
  toEmail: string;
  memberName?: string | null;
  memberNumber?: number | null;
  amount: number;
  currency?: string;
  paymentMethod: string;
  paymentReference?: string | null;
  nextQuotaDate?: string | null;
  paidAt?: string | null;
  kind: "new" | "renewal";
  attachments?: EmailAttachment[];
  hasDiploma?: boolean;
  locale?: EmailLocale;
};

export type MemberDiplomaInput = {
  toEmail: string;
  memberName?: string | null;
  memberNumber: number;
  issuedAt?: string | null;
  attachments: EmailAttachment[];
  locale?: EmailLocale;
};

export type DonationReceiptInput = {
  toEmail: string;
  donorName?: string | null;
  amount: number;
  currency?: string;
  paymentReference?: string | null;
  paidAt?: string | null;
  method: string;
  locale?: EmailLocale;
};

export type QuotaReminderInput = {
  toEmail: string;
  memberName?: string | null;
  memberNumber?: number | null;
  daysUntilDue?: number | null;
  daysOverdue?: number | null;
  nextQuotaDate?: string | null;
  membershipUrl?: string | null;
  locale?: EmailLocale;
};

/** `expired`: o cartão caduca antes da cobrança, por isso nem se tenta. */
export type QuotaAutopayEmailKind = 'started' | 'not_saved' | 'notice' | 'failed' | 'expired' | 'stopped';

export type QuotaAutopayEmailInput = {
  kind: QuotaAutopayEmailKind;
  recipientName?: string | null;
  locale: EmailLocale | 'es';
  cardSuffix?: string | null;
  /** Valor e dia da cobrança de que o email fala, já com a taxa. */
  amount: number;
  chargeOn?: string | null;
  /** Até quando a quota está paga. */
  endsOn?: string | null;
};

export type BookingAutopayEmailKind = 'started' | 'not_saved' | 'notice' | 'paid' | 'failed' | 'stopped' | 'finished';

export type BookingAutopayEmailInput = {
  kind: BookingAutopayEmailKind;
  recipientName: string;
  pilgrimageName: string;
  locale: EmailLocale;
  cardSuffix?: string | null;
  /** Valor e dia da cobrança de que o email fala, já com a taxa. */
  amount?: number | null;
  chargeOn?: string | null;
  /** As prestações por pagar, já com a taxa. */
  upcoming: { date: string; amount: number }[];
  /** Validade do cartão, só quando acaba antes da última prestação. */
  cardExpires?: string | null;
  /** `null` se a inscrição já não existir. */
  bookingUrl: string | null;
};

export type PilgrimagePaymentReminderInput = {
  toEmail: string;
  recipientName?: string | null;
  pilgrimageName: string;
  obligationLabel: string;
  dueDate: string;
  amountDue: number;
  totalRemaining: number;
  bookingUrl: string;
  autoLoginUrl?: string | null;
  stage:
    | 'upcoming_3d'
    | 'upcoming_1d'
    | 'upcoming_7d'
    | 'upcoming_2d'
    | 'due_today'
    | 'overdue_2d'
    | 'overdue_5d'
    | 'overdue_3d'
    | 'overdue_10d';
  locale?: EmailLocale;
};

export type FactPtFiscalDocumentRendererInput = {
  sandbox?: boolean;
  recipientName?: string | null;
  documentNumber: string;
  documentLabel: string;
  sourceLabel: string;
  locale?: EmailLocale;
};

export type GeneralLeadInput = {
  email: string;
  name?: string;
  locale?: EmailLocale;
};

export type AbandonmentRecoveryInput = {
  email: string;
  name: string;
  pilgrimageName: string;
  recoveryLink: string;
};

export type BookingAdminNotificationInput = {
  bookingId: string;
  pilgrimageName: string;
  customerName: string;
  customerEmail: string;
  totalAmount: number;
  numberOfPilgrims: number;
  paymentMethod: string;
};

export type RegistrationRecoveryStep = 'dados' | 'quartos' | 'voos' | 'pagamento';

export type BookingPaymentPlanUpdatedInput = {
  recipientName?: string | null;
  pilgrimageName: string;
  bookingUrl: string;
  autoLoginUrl?: string | null;
  totalAmount: number;
  depositAmount: number;
  depositPending?: boolean;
  pilgrimCount?: number | null;
  installments: { date: string; amount: number }[];
  locale?: EmailLocale;
};

export type DonationMonthlyEmailInput = {
  kind: 'started' | 'paid' | 'failed' | 'cancelled' | 'link';
  donorName: string;
  amount: number;
  locale?: EmailLocale;
  nextChargeOn?: string | null;
  /** Últimos 4 dígitos, para a pessoa reconhecer o cartão. */
  cardSuffix?: string | null;
  manageUrl: string;
};

export type MarketingTemplateKey =
  | 'marian_2027_invitation'
  | 'marian_2027_journey'
  | 'marian_2027_practical'
  | 'pilgrimage_testimony'
  | 'abandoned_registration_1'
  | 'abandoned_registration_faq'
  | 'abandoned_registration_final'
  | 'waitlist_welcome'
  | 'waitlist_open_spot'
  | 'waitlist_garabandal_story'
  | 'waitlist_book_recommendation'
  | 'waitlist_mission_support'
  | 'waitlist_member_invitation'
  | 'donation_thank_you'
  | 'donation_thank_you_story'
  | 'donor_to_member'
  | 'member_invitation'
  | 'membership_renewal'
  | 'referral_activation'
  | 'share_mission'
  | 'referral_reward_inviter'
  | 'referral_reward_invitee'
  | 'member_welcome'
  | 'member_pray_intentions'
  | 'member_novena_invite'
  | 'member_learn_garabandal'
  | 'newsletter_monthly';

export type MarketingTemplateProduct = {
  title?: string | null;
  price?: string | null;
  imageUrl?: string | null;
  url?: string | null;
  label?: string | null;
};

// Artigo real do site (tabela `posts`/`wp_pages`) para a newsletter mensal.
// A regra editorial é que `url` aponte sempre para conteúdo publicado — nunca
// para histórias inventadas.
export type MarketingTemplateArticle = {
  title: string;
  url: string;
  excerpt?: string | null;
  imageUrl?: string | null;
  tag?: string | null;
};

export type MarketingTemplatePayload = {
  templateKey: string;
  // Sobrepõe utm_campaign (por omissão = template_key): permite distinguir edições
  // da mesma newsletter, que partilham o template.
  utmCampaign?: string | null;
  name?: string | null;
  email?: string | null;
  language?: EmailLocale;
  pilgrimageName?: string | null;
  pilgrimageUrl?: string | null;
  pilgrimageImageUrl?: string | null;
  pilgrimageDates?: string | null;
  pilgrimageStatus?: 'open' | 'waitlist' | null;
  pilgrimageVacancies?: number | null;
  /** Passo do formulário onde a pessoa parou (tracking próprio). Ainda nenhum envio o preenche: sem ele, o email fica igual. */
  registrationStep?: RegistrationRecoveryStep | null;
  bookingResumeUrl?: string | null;
  brochureUrl?: string | null;
  memberUrl?: string | null;
  donationUrl?: string | null;
  referralUrl?: string | null;
  referralCode?: string | null;
  inviteeName?: string | null;
  inviterName?: string | null;
  storeCredit?: string | null;
  products?: MarketingTemplateProduct[];
  articles?: MarketingTemplateArticle[];
  productTitle?: string | null;
  productPrice?: string | null;
  productImageUrl?: string | null;
  productUrl?: string | null;
  recommendation?: string | null;
  // Conversão de moeda para emails com preços: o público brasileiro lê em BRL e
  // o inglês em USD, mas o valor em EUR fica sempre ao lado (é o valor cobrado).
  // A taxa é obtida no envio; sem ela, os preços mostram só EUR.
  localCurrency?: { code: string; rate: number } | null;
  subjectOverride?: string | null;
  bodyOverride?: string | null;
  unsubscribeUrl?: string | null;
};

export type MarketingTemplateDefinition = {
  key: MarketingTemplateKey;
  name: string;
  category: 'Peregrinações' | 'Doações' | 'Membros' | 'Indicações' | 'Vida Espiritual' | 'Loja';
  goal: string;
  defaultSubject: string;
  previewText: string;
  ctaLabel: string;
  ctaUrl: (payload: MarketingTemplatePayload) => string;
  title: string;
  subtitle: string;
  paragraphs: string[];
  requiredVariables: string[];
  // Optional rich HTML body (image cards, etc.). When present it replaces the
  // generic paragraph rendering. Locale-aware via the email's language.
  contentHtml?: (locale: EmailLocale, payload: MarketingTemplatePayload) => string;
  /** Fotografia do topo, própria deste email (ver ./photos). Tem prioridade sobre `useHeroImage`. */
  hero?: (locale: EmailLocale, payload: MarketingTemplatePayload) => { src: string; alt: string } | null;
  /**
   * Corpo todo desenhado pela família: substitui cabeçalho, texto, cartões e botão.
   * As variáveis {{…}} são preenchidas depois. Um texto escrito no admin (bodyOverride) volta ao desenho comum.
   */
  customHtml?: (ctx: { locale: EmailLocale; payload: MarketingTemplatePayload; title: string; subtitle: string; ctaLabel: string; ctaUrl: string }) => string;
  // Quando true, o cabeçalho usa a capa real da peregrinação
  // (`payload.pilgrimageImageUrl`) em vez da imagem genérica do Apostolado.
  useHeroImage?: boolean;
  // Botão principal em tamanho grande (largura total). Para emails curtos cuja
  // única ação é clicar.
  ctaSize?: 'md' | 'lg';
};

export type MarketingTemplateLocalizedContent = Pick<
  MarketingTemplateDefinition,
  'goal' | 'defaultSubject' | 'previewText' | 'ctaLabel' | 'title' | 'subtitle' | 'paragraphs'
>;

export type AuctionOutbidInput = {
  email: string;
  itemTitle: string;
  yourBid: number;
  newBid: number;
  minIncrement?: number;
  itemUrl: string;
  locale?: EmailLocale;
};

export type AuctionWinnerInput = {
  email: string;
  winnerName?: string | null;
  itemTitle: string;
  winningBid: number;
  paymentDeadlineHours: number;
  itemUrl: string;
};

export type AuctionAdminNotificationInput = {
  itemTitle: string;
  winnerEmail: string;
  winningBid: number;
  totalBids: number;
};

export type AuctionPaymentConfirmedInput = {
  itemTitle: string;
  winnerName?: string | null;
  winningBid: number;
  paymentMethod: string;
  paymentReference?: string | null;
  paidAt?: string | null;
};

export type AuctionAnnouncementInput = {
  recipientName?: string | null;
  itemTitle: string;
  itemDescription?: string | null;
  imageUrl?: string | null;
  currentBid?: number | null; // cents
  startingPrice: number; // cents
  endsAt: string;
  itemUrl: string;
  locale?: EmailLocale;
};

/**
 * Os avisos do caminho de um padre na app: convite, pedido recebido, verificado,
 * recusado, retirado e o guia da primeira semana (paróquia e fiéis). Textos
 * aprovados pelo dono a 05-12-2026 (app: docs/PLANO_AVISOS_PADRE.md).
 *
 * Português do Brasil por omissão ("sua conta"); português de Portugal ("a sua
 * conta") só para quem tem o aparelho em pt-PT. As dúvidas vão pelo WhatsApp do
 * Apostolado, nunca "responda a este email".
 */
export type ClergyEmailKind =
  | "invite" | "received" | "verified" | "rejected" | "revoked"
  | "guide_parish" | "guide_members";

export type ClergyVariant = "br" | "pt";

export type ClergyEmailInput = {
  kind: ClergyEmailKind;
  clergyKind: "priest" | "deacon";
  /** "Pe. Pedro Paulo Alexandre", ou o nome da conta; null cumprimenta por "Padre". */
  name: string | null;
  /** O motivo escrito no admin (recusar e retirar). */
  note?: string | null;
  /** "Pe. Pedro": tratamento e primeiro nome, para o assunto e o cumprimento. */
  shortName?: string | null;
  /** pt-BR por omissão. */
  variant?: ClergyVariant;
  /** O nome da paróquia (guia dos fiéis). */
  parishName?: string | null;
};
