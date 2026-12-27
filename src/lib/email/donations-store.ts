/** Família: doações e loja. */
import { Button, Card, Header, HeadingSmall, InfoRow, Layout, LINK_STYLE, List, MediaRow, Note, Photo, PhotoPair, Section, SignedNote, Text, TitledList, escapeHtml } from './ui';
import { APP_URL } from '../config';
import { buildProductPath } from '../slug';
import { applyStoreBookPromo, } from '../store-promo';
import type { EmailLocale, DonationReceiptInput, DonationMonthlyEmailInput, MarketingTemplateKey, MarketingTemplatePayload, MarketingTemplateProduct, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
import { COLORS, formatCurrency, formatDate, marketingUrl } from './helpers';
import { emailPhoto, type EmailPhotoName } from './photos';
import { EMAIL_FONT_STACK, EMAIL_THEME as T } from './theme';

/* ------------------------------ Peças da família ------------------------------ */

const FONT = `font-family:${EMAIL_FONT_STACK};`;
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

/** Primeiro nome, já escapado; vazio quando não há nome. */
const firstNameOf = (name?: string | null) => escapeHtml((name || '').trim().split(/\s+/)[0] || '');

/** «Maria, sua doação…» ou, sem nome, «Sua doação…». */
const withName = (name: string, text: string) => (name ? `${name}, ${text}` : text.charAt(0).toUpperCase() + text.slice(1));

const withDear = (name: string, text: string) => (name ? `Dear ${name}, ${text}` : text.charAt(0).toUpperCase() + text.slice(1));

/** Fotografia com legenda. */
const Figure = (name: EmailPhotoName, locale: EmailLocale, caption: string) => {
  const photo = emailPhoto(name, locale);
  return `<table ${TABLE} style="margin:28px 0;"><tr><td>${Photo(photo.src, photo.alt)}
    <p style="margin:10px 0 0;${FONT}font-size:14px;line-height:20px;color:${T.muted};">${caption}</p></td></tr></table>`;
};

/** A doação da pessoa: de quem é, o valor em grande e os factos por baixo. */
const GiftPanel = ({ label, amount, rows }: { label: string; amount: string; rows: { label: string; value: string }[] }) => `
<table ${TABLE} style="margin:0 0 26px;border-collapse:separate;">
  <tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px;padding:24px 22px ${rows.length ? '8px' : '24px'};">
    <p style="margin:0;${FONT}font-size:15px;line-height:22px;color:${T.muted};">${label}</p>
    <p class="ink" style="margin:4px 0 ${rows.length ? '16px' : '0'};${FONT}font-size:44px;line-height:52px;font-weight:600;letter-spacing:-1.5px;color:${T.ink};">${amount}</p>
    ${rows.length ? `<div style="border-top:1px solid ${T.line};font-size:0;line-height:0;">&nbsp;</div>` : ''}
    ${rows.map((row, i) => InfoRow({ ...row, isLast: i === rows.length - 1 })).join('')}
  </td></tr>
</table>`;

const signedByRui = (text: string, locale: EmailLocale) =>
  SignedNote({ text, name: 'Rui Costa', role: locale === 'en' ? 'Garabandal Apostolate' : 'Apostolado de Garabandal' });

/* ----------------------------------- Livros ----------------------------------- */

type BookInfo = { title: string; text: string; facts: string };

/** O que a página da loja diz de cada livro. Um produto que não esteja aqui mostra só o que o envio trouxer. */
const BOOKS: Record<string, BookInfo> = {
  '200000048': { title: 'Garabandal, um chamamento urgente à conversão', text: 'A história das aparições, as mensagens de Nossa Senhora e as profecias, num só livro.', facts: 'Livro em papel, 360 páginas' },
  '978-989-33-8094--9': { title: 'Diário de Conchita', text: 'As aparições contadas por quem as viveu.', facts: 'Livro digital, 148 páginas' },
  '200000057': { title: 'Guia do Peregrino de Garabandal', text: 'O mapa da aldeia e o que visitar, para preparar a viagem.', facts: 'Livro digital, em português e espanhol' },
  '200000056': { title: 'Garabandal para crianças', text: 'A história em palavras simples, para ler em família.', facts: 'Livro digital, 22 páginas' },
  '200000058': { title: 'Pilgrim’s Guide to Garabandal', text: 'The village map and the places to visit, to prepare your journey.', facts: 'Digital book, 44 pages' },
  '200000059': { title: 'Conchita’s Diary', text: 'The apparitions, told by one of the girls who lived them.', facts: 'Digital book, 169 pages' },
  '200000060': { title: 'Garabandal for children', text: 'The story in simple words, to read together as a family.', facts: 'Digital book, 36 pages' },
};

/** A única capa sem margem na imagem: mais estreita, para ficar do tamanho das outras. */
const BARE_COVER = '978-989-33-8094--9';

const bookInfo = (product: MarketingTemplateProduct): BookInfo => {
  const id = Object.keys(BOOKS).find((key) => product.url?.includes(`/${key}`));
  return id ? BOOKS[id] : { title: escapeHtml(product.title || ''), text: '', facts: escapeHtml(product.label || '') };
};

/** Capa centrada numa moldura clara, com altura fixa para alinhar as da mesma linha. */
const CoverFrame = (product: MarketingTemplateProduct, width: number, height: number) => {
  if (!product.imageUrl) return '';
  const coverWidth = Math.round(product.imageUrl.includes(BARE_COVER) ? width * 0.7 : width);
  return `
<table ${TABLE} style="border-collapse:separate;"><tr>
  <td align="center" valign="middle" height="${height}" bgcolor="${T.white}" style="height:${height}px;background:${T.white};border:1px solid ${T.line};border-radius:16px;padding:8px;">
    <a href="${escapeHtml(product.url || '')}" style="text-decoration:none;"><img src="${escapeHtml(product.imageUrl)}" width="${coverWidth}" alt="${bookInfo(product).title}" style="display:block;width:100%;max-width:${coverWidth}px;height:auto;margin:0 auto;"></a>
  </td>
</tr></table>`;
};

type PriceOf = (product: MarketingTemplateProduct) => string;

/** O livro em destaque: capa grande, o que é, preço e ligação. */
const FeaturedBook = (product: MarketingTemplateProduct, locale: EmailLocale, priceOf: PriceOf, linkLabel?: string) => {
  const info = bookInfo(product);
  const price = priceOf(product);
  return `
<table ${TABLE} style="margin:26px 0 32px;">
  <tr><td>${CoverFrame(product, 304, 396)}</td></tr>
  <tr><td style="padding:20px 0 0;">
    <p class="ink" style="margin:0;${FONT}font-size:24px;line-height:31px;font-weight:600;letter-spacing:-0.5px;color:${T.ink};">${info.title}</p>
    ${info.text ? `<p style="margin:8px 0 0;${FONT}font-size:16px;line-height:26px;color:${T.inkSoft};">${info.text}</p>` : ''}
    ${info.facts ? `<p style="margin:8px 0 0;${FONT}font-size:15px;line-height:23px;color:${T.muted};">${info.facts}</p>` : ''}
    ${price ? `<p class="ink" style="margin:12px 0 0;${FONT}font-size:18px;line-height:26px;font-weight:600;color:${T.ink};">${price}</p>` : ''}
    <p style="margin:8px 0 0;${FONT}font-size:16px;line-height:24px;"><a href="${escapeHtml(product.url || '')}" style="${LINK_STYLE}">${linkLabel || (locale === 'en' ? 'See the book' : 'Ver o livro')}</a></p>
  </td></tr>
</table>`;
};

/** Capa pequena à esquerda, o que é o livro à direita. */
const BookRow = (product: MarketingTemplateProduct, locale: EmailLocale, priceOf: PriceOf) => {
  const info = bookInfo(product);
  const price = priceOf(product);
  const width = product.imageUrl?.includes(BARE_COVER) ? 78 : 112;
  return `
<table ${TABLE}><tr>
  ${product.imageUrl ? `<td width="112" align="center" valign="middle" style="width:112px;padding:18px 20px 18px 0;border-top:1px solid ${T.line};"><img src="${escapeHtml(product.imageUrl)}" width="${width}" alt="" style="display:block;width:${width}px;max-width:${width}px;height:auto;margin:0 auto;"></td>` : ''}
  <td valign="middle" style="padding:18px 0;border-top:1px solid ${T.line};">
    <p class="ink" style="margin:0;${FONT}font-size:17px;line-height:24px;font-weight:600;letter-spacing:-0.2px;color:${T.ink};">${info.title}</p>
    ${info.text ? `<p style="margin:4px 0 0;${FONT}font-size:15px;line-height:23px;color:${T.muted};">${info.text}</p>` : ''}
    ${price ? `<p class="ink" style="margin:6px 0 0;${FONT}font-size:15px;line-height:22px;font-weight:600;color:${T.ink};">${price}</p>` : ''}
    <p style="margin:6px 0 0;${FONT}font-size:15px;line-height:22px;"><a href="${escapeHtml(product.url || '')}" style="${LINK_STYLE}">${locale === 'en' ? 'See the book' : 'Ver o livro'}</a></p>
  </td>
</tr></table>`;
};

/** Os livros do envio; sem nenhum, os da loja na língua do email. */
const booksFor = (payload: MarketingTemplatePayload, locale: EmailLocale): MarketingTemplateProduct[] => {
  const valid = (payload.products || []).filter((product) => product.title && product.url);
  if (valid.length) return valid;
  if (payload.productTitle && payload.productUrl) {
    return [{ title: payload.productTitle, price: payload.productPrice, imageUrl: payload.productImageUrl, url: payload.productUrl }];
  }
  return locale === 'en' ? RECOMMENDED_PRODUCTS_EN : WAITLIST_RECOMMENDED_PRODUCTS;
};

/** «16,50 EUR» passa a «16,50 €»; outro formato fica como veio. */
const plainPrice = (locale: EmailLocale): PriceOf => ({ price }) => {
  const match = (price || '').trim().match(/^(\d+(?:[.,]\d{1,2})?)\s*(?:EUR|€)$/i);
  return match ? formatCurrency(Number(match[1].replace(',', '.')), 'EUR', locale) : escapeHtml(price || '');
};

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

const promoPrice = (locale: EmailLocale): PriceOf => ({ title, price, label }) => {
  const parsedPrice = parseEuroPrice(price);
  const promo = parsedPrice === null ? null : applyStoreBookPromo(parsedPrice, { name: title, category: `${label || ''} livro` });
  if (!promo?.active) return plainPrice(locale)({ price });
  return `<span style="color:${COLORS.heading};font-weight:600;white-space:nowrap;">${formatPromoEuro(promo.discountedPrice, locale)}</span>&nbsp; <span style="color:${COLORS.textLight};font-weight:400;text-decoration:line-through;white-space:nowrap;">${formatPromoEuro(promo.originalPrice, locale)}</span>`;
};

type MarketingBody = NonNullable<MarketingTemplateDefinition['customHtml']>;

const photoHeader = (name: EmailPhotoName, locale: EmailLocale) => {
  const photo = emailPhoto(name, locale);
  return { image: photo.src, imageAlt: photo.alt };
};

// Gratidão intemporal: pode chegar dias ou meses depois da doação (o funil inscreve
// também doadores antigos), por isso nunca diz "chegou agora" nem para que obra foi.
const donationThankYouBody: MarketingBody = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const isEn = locale === 'en';
  const name = firstNameOf(payload.name);
  return `
    ${Header({ title: isEn ? (name ? `${title}, ${name}` : title) : withName(name, 'seu apoio faz parte desta missão'), ...photoHeader('grupo-capela', locale) })}
    ${Section({ children: `
      ${Text(isEn
        ? 'You once supported the Apostolate with a donation. It was a concrete act of faith, and we have not forgotten it.'
        : 'Um dia, você apoiou o Apostolado com uma doação. Foi um ato concreto de fé, e nós não esquecemos.')}
      ${HeadingSmall(isEn ? 'What your support helps sustain' : 'O que seu apoio ajuda a sustentar')}
      ${TitledList(isEn ? [
        { title: 'Pilgrimages', body: 'Preparing and accompanying those who go to pray in Garabandal.' },
        { title: 'Prayer', body: 'Prayer initiatives and the intentions entrusted to us.' },
        { title: 'The message of Our Lady', body: 'Content that helps more people come to know Garabandal.' },
      ] : [
        { title: 'As peregrinações', body: 'Preparar e acompanhar quem vai rezar em Garabandal.' },
        { title: 'A oração', body: 'Iniciativas de oração e as intenções que nos confiam.' },
        { title: 'A mensagem de Nossa Senhora', body: 'Conteúdos que ajudam mais pessoas a conhecer Garabandal.' },
      ])}
      ${signedByRui(isEn
        ? 'May Our Lady of Garabandal intercede for you and your family. We pray for you. Thank you.'
        : 'Que Nossa Senhora de Garabandal interceda por você e pela sua família. Rezamos por você. Deus lhe pague.', locale)}
      ${Button({ label: ctaLabel, url: ctaUrl })}
    ` })}`;
};

