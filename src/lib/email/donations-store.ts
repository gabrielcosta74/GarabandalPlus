/** Família: doações e loja. */
import { Button, Card, Header, HeadingSmall, Highlight, InfoRow, Layout, LINK_STYLE, MediaRow, Note, Section, Steps, Text, escapeHtml } from './ui';
import { APP_URL } from '../config';
import { applyStoreBookPromo, getStoreBookPromoRemainingMs, STORE_BOOK_PROMO } from '../store-promo';
import type { EmailLocale, DonationReceiptInput, DonationMonthlyEmailInput, MarketingTemplateKey, MarketingTemplateProduct, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
import { COLORS, formatCurrency, formatDate, BENEFIT_IMG, benefitChecklist, emailNotePanel, emailFeatureBlock, marketingUrl } from './helpers';

export const ProductCard = ({ title, price, imageUrl, url, locale = "pt" }: MarketingTemplateProduct & { locale?: EmailLocale }) => {
  if (!title || !url) return "";
  return MediaRow({
    image: imageUrl,
    title,
    body: price || undefined,
    url,
    linkLabel: locale === "en" ? "View product" : "Ver produto",
  });
};

const parseEuroPrice = (value?: string | null) => {
  if (!value) return null;
  const match = value.replace(/\s+/g, ' ').match(/(\d+(?:[.,]\d{1,2})?)/);
  if (!match) return null;
  const parsed = Number(match[1].replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
};

const formatPromoEuro = (value: number, locale: EmailLocale) =>
  formatCurrency(value, 'EUR', locale).replace(/\s+/g, ' ');

const storeBookPromoCountdownBlock = (locale: EmailLocale) => {
  const remainingMs = getStoreBookPromoRemainingMs();
  const totalMinutes = Math.max(0, Math.floor(remainingMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const label = locale === 'en'
    ? 'Offer ends at midnight in Brazil'
    : 'A campanha termina à meia-noite no Brasil';
  const urgency = locale === 'en'
    ? (hours > 0 ? `Only ${hours}h ${String(minutes).padStart(2, '0')}min left` : 'Less than 1 hour left')
    : (hours > 0 ? `Faltam só ${hours}h ${String(minutes).padStart(2, '0')}min` : 'Falta menos de 1 hora');

  return Highlight({
    value: urgency,
    text: `${label}. ${locale === 'en' ? 'After that, prices return to normal.' : 'Depois disso, os preços voltam ao normal.'}`,
  });
};

export const PromoProductCard = ({ title, price, imageUrl, url, label, locale = "pt" }: MarketingTemplateProduct & { locale?: EmailLocale }) => {
  if (!title || !url) return "";
  const parsedPrice = parseEuroPrice(price);
  const promoPrice = parsedPrice === null ? null : applyStoreBookPromo(parsedPrice, { name: title, category: `${label || ''} livro` });
  const discount = `-${Math.round(STORE_BOOK_PROMO.discountRate * 100)}%`;
  return MediaRow({
    image: imageUrl,
    title,
    body: promoPrice?.active
      ? `<span style="color:${COLORS.heading};font-weight:600;">${formatPromoEuro(promoPrice.discountedPrice, locale)}</span>&nbsp; <span style="text-decoration:line-through;">${formatPromoEuro(promoPrice.originalPrice, locale)}</span>&nbsp; ${discount}`
      : price || undefined,
    url,
    linkLabel: locale === "en" ? "Buy today" : "Comprar hoje",
  });
};

const donationContent = (locale: EmailLocale, variant: 'thank_you' | 'story') => {
  const isEn = locale === 'en';
  if (variant === 'story') {
    return isEn
      ? `${Text('{{greeting}},')}${Text('Your support is helping a very concrete project: the House of Welcome of the Garabandal Apostolate. It is a house in the mountains, acquired by the grace of God, to serve pilgrims and the mission.')}
        ${emailFeatureBlock({ image: BENEFIT_IMG.houseAfter, title: 'A home for prayer, service and refuge', desc: 'The house needs restoration and renovation so it can welcome the Apostolate, support pilgrims and, in the future, serve as a safe refuge according to the mission entrusted to Garabandal.' })}
        ${emailFeatureBlock({ image: BENEFIT_IMG.houseBefore, title: 'From ruins to a place of welcome', desc: 'Much of the property is still deteriorated. Every donation helps with structural works, materials, infrastructure, local labour and welcoming spaces.' })}
        ${benefitChecklist('Your donation helps rebuild', ['Foundations, walls and roof for safety', 'Water, electricity and sanitation systems', 'Rooms, kitchen and shared spaces for welcome', 'The future presence of the Apostolate in Garabandal'])}
        ${emailNotePanel('A simple way to multiply the help', 'If this project touched your heart, please share it with one family member or friend who may want to help rebuild this house. One forwarded message can become concrete help.')}
        ${Text('If you wish to continue supporting the House of Welcome, the button below gives you a simple and secure way to do it. God reward you.')}`
      : `${Text('{{greeting}},')}${Text('A sua ajuda está contribuindo para um projeto muito concreto: a Casa de Acolhimento do Apostolado de Garabandal. É uma casa nas montanhas, adquirida pela graça de Deus, para servir os peregrinos e a missão.')}
        ${emailFeatureBlock({ image: BENEFIT_IMG.houseAfter, title: 'Uma casa para oração, serviço e acolhimento', desc: 'A casa precisa de obras e requalificação para acolher o Apostolado, apoiar peregrinos e, no futuro, servir como refúgio seguro dentro da missão confiada a Garabandal.' })}
        ${emailFeatureBlock({ image: BENEFIT_IMG.houseBefore, title: 'Das ruínas a um lugar de acolhimento', desc: 'Grande parte do imóvel ainda está degradada. Cada doação ajuda em obras estruturais, materiais, infraestrutura, mão de obra local e espaços preparados para acolher.' })}
        ${benefitChecklist('A sua doação ajuda a reconstruir', ['Fundações, paredes e telhado com segurança', 'Redes de água, eletricidade e saneamento', 'Quartos, cozinha e áreas de convivência', 'A presença futura do Apostolado em Garabandal'])}
        ${emailNotePanel('Uma forma simples de multiplicar a ajuda', 'Se este projeto tocou o seu coração, compartilhe com um familiar ou amigo que talvez queira ajudar a reconstruir esta casa. Uma mensagem encaminhada pode se transformar em ajuda concreta.')}
        ${Text('Se desejar continuar apoiando a Casa de Acolhimento, o botão abaixo oferece uma forma simples e segura de contribuir. Deus lhe pague.')}`;
  }

  // Gratidão intemporal: este passo pode chegar dias ou meses depois da doação
  // (o funil inscreve também doadores antigos), por isso nunca diz "chegou agora".
  return isEn
    ? `${Text('{{greeting}},')}${Text('At some point you supported the Apostolate with a donation — and we want you to know that it was not just a transaction. It was a concrete act of faith that keeps helping the message of Garabandal reach more hearts.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.archive, title: 'Your gesture became mission', desc: 'It helps sustain pilgrimages, prayer initiatives, spiritual content and the daily work of the Apostolate.' })}
      ${emailNotePanel('We pray for you', 'May Our Lady of Garabandal intercede for you and your family. Your generosity is remembered with gratitude.')}
      ${Text('You can learn more about the mission and the work your support makes possible through the button below.')}`
    : `${Text('{{greeting}},')}${Text('Em algum momento você apoiou o Apostolado com uma doação — e queremos que saiba que não foi apenas uma transação. Foi um ato concreto de fé que continua ajudando a mensagem de Garabandal a chegar a mais corações.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.archive, title: 'Seu gesto se transformou em missão', desc: 'Ajuda a sustentar peregrinações, iniciativas de oração, conteúdo espiritual e o trabalho diário do Apostolado.' })}
      ${emailNotePanel('Rezamos por você', 'Que Nossa Senhora de Garabandal interceda por você e pela sua família. Sua generosidade fica lembrada com gratidão.')}
      ${Text('Você pode conhecer melhor a missão e o trabalho que seu apoio torna possível pelo botão abaixo.')}`;
};

const storeBookRecommendationContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  return isEn
    ? `${Text('{{greeting}},')}${Text('If Garabandal has been speaking to your heart, one of the best next steps is to read with calm and depth. The official store has books and digital guides prepared precisely for that: to help you understand, pray and share the message at home.')}
      ${emailNotePanel('Official store recommendation', 'Below are active products from the Apostolate store. This is not a membership email: it is a direct recommendation for those who want to keep discovering Garabandal through reliable material.')}
      ${benefitChecklist('Why these books help', ['They give context to the apparitions and messages', 'They are easy to read at home or share with family', 'Digital editions are available immediately after purchase', 'Every purchase also supports the mission of the Apostolate'])}`
    : `${Text('{{greeting}},')}${Text('Se Garabandal tem falado ao seu coração, um dos melhores próximos passos é ler com calma e profundidade. A Loja oficial reúne livros e guias digitais preparados justamente para isso: ajudar você a compreender, rezar e compartilhar a mensagem em casa.')}
      ${emailNotePanel('Recomendação da Loja oficial', 'Abaixo estão produtos ativos da Loja do Apostolado. Este não é um email de adesão como membro: é uma recomendação direta para quem deseja continuar conhecendo Garabandal com material confiável.')}
      ${benefitChecklist('Por que estes livros ajudam', ['Dão contexto às aparições e mensagens', 'São fáceis de ler em casa ou compartilhar com a família', 'As edições digitais ficam disponíveis rapidamente após a compra', 'Cada compra também apoia a missão do Apostolado'])}`;
};

const storeBookFlashSaleContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const discount = `${Math.round(STORE_BOOK_PROMO.discountRate * 100)}%`;

  return isEn
    ? `${Text('{{greeting}},')}${Text(`Today is the day of the first apparition of Our Lady in Garabandal, and we prepared a special edition campaign for the official bookstore: <strong>${discount} off all Garabandal books, today only</strong>.`)}
      ${storeBookPromoCountdownBlock(locale)}
      ${emailNotePanel('A real one-day campaign', 'The discount is available only until midnight in Brazil. If there is a book you have been meaning to read, gift or keep at home for prayer, today is the right moment to get it before the price returns to normal.')}
      ${benefitChecklist('Why choose one today', ['Official material to understand the apparitions with depth', 'Digital books available quickly after purchase', 'A meaningful gift for family or friends who need faith and hope', 'Every purchase supports the mission of the Apostolate'])}`
    : `${Text('{{greeting}},')}${Text(`Hoje é o dia da primeira aparição de Nossa Senhora em Garabandal. Por isso, abrimos uma campanha especial da Loja oficial: <strong>${discount} de desconto em todos os livros de Garabandal, só hoje</strong>.`)}
      ${storeBookPromoCountdownBlock(locale)}
      ${emailNotePanel('Uma campanha real de um dia', 'O desconto fica disponível apenas até a meia-noite no Brasil. Se havia um livro que você queria ler, oferecer ou ter em casa para rezar e aprofundar a mensagem, este é o momento de adquirir antes que o preço volte ao normal.')}
      ${benefitChecklist('Por que escolher hoje', ['Material oficial para compreender as aparições com profundidade', 'Livros digitais disponíveis rapidamente após a compra', 'Um presente com sentido para familiares ou amigos que precisam de fé e esperança', 'Cada compra também apoia a missão do Apostolado'])}`;
};

export const renderDonationReceiptEmail = (payload: DonationReceiptInput) => {
  const locale = payload.locale === "en" ? "en" : "pt";
  const isEn = locale === "en";
  const amountText = formatCurrency(payload.amount, payload.currency || "EUR", locale);
  return {
    subject: isEn ? `Donation successfully registered - ${amountText}` : `Doação registada com sucesso - ${amountText}`,
    html: Layout({
      title: isEn ? "Donation Registered" : "Doação Registada",
      locale,
      children: `
                ${Header({ title: isEn ? "Thank you for your generosity" : "Obrigado pela sua generosidade", subtitle: isEn ? "Donation confirmed" : "Doação confirmada" })}
                ${Section({
        children: `
                        ${Text(isEn ? `Thank you, <strong>${payload.donorName || "Benefactor"}</strong>. Your support is essential to the Apostolate's mission.` : `Obrigado, <strong>${payload.donorName || "Benfeitor"}</strong>. O seu apoio é fundamental para a missão do Apostolado.`)}
                        ${Card({
          children: `
                                ${InfoRow({ label: isEn ? "Amount" : "Valor", value: amountText })}
                                ${InfoRow({ label: isEn ? "Method" : "Método", value: payload.method })}
                                ${InfoRow({ label: isEn ? "Reference" : "Referência", value: payload.paymentReference || "-", isLast: true })}
                            `,
        })}
                        ${Text(isEn ? "We will keep this record for administrative and tax purposes, when applicable." : "Guardaremos este registro para efeitos administrativos e fiscais, quando aplicável.")}
                    `,
      })}
            `,
    }),
  };
};

// Donativo mensal: um email por acontecimento, sempre com a ligação para gerir
// ou cancelar sem conta.
export const renderDonationMonthlyEmail = (payload: DonationMonthlyEmailInput) => {
  const locale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const amount = formatCurrency(payload.amount, 'EUR', locale);
  const name = escapeHtml(payload.donorName.trim().split(/\s+/)[0] || '');
  const next = payload.nextChargeOn ? formatDate(payload.nextChargeOn, locale) : null;
  const copy = {
    started: isEn
      ? {
          subject: `Your monthly donation of ${amount} has started`,
          title: 'May God reward you',
          text: `Dear ${name}, we have received your first donation. From now on you help rebuild the Welcome House every month.`,
          button: 'Manage my donation',
          note: 'You do not need to do anything each month. To change the amount or cancel, use the button above, with no account needed. Your invoice comes in a separate email.',
        }
      : {
          subject: `Sua doação mensal de ${amount} começou`,
          title: 'Deus lhe pague',
          text: `${name}, recebemos sua primeira doação. A partir de agora, você ajuda todos os meses a reerguer a Casa de Acolhimento.`,
          button: 'Gerir minha doação',
          note: 'Você não precisa fazer nada a cada mês. Para mudar o valor ou cancelar, use o botão acima, sem precisar de conta. A fatura chega em outro email.',
        },
    paid: isEn
      ? {
          subject: `We received your monthly donation of ${amount}`,
          title: 'Thank you for another month',
          text: `Dear ${name}, your donation for this month has arrived. Thank you for continuing to help the Welcome House.`,
          button: 'Manage my donation',
          note: 'To change the amount or cancel, use the button above. Your invoice comes in a separate email.',
        }
      : {
          subject: `Recebemos sua doação mensal de ${amount}`,
          title: 'Obrigado por mais um mês',
          text: `${name}, sua doação deste mês chegou. Obrigado por continuar ajudando a Casa de Acolhimento.`,
          button: 'Gerir minha doação',
          note: 'Para mudar o valor ou cancelar, use o botão acima. A fatura chega em outro email.',
        },
    failed: isEn
      ? {
          subject: 'This month’s donation did not go through',
          title: 'Your card was not charged',
          text: `Dear ${name}, your bank did not accept this month’s donation. It happens when a card expires or is replaced. Nothing was charged, and we will not try again on our own.`,
          button: 'Use another card',
          note: 'If you would rather stop, you can cancel on the same page. Thank you for everything you have already given.',
        }
      : {
          subject: 'Sua doação deste mês não foi concluída',
          title: 'Seu cartão não foi cobrado',
          text: `${name}, o banco não aceitou a doação deste mês. Acontece quando o cartão vence ou é trocado. Nada foi cobrado, e não vamos tentar de novo sozinhos.`,
          button: 'Usar outro cartão',
          note: 'Se preferir parar, pode cancelar na mesma página. Obrigado por tudo o que já doou.',
        },
    cancelled: isEn
      ? {
          subject: 'Your monthly donation has been cancelled',
          title: 'Your monthly donation is cancelled',
          text: `Dear ${name}, we will not charge your card again. Thank you for every month you helped the Welcome House.`,
          button: 'See my donations',
          note: 'If you would like to help again one day, you will always be welcome.',
        }
      : {
          subject: 'Sua doação mensal foi cancelada',
          title: 'Sua doação mensal está cancelada',
          text: `${name}, não vamos cobrar mais seu cartão. Obrigado por cada mês em que ajudou a Casa de Acolhimento.`,
          button: 'Ver minhas doações',
          note: 'Se um dia quiser voltar a ajudar, será sempre bem-vindo.',
        },
    link: isEn
      ? {
          subject: 'Your link to manage your monthly donation',
          title: 'Manage your monthly donation',
          text: `Dear ${name}, use the button below to see your donation, change the amount or cancel.`,
          button: 'Open my donation',
          note: 'If you did not ask for this link, you can ignore this email.',
        }
      : {
          subject: 'Seu link para gerir a doação mensal',
          title: 'Gerir sua doação mensal',
          text: `${name}, use o botão abaixo para ver sua doação, mudar o valor ou cancelar.`,
          button: 'Abrir minha doação',
          note: 'Se você não pediu este link, pode ignorar este email.',
        },
  }[payload.kind];
  const charged = payload.kind === 'started' || payload.kind === 'paid';
  const rows = [
    { label: isEn ? 'Monthly donation' : 'Doação mensal', value: amount },
    ...(charged && next ? [{ label: isEn ? 'Next donation' : 'Próxima doação', value: next }] : []),
    ...(charged && payload.cardSuffix ? [{ label: isEn ? 'Card' : 'Cartão', value: isEn ? `ending in ${escapeHtml(payload.cardSuffix)}` : `final ${escapeHtml(payload.cardSuffix)}` }] : []),
  ];

  return {
    subject: copy.subject,
    html: Layout({
      title: copy.title,
      preview: copy.subject,
      locale,
      children: `
        ${Header({ title: copy.title })}
        ${Section({
          children: `
            ${Text(copy.text)}
            ${payload.kind === 'cancelled' ? '' : Card({
              children: `
                ${rows.map((row, index) => InfoRow({ ...row, isLast: index === rows.length - 1 })).join('')}
              `,
            })}
            ${Button({ label: copy.button, url: escapeHtml(payload.manageUrl), size: 'lg' })}
            ${Note(copy.note)}
          `,
        })}
      `,
    }),
  };
};

// Default exports for backward compatibility or less critical emails
// Using a generic wrapper for the existing logic if needed, or simple implementation
export const renderStoreOwnerEmail = (payload: any) => ({
  subject: `Nova encomenda recebida (${payload.orderRef})`,
  html: Layout({
    title: "Nova Encomenda",
    children: `
            ${Header({ title: "Nova encomenda na loja", subtitle: `Ref. ${payload.orderRef}` })}
            ${Section({
      children: `
                    ${Text("Foi registada uma nova encomenda no site.")}
                    ${Card({
        children: `
                            ${InfoRow({ label: "Referência", value: payload.orderRef || "-" })}
                            ${InfoRow({ label: "Cliente", value: payload.buyerName || "-" })}
                            ${InfoRow({ label: "Email", value: payload.buyerEmail || "-" })}
                            ${InfoRow({ label: "Total", value: payload.total || "-", isLast: true })}
                        `,
      })}
                    ${Button({ label: "Abrir Admin", url: `${APP_URL}/admin/encomendas` })}
                `,
    })}
    `,
  }),
});

export const renderStoreBuyerEmail = (payload: any) => ({
  subject: `Encomenda confirmada (${payload.orderRef})`,
  html: Layout({
    title: "Encomenda Confirmada",
    children: `
            ${Header({ title: "Recebemos a sua encomenda", subtitle: `Ref. ${payload.orderRef}` })}
            ${Section({
      children: `
                    ${Text(`Olá ${payload.buyerName || "cliente"},`)}
                    ${Text("Obrigado pela sua compra. A encomenda foi registada com sucesso.")}
                    ${Card({
        children: `
                            ${InfoRow({ label: "Referência", value: payload.orderRef || "-" })}
                            ${InfoRow({ label: "Subtotal", value: payload.subtotal || "-" })}
                            ${payload.shippingCost ? InfoRow({ label: "Envio", value: payload.shippingCost }) : ""}
                            ${InfoRow({ label: "IVA", value: payload.vat || "-" })}
                            ${InfoRow({ label: "Total", value: payload.total || "-", isLast: true })}
                        `,
      })}
                    ${Array.isArray(payload.items) && payload.items.length > 0
          ? `${HeadingSmall("Produtos comprados")}${Card({
            children: payload.items.map((item: any, index: number) => InfoRow({
              label: `<span style="color:${COLORS.heading};">${item.name || "Produto"}</span><br>Qtd: ${item.qty || 1}`,
              value: formatCurrency(Number(item.unit_price || 0) * Number(item.qty || 1)),
              isLast: index === payload.items.length - 1,
            })).join(""),
          })}`
          : ""
        }
                    ${Steps("Próximos passos", [
          `Guarde a referência da encomenda: <strong>${payload.orderRef || "-"}</strong>.`,
          ...(Array.isArray(payload.downloadLinks) && payload.downloadLinks.length > 0
            ? [
                "Clique nos botões abaixo para descarregar os seus ficheiros digitais.",
                "Se o link expirar, aceda a <strong>Biblioteca Digital</strong> na sua área pessoal.",
              ]
            : payload.hasDigital
              ? ["Aceda à <strong>Biblioteca Digital</strong> na sua área pessoal para descarregar os seus produtos."]
              : []),
          ...(payload.shipping ? ["Produtos físicos: receberá outro email quando a encomenda for expedida."] : []),
        ])}
                    ${Array.isArray(payload.downloadLinks) &&
          payload.downloadLinks.length > 0
          ? `
                      ${Text("Os seus produtos digitais estão disponíveis abaixo:")}
                      ${payload.downloadLinks
            .map((link: any) =>
              Button({
                label: `Descarregar: ${link.name || "Produto digital"}`,
                url: link.url,
              }),
            )
            .join("")}
                      ${Text(`Também pode aceder mais tarde em <a href="${APP_URL}/biblioteca" style="${LINK_STYLE}">Biblioteca Digital</a>.`)}
                    `
          : payload.hasDigital
            ? `
                      ${Text(`Tem produtos digitais nesta encomenda. Pode aceder em <a href="${APP_URL}/biblioteca" style="${LINK_STYLE}">Biblioteca Digital</a>.`)}
                    `
            : ""
        }
                    ${payload.shipping ? Text("Esta encomenda inclui produtos físicos. Enviaremos novo email quando a expedição for iniciada.") : ""}
                    ${(payload.showClaimCta ?? true) && payload.claimUrl
          ? `
                        ${Text("Se ainda não tem conta, clique no botão abaixo para criar acesso com este mesmo email e ligar esta encomenda ao seu perfil. Se já tem conta, basta iniciar sessão para concluir a associação.")}
                        ${Button({ label: "Associar Encomenda à Conta", url: payload.claimUrl })}
                      `
          : ""
        }
                `,
    })}
`,
  }),
});

export const renderStoreShippingEmail = (payload: any) => {
  const tracking = payload.tracking as string | null;
  const carrierName = payload.carrierName as string | null;
  const carrierId = payload.carrierId as string | null;

  // Build tracking URL for known carriers
  const carrierTrackingUrls: Record<string, (code: string) => string> = {
    ctt: (code) => `https://appserver.ctt.pt/CustomerArea/PublicArea_Detail?ObjectCodeInput=${code}&SearchInput=${code}`,
    ctt_registado: (code) => `https://appserver.ctt.pt/CustomerArea/PublicArea_Detail?ObjectCodeInput=${code}&SearchInput=${code}`,
    ctt_expresso: (code) => `https://appserver.ctt.pt/CustomerArea/PublicArea_Detail?ObjectCodeInput=${code}&SearchInput=${code}`,
    dpd_pt: (code) => `https://tracking.dpd.de/status/pt_PT/parcel/${code}`,
    gls_pt: (code) => `https://gls-group.eu/PT/pt/seguimento-de-encomendas.html?match=${code}`,
    seur_pt: (code) => `https://www.seur.com/pt/pt/ferramentas-online/track-tracing/localizacao-de-envio.shtml?ref=${code}`,
    chronopost_pt: (code) => `https://www.chronopost.pt/tracking-no-cms/suivi-page?listeNumerosLT=${code}`,
    nacex_pt: (code) => `https://www.nacex.pt/seguimientoDetalle.do?agencia_origen=&numero_albaran=${code}`,
    mrw_pt: (code) => `https://www.mrw.pt/cliente/seguimiento_envios/resultado_resumen/?AgencyCode=&Expedicion=${code}&Action=10`,
    correios_sedex: () => `https://rastreamento.correios.com.br/app/index.php`,
    correios_pac: () => `https://rastreamento.correios.com.br/app/index.php`,
    correios_registrada: () => `https://rastreamento.correios.com.br/app/index.php`,
    correios_encomenda: () => `https://rastreamento.correios.com.br/app/index.php`,
    jadlog_br: (code) => `https://jadlog.com.br/jadlog/tracking.jad?cte=${code}`,
    total_express_br: (code) => `https://totalexpress.com.br/rastrear?ids=${code}`,
    braspress_br: (code) => `https://www.braspress.com/rastrear/?numeroNota=${code}`,
    melhor_envio_br: (code) => `https://melhorrastreio.com.br/rastreio/${code}`,
    loggi_br: (code) => `https://www.loggi.com/rastreio/${code}`,
    dhl: (code) => `https://www.dhl.com/pt-pt/home/tracking.html?tracking-id=${code}`,
    fedex: (code) => `https://www.fedex.com/pt-pt/tracking.html?trknbr=${code}`,
    ups: (code) => `https://www.ups.com/track?tracknum=${code}`,
    tnt: (code) => `https://www.tnt.com/express/en_gc/site/shipping-tools/tracking.html?searchType=con&cons=${code}`,
  };

  const trackingUrl = tracking && carrierId && carrierTrackingUrls[carrierId]
    ? carrierTrackingUrls[carrierId](tracking)
    : null;

  const items: Array<{ name: string; qty: number; unit_price: number }> = payload.items || [];
  const currency = payload.currency || 'EUR';
  const totalAmount = payload.totalAmount ?? null;
  const shippingAddress: string = payload.shippingAddress || '';

  const formatCurrencyInline = (amount: number) =>
    new Intl.NumberFormat('pt-PT', { style: 'currency', currency }).format(amount);

  const itemsHtml = items.length > 0 ? `${HeadingSmall('Itens encomendados')}${Card({
    children: `
      ${items.map((item, index) => InfoRow({
        label: `${item.qty}x ${item.name}`,
        value: formatCurrencyInline(item.unit_price * item.qty),
        isLast: totalAmount === null && index === items.length - 1,
      })).join('')}
      ${totalAmount !== null ? InfoRow({ label: `<span style="color:${COLORS.heading};font-weight:600;">Total</span>`, value: `<strong>${formatCurrencyInline(totalAmount)}</strong>`, isLast: true }) : ''}`,
  })}` : '';

  const addressHtml = shippingAddress
    ? `${HeadingSmall('Morada de entrega')}${Text(shippingAddress, 'white-space:pre-line;')}`
    : '';

  return {
    subject: `Encomenda enviada — Ref. ${payload.orderRef}`,
    html: Layout({
      title: 'Encomenda Enviada',
      children: `
        ${Header({ title: 'A sua encomenda foi enviada', subtitle: `Ref. ${payload.orderRef}` })}
        ${Section({
        children: `
            ${Text(`Olá ${payload.buyerName || 'cliente'},`)}
            ${Text('Ótimas notícias! A sua encomenda foi processada e está a caminho.')}
            ${Card({
          children: `
                ${carrierName ? InfoRow({ label: 'Transportador', value: carrierName }) : ''}
                ${InfoRow({ label: 'Código de Rastreio', value: tracking ? tracking : 'Disponível em breve' })}
                ${InfoRow({ label: 'Data de Envio', value: formatDate(payload.shippedAt), isLast: true })}
              `,
        })}
            ${trackingUrl ? Button({ label: 'Rastrear encomenda', url: trackingUrl, newTab: true }) : ''}
            ${addressHtml}
            ${itemsHtml}
          `,
      })}
      `,
    }),
  };
};

export const renderStorePreparingEmail = (payload: any) => ({
  subject: `Estamos preparando seu pedido (${payload.orderRef})`,
  html: Layout({
    title: "Pedido em Preparação",
    children: `
            ${Header({ title: "Estamos preparando seu pedido", subtitle: `Ref. ${payload.orderRef}` })}
            ${Section({
      children: `
                    ${Text(`Olá ${payload.buyerName || "cliente"},`)}
                    ${Text("Seu pedido está em preparação. Assim que for enviado, você receberá uma nova atualização por email.")}
                `,
    })}
`,
  }),
});

export const WAITLIST_RECOMMENDED_PRODUCTS: MarketingTemplateProduct[] = [
  {
    title: 'Livro - Garabandal, Um Chamamento Urgente à Conversão',
    price: '16,50 EUR',
    imageUrl: `${APP_URL}/images/email/livro-chamamento-urgente.jpg`,
    url: `${APP_URL}/loja/200000048-livro-garabandal-um-chamamento-urgente-a-conversao`,
    label: 'Livro físico',
  },
  {
    title: 'Diário de Conchita - Versão digital em Português',
    price: '19,99 EUR',
    imageUrl: 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/object/public/store-products/products/978-989-33-8094--9/1766876383807.webp',
    url: `${APP_URL}/loja/978-989-33-8094--9-diario-de-conchita-versao-digital-em-portugues`,
    label: 'Livro digital',
  },
  {
    title: 'Guia do Peregrino - Garabandal (Português / Espanhol) - PDF',
    price: '9,99 EUR',
    imageUrl: 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/object/public/store-products/products/guia-2026/ptes-cover.jpg',
    url: `${APP_URL}/loja/200000057-guia-do-peregrino-garabandal-portugues-espanhol-pdf`,
    label: 'Guia digital',
  },
];

export const donationStoreTemplates = {
  waitlist_book_recommendation: {
    key: 'waitlist_book_recommendation',
    name: 'Lista de espera — livros para preparar',
    category: 'Loja',
    goal: 'Recomendar livros oficiais a contactos em lista de espera, sem pressão de inscrição.',
    defaultSubject: '{{first_name}}, um livro para viver Garabandal enquanto espera',
    previewText: 'Leituras oficiais para conhecer melhor a mensagem antes da peregrinação.',
    ctaLabel: 'Ver Livros na Loja Oficial',
    ctaUrl: (payload) => marketingUrl('/loja', payload),
    title: 'Prepare o coração com uma boa leitura',
    subtitle: 'Livros oficiais de Garabandal',
    requiredVariables: ['name'],
    paragraphs: [
      '{{greeting}},',
      'Enquanto espera por uma vaga, há uma forma muito concreta de se aproximar de Garabandal: ler, rezar e conhecer melhor a mensagem de Nossa Senhora.',
      'Selecionamos alguns livros e guias da Loja Oficial que ajudam a entender o contexto, os testemunhos e o chamado espiritual de Garabandal. Não é uma compra por impulso; é uma preparação para viver este caminho com mais profundidade.',
      'Se algum destes títulos fizer sentido para você, pode ver os detalhes com calma. E se tiver dúvidas sobre qual escolher, fale conosco pelo WhatsApp.',
    ],
  },
  waitlist_mission_support: {
    key: 'waitlist_mission_support',
    name: 'Lista de espera — apoiar a missão',
    category: 'Doações',
    goal: 'Apresentar a missão e a Casa de Acolhimento a contactos em lista de espera.',
    defaultSubject: '{{first_name}}, a sua espera também pode ajudar esta missão',
    previewText: 'Enquanto aguardamos uma vaga, veja como a missão em Garabandal continua todos os dias.',
    ctaLabel: 'Apoiar a Missão',
    ctaUrl: (payload) => payload.donationUrl || marketingUrl('/donations', payload),
    title: 'A missão continua antes da viagem',
    subtitle: 'Casa de Acolhimento e Apostolado',
    requiredVariables: ['name', 'donation_url'],
    paragraphs: [
      '{{greeting}},',
      'Nem todos conseguem ir a Garabandal no momento em que desejam. Mas a missão continua todos os dias: acolher peregrinos, preparar grupos, manter conteúdos de formação, rezar por intenções e tornar a mensagem de Nossa Senhora mais conhecida.',
      'A Casa de Acolhimento nasce precisamente para isso: ser um lugar de apoio, oração e presença concreta em Garabandal. Cada ajuda, grande ou pequena, contribui para que mais pessoas encontrem este caminho com serenidade.',
      'Se este trabalho fala ao seu coração, pode apoiar a missão de forma simples e segura. E, se este não for o momento, fique em paz: continuamos rezando por você e avisaremos quando houver vaga.',
    ],
  },
  donation_thank_you: {
    key: 'donation_thank_you',
    name: 'Obrigado pela doação',
    category: 'Doações',
    // Copy intemporal: o passo do funil pode chegar meses depois da doação
    // (doadores antigos também entram) — nunca dizer "a sua doação chegou agora".
    goal: 'Agradecer com verdade (a qualquer distância da doação) e abrir relação futura.',
    defaultSubject: '{{first_name}}, sua doação fez — e ainda faz — diferença real',
    previewText: 'Obrigado. Veja o que seu apoio torna concretamente possível.',
    ctaLabel: 'Conhecer a Missão',
    ctaUrl: (payload) => marketingUrl('/sobre-nos', payload),
    title: 'Seu apoio faz parte desta missão',
    subtitle: 'Apostolado de Garabandal',
    requiredVariables: ['name'],
    contentHtml: (locale) => donationContent(locale, 'thank_you'),
    paragraphs: [
      '{{greeting}},',
      'Em algum momento você apoiou o Apostolado com uma doação — e queremos que saiba que não foi apenas um número numa conta. É o que torna possível manter este apostolado ativo: peregrinações a Garabandal, conteúdos espirituais, acolhimento e a presença viva da mensagem de Nossa Senhora na língua portuguesa.',
      'Rezamos para que Nossa Senhora de Garabandal interceda por você e pela sua família. Seu gesto é um ato de fé concreto — e faz parte desta missão.',
    ],
  },
  donation_thank_you_story: {
    key: 'donation_thank_you_story',
    name: 'Impacto da doação',
    category: 'Doações',
    goal: 'Mostrar impacto e preparar próximo pedido.',
    defaultSubject: 'A Casa de Acolhimento precisa continuar crescendo',
    previewText: 'Sua ajuda contribui para reerguer uma casa a serviço dos peregrinos.',
    ctaLabel: 'Apoiar a Casa de Acolhimento',
    ctaUrl: (payload) => payload.donationUrl || marketingUrl('/donations', payload),
    title: 'Uma casa para acolher peregrinos',
    subtitle: 'Presente e futuro em Garabandal',
    requiredVariables: ['name', 'donation_url'],
    contentHtml: (locale) => donationContent(locale, 'story'),
    paragraphs: [
      '{{greeting}},',
      'Seu apoio ajuda a sustentar o que muitas vezes não se vê: a preparação de peregrinações, a criação de conteúdo espiritual, o acompanhamento de novos peregrinos e a manutenção desta presença digital a serviço da mensagem de Garabandal.',
      'Se desejar continuar apoiando esta missão — sabendo que cada contribuição tem um impacto real e concreto — deixamos abaixo uma forma simples e segura de fazer isso. Deus lhe pague.',
    ],
  },
  store_book_recommendation: {
    key: 'store_book_recommendation',
    name: 'Livro recomendado',
    category: 'Loja',
    goal: 'Recomendar livro ou produto relevante sem misturar com convite de membro.',
    defaultSubject: '{{first_name}}, livros oficiais para aprofundar Garabandal',
    previewText: 'Produtos ativos da Loja oficial para ler, rezar e compartilhar em família.',
    ctaLabel: 'Ver Loja Oficial',
    ctaUrl: (payload) => payload.productUrl || marketingUrl('/loja', payload),
    title: 'Livros oficiais de Garabandal',
    subtitle: 'Recomendação da Loja',
    requiredVariables: ['name', 'product_title', 'product_url'],
    contentHtml: (locale) => storeBookRecommendationContent(locale),
    paragraphs: [
      '{{greeting}},',
      'Se deseja continuar a conhecer a mensagem de Garabandal com calma, um bom livro pode ajudar a rezar, compreender o contexto e voltar ao essencial sem pressa.',
      'Escolhemos esta recomendação para pessoas que já demonstraram interesse por Garabandal e talvez procurem um próximo passo concreto em casa.',
    ],
  },
  store_book_flash_sale: {
    key: 'store_book_flash_sale',
    name: 'Campanha livros — 15% só hoje',
    category: 'Loja',
    goal: 'Criar urgência para compra de livros na campanha especial de um dia.',
    defaultSubject: '{{first_name}}, só hoje: 15% nos livros de Garabandal',
    previewText: 'A campanha especial termina à meia-noite no Brasil. Depois os preços voltam ao normal.',
    ctaLabel: 'Comprar com 15% Agora',
    ctaUrl: (payload) => payload.productUrl || marketingUrl('/loja', payload),
    title: 'Só hoje: 15% nos livros oficiais',
    subtitle: 'Campanha especial no dia da primeira aparição de Nossa Senhora em Garabandal',
    requiredVariables: ['name', 'products'],
    contentHtml: (locale) => storeBookFlashSaleContent(locale),
    paragraphs: [
      '{{greeting}},',
      'Hoje é o dia da primeira aparição de Nossa Senhora em Garabandal. Por isso, todos os livros da Loja oficial estão com 15% de desconto só até a meia-noite no Brasil.',
      'Escolha agora o livro que deseja ler, oferecer ou guardar em casa para aprofundar a mensagem.',
    ],
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateDefinition>>;

export const donationStoreTemplatesEn = {
  waitlist_book_recommendation: {
    goal: 'Recommend official books to waiting-list contacts without pressure to register.',
    defaultSubject: '{{first_name}}, a book to live Garabandal while you wait',
    previewText: 'Official readings to understand the message before the pilgrimage.',
    ctaLabel: 'View Books in the Official Store',
    title: 'Prepare your heart with a good reading',
    subtitle: 'Official books of Garabandal',
    paragraphs: [
      '{{greeting}},',
      'While you wait for a place, there is a very concrete way to draw closer to Garabandal: read, pray and understand Our Lady\'s message more deeply.',
      'We selected a few books and guides from the Official Store that help explain the context, testimonies and spiritual call of Garabandal. It is not an impulse purchase; it is preparation to live this path more deeply.',
      'If any of these titles speaks to you, you can review the details calmly. And if you have questions about which one to choose, message us on WhatsApp.',
    ],
  },
  waitlist_mission_support: {
    goal: 'Present the mission and House of Welcome to waiting-list contacts.',
    defaultSubject: '{{first_name}}, your waiting time can also support this mission',
    previewText: 'While we wait for a place, see how the mission in Garabandal continues every day.',
    ctaLabel: 'Support the Mission',
    title: 'The mission continues before the journey',
    subtitle: 'House of Welcome and Apostolate',
    paragraphs: [
      '{{greeting}},',
      'Not everyone can go to Garabandal at the moment they wish. But the mission continues every day: welcoming pilgrims, preparing groups, maintaining formation content, praying for intentions and making Our Lady\'s message better known.',
      'The House of Welcome exists precisely for this: to be a place of support, prayer and concrete presence in Garabandal. Every gift, large or small, helps more people find this path with peace.',
      'If this work speaks to your heart, you can support the mission simply and securely. And if this is not the moment, be at peace: we continue to pray for you and will alert you when a place opens.',
    ],
  },
  donation_thank_you: {
    goal: 'Thank the donor and open a future relationship.',
    defaultSubject: '{{first_name}}, thank you — your support makes a real difference',
    previewText: 'Thank you. Here is what your support makes concretely possible.',
    ctaLabel: 'Learn About the Mission',
    title: 'Thank you for your support',
    subtitle: 'Apostolate of Garabandal',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'You supported the Apostolate with a donation — and we want you to know it is not just a number in an account. It is what makes it possible to keep this apostolate alive: pilgrimages to Garabandal, spiritual content, welcome and the living presence of Our Lady\'s message.',
      'We pray that Our Lady of Garabandal intercedes for you and your family. Your gesture is a concrete act of faith — and it is part of this mission.',
    ],
  },
  donation_thank_you_story: {
    goal: 'Show impact and prepare a future ask.',
    defaultSubject: 'The House of Welcome still needs to grow',
    previewText: 'Your help contributes to rebuilding a house in service of pilgrims.',
    ctaLabel: 'Support the House of Welcome',
    title: 'A house to welcome pilgrims',
    subtitle: 'Present and future in Garabandal',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'Your support helps sustain what is often unseen: the preparation of pilgrimages, the creation of spiritual content, the accompaniment of new pilgrims, and the ongoing digital presence serving the message of Garabandal.',
      'If you would like to continue supporting this mission — knowing that every contribution has a real and concrete impact — below is a simple and secure way to do so. God reward you.',
    ],
  },
  store_book_recommendation: {
    goal: 'Recommend a relevant book or product without mixing it with a membership invitation.',
    defaultSubject: '{{first_name}}, official books to deepen Garabandal',
    previewText: 'Active products from the official store to read, pray and share with family.',
    ctaLabel: 'View Official Store',
    title: 'Official books of Garabandal',
    subtitle: 'Store recommendation',
    paragraphs: [
      '{{greeting}},',
      'If you want to continue discovering the message of Garabandal calmly, a good book can help you pray, understand the context and return to the essentials without rushing.',
      'We selected this recommendation for people who already showed interest in Garabandal and may want a concrete next step at home.',
    ],
  },
  store_book_flash_sale: {
    goal: 'Create urgency for book purchases in the one-day special campaign.',
    defaultSubject: '{{first_name}}, today only: 15% off Garabandal books',
    previewText: 'The special campaign ends at midnight in Brazil. After that, prices return to normal.',
    ctaLabel: 'Buy with 15% Off Now',
    title: 'Today only: 15% off official books',
    subtitle: 'Special campaign on the day of the first apparition of Our Lady in Garabandal',
    paragraphs: [
      '{{greeting}},',
      'Today is the day of the first apparition of Our Lady in Garabandal. For this reason, all official bookstore books are 15% off only until midnight in Brazil.',
      'Choose now the book you want to read, gift or keep at home to deepen the message.',
    ],
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateLocalizedContent>>;
