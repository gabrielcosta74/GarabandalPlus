/** Família: acesso, códigos, faturas, leilão, padres e avisos internos. Simples, sem fotografias. */
import { Button, Card, Code, Header, HeadingSmall, InfoRow, Layout, LINK_STYLE, Note, NotePanel, Photo, Section, Text, TitledList, WhatsAppButton, contactMail, contactWa, escapeHtml } from './ui';
import { APP_URL } from '../config';
import type { MembershipNotificationInput, EmailLocale, FactPtFiscalDocumentRendererInput, GeneralLeadInput, BookingAdminNotificationInput, PaymentReceiptAdminNotificationInput, AuctionOutbidInput, AuctionWinnerInput, AuctionAdminNotificationInput, AuctionPaymentConfirmedInput, AuctionAnnouncementInput, ClergyEmailInput } from './types';
import { COLORS, formatCurrency, formatDate } from './helpers';

export const renderMembershipEmail = (payload: MembershipNotificationInput) => {
  // Admin-facing label (subject), so a neutral fallback is fine.
  const memberLabel = payload.memberName || payload.memberEmail || 'novo membro';
  const amountText = formatCurrency(payload.amount, payload.currency || "EUR");
  const isRenewal = payload.kind === "renewal";

  return {
    subject: `Nova ${isRenewal ? "Renovação" : "Inscrição"} - ${memberLabel}`,
    html: Layout({
      title: isRenewal ? "Renovação de Anuidade" : "Nova Inscrição de Membro",
      children: `
                ${Header({
        title: isRenewal
          ? "Anuidade Renovada"
          : "Novo Membro Registado",
        subtitle: memberLabel,
      })}
                ${Section({
        children: `
                        ${Text("Foi processado com sucesso um pagamento de anuidade.")}
                        ${Card({
          children: `
                                ${InfoRow({ label: "Membro", value: memberLabel })}
                                ${InfoRow({ label: "Email", value: payload.memberEmail || "-" })}
                                ${InfoRow({ label: "Nº de Membro", value: payload.memberNumber || "Pendente" })}
                                ${InfoRow({ label: "Valor", value: amountText })}
                                ${InfoRow({ label: "Método", value: payload.paymentMethod })}
                                ${InfoRow({ label: "Próximo Vencimento", value: formatDate(payload.nextQuotaDate) })}
                                ${InfoRow({ label: "Data Pagamento", value: formatDate(payload.paidAt), isLast: true })}
                            `,
        })}
                    `,
      })}
            `,
    }),
  };
};

const localizeFactPtEmailSourceLabel = (
  sourceLabel: string,
  locale: EmailLocale | undefined,
) => {
  if (locale !== "en") return sourceLabel;

  return sourceLabel
    .replace(
      /^Doação\s*-\s*Associação do Apostolado de Garabandal$/i,
      "Donation - Association of the Apostolate of Garabandal",
    )
    .replace(/^Peregrinação\s+a\s+/i, "Pilgrimage to ")
    .replace(/^Peregrinação\s+de\s+/i, "Pilgrimage ")
    .replace(/\bItália\b/gi, "Italy")
    .replace(/\bEspanha\b/gi, "Spain")
    .replace(/\bFrança\b/gi, "France")
    .replace(/\s+e\s+/gi, " and ")
    .replace(/\bJaneiro\b/gi, "January")
    .replace(/\bFevereiro\b/gi, "February")
    .replace(/\bMarço\b/gi, "March")
    .replace(/\bAbril\b/gi, "April")
    .replace(/\bMaio\b/gi, "May")
    .replace(/\bJunho\b/gi, "June")
    .replace(/\bJulho\b/gi, "July")
    .replace(/\bAgosto\b/gi, "August")
    .replace(/\bSetembro\b/gi, "September")
    .replace(/\bOutubro\b/gi, "October")
    .replace(/\bNovembro\b/gi, "November")
    .replace(/\bDezembro\b/gi, "December")
    .replace(/\s+—\s+Pagamento total$/i, " — Full payment")
    .replace(/\s+—\s+Valor restante$/i, " — Remaining balance")
    .replace(/\s+—\s+Prestação$/i, " — Installment")
    .replace(/\s+—\s+Sinal$/i, " — Deposit");
};

export const renderFactPtFiscalDocumentEmail = (
  payload: FactPtFiscalDocumentRendererInput,
) => {
  const isEn = payload.locale === "en";
  const recipientName = escapeHtml(payload.recipientName?.trim() || "Cliente");
  const documentLabelText = isEn
    ? payload.documentLabel.trim() === "Fatura-Recibo"
      ? "Invoice-Receipt"
      : payload.documentLabel.trim() === "Fatura Simplificada"
        ? "Simplified Invoice"
        : payload.documentLabel.trim() || "Invoice"
    : payload.documentLabel.trim() || "Fatura";
  const documentLabel = escapeHtml(documentLabelText);
  const documentNumberText = payload.documentNumber.trim().replace(/[\r\n]+/g, " ");
  const documentNumber = escapeHtml(payload.documentNumber);
  const sourceLabelText = localizeFactPtEmailSourceLabel(
    payload.sourceLabel.trim().replace(/\s+/g, " "),
    payload.locale,
  );
  const sourceLabel = escapeHtml(sourceLabelText);
  const sandboxNotice = payload.sandbox
    ? Text(`<strong>${isEn ? "SANDBOX — TEST WITHOUT FISCAL VALUE" : "SANDBOX — TESTE SEM VALOR FISCAL"}</strong>`, `color:${COLORS.error};`)
    : "";

  return {
    subject: `${payload.sandbox ? "[SANDBOX] " : ""}${documentLabelText} ${documentNumberText} — ${sourceLabelText}`,
    html: Layout({
      title: documentLabelText,
      preview: isEn
        ? `${documentLabelText} ${documentNumberText}, regarding ${sourceLabelText}, is attached.`
        : `${documentLabelText} ${documentNumberText}, referente a ${sourceLabelText}, segue em anexo.`,
      children: `
        ${Header({
          title: isEn ? `Your ${documentLabel}` : `A sua ${documentLabel}`,
          subtitle: sourceLabel,
        })}
        ${Section({
          children: `
            ${sandboxNotice}
            ${Text(isEn ? `Hello <strong>${recipientName}</strong>,` : `Olá <strong>${recipientName}</strong>,`)}
            ${Text(isEn
              ? `We confirm the issuance of your <strong>${documentLabel} ${documentNumber}</strong>, regarding <strong>${sourceLabel}</strong>.`
              : `Confirmamos a emissão da sua <strong>${documentLabel} ${documentNumber}</strong>, referente a <strong>${sourceLabel}</strong>.`)}
            ${Text(isEn
              ? "The official PDF is attached. No further action is required."
              : "O PDF oficial segue em anexo e não precisa de fazer mais nada.")}
            ${Card({
              children: `
                ${InfoRow({ label: isEn ? "Document" : "Documento", value: `${documentLabel} ${documentNumber}` })}
                ${InfoRow({ label: isEn ? "Regarding" : "Referente", value: sourceLabel, isLast: true })}
              `,
            })}
            ${Text(
              isEn
                ? "Please keep this email and the attached invoice for future reference."
                : "Guarde este email e a fatura em anexo para consulta futura.",
              `margin-bottom:0;color:${COLORS.textLight};`,
            )}
          `,
        })}
      `,
    }),
  };
};