const donationStoryBody: MarketingBody = ({ locale, payload, title, subtitle, ctaLabel, ctaUrl }) => {
  const isEn = locale === 'en';
  const name = firstNameOf(payload.name);
  const today = emailPhoto('casa-hoje', locale);
  const project = emailPhoto('casa-projeto', locale);
  return `
    ${Header({ title, subtitle })}
    ${Section({ children: `
      ${Text(isEn
        ? withDear(name, `this stone house near Garabandal needs to be rebuilt. We want it to open its doors again and welcome those who come to pray to Our Lady.`)
        : withName(name, 'esta casa de pedra, perto de Garabandal, precisa ser reconstruída. Queremos que ela volte a abrir as portas e acolha quem vem rezar a Nossa Senhora.'))}
      ${PhotoPair({ ...today, caption: isEn ? 'Today' : 'Hoje' }, { ...project, caption: isEn ? 'Project' : 'Projeto' })}
      ${HeadingSmall(isEn ? 'First, we must save the roof' : 'Primeiro, é preciso salvar o telhado')}
      ${Text(isEn ? 'It is the most urgent work. Then comes the rest of the house:' : 'É a obra mais urgente. Depois vem o resto da casa:')}
      ${List('', isEn
        ? ['Water, power and sanitation', 'Insulation for the mountain winters', 'Bedrooms, kitchen and shared rooms']
        : ['Água, luz e saneamento', 'Isolamento para os invernos da montanha', 'Quartos, cozinha e espaços de convívio'])}
      ${Button({ label: ctaLabel, url: ctaUrl })}
      ${signedByRui(isEn
        ? 'Give what you can, if you can. And if you know someone who may want to help, forward them this email. May God reward you.'
        : 'Dê o que puder, se puder. E se conhece alguém que talvez queira ajudar, encaminhe este email. Deus lhe pague.', locale)}
    ` })}`;
};

