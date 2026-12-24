/**
 * Folha de contactos dos emails: gera o HTML de todos os templates de marketing (PT/EN) e
 * dos principais emails transacionais, mais um index.html com tudo em grelha, para rever o
 * aspeto no browser antes de qualquer envio. Não envia nada.
 *
 * Uso: npx tsx scripts/email-contact-sheet.ts <pasta-de-saida>
 *      (depois abrir <pasta>/index.html, ou servir a pasta com um servidor estático)
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

process.env.APP_URL = (process.env.APP_URL || 'https://apostoladodegarabandal.com').replace(/\/+$/, '');

async function main() {
  const out = resolve(process.argv[2] || 'emails/_contact-sheet');
  mkdirSync(out, { recursive: true });
  const r = await import('../src/lib/email-renderer');
  const invite = await import('../src/lib/emails/early-access-invite');
  const APP = process.env.APP_URL!;
  const items: Array<{ id: string; label: string; group: string; html: string; subject: string }> = [];

  // As imagens do nosso site vêm de public/, para se verem antes de publicadas.
  const localImages = (html: string) => html.replace(/(src=")https?:\/\/[^"/]+\/(images\/[^"?]+)/g, (match, pre: string, path: string) => {
    if (!match.includes(APP) || !existsSync(join('public', path))) return match;
    mkdirSync(dirname(join(out, path)), { recursive: true });
    copyFileSync(join('public', path), join(out, path));
    return pre + path;
  });

  const add = (group: string, id: string, label: string, make: () => { subject: string; html: string }) => {
    try {
      const { subject, html } = make();
      items.push({ id, label, group, html, subject });
    } catch (error) {
      console.warn(`  ! ${id}: ${(error as Error).message}`);
    }
  };

  const edition = (language: string) => JSON.parse(readFileSync(`scripts/newsletter-editions/2026-11-${language}.json`, 'utf8'));
  for (const language of ['pt', 'en'] as const) {
    for (const template of Object.values(r.MARKETING_EMAIL_TEMPLATES) as Array<{ key: string; name: string }>) {
      add(`Marketing ${language.toUpperCase()}`, `mk-${template.key}-${language}`, `${template.name} (${template.key})`, () =>
        r.renderMarketingTemplateEmail({
          templateKey: template.key as any,
          // A newsletter mostra a última edição real, tal como o script de envio a monta.
          ...(template.key === 'newsletter_monthly' ? { articles: edition(language).articles, subjectOverride: edition(language).subject, bodyOverride: edition(language).intro.join('\n') } : {}),
          name: 'Maria Silva',
          language,
          unsubscribeUrl: `${APP}/cancelar-subscricao?e=x&t=y`,
          pilgrimageName: 'Caminho Mariano 2027',
          pilgrimageUrl: `${APP}/peregrinacoes/peregrinacao-mariana-2027`,
          pilgrimageVacancies: 12,
        } as any),
      );
    }
  }

  const locale = 'pt' as const;
  add('Transacionais', 'tx-quota', 'Lembrete de quota', () => r.renderQuotaReminderEmail({ toEmail: 'a@b.pt', memberName: 'Maria Silva', memberNumber: '123', nextQuotaDate: '2027-01-31', membershipUrl: `${APP}/member/quota`, daysUntilDue: 7, locale } as any));
  add('Transacionais', 'tx-receipt', 'Recibo de membro', () => r.renderMemberReceiptEmail({ toEmail: 'a@b.pt', memberName: 'Maria Silva', memberNumber: '123', amount: 25, currency: 'EUR', hasDiploma: true, kind: 'new', paymentMethod: 'Cartão', paymentReference: 'REF-123', paidAt: '2026-12-20', locale } as any));
  add('Transacionais', 'tx-donation', 'Recibo de donativo', () => r.renderDonationReceiptEmail({ toEmail: 'a@b.pt', donorName: 'Maria Silva', amount: 50, currency: 'EUR', locale } as any));
  add('Transacionais', 'tx-magic', 'Link de acesso', () => r.renderAuthMagicLinkEmail({ magicLink: `${APP}/auth/x`, locale }));
  add('Transacionais', 'tx-recovery', 'Recuperar palavra-passe', () => r.renderAuthRecoveryEmail({ recoveryLink: `${APP}/auth/r`, codeEntryLink: `${APP}/auth/c`, otpCode: '123456', locale } as any));
  add('Transacionais', 'tx-booking-access', 'Acesso à inscrição', () => r.renderBookingAccessLinkEmail({ accessLink: `${APP}/a`, directAccessLink: `${APP}/b`, pilgrimageName: 'Caminho Mariano 2027', locale }));
  add('Transacionais', 'tx-pay-reminder', 'Lembrete de pagamento (peregrinação)', () => r.renderPilgrimagePaymentReminderEmail({ toEmail: 'a@b.pt', recipientName: 'Maria Silva', pilgrimageName: 'Caminho Mariano 2027', obligationLabel: '1.ª prestação', dueDate: '2026-12-10', amountDue: 450, totalRemaining: 1800, bookingUrl: `${APP}/peregrinacoes/inscricao/1`, stage: 'upcoming_3d', locale } as any));
  add('Transacionais', 'tx-revoked', 'Adesão terminada', () => r.renderMembershipRevokedEmail({ name: 'Maria Silva', payLink: `${APP}/member/quota`, locale }));
  add('Transacionais', 'tx-preparing', 'Pedido em preparação', () => r.renderStorePreparingEmail({ orderRef: 'A123', buyerName: 'Maria Silva' }));
  add('Transacionais', 'tx-welcome', 'Boas-vindas', () => r.renderWelcomeEmail({ name: 'Maria Silva', email: 'a@b.pt' } as any));
  add('Transacionais', 'tx-lead', 'Lead geral', () => r.renderGeneralLeadEmail({ name: 'Maria', email: 'a@b.pt', locale } as any));

  add('Transacionais', 'tx-code', 'Código de entrada', () => r.renderAuthCodeEmail({ otpCode: '123456', locale }));
  add('Transacionais', 'tx-booking', 'Confirmação de inscrição', () => r.renderBookingConfirmationEmail({ bookingId: '1', email: 'a@b.pt', pilgrimageName: 'Caminho Mariano 2027', amount: 500, totalAmount: 2350, paymentMethod: 'card', magicLink: `${APP}/a`, directBookingUrl: `${APP}/b`, locale }));
  add('Transacionais', 'tx-plan', 'Pagamento parcelado', () => r.renderBookingPaymentPlanUpdatedEmail({ recipientName: 'Maria Silva', pilgrimageName: 'Caminho Mariano 2027', bookingUrl: `${APP}/b`, totalAmount: 2350, depositAmount: 500, depositPending: true, pilgrimCount: 1, installments: [{ date: '2027-02-15', amount: 925 }, { date: '2027-03-15', amount: 925 }], locale }));
  add('Transacionais', 'tx-factpt', 'Fatura', () => r.renderFactPtFiscalDocumentEmail({ recipientName: 'Maria Silva', documentLabel: 'Fatura-Recibo', documentNumber: 'FR 2026Q/12', sourceLabel: 'Quota de membro', sandbox: true, locale } as any));
  add('Transacionais', 'tx-donation-monthly', 'Doação mensal', () => r.renderDonationMonthlyEmail({ kind: 'started', donorName: 'Maria Silva', amount: 20, nextChargeOn: '2027-01-20', cardSuffix: '1234', manageUrl: `${APP}/d`, locale }));
  add('Transacionais', 'tx-early-code', 'Acesso antecipado (código)', () => r.renderEarlyAccessCodeEmail({ name: 'Maria', pilgrimageUrl: `${APP}/p`, accessCode: 'MARIA27', unsubscribeUrl: `${APP}/cancelar-subscricao`, locale }));
  add('Transacionais', 'tx-early-invite', 'Acesso antecipado (convite)', () => invite.renderEarlyAccessInviteEmail({ recipientName: 'Maria', unsubscribeUrl: `${APP}/cancelar-subscricao` }));
  add('Transacionais', 'tx-member-link', 'Link da área de membro', () => r.renderMemberAreaMagicLinkEmail({ memberName: 'Maria Silva', memberNumber: 123, magicLink: `${APP}/m`, locale }));
  add('Transacionais', 'tx-brochure', 'Roteiro', () => r.renderBrochureEmail({ name: 'Maria Silva', pilgrimageName: 'Caminho Mariano 2027', pdfUrl: `${APP}/r.pdf`, locale } as any));
  add('Transacionais', 'tx-diploma', 'Diploma', () => r.renderMemberDiplomaEmail({ memberName: 'Maria Silva', locale } as any));
  add('Transacionais', 'tx-quota-warning', 'Aviso de anuidade', () => r.renderQuotaWarningEmail({ name: 'Maria', daysRemaining: 5, payLink: `${APP}/q` }));
  add('Transacionais', 'tx-quota-overdue', 'Anuidade em atraso', () => r.renderQuotaOverdueEmail({ name: 'Maria', payLink: `${APP}/q` }));
  add('Transacionais', 'tx-abandon', 'Inscrição por concluir', () => r.renderAbandonmentRecoveryEmail({ name: 'Maria Silva', pilgrimageName: 'Caminho Mariano 2027', recoveryLink: `${APP}/r` } as any));

  const order = { orderRef: 'A123', buyerName: 'Maria Silva', buyerEmail: 'a@b.pt', subtotal: '30,00 €', shippingCost: '4,00 €', vat: '1,80 €', total: '34,00 €', totalAmount: 34, items: [{ name: 'Guia do Peregrino', qty: 1, unit_price: 12 }, { name: 'Diário de Conchita', qty: 1, unit_price: 18 }], hasDigital: true, downloadLinks: [{ name: 'Guia do Peregrino', url: `${APP}/x` }], shipping: true, claimUrl: `${APP}/c` };
  add('Loja', 'st-buyer', 'Encomenda confirmada', () => r.renderStoreBuyerEmail(order));
  add('Loja', 'st-shipping', 'Encomenda enviada', () => r.renderStoreShippingEmail({ ...order, tracking: 'RR123456789PT', carrierName: 'CTT', carrierId: 'ctt', shippedAt: '2026-12-20', shippingAddress: 'Rua da Fé, 12\n1000-001 Lisboa' }));
  add('Loja', 'st-owner', 'Nova encomenda (equipa)', () => r.renderStoreOwnerEmail(order));

  add('Leilão', 'au-new', 'Nova peça', () => r.renderAuctionAnnouncementEmail({ recipientName: 'Maria', itemTitle: 'Terço de prata', imageUrl: `${APP}/images/igrejagarabandal.jpg`, startingPrice: 5000, endsAt: '2027-01-10', itemUrl: `${APP}/l`, locale }));
  add('Leilão', 'au-outbid', 'Lance ultrapassado', () => r.renderAuctionOutbidEmail({ email: 'a@b.pt', itemTitle: 'Terço de prata', yourBid: 60, newBid: 70, minIncrement: 5, itemUrl: `${APP}/l`, locale }));
  add('Leilão', 'au-winner', 'Leilão ganho', () => r.renderAuctionWinnerEmail({ email: 'a@b.pt', winnerName: 'Maria', itemTitle: 'Terço de prata', winningBid: 7000, paymentDeadlineHours: 48, itemUrl: `${APP}/l` }));
  add('Leilão', 'au-paid', 'Pagamento do leilão', () => r.renderAuctionPaymentConfirmedEmail({ itemTitle: 'Terço de prata', winnerName: 'Maria', winningBid: 7000, paymentMethod: 'MB WAY', paidAt: '2026-12-20' }));

  for (const kind of ['invite', 'received', 'verified', 'rejected', 'revoked', 'guide_parish', 'guide_members'] as const) {
    add('Padres', `cl-${kind}`, `Padre — ${kind}`, () => r.renderClergyEmail({ kind, clergyKind: 'priest', name: 'Pe. Pedro Alexandre', shortName: 'Pe. Pedro', note: 'Foto ilegível', parishName: 'São José' }));
  }

  add('Equipa', 'ad-membership', 'Novo membro', () => r.renderMembershipEmail({ kind: 'new', memberName: 'Maria Silva', memberEmail: 'a@b.pt', memberNumber: 123, amount: 25, paymentMethod: 'Cartão', paidAt: '2026-12-20', nextQuotaDate: '2027-12-20' }));
  add('Equipa', 'ad-receipt', 'Comprovativo recebido', () => r.renderPaymentReceiptAdminNotification({ bookingId: 'abcdef123456', customerName: 'Maria Silva', customerEmail: 'a@b.pt', pilgrimageName: 'Caminho Mariano 2027', installmentLabel: 'Sinal', receiptUrl: `${APP}/c` } as any));
  add('Equipa', 'ad-booking', 'Nova inscrição', () => r.renderBookingAdminNotification({ bookingId: 'abc', pilgrimageName: 'Caminho Mariano 2027', customerName: 'Maria Silva', customerEmail: 'a@b.pt', numberOfPilgrims: 2, totalAmount: 4700, paymentMethod: 'Transferência' } as any));
  add('Equipa', 'ad-reports', 'Denúncias', () => r.renderIntentionReportsAlertEmail({ reportCount: 2, items: [{ intention: 'Texto de exemplo', hidden: true, reasons: ['spam'] }], adminUrl: `${APP}/admin` }));
  add('Equipa', 'ad-clergy', 'Pedido de padre', () => r.renderClergyTeamEmail({ stage: 'new', name: 'Pe. Pedro', clergyKind: 'priest', diocese: 'Lisboa', contact: 'a@b.pt', submittedAt: '2026-12-20T10:00:00Z', adminUrl: `${APP}/admin` }));

  const rows: string[] = [];
  let group = '';
  for (const item of items) {
    writeFileSync(join(out, `${item.id}.html`), localImages(item.html));
    if (item.group !== group) {
      group = item.group;
      rows.push(`<h2>${group}</h2>`);
    }
    rows.push(`<figure><figcaption><a href="${item.id}.html" target="_blank">${item.label}</a><br><small>${item.subject.replace(/</g, '&lt;')}</small></figcaption><div class="frame"><iframe src="${item.id}.html" loading="lazy" scrolling="no"></iframe></div></figure>`);
  }
  writeFileSync(
    join(out, 'index.html'),
    `<!doctype html><meta charset="utf-8"><title>Folha de contactos — emails</title><style>
body{font-family:Inter,system-ui,sans-serif;margin:24px;background:#f4f6fa;color:#0f1b33}h2{margin:32px 0 12px}
.grid{display:flex;flex-wrap:wrap;gap:24px}figure{margin:0;width:330px}figcaption{font-size:13px;margin-bottom:6px;line-height:1.35}
.frame{width:330px;height:560px;overflow:hidden;border:1px solid #e2e7f0;border-radius:8px;background:#fff}
iframe{width:660px;height:1120px;border:0;transform:scale(.5);transform-origin:0 0}</style>
<h1>Folha de contactos — ${items.length} emails</h1><div class="grid-wrap">${rows.join('\n').replace(/<h2>/g, '</div><h2>').replace(/<\/h2>/g, '</h2><div class="grid">') + '</div>'}</div>`,
  );
  console.log(`${items.length} emails em ${out}/index.html`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