export const renderPaymentReceiptAdminNotification = (
  payload: PaymentReceiptAdminNotificationInput,
) => {
  return {
    subject: `Novo Comprovativo Recebido: ${payload.pilgrimageName}`,
    html: Layout({
      title: "Novo Comprovativo de Pagamento",
      preview: "Foi recebido um novo comprovativo para validação.",
      children: `
                ${Header({
        title: "Comprovativo de Transferência",
        subtitle: payload.pilgrimageName,
      })}
                ${Section({
        children: `
                        ${Text("Foi enviado um novo comprovativo de transferência bancária que necessita de validação.")}
                        ${Card({
          children: `
                                ${InfoRow({ label: "Reserva", value: `Ref. ${payload.bookingId.slice(0, 8).toUpperCase()}` })}
                                ${InfoRow({ label: "Titular", value: payload.customerName })}
                                ${InfoRow({ label: "Email", value: payload.customerEmail })}
                                ${InfoRow({ label: "Referente a", value: payload.installmentLabel, isLast: true })}
                            `,
        })}
                        ${Text("Pode consultar e validar o comprovativo no painel de administração.")}
                        ${Button({ label: "Verificar nas Reservas", url: `${APP_URL}/admin/peregrinacoes` })}
                        ${Text("O comprovativo também está referenciado a este email (link direto abaixo).")}
                        ${Text(`<a href="${payload.receiptUrl}" style="${LINK_STYLE}">Ver ficheiro do comprovativo</a>`)}
                    `,
      })}
            `,
    }),
  };
};

export const renderGeneralLeadEmail = (payload: GeneralLeadInput) => {
  const locale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const trimmedName = (payload.name || '').trim();
  const firstName = trimmedName.split(' ')[0] || (isEn ? 'friend' : 'amigo(a)');
  return {
    subject: isEn ? `${firstName}, we received your interest — we are watching` : `${firstName}, recebemos o seu interesse — ficamos atentos`,
    html: Layout({
      title: isEn ? "Interest Registered" : "Interesse Registado",
      preview: isEn ? "You will be among the first to know about new dates and places." : "Será dos primeiros a saber sobre novas datas e vagas.",
      locale,
      children: `
                ${Header({ title: isEn ? "Your interest has been noted" : "O seu interesse foi registrado", subtitle: "Apostolado de Garabandal" })}
                ${Section({
        children: `
                        ${Text(isEn ? `Hello ${firstName},` : `Olá ${firstName},`)}
                        ${Text(isEn
          ? "Your contact has been registered. When there are new dates, places or relevant opportunities, we will reach out to you directly — before the public announcement."
          : "O seu contacto foi registrado. Quando existirem novas datas, vagas ou oportunidades relevantes, entraremos diretamente em contato com você — antes de anunciarmos ao público."
        )}
                        ${Text(isEn
          ? `In the meantime, you can browse the pilgrimages we currently have open. If you have any questions, message us on ${contactWa} or email ${contactMail}.`
          : `Entretanto, pode ver as peregrinações que estão abertas. Se tiver alguma questão, fale com a gente pelo ${contactWa} ou por ${contactMail}.`
        )}
                        ${Button({ label: isEn ? "View Pilgrimages" : "Ver Peregrinações", url: isEn ? `${APP_URL}/en/pilgrimages` : `${APP_URL}/peregrinacoes` })}
                    `,
      })}
            `,
    }),
  };
};

export const renderDonationNotification = (payload: any) => ({
  subject: `Nova doação registada (${formatCurrency(payload.amount)})`,
  html: Layout({
    title: "Nova Doação",
    children: Header({ title: "Nova doação" }) + Section({
      children: `
                ${Text("Foi registada uma nova doação no sistema.")}
                ${Card({
        children: `
                        ${InfoRow({ label: "Doador", value: payload.donorName || "-" })}
                        ${InfoRow({ label: "Email", value: payload.donorEmail || "-" })}
                        ${InfoRow({ label: "Valor", value: formatCurrency(payload.amount) })}
                        ${InfoRow({ label: "Método", value: payload.paymentMethod || "-", isLast: true })}
                    `,
      })}
`,
    }),
  }),
});