const waitlistMissionBody: MarketingBody = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const isEn = locale === 'en';
  const name = firstNameOf(payload.name);
  return `
    ${Header({ title, ...photoHeader('casa-ruina', locale) })}
    ${Section({ children: `
      ${Text(isEn
        ? withDear(name, `while you wait for a place, the mission in Garabandal goes on every day.`)
        : withName(name, 'enquanto você espera por uma vaga, a missão em Garabandal continua todos os dias.'))}
      ${Text(isEn
        ? 'This is the House of Welcome, near Garabandal, before the works. We want to rebuild it as a place of support and prayer for the pilgrims who arrive.'
        : 'Esta é a Casa de Acolhimento, perto de Garabandal, antes das obras. Queremos reconstruí-la para ser um lugar de apoio e oração para os peregrinos que chegam.')}
      ${Text(isEn
        ? 'If this work speaks to your heart, you can help. Every gift counts, large or small.'
        : 'Se este trabalho fala ao seu coração, você pode ajudar. Toda ajuda conta, grande ou pequena.')}
      ${Button({ label: ctaLabel, url: ctaUrl })}
      ${Note(isEn
        ? 'If this is not the moment, be at peace. We keep praying for you and will let you know when a place opens.'
        : 'Se este não for o momento, fique em paz. Continuamos rezando por você e avisaremos quando houver vaga.')}
    ` })}`;
};

/** Para quem espera uma vaga: o guia da viagem primeiro, os outros como lista de leitura. */
const waitlistBooksBody: MarketingBody = ({ locale, payload, title, ctaLabel, ctaUrl }) => {
  const isEn = locale === 'en';
  const name = firstNameOf(payload.name);
  const books = booksFor(payload, locale);
  const main = books.find((book) => /\/20000005[78]/.test(book.url || '')) || books[0];
  const others = books.filter((book) => book !== main);
  const priceOf = plainPrice(locale);
  return `
    ${Header({ title, ...photoHeader('aldeia-verao', locale) })}
    ${Section({ children: `
      ${Text(isEn
        ? withDear(name, `while you wait for a place, you can already draw closer to Garabandal: by reading, praying and getting to know the message of Our Lady.`)
        : withName(name, 'enquanto espera por uma vaga, você já pode se aproximar de Garabandal: lendo, rezando e conhecendo a mensagem de Nossa Senhora.'))}
      ${HeadingSmall(isEn ? 'To begin' : 'Para começar')}
      ${FeaturedBook(main, locale, priceOf)}
      ${others.length ? `${HeadingSmall(isEn ? 'To read slowly' : 'Para ler com calma')}
      ${others.map((book) => BookRow(book, locale, priceOf)).join('')}` : ''}
      ${Button({ label: ctaLabel, url: ctaUrl })}
      ${Note(isEn ? 'Not sure which one to choose? Message us on WhatsApp.' : 'Não sabe qual escolher? Fale conosco pelo WhatsApp.')}
    ` })}`;
};

/** Só métodos que a pessoa reconhece: os nomes internos (reduniq, stripe_checkout) não se mostram. */
const donationMethodLabel = (method: string | null | undefined, locale: EmailLocale) => {
  const value = (method || '').trim();
  const isEn = locale === 'en';
  const known: Record<string, string> = {
    bank_transfer: isEn ? 'Bank transfer' : 'Transferência bancária',
    pix: 'PIX',
    mbway: 'MB WAY',
    multibanco: 'Multibanco',
    card: isEn ? 'Card' : 'Cartão',
    stripe_card: isEn ? 'Card' : 'Cartão',
    stripe_apple_pay: 'Apple Pay',
  };
  if (known[value.toLowerCase()]) return known[value.toLowerCase()];
  return /^(reduniq|stripe|undefined$|null$)/i.test(value) ? '' : escapeHtml(value);
};

export const renderDonationReceiptEmail = (payload: DonationReceiptInput) => {
  const locale = payload.locale === "en" ? "en" : "pt";
  const isEn = locale === "en";
  const amountText = formatCurrency(payload.amount, payload.currency || "EUR", locale);
  const name = firstNameOf(payload.donorName);
  const fullName = escapeHtml((payload.donorName || '').trim());
  const method = donationMethodLabel(payload.method, locale);
  const rows = [
    ...(payload.paidAt ? [{ label: isEn ? 'Date' : 'Data', value: formatDate(payload.paidAt, locale) }] : []),
    ...(method ? [{ label: isEn ? 'Method' : 'Método', value: method }] : []),
    ...(payload.paymentReference ? [{ label: isEn ? 'Reference' : 'Referência', value: `<span style="word-break:break-all;">${escapeHtml(payload.paymentReference)}</span>` }] : []),
  ];
  const thanks = isEn ? 'Thank you for your generosity' : 'Obrigado pela sua generosidade';
  return {
    subject: isEn ? `Donation successfully registered - ${amountText}` : `Doação registada com sucesso - ${amountText}`,
    html: Layout({
      title: isEn ? "Donation registered" : "Doação registrada",
      preview: isEn ? `We received your donation of ${amountText}. May God reward you.` : `Recebemos sua doação de ${amountText}. Deus lhe pague.`,
      locale,
      children: `
        ${Header({ title: name ? `${thanks}, ${name}` : thanks })}
        ${Section({ children: `
          ${GiftPanel({
            label: fullName ? (isEn ? `Amount donated by ${fullName}` : `Valor doado por ${fullName}`) : (isEn ? 'Amount donated' : 'Valor doado'),
            amount: amountText,
            rows,
          })}
          ${HeadingSmall(isEn ? 'What donations are used for' : 'Para que servem as doações')}
          ${Text(isEn
            ? 'For the works on the Welcome House and for the mission of the Apostolate: pilgrimages, evangelisation and current projects.'
            : 'Para as obras da Casa de Acolhimento e para a missão do Apostolado: peregrinações, evangelização e projetos em curso.')}
          ${Figure('casa-hoje', locale, isEn ? 'The Welcome House today, awaiting restoration' : 'A Casa de Acolhimento hoje, por restaurar')}
          ${signedByRui(isEn
            ? 'Your donation has arrived, and we receive it with gratitude. May Our Lady of Garabandal intercede for you and your family. May God reward you.'
            : 'Sua doação chegou, e nós a recebemos com gratidão. Que Nossa Senhora de Garabandal interceda por você e pela sua família. Deus lhe pague.', locale)}
          ${Note(isEn ? 'We keep this record for administrative and tax purposes, when applicable.' : 'Guardamos este registro para fins administrativos e fiscais, quando aplicável.')}
        ` })}
      `,
    }),
  };
};

/* Donativo mensal: as mesmas peças dos ecrãs de confirmação do site. */

/** O azul-noite em que a fotografia `casa-noite` se desfaz: têm de ser iguais. */
const NIGHT = '#0f1833';

const wholeEuros = (value: number, locale: EmailLocale) =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);

/** A casa iluminada, o visto e o agradecimento. Tudo na mesma célula: em duas, via-se uma risca entre elas. */
const NightHero = ({ title, text, locale }: { title: string; text: string; locale: EmailLocale }) => {
  const photo = emailPhoto('casa-noite', locale);
  return `
<table ${TABLE}><tr><td class="px" style="padding:28px 32px 0;">
  <table ${TABLE} style="border-collapse:separate;">
    <tr><td align="center" bgcolor="${NIGHT}" style="background:${NIGHT};border-radius:24px;padding:0 0 38px;text-align:center;"><img src="${photo.src}" width="536" alt="${photo.alt}" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:24px 24px 0 0;">
      <h1 class="h1" style="margin:0;padding:14px 14px 0;${FONT}font-size:34px;line-height:41px;font-weight:600;letter-spacing:-0.9px;color:${T.white};">${title}</h1>
      <p style="margin:12px 0 0;padding:0 24px;${FONT}font-size:17px;line-height:27px;color:#d5dbea;">${text}</p>
    </td></tr>
  </table>
</td></tr></table>`;
};

/** O cartão que a pessoa viu ao confirmar. Sem suporte para gradientes, fica azul-noite liso. */
const MonthlyGiftCard = ({ amount, name, cardSuffix, locale }: { amount: string; name: string; cardSuffix?: string | null; locale: EmailLocale }) => {
  const isEn = locale === 'en';
  return `
<table ${TABLE} style="margin:32px 0 0;border-collapse:separate;"><tr>
  <td bgcolor="${NIGHT}" style="background-color:${NIGHT};background-image:linear-gradient(225deg,#4164d6 0%,#1c2c5e 42%,#0b1122 100%);border-radius:20px;padding:22px 24px;">
    <p style="margin:0;${FONT}font-size:15px;line-height:22px;color:#d5dbea;">${isEn ? 'Welcome House' : 'Casa de Acolhimento'}</p>
    <p style="margin:26px 0 28px;${FONT}font-size:46px;line-height:52px;font-weight:600;letter-spacing:-1.6px;color:${T.white};">${amount} <span style="font-size:18px;font-weight:400;letter-spacing:0;color:#d5dbea;">${isEn ? 'a month' : 'por mês'}</span></p>
    <table ${TABLE}><tr>
      <td valign="bottom" style="${FONT}font-size:15px;line-height:22px;font-weight:600;color:${T.white};">${name}</td>
      ${cardSuffix ? `<td valign="bottom" align="right" style="${FONT}font-size:15px;line-height:22px;color:#d5dbea;text-align:right;white-space:nowrap;">&bull;&bull;&bull;&bull; ${escapeHtml(cardSuffix)}</td>` : ''}
    </tr></table>
  </td>
</tr></table>`;
};

/** O que já chegou, a doação seguinte e as outras: três paragens numa linha. */
const MonthlyStops = (stops: { title: string; text: string }[]) => {
  const width = `${Math.floor(100 / stops.length)}%`;
  const line = (visible: boolean) => `<td valign="middle"><div style="height:2px;line-height:2px;font-size:0;background:${visible ? '#c9d3e6' : T.white};">&nbsp;</div></td>`;
  const dot = (first: boolean) => `<td width="24" valign="middle" style="width:24px;"><div style="width:${first ? 24 : 20}px;height:${first ? 24 : 20}px;line-height:24px;border-radius:12px;${first ? `background:${T.brand};` : `background:${T.white};border:2px solid #b6c0d4;`}${FONT}font-size:14px;font-weight:700;color:${T.white};text-align:center;">${first ? '&#10003;' : '&nbsp;'}</div></td>`;
  return `
<table ${TABLE} style="margin:26px 0 8px;table-layout:fixed;">
  <tr>${stops.map((_, i) => `<td width="${width}" style="width:${width};"><table ${TABLE}><tr>${line(i > 0)}${dot(i === 0)}${line(i < stops.length - 1)}</tr></table></td>`).join('')}</tr>
  <tr>${stops.map((stop) => `<td width="${width}" valign="top" align="center" style="width:${width};padding:10px 3px 0;text-align:center;">
    <p class="ink" style="margin:0;${FONT}font-size:15px;line-height:21px;font-weight:600;color:${T.ink};">${stop.title}</p>
    <p style="margin:0;${FONT}font-size:15px;line-height:21px;color:${T.muted};">${stop.text}</p></td>`).join('')}</tr>
</table>`;
};