export const renderAuctionAnnouncementEmail = (payload: AuctionAnnouncementInput) => {
  const isEn = payload.locale === "en";
  const cur: EmailLocale = isEn ? "en" : "pt";
  const priceCents = payload.currentBid || payload.startingPrice;
  const endsLabel = formatDate(payload.endsAt, cur);
  const t = isEn
    ? {
        subject: `New charity auction: "${payload.itemTitle}"`,
        title: "A new piece is up for auction",
        preview: `Bid on "${payload.itemTitle}" and support the Apostolate.`,
        greeting: payload.recipientName ? `Hello ${payload.recipientName},` : "Hello,",
        intro: "A new piece is now available in our charity auction. Every bid supports the building of the Apostolate House of Garabandal.",
        startsAt: payload.currentBid ? "Current bid" : "Starting price",
        ends: "Auction ends",
        cta: "View &amp; Bid",
        footer: "If you do not wish to receive these announcements, you can unsubscribe at any time.",
      }
    : {
        subject: `Novo leilão solidário: "${payload.itemTitle}"`,
        title: "Uma nova peça está em leilão",
        preview: `Licite em "${payload.itemTitle}" e apoie o Apostolado.`,
        greeting: payload.recipientName ? `Olá ${payload.recipientName},` : "Olá,",
        intro: "Está disponível uma nova peça no nosso leilão solidário. Cada lance contribui para a construção da Casa do Apostolado de Garabandal.",
        startsAt: payload.currentBid ? "Lance atual" : "Valor mínimo",
        ends: "O leilão termina a",
        cta: "Ver e Licitar",
        footer: "Se não quiser receber estes anúncios, pode cancelar a subscrição a qualquer momento.",
      };

  return {
    subject: t.subject,
    html: Layout({
      title: t.title,
      preview: t.preview,
      locale: cur,
      children: `
            ${Header({ title: t.title, subtitle: payload.itemTitle })}
            ${Section({
        children: `
                    ${Text(t.greeting)}
                    ${Text(t.intro)}
                    ${payload.imageUrl
            ? Photo(payload.imageUrl, payload.itemTitle)
            : ""}
                    ${Card({
          children: `
                            ${InfoRow({ label: isEn ? "Piece" : "Peça", value: payload.itemTitle })}
                            ${InfoRow({ label: t.startsAt, value: `<strong>${formatCurrency(priceCents / 100, "EUR", cur)}</strong>` })}
                            ${InfoRow({ label: t.ends, value: endsLabel, isLast: true })}
                        `,
        })}
                    ${Button({ label: t.cta, url: payload.itemUrl })}
                    ${Note(t.footer)}
                `,
      })}
`,
    }),
  };
};

export const renderAuctionOutbidEmail = (payload: AuctionOutbidInput) => {
  const isEn = payload.locale === "en";
  const minNext = payload.newBid + (payload.minIncrement ?? 0);
  const t = isEn
    ? {
        subject: `Charity Auction: your bid was outbid — "${payload.itemTitle}"`,
        title: "Your bid was outbid",
        preview: `Your bid of ${formatCurrency(payload.yourBid, "EUR", "en")} has been beaten.`,
        intro: "Someone has placed a higher bid in the charity auction.",
        item: "Item",
        yourBid: "Your bid",
        newHigh: "New highest bid",
        minNow: "Minimum bid now",
        cta: "Bid Again",
        encourage: "There's still time to bid again and secure this piece.",
        footer: "The charity auction goes entirely to the mission of the Apostolate.",
      }
    : {
        subject: `Leilão Solidário: o seu lance foi ultrapassado — "${payload.itemTitle}"`,
        title: "O seu lance foi ultrapassado",
        preview: `O seu lance de ${formatCurrency(payload.yourBid)} foi superado.`,
        intro: "Alguém fez um lance mais alto no leilão solidário.",
        item: "Peça",
        yourBid: "O seu lance",
        newHigh: "Novo lance mais alto",
        minNow: "Lance mínimo agora",
        cta: "Licitar Novamente",
        encourage: "Ainda vai a tempo de voltar a licitar e garantir esta peça!",
        footer: "O leilão solidário reverte integralmente para a missão do Apostolado.",
      };
  const cur = isEn ? "en" : "pt";

  return {
    subject: t.subject,
    html: Layout({
      title: t.title,
      preview: t.preview,
      locale: cur,
      children: `
            ${Header({
        title: t.title,
        subtitle: payload.itemTitle,
      })}
            ${Section({
        children: `
                    ${Text(t.intro)}
                    ${Card({
          children: `
                            ${InfoRow({ label: t.item, value: payload.itemTitle })}
                            ${InfoRow({ label: t.yourBid, value: formatCurrency(payload.yourBid, "EUR", cur) })}
                            ${InfoRow({ label: t.newHigh, value: `<strong>${formatCurrency(payload.newBid, "EUR", cur)}</strong>` })}
                            ${InfoRow({ label: t.minNow, value: formatCurrency(minNext, "EUR", cur), isLast: true })}
                        `,
        })}
                    ${Text(t.encourage)}
                    ${Button({ label: t.cta, url: payload.itemUrl })}
                    ${Note(t.footer)}
                `,
      })}
`,
    }),
  };
};

export const renderAuctionWinnerEmail = (payload: AuctionWinnerInput) => ({
  subject: `Parabéns! Ganhou o leilão — "${payload.itemTitle}"`,
  html: Layout({
    title: "Leilão Vencido",
    preview: `Ganhou "${payload.itemTitle}" por ${formatCurrency(payload.winningBid / 100)}.`,
    children: `
            ${Header({
      title: "Parabéns, ganhou o leilão!",
      subtitle: payload.itemTitle,
    })}
            ${Section({
      children: `
                    ${Text(`Olá ${payload.winnerName || "vencedor"},`)}
                    ${Text(`O seu lance foi o vencedor no <strong>Leilão Solidário</strong>! A peça <strong>"${payload.itemTitle}"</strong> é sua.`)}
                    ${Card({
        children: `
                            ${InfoRow({ label: "Peça", value: payload.itemTitle })}
                            ${InfoRow({ label: "Lance vencedor", value: `<strong>${formatCurrency(payload.winningBid / 100)}</strong>` })}
                            ${InfoRow({ label: "Prazo para pagamento", value: `${payload.paymentDeadlineHours}h a partir de agora`, isLast: true })}
                        `,
      })}
                    ${NotePanel(`Tem ${payload.paymentDeadlineHours} horas para pagar`, "Aceda à página do leilão para escolher o método de pagamento e fornecer a morada de envio.")}
                    ${Button({ label: "Pagar Agora", url: payload.itemUrl })}
                    ${Note(`Se precisar de ajuda com o pagamento, contacte-nos pelo ${contactWa} ou por ${contactMail}.`)}
                    ${Note("Obrigado por participar no leilão solidário. A sua contribuição faz a diferença!")}
                `,
    })}
`,
  }),
});