// Donativo mensal: um email por acontecimento, sempre com a ligação para gerir
// ou cancelar sem conta.
export const renderDonationMonthlyEmail = (payload: DonationMonthlyEmailInput) => {
  const locale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const amount = formatCurrency(payload.amount, 'EUR', locale);
  const name = firstNameOf(payload.donorName);
  // O assunto é texto simples: aqui o nome vai sem escapar.
  const subjectName = (payload.donorName || '').trim().split(/\s+/)[0];
  const next = payload.nextChargeOn
    ? new Date(`${payload.nextChargeOn.slice(0, 10)}T12:00:00Z`).toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', timeZone: 'UTC' })
    : null;
  const copy = {
    started: isEn
      ? {
          subject: subjectName ? `May God reward you, ${subjectName}. Your monthly donation has started` : 'May God reward you. Your monthly donation has started',
          title: 'May God reward you',
          text: 'Your first donation has arrived. From today, this house can count on you every month.',
          button: 'Manage my donation',
          note: 'You do not need to do anything each month. To change the amount or cancel, use the button above, with no account needed. Your invoice comes in a separate email.',
        }
      : {
          subject: subjectName ? `Deus lhe pague, ${subjectName}. Sua doação mensal começou` : 'Deus lhe pague. Sua doação mensal começou',
          title: 'Deus lhe pague',
          text: 'Sua primeira doação chegou. A partir de hoje, esta casa conta com você todos os meses.',
          button: 'Gerir minha doação',
          note: 'Você não precisa fazer nada a cada mês. Para mudar o valor ou cancelar, use o botão acima, sem precisar de conta. A fatura chega em outro email.',
        },
    paid: isEn
      ? {
          subject: `We received your monthly donation of ${amount}`,
          title: 'Thank you for another month',
          text: 'Your donation has arrived, and this house is a little closer to opening its doors.',
          button: 'Manage my donation',
          note: 'To change the amount or cancel, use the button above. Your invoice comes in a separate email.',
        }
      : {
          subject: `Recebemos sua doação mensal de ${amount}`,
          title: 'Obrigado por mais um mês',
          text: 'Sua doação chegou, e esta casa está um pouco mais perto de abrir as portas.',
          button: 'Gerir minha doação',
          note: 'Para mudar o valor ou cancelar, use o botão acima. A fatura chega em outro email.',
        },
    failed: isEn
      ? {
          subject: 'This month’s donation did not go through',
          title: 'Your card was not charged',
          text: withDear(name, `your bank did not accept this month’s donation. It happens when a card expires or is replaced. Nothing was charged, and we will not try again on our own.`),
          button: 'Use another card',
          note: 'If you would rather stop, you can cancel on the same page. Thank you for everything you have already given.',
        }
      : {
          subject: 'Sua doação deste mês não foi concluída',
          title: 'Seu cartão não foi cobrado',
          text: withName(name, `o banco não aceitou a doação deste mês. Acontece quando o cartão vence ou é trocado. Nada foi cobrado, e não vamos tentar de novo sozinhos.`),
          button: 'Usar outro cartão',
          note: 'Se preferir parar, pode cancelar na mesma página. Obrigado por tudo o que já doou.',
        },
    cancelled: isEn
      ? {
          subject: 'Your monthly donation has been cancelled',
          title: 'Your monthly donation is cancelled',
          text: withDear(name, `we will not charge your card again. Thank you for every month you helped the Welcome House.`),
          button: 'See my donations',
          note: 'If you would like to help again one day, you will always be welcome.',
        }
      : {
          subject: 'Sua doação mensal foi cancelada',
          title: 'Sua doação mensal está cancelada',
          text: withName(name, `não vamos cobrar mais seu cartão. Obrigado por cada mês em que ajudou a Casa de Acolhimento.`),
          button: 'Ver minhas doações',
          note: 'Se um dia quiser voltar a ajudar, será sempre bem-vindo.',
        },
    link: isEn
      ? {
          subject: 'Your link to manage your monthly donation',
          title: 'Manage your monthly donation',
          text: withDear(name, `use the button below to see your donation, change the amount or cancel.`),
          button: 'Open my donation',
          note: 'If you did not ask for this link, you can ignore this email.',
        }
      : {
          subject: 'Seu link para gerir a doação mensal',
          title: 'Gerir sua doação mensal',
          text: withName(name, `use o botão abaixo para ver sua doação, mudar o valor ou cancelar.`),
          button: 'Abrir minha doação',
          note: 'Se você não pediu este link, pode ignorar este email.',
        },
  }[payload.kind];
  const charged = payload.kind === 'started' || payload.kind === 'paid';
  const card = payload.cardSuffix
    ? [{ label: isEn ? 'Card' : 'Cartão', value: isEn ? `ending in ${escapeHtml(payload.cardSuffix)}` : `final ${escapeHtml(payload.cardSuffix)}` }]
    : [];
  const rows = [
    ...(payload.kind === 'failed' ? [{ label: isEn ? 'This month' : 'Este mês', value: isEn ? 'Not charged' : 'Não cobrada' }] : []),
    ...(payload.kind === 'failed' ? card : []),
  ];
  const gift = GiftPanel({ label: isEn ? 'Your monthly donation' : 'Sua doação mensal', amount, rows });
  const button = Button({ label: copy.button, url: escapeHtml(payload.manageUrl), size: 'lg' });
  const giftCard = `
    ${MonthlyGiftCard({ amount: wholeEuros(payload.amount, locale), name: escapeHtml((payload.donorName || '').trim()), cardSuffix: payload.cardSuffix, locale })}
    ${MonthlyStops([
      { title: payload.kind === 'started' ? (isEn ? 'First gift' : 'Primeira') : (isEn ? 'This month' : 'Este mês'), text: isEn ? 'received' : 'recebida' },
      ...(next ? [{ title: next, text: isEn ? 'next' : 'próxima' }] : []),
      { title: isEn ? 'Every month' : 'Cada mês', text: isEn ? 'until cancelled' : 'até cancelar' },
    ])}`;
  const title = charged ? (name ? `${copy.title}, ${name}` : copy.title) : copy.title;

  // Cada momento tem a sua composição: começar e continuar mostram a casa; o cartão
  // recusado e o link vão direto ao que é preciso fazer; o cancelamento só agradece.
  const body = {
    started: () => `
      ${NightHero({ title, text: copy.text, locale })}
      ${Section({ children: `
        ${signedByRui(isEn
          ? 'Thank you for walking with us, month after month. May Our Lady of Garabandal intercede for you and your family.'
          : 'Obrigado por caminhar conosco, mês após mês. Que Nossa Senhora de Garabandal interceda por você e pela sua família.', locale)}
        ${giftCard}
        ${button}
        ${Note(copy.note)}
      ` })}`,
    paid: () => `
      ${NightHero({ title, text: copy.text, locale })}
      ${Section({ children: `
        ${signedByRui(isEn
          ? 'Another month, and you are still here with us. It is through the faithfulness of people like you that this house will open its doors again. May Our Lady of Garabandal intercede for you and your family.'
          : 'Mais um mês, e você continua aqui conosco. É com a fidelidade de pessoas como você que esta casa vai voltar a abrir as portas. Que Nossa Senhora de Garabandal interceda por você e pela sua família.', locale)}
        ${giftCard}
        ${HeadingSmall(isEn ? 'What you are helping to build' : 'O que você está ajudando a construir')}
        ${Figure('casa-projeto', locale, isEn ? 'Project' : 'Projeto')}
        ${button}
        ${Note(copy.note)}
      ` })}`,
    failed: () => `
      ${Header({ title })}
      ${Section({ children: `${Text(copy.text)}${gift}${button}${Note(copy.note)}` })}`,
    cancelled: () => `
      ${Header({ title, ...photoHeader('nossa-senhora', locale) })}
      ${Section({ children: `
        ${Text(copy.text)}
        ${signedByRui(isEn
          ? 'May Our Lady of Garabandal intercede for you and your family. If you would like to help again one day, you will always be welcome.'
          : 'Que Nossa Senhora de Garabandal interceda por você e pela sua família. Se um dia quiser voltar a ajudar, as portas estarão sempre abertas.', locale)}
        ${button}
      ` })}`,
    link: () => `
      ${Header({ title })}
      ${Section({ children: `${Text(copy.text)}${gift}${button}${Note(copy.note)}` })}`,
  }[payload.kind]();

  return {
    subject: copy.subject,
    html: Layout({ title: copy.title, preview: charged ? copy.text : copy.subject, locale, children: body }),
  };
};