export const renderAuctionAdminNotificationEmail = (
  payload: AuctionAdminNotificationInput,
) => ({
  subject: `Leilão terminado: "${payload.itemTitle}" — ${formatCurrency(payload.winningBid)} `,
  html: Layout({
    title: "Leilão Terminado",
    children: `
            ${Header({
      title: "Leilão Solidário Terminado",
      subtitle: payload.itemTitle,
    })}
            ${Section({
      children: `
                    ${Text("Um leilão solidário terminou com sucesso.")}
                    ${Card({
        children: `
                            ${InfoRow({ label: "Peça", value: payload.itemTitle })}
                            ${InfoRow({ label: "Vencedor", value: payload.winnerEmail })}
                            ${InfoRow({ label: "Lance vencedor", value: formatCurrency(payload.winningBid) })}
                            ${InfoRow({ label: "Total de lances", value: payload.totalBids, isLast: true })}
                        `,
      })}
                    ${Button({ label: "Ver no Admin", url: `${APP_URL}/admin/leilao` })}
                `,
    })}
`,
  }),
});

export const renderAuctionPaymentConfirmedEmail = (
  payload: AuctionPaymentConfirmedInput,
) => ({
  subject: `Pagamento Confirmado: "${payload.itemTitle}"`,
  html: Layout({
    title: "Pagamento de Leilão Confirmado",
    preview: `Recebemos o pagamento de ${formatCurrency(payload.winningBid / 100)} referente à peça "${payload.itemTitle}".`,
    children: `
            ${Header({
      title: "Pagamento Confirmado",
      subtitle: payload.itemTitle,
    })}
            ${Section({
      children: `
                    ${Text(`Olá ${payload.winnerName || "vencedor"},`)}
                    ${Text(`Confirmamos a receção do seu pagamento para o <strong>Leilão Solidário</strong> da peça <strong>"${payload.itemTitle}"</strong>. O seu envio será preparado em breve.`)}
                    ${Card({
        children: `
                            ${InfoRow({ label: "Referência", value: payload.itemTitle })}
                            ${InfoRow({ label: "Valor Pago", value: `<strong>${formatCurrency(payload.winningBid / 100)}</strong>` })}
                            ${InfoRow({ label: "Data", value: formatDate(payload.paidAt) })}
                            ${payload.paymentReference ? InfoRow({ label: "Ref. Pagamento", value: payload.paymentReference }) : ""}
                            ${InfoRow({ label: "Método / Agente", value: payload.paymentMethod, isLast: true })}
                        `,
      })}
                    ${Note("Em nome do Apostolado de Garabandal, agradecemos a sua generosa contribuição! Entraremos em contacto brevemente, ou receberá o tracking assim que for expedido.")}
                `,
    })}
`,
  }),
});

export const renderBookingAdminNotification = (
  payload: BookingAdminNotificationInput,
) => ({
  subject: `Nova inscrição recebida: ${payload.pilgrimageName} (${payload.numberOfPilgrims} peregrinos)`,
  html: Layout({
    title: "Nova Inscrição Recebida",
    children: `
            ${Header({
      title: "Nova Inscrição Registada",
      subtitle: payload.pilgrimageName,
    })}
            ${Section({
      children: `
                    ${Text("Foi registada uma nova inscrição numa peregrinação.")}
                    ${Card({
        children: `
                            ${InfoRow({ label: "Referência da Inscrição", value: payload.bookingId })}
                            ${InfoRow({ label: "Peregrinação", value: payload.pilgrimageName })}
                            ${InfoRow({ label: "Cliente", value: payload.customerName })}
                            ${InfoRow({ label: "Email", value: payload.customerEmail })}
                            ${InfoRow({ label: "Nº de Peregrinos", value: payload.numberOfPilgrims })}
                            ${InfoRow({ label: "Valor Total", value: formatCurrency(payload.totalAmount) })}
                            ${InfoRow({ label: "Método de Pagamento", value: payload.paymentMethod, isLast: true })}
                        `,
      })}
                    ${Button({ label: "Ver Detalhes da Inscrição", url: APP_URL + "/admin/peregrinacoes" })}
                `,
    })}
`,
  }),
});

export const renderAuthMagicLinkEmail = (payload: { magicLink: string; locale?: EmailLocale }) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';

  return {
    subject: isEn ? 'Access link to your account' : 'Link de acesso à sua conta',
    html: Layout({
      title: isEn ? 'Secure Account Access' : 'Acesso seguro à sua conta',
      preview: isEn ? 'Use this secure link to sign in.' : 'Use este link seguro para entrar na sua conta.',
      locale,
      children: `
        ${Header({
          title: isEn ? 'Access your account' : 'Aceda à sua conta',
          subtitle: isEn ? 'Secure sign-in link' : 'Link seguro de entrada',
        })}
        ${Section({
          children: `
            ${Text(isEn ? 'Click the button below to sign in securely.' : 'Clique no botão abaixo para entrar em segurança.')}
            ${Button({ label: isEn ? 'Sign In' : 'Entrar na conta', url: payload.magicLink })}
            ${Note(isEn ? 'If you did not request this access, you can ignore this email.' : 'Se não solicitou este acesso, pode ignorar este email.')}
          `,
        })}
      `,
    }),
  };
};

export const renderMemberAreaMagicLinkEmail = (payload: {
  memberName?: string | null;
  memberNumber?: number | string | null;
  magicLink: string;
  locale?: EmailLocale;
}) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const memberName = payload.memberName?.trim() || (isEn ? 'member' : 'membro');
  const firstName = memberName.split(/\s+/)[0] || memberName;

  return {
    subject: isEn
      ? `${firstName}, enter your member area`
      : `${firstName}, aceda à sua área de membro`,
    html: Layout({
      title: isEn ? 'Member Area Access' : 'Acesso à Área de Membro',
      preview: isEn
        ? 'Use this secure button to enter your member area directly.'
        : 'Use este botão seguro para entrar diretamente na sua área de membro.',
      locale,
      children: `
        ${Header({
          title: isEn ? 'Your member area is ready' : 'A sua área de membro está pronta',
          subtitle: isEn ? 'A place of prayer, formation and membership' : 'Um lugar de oração, formação e vida de membro',
        })}
        ${Section({
          children: `
            ${Text(isEn ? `Hello ${memberName},` : `Olá ${memberName},`)}
            ${Text(isEn
              ? 'Your membership in the Apostolate of Garabandal is active. We prepared this secure access so you can enter your member area directly and begin using what is available to you.'
              : 'A sua adesão ao Apostolado de Garabandal está ativa. Preparamos este acesso seguro para que você possa entrar diretamente na sua área de membro e começar a usar o que está disponível para você.'
            )}
            ${Card({
              children: `
                ${InfoRow({ label: isEn ? 'Member' : 'Membro', value: memberName })}
                ${InfoRow({ label: isEn ? 'Member No.' : 'Nº de Membro', value: payload.memberNumber || '-', isLast: true })}
              `,
            })}
            ${HeadingSmall(isEn ? 'Inside your member area' : 'Na sua área de membro')}
            ${Text(isEn
              ? 'You can watch the Holy Mass streamed from Garabandal, pray novenas and share your intentions in the Garabandal+ app, access exclusive formation content and documents, and follow your membership details.'
              : 'Pode acompanhar a Santa Missa transmitida de Garabandal, rezar novenas e entregar suas intenções no app Garabandal+, aceder a conteúdos e documentos exclusivos, e acompanhar os dados da sua adesão.'
            )}
            ${Button({ label: isEn ? 'Enter My Member Area' : 'Entrar na Minha Área de Membro', url: payload.magicLink })}
            ${Note(isEn
              ? 'This button is personal and secure. If it expires or does not open correctly, contact us and we will help you regain access.'
              : 'Este botão é pessoal e seguro. Se expirar ou não abrir corretamente, contacte-nos e ajudamos a recuperar o acesso.'
            )}
            ${Text(isEn
              ? 'May Our Lady of Garabandal accompany you in this mission of prayer.'
              : 'Que Nossa Senhora de Garabandal o acompanhe nesta missão de oração.'
            )}
          `,
        })}
      `,
    }),
  };
};

export const renderAuthRecoveryEmail = (payload: {
  recoveryLink: string;
  codeEntryLink?: string | null;
  otpCode?: string | null;
  locale?: EmailLocale;
}) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const codeBlock = payload.otpCode
    ? `
        ${HeadingSmall(isEn ? 'Or use the code' : 'Ou use o código')}
        ${Text(isEn ? 'Enter these 6 digits on the recovery screen.' : 'Introduza estes 6 dígitos no ecrã de recuperação.')}
        ${Code(escapeHtml(payload.otpCode))}
        ${payload.codeEntryLink ? Text(`<a href="${escapeHtml(payload.codeEntryLink)}" style="${LINK_STYLE}">${isEn ? 'Open the code screen' : 'Abrir o ecrã do código'}</a>`) : ''}
      `
    : '';

  return {
    subject: isEn ? 'Reset your password' : 'Defina uma nova password',
    html: Layout({
      title: isEn ? 'Password Recovery' : 'Recuperar password',
      preview: isEn ? 'Set a new password securely.' : 'Defina uma nova password em segurança.',
      locale,
      children: `
        ${Header({
          title: isEn ? 'Recover your password' : 'Recuperar password',
          subtitle: isEn ? 'Secure account access' : 'Acesso seguro à conta',
        })}
        ${Section({
          children: `
            ${Text(isEn ? 'The simplest option is the secure button below. It opens the screen where you create your new password.' : 'A opção mais simples é o botão seguro abaixo. Abre o ecrã onde cria a nova password.')}
            ${Button({ label: isEn ? 'Set New Password' : 'Definir nova password', url: payload.recoveryLink })}
            ${codeBlock}
            ${Note(isEn ? 'The button and code are personal, work only once, and expire for your security. If you did not request this, ignore this email.' : 'O botão e o código são pessoais, funcionam apenas uma vez e expiram por segurança. Se não fez este pedido, ignore este email.')}
          `,
        })}
      `,
    }),
    text: [
      isEn ? 'Reset your password' : 'Defina uma nova password',
      '',
      isEn ? 'Open this secure link:' : 'Abra este link seguro:',
      payload.recoveryLink,
      payload.otpCode ? '' : null,
      payload.otpCode ? (isEn ? `Alternative code: ${payload.otpCode}` : `Código alternativo: ${payload.otpCode}`) : null,
      payload.otpCode && payload.codeEntryLink ? payload.codeEntryLink : null,
      '',
      isEn ? 'If you did not request this, ignore this email.' : 'Se não fez este pedido, ignore este email.',
    ].filter((line): line is string => line !== null).join('\n'),
  };
};

export const renderAdminBankTransferAlertEmail = (payload: {
  customerName: string;
  customerEmail: string;
  pilgrimageName: string;
  totalAmount: number;
  numberOfPilgrims: number;
  adminUrl: string;
}) => ({
  subject: `Nova transferência bancária — ${payload.customerName} (${payload.pilgrimageName})`,
  html: Layout({
    title: 'Nova Transferência Bancária',
    preview: 'Uma inscrição foi feita por transferência bancária e precisa de validação manual.',
    children: `
      ${Header({
        title: 'Nova transferência bancária',
        subtitle: payload.pilgrimageName,
      })}
      ${Section({
        children: `
          ${Text('Um peregrino efetuou uma inscrição via <strong>transferência bancária</strong>. Verifique se o dinheiro entrou na conta e confirme o pagamento manualmente no painel.')}
          ${Card({
            children: `
              ${InfoRow({ label: 'Peregrino', value: payload.customerName })}
              ${InfoRow({ label: 'Email', value: payload.customerEmail })}
              ${InfoRow({ label: 'Peregrinação', value: payload.pilgrimageName })}
              ${InfoRow({ label: 'N.º Peregrinos', value: payload.numberOfPilgrims })}
              ${InfoRow({ label: 'Valor Total', value: formatCurrency(payload.totalAmount), isLast: true })}
            `,
          })}
          ${Button({ label: 'Ir para o Painel de Admin', url: payload.adminUrl })}
        `,
      })}
    `,
  }),
});