/* ------------------------------------ Loja ------------------------------------ */
/* Os textos em inglês só saem quando quem chama passa `locale: 'en'`. */

type OrderItem = { name?: string | null; qty?: number | null; unit_price?: number | null; image_url?: string | null };
type OrderAddress = { address1?: string | null; address2?: string | null; city?: string | null; postalCode?: string | null; country?: string | null };

const text = (value: unknown) => escapeHtml(String(value ?? '').trim());

/** Onde está o pedido: três passos, com o atual em destaque. */
const OrderStatus = (current: 1 | 2 | 3, locale: EmailLocale) => {
  const steps = locale === 'en' ? ['Received', 'Being prepared', 'Sent'] : ['Recebido', 'Em preparação', 'Enviado'];
  return `
<table ${TABLE} style="margin:4px 0 30px;"><tr>
  ${steps.map((step, i) => {
    const done = i < current;
    const now = i === current - 1;
    return `<td width="33.33%" valign="top" style="width:33.33%;padding:0 ${i === 2 ? '0' : '6px'} 0 0;">
      <table ${TABLE}><tr><td height="6" bgcolor="${done ? T.brand : '#dbe2ee'}" style="height:6px;line-height:6px;font-size:0;background:${done ? T.brand : '#dbe2ee'};border-radius:3px;">&nbsp;</td></tr></table>
      <p style="margin:10px 0 0;${FONT}font-size:14px;line-height:20px;font-weight:${now ? 600 : 400};color:${now ? T.ink : T.muted};">${step}</p>
    </td>`;
  }).join('')}
</tr></table>`;
};

/** Os artigos do pedido, com a capa quando ela vem no artigo (`image_url`). */
const OrderItems = (items: OrderItem[], currency: string, locale: EmailLocale) => {
  const hasCovers = items.some((item) => item.image_url);
  return `<table ${TABLE} style="margin:0 0 8px;">${items.map((item, i) => {
    const line = i === 0 ? '' : `border-top:1px solid ${T.line};`;
    const qty = Number(item.qty || 1);
    return `<tr>
      ${hasCovers ? `<td width="84" valign="middle" style="width:84px;padding:14px 16px 14px 0;${line}">${item.image_url ? `<img src="${text(item.image_url)}" width="84" alt="" style="display:block;width:84px;max-width:84px;height:auto;">` : '&nbsp;'}</td>` : ''}
      <td valign="middle" style="padding:14px 16px 14px 0;${line}">
        <p class="ink" style="margin:0;${FONT}font-size:16px;line-height:23px;font-weight:600;letter-spacing:-0.2px;color:${T.ink};">${text(item.name) || (locale === 'en' ? 'Item' : 'Produto')}</p>
        <p style="margin:2px 0 0;${FONT}font-size:14px;line-height:21px;color:${T.muted};">${locale === 'en' ? 'Quantity' : 'Quantidade'}: ${qty}</p>
      </td>
      <td valign="middle" align="right" class="ink" style="padding:14px 0;${line}${FONT}font-size:16px;line-height:23px;color:${T.ink};text-align:right;white-space:nowrap;">${formatCurrency(Number(item.unit_price || 0) * qty, currency, locale)}</td>
    </tr>`;
  }).join('')}</table>`;
};

const InfoCard = (rows: { label: string; value: string }[]) => {
  const filled = rows.filter((row) => row.value);
  return filled.length ? Card({ children: filled.map((row, i) => InfoRow({ ...row, isLast: i === filled.length - 1 })).join('') }) : '';
};

const strongTotal = (value: string) => (value ? `<span style="font-size:18px;font-weight:600;">${value}</span>` : '');

const addressLines = (address: unknown) => {
  if (!address || typeof address !== 'object') return '';
  const a = address as OrderAddress;
  return [a.address1, a.address2, [a.postalCode, a.city].filter(Boolean).join(' '), a.country].map(text).filter(Boolean).join('<br>');
};

const paymentRows = (payload: Record<"subtotal" | "shippingCost" | "vat" | "total", unknown>, isEn: boolean) => [
  { label: 'Subtotal', value: text(payload.subtotal) },
  { label: isEn ? 'Delivery' : 'Envio', value: text(payload.shippingCost) },
  { label: isEn ? 'VAT' : 'IVA', value: text(payload.vat) },
  { label: 'Total', value: strongTotal(text(payload.total)) },
];

export const renderStoreOwnerEmail = (payload: any) => {
  const items: OrderItem[] = Array.isArray(payload.items) ? payload.items : [];
  const address = addressLines(payload.shipping);
  return {
    subject: `Nova encomenda recebida (${payload.orderRef})`,
    html: Layout({
      title: 'Nova encomenda',
      preview: [payload.buyerName, payload.total].filter(Boolean).map(text).join(', '),
      children: `
        ${Header({ title: 'Nova encomenda na loja', subtitle: `Ref. ${text(payload.orderRef)}` })}
        ${Section({ children: `
          ${items.length ? OrderItems(items, payload.currency || 'EUR', 'pt') : ''}
          ${InfoCard([
            { label: 'Cliente', value: text(payload.buyerName) },
            { label: 'Email', value: text(payload.buyerEmail) },
            { label: 'Telefone', value: text(payload.buyerPhone) },
            { label: 'NIF', value: text(payload.buyerNif) },
            { label: 'Total', value: strongTotal(text(payload.total)) },
          ])}
          ${address ? `${HeadingSmall('Enviar para')}${Text(address)}` : ''}
          ${Button({ label: 'Abrir Admin', url: `${APP_URL}/admin/encomendas` })}
        ` })}
      `,
    }),
  };
};

/** Os livros digitais, com o botão logo no topo do email. */
const Downloads = (links: { name?: string | null; url: string }[], locale: EmailLocale) => {
  const isEn = locale === 'en';
  const single = links.length === 1;
  const row = (link: { name?: string | null; url: string }, i: number) => `
    <div style="${i === 0 ? 'padding:14px 0 0;' : `margin:20px 0 0;padding:18px 0 0;border-top:1px solid ${T.line};`}">
      <p class="ink" style="margin:0 0 -12px;${FONT}font-size:16px;line-height:24px;font-weight:600;color:${T.ink};">${text(link.name) || (isEn ? 'Digital book' : 'Livro digital')}</p>
      ${Button({ label: isEn ? 'Download the PDF' : 'Baixar o PDF', url: text(link.url), variant: single ? 'primary' : 'outline', size: 'lg' }).replace('margin:26px 0;', 'margin:26px 0 0;')}
    </div>`;
  return `
<table ${TABLE} style="margin:0 0 30px;border-collapse:separate;"><tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px;padding:22px;">
  <p class="ink" style="margin:0;${FONT}font-size:20px;line-height:27px;font-weight:600;letter-spacing:-0.35px;color:${T.ink};">${isEn
    ? (single ? 'Your digital book is ready' : 'Your digital books are ready')
    : (single ? 'Seu livro digital está pronto' : 'Seus livros digitais estão prontos')}</p>
  ${links.map(row).join('')}
  <p style="margin:18px 0 0;${FONT}font-size:14px;line-height:22px;color:${T.muted};">${isEn
    ? `If the link expires, you will find everything in your <a href="${APP_URL}/biblioteca" style="${LINK_STYLE}">Digital Library</a>.`
    : `Se o link expirar, você encontra tudo na sua <a href="${APP_URL}/biblioteca" style="${LINK_STYLE}">Biblioteca Digital</a>.`}</p>
</td></tr></table>`;
};

export const renderStoreBuyerEmail = (payload: any) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const name = firstNameOf(payload.buyerName);
  const items: OrderItem[] = Array.isArray(payload.items) ? payload.items : [];
  const links: { name?: string | null; url: string }[] = Array.isArray(payload.downloadLinks) ? payload.downloadLinks : [];
  const address = addressLines(payload.shipping);
  const showClaim = (payload.showClaimCta ?? true) && payload.claimUrl;
  const libraryOnly = !links.length && payload.hasDigital;
  return {
    subject: isEn ? `Order confirmed (${payload.orderRef})` : `Encomenda confirmada (${payload.orderRef})`,
    html: Layout({
      title: isEn ? 'Order confirmed' : 'Pedido confirmado',
      preview: isEn ? 'Thank you for your purchase. Here is your order.' : 'Obrigado pela sua compra. Aqui está o seu pedido.',
      locale,
      children: `
        ${Header({
          title: isEn ? (name ? `Thank you, ${name}. We received your order` : 'We received your order') : (name ? `Obrigado, ${name}. Recebemos seu pedido` : 'Recebemos seu pedido'),
          subtitle: `Ref. ${text(payload.orderRef)}`,
        })}
        ${Section({ children: `
          ${payload.shipping ? OrderStatus(1, locale) : ''}
          ${links.length ? Downloads(links, locale) : ''}
          ${libraryOnly ? Text(isEn
            ? `Your digital books are in your <a href="${APP_URL}/biblioteca" style="${LINK_STYLE}">Digital Library</a>.`
            : `Seus livros digitais estão na sua <a href="${APP_URL}/biblioteca" style="${LINK_STYLE}">Biblioteca Digital</a>.`) : ''}
          ${items.length ? `${HeadingSmall(isEn ? 'Your order' : 'Seu pedido')}${OrderItems(items, payload.currency || 'EUR', locale)}` : ''}
          ${InfoCard(paymentRows(payload, isEn))}
          ${payload.shipping ? `${HeadingSmall(isEn ? 'Delivery' : 'Entrega')}
            ${address ? Text(address) : ''}
            ${Text(isEn ? 'We will email you as soon as your order is on its way.' : 'Enviaremos outro email assim que o pedido sair para entrega.')}` : ''}
          ${showClaim ? `${HeadingSmall(isEn ? 'Keep this order in your account' : 'Guarde este pedido na sua conta')}
            ${Text(isEn
              ? 'Create an account with this same email, or sign in if you already have one, and the order will appear in your profile.'
              : 'Crie uma conta com este mesmo email, ou entre se já tiver uma, e o pedido aparece no seu perfil.')}
            ${Button({ label: isEn ? 'Link order to my account' : 'Associar pedido à conta', url: text(payload.claimUrl), variant: links.length ? 'outline' : 'primary' })}` : ''}
        ` })}
      `,
    }),
  };
};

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

  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const name = firstNameOf(payload.buyerName);
  const items: OrderItem[] = payload.items || [];
  const currency = payload.currency || 'EUR';
  const totalAmount = payload.totalAmount ?? null;
  const shippingAddress = text(payload.shippingAddress);

  return {
    subject: isEn ? `Order sent — Ref. ${payload.orderRef}` : `Encomenda enviada — Ref. ${payload.orderRef}`,
    html: Layout({
      title: isEn ? 'Order sent' : 'Pedido enviado',
      preview: tracking ? `${isEn ? 'Tracking code' : 'Código de rastreio'}: ${text(tracking)}` : undefined,
      locale,
      children: `
        ${Header({
          title: isEn ? (name ? `${name}, your order is on its way` : 'Your order is on its way') : withName(name, 'seu pedido está a caminho'),
          subtitle: `Ref. ${text(payload.orderRef)}`,
        })}
        ${Section({ children: `
          ${OrderStatus(3, locale)}
          <table ${TABLE} style="margin:0 0 26px;border-collapse:separate;"><tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px;padding:22px 22px 8px;">
            <p style="margin:0;${FONT}font-size:15px;line-height:22px;color:${T.muted};">${isEn ? 'Tracking code' : 'Código de rastreio'}</p>
            <p class="ink" style="margin:4px 0 16px;${FONT}font-size:26px;line-height:34px;font-weight:600;letter-spacing:-0.3px;word-break:break-all;color:${T.ink};">${tracking ? text(tracking) : (isEn ? 'Available soon' : 'Disponível em breve')}</p>
            <div style="border-top:1px solid ${T.line};font-size:0;line-height:0;">&nbsp;</div>
            ${carrierName ? InfoRow({ label: isEn ? 'Carrier' : 'Transportadora', value: text(carrierName) }) : ''}
            ${InfoRow({ label: isEn ? 'Sent on' : 'Data de envio', value: formatDate(payload.shippedAt, locale), isLast: true })}
          </td></tr></table>
          ${trackingUrl ? Button({ label: isEn ? 'Track order' : 'Rastrear encomenda', url: escapeHtml(trackingUrl), newTab: true, size: 'lg' }) : ''}
          ${shippingAddress ? `${HeadingSmall(isEn ? 'Delivery address' : 'Endereço de entrega')}${Text(shippingAddress.replace(/\r?\n/g, '<br>'))}` : ''}
          ${items.length ? `${HeadingSmall(isEn ? 'In this order' : 'Neste pedido')}${OrderItems(items, currency, locale)}
            ${totalAmount !== null ? InfoCard([{ label: 'Total', value: strongTotal(formatCurrency(totalAmount, currency, locale)) }]) : ''}` : ''}
        ` })}
      `,
    }),
  };
};