export const renderVolunteerApplicationEmail = (payload: {
  memberName?: string | null;
  memberEmail?: string | null;
  memberPhone?: string | null;
  numeroSocio?: number | null;
  linguas?: string[];
  disponibilidade?: string | null;
  esteveGarabandal?: string | null;
  condicaoFisica?: string | null;
  motivacao?: string | null;
  adminUrl: string;
}) => ({
  subject: `Nova candidatura de voluntariado — ${payload.memberName || payload.memberEmail || 'membro'}`,
  html: Layout({
    title: 'Nova candidatura de voluntariado',
    preview: 'Um membro candidatou-se para apoio ao peregrino em Garabandal.',
    children: `
      ${Header({
        title: 'Nova candidatura de apoio ao peregrino',
        subtitle: 'Voluntariado em Garabandal',
      })}
      ${Section({
        children: `
          ${Text('Foi submetida uma nova candidatura para o grupo de voluntariado de apoio ao peregrino em Garabandal.')}
          ${Card({
            children: `
              ${InfoRow({ label: 'Membro', value: payload.memberName || '-' })}
              ${InfoRow({ label: 'N.º de membro', value: payload.numeroSocio || '-' })}
              ${InfoRow({ label: 'Email', value: payload.memberEmail || '-' })}
              ${InfoRow({ label: 'Telefone', value: payload.memberPhone || '-' })}
              ${InfoRow({ label: 'Línguas', value: payload.linguas?.length ? payload.linguas.join(', ') : '-' })}
              ${InfoRow({ label: 'Disponibilidade', value: payload.disponibilidade || '-' })}
              ${InfoRow({ label: 'Já esteve em Garabandal', value: payload.esteveGarabandal || '-' })}
              ${InfoRow({ label: 'Condição física', value: payload.condicaoFisica || '-' })}
              ${InfoRow({ label: 'Motivação', value: (payload.motivacao || '-').replace(/\n/g, '<br/>'), isLast: true })}
            `,
          })}
          ${Text('Comprometeu-se a participar nos dias de formação obrigatória e a usar o colete identificativo do Apostolado.')}
          ${Button({ label: 'Ver candidaturas no Admin', url: payload.adminUrl })}
        `,
      })}
    `,
  }),
});

/**
 * Alerta à equipa: denúncias novas no mural de intenções da app. O texto da
 * intenção é conteúdo de um membro, por isso passa sempre por `escapeHtml`.
 */
export const renderIntentionReportsAlertEmail = (payload: {
  reportCount: number;
  items: { intention: string; hidden: boolean; reasons: string[] }[];
  adminUrl: string;
}) => {
  const reasonLabels: Record<string, string> = {
    offensive: "Conteúdo ofensivo",
    harassment: "Assédio ou discurso de ódio",
    inappropriate: "Conteúdo impróprio",
    spam: "Spam ou publicidade",
    other: "Outro motivo",
  };
  const plural = payload.reportCount === 1 ? "1 denúncia nova" : `${payload.reportCount} denúncias novas`;
  const cards = payload.items
    .map((item) =>
      Card({
        children: `
          ${Text(`<em>“${escapeHtml(item.intention)}”</em>`)}
          ${InfoRow({
            label: "Motivo",
            value: escapeHtml([...new Set(item.reasons)].map((reason) => reasonLabels[reason] ?? reason).join(", ")),
          })}
          ${InfoRow({
            label: "Estado",
            value: item.hidden ? "Escondida automaticamente (3+ denúncias)" : "Visível no mural",
            isLast: true,
          })}
        `,
      }),
    )
    .join("");

  return {
    subject: `Mural de intenções — ${plural}`,
    html: Layout({
      title: "Denúncias no mural de intenções",
      preview: `${plural} para rever no painel de moderação.`,
      children: `
        ${Header({ title: "Denúncias para rever", subtitle: plural })}
        ${Section({
          children: `
            ${Text("Membros da app denunciaram intenções do mural. A App Store pede que as denúncias sejam revistas em 24 horas: confirme se a intenção viola as regras e decida no painel.")}
            ${cards}
            ${Button({ label: "Abrir a moderação", url: payload.adminUrl })}
          `,
        })}
      `,
    }),
  };
};

/**
 * O código de 6 dígitos para entrar na app ou criar conta (01-12-2026). Só o
 * código, grande, sem botão: a app tem o ecrã onde se escreve, e o iPhone lê-o
 * do Mail para o preencher sozinho. O código vai também no assunto, para se
 * ver logo na notificação.
 */
export const renderAuthCodeEmail = (payload: { otpCode: string; locale?: EmailLocale; subtitle?: string }) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const code = escapeHtml(payload.otpCode);
  return {
    subject: isEn ? `${payload.otpCode} is your Garabandal code` : `${payload.otpCode} é o seu código Garabandal`,
    html: Layout({
      title: isEn ? 'Your code' : 'O seu código',
      preview: isEn ? `Your code is ${payload.otpCode}.` : `O seu código é ${payload.otpCode}.`,
      locale,
      children: `
        ${Header({
          title: isEn ? 'Your code' : 'O seu código',
          subtitle: payload.subtitle || (isEn ? 'Enter it in the app to continue.' : 'Escreva-o na app para continuar.'),
        })}
        ${Section({
          children: `
            ${Code(code)}
            ${Note(isEn ? 'The code works once and expires for your security. If you did not ask for it, ignore this email.' : 'O código funciona uma vez e expira por segurança. Se não o pediu, ignore este email.')}
          `,
        })}
      `,
    }),
    text: [
      isEn ? `Your Garabandal code: ${payload.otpCode}` : `O seu código Garabandal: ${payload.otpCode}`,
      '',
      isEn ? 'It works once and expires for your security. If you did not ask for it, ignore this email.' : 'Funciona uma vez e expira por segurança. Se não o pediu, ignore este email.',
    ].join('\n'),
  };
};