export const renderStorePreparingEmail = (payload: any) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const name = firstNameOf(payload.buyerName);
  return {
    subject: isEn ? `We are preparing your order (${payload.orderRef})` : `Estamos preparando seu pedido (${payload.orderRef})`,
    html: Layout({
      title: isEn ? 'Order being prepared' : 'Pedido em preparação',
      preview: isEn ? 'We will email you when it is on its way.' : 'Avisaremos por email quando ele sair para entrega.',
      locale,
      children: `
        ${Header({
          title: isEn ? (name ? `${name}, we are preparing your order` : 'We are preparing your order') : withName(name, 'estamos preparando seu pedido'),
          subtitle: `Ref. ${text(payload.orderRef)}`,
          ...photoHeader('biblia-van-gogh', locale),
        })}
        ${Section({ children: `
          ${OrderStatus(2, locale)}
          ${Text(isEn
            ? 'We are getting everything ready. When it leaves, we will send you another email with the delivery details.'
            : 'Estamos deixando tudo pronto. Quando ele sair, enviaremos outro email com os dados da entrega.')}
          ${Text(isEn ? 'You do not need to do anything for now.' : 'Por enquanto, você não precisa fazer nada.')}
        ` })}
      `,
    }),
  };
};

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
    imageUrl: `${APP_URL}/images/email/livro-diario-conchita.jpg`,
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

/** Para emails em inglês: as edições inglesas, com capas em JPG. */
const RECOMMENDED_PRODUCTS_EN: MarketingTemplateProduct[] = [
  {
    title: 'Conchita’s Diary (English) - PDF',
    price: '19.99 EUR',
    imageUrl: 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/object/public/store-products/products/en-2026/diary-cover-v2.jpg',
    url: `${APP_URL}${buildProductPath('200000059', 'Conchita’s Diary (English) - PDF', 'en')}`,
    label: 'Digital book',
  },
  {
    title: 'Garabandal: A Pilgrim’s Guide (English) - PDF',
    price: '9.99 EUR',
    imageUrl: 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/object/public/store-products/products/guia-2026/en-cover.jpg',
    url: `${APP_URL}${buildProductPath('200000058', 'Garabandal: A Pilgrim’s Guide (English) - PDF', 'en')}`,
    label: 'Digital book',
  },
  {
    title: 'Our Lady’s Visit to Garabandal: for Children (English) - PDF',
    price: '5.99 EUR',
    imageUrl: 'https://pntzzuxzjnzksubbjfvj.supabase.co/storage/v1/object/public/store-products/products/en-2026/kids-cover.jpg',
    url: `${APP_URL}${buildProductPath('200000060', 'Our Lady’s Visit to Garabandal: for Children (English) - PDF', 'en')}`,
    label: 'Digital book',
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
    hero: (locale) => emailPhoto('aldeia-verao', locale),
    customHtml: waitlistBooksBody,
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
    hero: (locale) => emailPhoto('casa-ruina', locale),
    customHtml: waitlistMissionBody,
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
    hero: (locale) => emailPhoto('grupo-capela', locale),
    customHtml: donationThankYouBody,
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
    hero: (locale) => emailPhoto('casa-hoje', locale),
    customHtml: donationStoryBody,
    paragraphs: [
      '{{greeting}},',
      'Seu apoio ajuda a sustentar o que muitas vezes não se vê: a preparação de peregrinações, a criação de conteúdo espiritual, o acompanhamento de novos peregrinos e a manutenção desta presença digital a serviço da mensagem de Garabandal.',
      'Se desejar continuar apoiando esta missão — sabendo que cada contribuição tem um impacto real e concreto — deixamos abaixo uma forma simples e segura de fazer isso. Deus lhe pague.',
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
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateLocalizedContent>>;