const clergyList = TitledList;

export const renderClergyEmail = (payload: ClergyEmailInput) => {
  const pt = payload.variant === "pt";
  /** Brasil primeiro, Portugal a seguir. */
  const w = (br: string, pp: string) => (pt ? pp : br);
  const priest = payload.clergyKind === "priest";
  const role = priest ? "padre" : "diácono";
  const short = payload.shortName?.trim() || null;
  const hello = `Olá, ${escapeHtml(short || payload.name?.trim() || (priest ? "Padre" : "Diácono"))},`;
  const note = payload.note?.trim() ? escapeHtml(payload.note.trim()) : null;
  const reason = note ? Card({ children: InfoRow({ label: "Motivo", value: note, isLast: true }) }) : "";
  const step = (n: number, text: string) => Text(`<strong>${n}.</strong> ${text}`, "margin:0 0 12px;");
  const whatsapp = (lead: string) => `${Text(lead)}${WhatsAppButton("pt")}`;
  const doubts = whatsapp(w("Alguma dúvida? Mande uma mensagem pelo WhatsApp do Apostolado.", "Alguma dúvida? Envie uma mensagem pelo WhatsApp do Apostolado."));
  const createSteps = `
    ${step(1, "Abra a app e toque em <strong>Rezar</strong>, na barra de baixo.")}
    ${step(2, "No topo, toque em <strong>Ministério</strong>.")}
    ${step(3, `Em <strong>${w("Sua paróquia", "A sua paróquia")}</strong>, toque em <strong>Página da paróquia</strong> e escreva o nome e a cidade.`)}
    ${Text("Pronto: a paróquia fica na app, com uma página e um QR para os fiéis entrarem.", "margin-top:19px;")}`;
  const ministry = clergyList([
    { title: "Missa de hoje", body: "As leituras e a Liturgia das Horas." },
    priest
      ? { title: "Para levar à Missa", body: "Os pedidos dos paroquianos." }
      : { title: "Pedidos dos fiéis", body: "Os pedidos de oração da comunidade." },
    { title: "Ritual de Bênçãos", body: "Em letra grande." },
  ]);
  const closing = Text("Que Nossa Senhora acompanhe o seu ministério.");
  const page = (subject: string, title: string, preview: string, subtitle: string, body: string) => ({
    subject,
    html: Layout({
      title,
      preview,
      children: `${Header({ title, subtitle })}${Section({ children: body })}`,
    }),
  });

  switch (payload.kind) {
    case "invite":
      return page(
        w(`Sua conta de ${role} está esperando`, `A sua conta de ${role} está à espera`),
        "Falta um passo",
        w(`Verifique sua conta de ${role} e receba o Ministério na app.`, `Verifique a sua conta de ${role} e receba o Ministério na app.`),
        w(`Verifique sua conta de ${role} na app Garabandal.`, `Verifique a sua conta de ${role} na app Garabandal.`),
        `
        ${Text(hello)}
        ${Text("Com a conta verificada, o Rezar ganha uma parte só para o seu ministério:")}
        ${ministry}
        ${Text(`O selo de ${role} aparece ao lado do seu nome na Comunidade e o Rezar+ fica incluído.`)}
        ${Card({
          children: `
            ${InfoRow({ label: "1", value: "Abra a app e toque em <strong>Perfil</strong> → <strong>Sou padre ou diácono</strong>." })}
            ${InfoRow({ label: "2", value: w("Indique a diocese e um contato.", "Indique a diocese e um contacto.") })}
            ${InfoRow({ label: "3", value: "Envie uma foto do celebret ou do cartão de clérigo.", isLast: true })}
          `,
        })}
        ${Note(w(
          "Leva dois minutos. Confirmamos cada pedido com a diocese ou a paróquia, e a foto do documento é apagada logo depois da decisão.",
          "Leva dois minutos. Confirmamos cada pedido com a diocese ou a paróquia, e a foto do documento é apagada logo a seguir à decisão.",
        ))}
        ${doubts}`,
      );
    case "received":
      return page(
        w("Recebemos seu pedido", "Recebemos o seu pedido"),
        "Pedido recebido",
        w("Vamos confirmar seus dados, normalmente em até 48 horas.", "Vamos confirmar os seus dados, normalmente em 48 horas."),
        `Verificação da conta de ${role}`,
        `
        ${Text(hello)}
        ${Text(w(
          "Obrigado. Vamos confirmar seus dados com a diocese ou a paróquia, normalmente em até 48 horas. Assim que decidirmos, avisamos por aqui e na app.",
          "Obrigado. Vamos confirmar os seus dados com a diocese ou a paróquia, normalmente em 48 horas. Assim que decidirmos, avisamos por aqui e na app.",
        ))}
        ${Note(w(
          "A foto do documento serve só para esta verificação e é apagada logo depois da decisão.",
          "A foto do documento serve só para esta verificação e é apagada logo a seguir à decisão.",
        ))}`,
      );
    case "verified":
      return page(
        short ? w(`${short}, sua conta está verificada`, `${short}, a sua conta está verificada`) : w(`Sua conta de ${role} está verificada`, `A sua conta de ${role} está verificada`),
        w("Sua conta está verificada", "A sua conta está verificada"),
        w("Três toques e sua paróquia está na app.", "Três toques e a sua paróquia fica na app."),
        w("Três toques e sua paróquia está na app.", "Três toques e a sua paróquia fica na app."),
        `
        ${Text(hello)}
        ${Text(w(
          `Sua conta de ${role} foi verificada. Obrigado pela confiança. O selo já aparece ao lado do seu nome na Comunidade, e o Rezar+ está incluído.`,
          `A sua conta de ${role} foi verificada. Obrigado pela confiança. O selo já aparece ao lado do seu nome na Comunidade, e o Rezar+ está incluído.`,
        ))}
        ${Text("<strong>Comece por aqui. Leva 2 minutos:</strong>", "margin:27px 0 14px;")}
        ${createSteps}
        ${Text(w("<strong>No Ministério você também tem:</strong>", "<strong>No Ministério também tem:</strong>"), "margin:27px 0 0;")}
        ${ministry}
        ${whatsapp(w("Se algo não estiver claro, mande uma mensagem pelo WhatsApp do Apostolado.", "Se algo não estiver claro, envie uma mensagem pelo WhatsApp do Apostolado."))}
        ${closing}`,
      );
    case "rejected":
      return page(
        w("Seu pedido de verificação", "O seu pedido de verificação"),
        "Falta acertar um detalhe",
        w("Ainda não conseguimos verificar sua conta.", "Ainda não conseguimos verificar a sua conta."),
        `Verificação da conta de ${role}`,
        `
        ${Text(hello)}
        ${Text(w("Revimos seu pedido e ainda não conseguimos verificar a conta.", "Revimos o seu pedido e ainda não conseguimos verificar a conta."))}
        ${reason}
        ${Text(w(
          "Você pode corrigir e enviar de novo na app, em <strong>Perfil</strong> → <strong>Sou padre ou diácono</strong>.",
          "Pode corrigir e enviar de novo na app, em <strong>Perfil</strong> → <strong>Sou padre ou diácono</strong>.",
        ))}
        ${doubts}`,
      );
    case "revoked":
      return page(
        w(`Sua conta de ${role}`, `A sua conta de ${role}`),
        "O selo foi retirado",
        `O selo de ${role} foi retirado da sua conta.`,
        `Conta de ${role}`,
        `
        ${Text(hello)}
        ${Text(`O selo de ${role} foi retirado da sua conta, e o Ministério deixa de aparecer na app.`)}
        ${reason}
        ${whatsapp(w(
          "Se acha que foi um engano, mande uma mensagem pelo WhatsApp do Apostolado para conversarmos.",
          "Se acha que foi um engano, envie uma mensagem pelo WhatsApp do Apostolado para falarmos.",
        ))}`,
      );
    case "guide_parish":
      return page(
        w("Sua paróquia na app, em 3 toques", "A sua paróquia na app, em 3 toques"),
        w("Sua paróquia na app", "A sua paróquia na app"),
        "Nome e cidade bastam. Depois os fiéis entram pelo QR.",
        w("Em 3 toques, pelo celular.", "Em 3 toques, no telemóvel."),
        `
        ${Text(hello)}
        ${Text(w("Sua paróquia ainda não está na app. Leva um minuto:", "A sua paróquia ainda não está na app. Leva um minuto:"))}
        ${createSteps}
        ${whatsapp(w("Se preferir, mande uma mensagem pelo WhatsApp do Apostolado e ajudamos você.", "Se preferir, envie uma mensagem pelo WhatsApp do Apostolado e ajudamos."))}
        ${closing}`,
      );
    case "guide_members": {
      const parish = payload.parishName?.trim() ? escapeHtml(payload.parishName.trim()) : null;
      return page(
        "Como trazer os paroquianos para a app",
        "Como trazer os paroquianos",
        w("Duas maneiras, as duas pelo celular.", "Duas maneiras, as duas pelo telemóvel."),
        parish || w("Sua paróquia na app", "A sua paróquia na app"),
        `
        ${Text(hello)}
        ${Text(w(
          `${parish ? `A página da <strong>${parish}</strong>` : "A página da paróquia"} já está na app. Agora faltam os paroquianos. Eles entram de duas maneiras:`,
          `${parish ? `A página da <strong>${parish}</strong>` : "A página da paróquia"} já está na app. Agora faltam os paroquianos. Entram de duas maneiras:`,
        ))}
        ${step(1, "Mostre o <strong>QR</strong> no fim da Missa: <strong>Rezar</strong> → <strong>Ministério</strong> → <strong>Mostrar QR</strong>.")}
        ${step(2, w(
          "Envie o <strong>link</strong> no grupo de WhatsApp da paróquia: na mesma tela, <strong>Enviar link</strong>.",
          "Envie o <strong>link</strong> no grupo de WhatsApp da paróquia: no mesmo ecrã, <strong>Enviar link</strong>.",
        ))}
        ${Text("Quem entra vê os horários e os avisos da paróquia na app.", "margin-top:19px;")}
        ${doubts}
        ${closing}`,
      );
    }
  }
};

/** Para a equipa: pedido novo, ou pedido à espera há mais de 48 horas. */
export const renderClergyTeamEmail = (payload: {
  stage: "new" | "stale";
  name: string;
  clergyKind: "priest" | "deacon";
  diocese: string;
  contact: string;
  submittedAt: string;
  adminUrl: string;
}) => {
  const role = payload.clergyKind === "priest" ? "padre" : "diácono";
  const name = escapeHtml(payload.name);
  const stale = payload.stage === "stale";
  const submitted = new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon",
  }).format(new Date(payload.submittedAt));
  return {
    subject: stale ? `Pedido de ${role} à espera há 2 dias: ${payload.name}` : `Novo pedido de ${role}: ${payload.name}`,
    html: Layout({
      title: stale ? "Pedido à espera" : "Pedido para verificar",
      preview: stale ? `${payload.name} está à espera de resposta.` : `${payload.name} pediu o selo de ${role}.`,
      children: `
        ${Header({ title: stale ? "Pedido à espera" : "Pedido para verificar", subtitle: `Conta de ${role} na app` })}
        ${Section({
          children: `
            ${Text(stale
              ? "Este pedido está à espera há mais de 48 horas. O email de confirmação disse que respondíamos neste prazo."
              : "Confirme com a diocese ou a paróquia antes de verificar. A decisão envia o aviso ao padre na app e por email.")}
            ${Card({
              children: `
                ${InfoRow({ label: "Nome", value: name })}
                ${InfoRow({ label: "Diocese", value: escapeHtml(payload.diocese) })}
                ${InfoRow({ label: "Contacto para confirmar", value: escapeHtml(payload.contact) })}
                ${InfoRow({ label: "Pedido enviado", value: submitted, isLast: true })}
              `,
            })}
            ${Button({ label: "Abrir Padres e diáconos", url: payload.adminUrl })}
          `,
        })}
      `,
    }),
  };
};
