/** Família: membros (boas-vindas, quota, diploma, convites). */
import { Button, Card, Header, HeadingSmall, Highlight, InfoRow, Layout, List, MemberCard, NotePanel, Note, Quote, Section, Steps, Text, Ticket, TitledList, contactMail, contactWa, escapeHtml } from './ui';
import { renderShowroomMemberReceipt } from './member-receipt';
import { APP_URL } from '../config';
import { EMAIL_FONT_STACK, EMAIL_THEME as T } from './theme';
import { emailPhoto, type EmailPhotoName } from './photos';
import type { EmailLocale, MemberReceiptInput, MemberDiplomaInput, QuotaReminderInput, MarketingTemplateKey, MarketingTemplatePayload, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
import { COLORS, formatDate, marketingUrl } from './helpers';

/* ------------------------------ Dados da pessoa ------------------------------ */

const fullName = (name?: string | null) => escapeHtml((name || '').trim());
const firstNameOf = (name?: string | null) => escapeHtml((name || '').trim().split(/\s+/)[0] || '');

const hello = (name: string | null | undefined, locale: EmailLocale) => {
  const first = firstNameOf(name);
  if (locale === 'en') return Text(first ? `Hello ${first},` : 'Hello, friend,');
  return Text(first ? `Olá ${first},` : 'Olá, amigo(a),');
};

/* ------------------------------- Peças locais ------------------------------- */

const FONT = `font-family:${EMAIL_FONT_STACK};`;
const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

/** O diploma em anexo, resumido: contorno fino, nome, número e data. */
const Certificate = ({ name, number, date, locale }: { name: string; number: string; date: string; locale: EmailLocale }) => {
  const isEn = locale === 'en';
  const fact = (label: string, value: string) => value ? `
    <td width="50%" valign="top" style="width:50%;padding:0 12px 0 0;">
      <p style="margin:0;${FONT}font-size:13px;line-height:18px;color:${T.muted};">${label}</p>
      <p class="ink" style="margin:2px 0 0;${FONT}font-size:16px;line-height:23px;font-weight:600;color:${T.ink};">${value}</p>
    </td>` : '';
  return `
<table ${table} style="margin:24px 0;border-collapse:separate;">
  <tr><td style="border:2px solid ${T.brand};border-radius:18px;padding:30px 26px 28px;">
    <p style="margin:0;${FONT}font-size:15px;line-height:22px;color:${T.muted};">${isEn ? 'The Garabandal Apostolate welcomes as a member' : 'O Apostolado de Garabandal acolhe como membro'}</p>
    <p class="ink" style="margin:10px 0 26px;${FONT}font-size:30px;line-height:37px;font-weight:600;letter-spacing:-0.8px;color:${T.ink};">${name}</p>
    <table ${table}><tr>${fact(isEn ? 'Member No.' : 'Nº de membro', number)}${fact(isEn ? 'Issued on' : 'Emitido em', date)}</tr></table>
  </td></tr>
</table>`;
};

/** Folha com pautas: a intenção que a pessoa traz no coração. */
const IntentionSheet = (title: string, lines: string[]) => `
<table ${table} style="margin:24px 0;border-collapse:separate;">
  <tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px;padding:24px 24px 28px;">
    <p class="ink" style="margin:0 0 8px;${FONT}font-size:20px;line-height:27px;font-weight:600;letter-spacing:-0.35px;color:${T.ink};">${title}</p>
    <table ${table}>${lines.map((line) => `<tr><td style="padding:14px 0 10px;border-bottom:1px solid #cbd3e1;${FONT}font-size:17px;line-height:25px;color:${T.inkSoft};">${line}</td></tr>`).join('')}</table>
  </td></tr>
</table>`;

/** O mesmo saldo para as duas pessoas, lado a lado. */
const GiftPair = (left: string, right: string) => {
  const cell = (label: string, pad: string) => `
    <td width="50%" valign="top" style="width:50%;padding:${pad};">
      <table ${table} style="border-collapse:separate;"><tr><td bgcolor="${T.paper}" style="background:${T.paper};border-radius:16px;padding:20px;">
        <p class="ink" style="margin:0;${FONT}font-size:28px;line-height:35px;font-weight:600;letter-spacing:-0.7px;color:${T.ink};">{{referral_reward}}</p>
        <p style="margin:4px 0 0;${FONT}font-size:15px;line-height:22px;color:${T.muted};">${label}</p>
      </td></tr></table>
    </td>`;
  return `<table ${table} style="margin:24px 0;"><tr>${cell(left, '0 6px 0 0')}${cell(right, '0 0 0 6px')}</tr></table>`;
};

/** O link pessoal de convite, à vista, na língua do email. Só quando o envio traz mesmo o código da pessoa. */
const inviteLink = (payload: Pick<MarketingTemplatePayload, 'referralCode' | 'referralUrl' | 'language'>) => {
  if (!payload.referralCode || !payload.referralUrl) return '';
  const url = payload.language === 'en' ? payload.referralUrl.replace('/convite/', '/en/invite/') : payload.referralUrl;
  return escapeHtml(url.replace(/^https?:\/\//, '')).replace(/\//g, '/<wbr>');
};

/**
 * O botão abre a área de membro, onde se partilha. A página /convite/<código> é a que o
 * amigo vê e só serve para aderir, por isso nunca é o destino do botão.
 */
const shareUrl = (payload: MarketingTemplatePayload) =>
  payload.referralUrl && !payload.referralUrl.includes('/convite/') ? payload.referralUrl : marketingUrl('/member', payload);

const InvitePanel = (payload: Parameters<typeof inviteLink>[0], locale: EmailLocale) => {
  const link = inviteLink(payload);
  return link ? NotePanel(
    locale === 'en' ? 'Your personal invitation' : 'Seu convite pessoal',
    `<span style="overflow-wrap:break-word;">${link}</span>`,
  ) : '';
};

/* ---------------------------- Emails de marketing ---------------------------- */

type Compose = NonNullable<MarketingTemplateDefinition['customHtml']>;
type ComposeContext = Parameters<Compose>[0];

/** Título com a fotografia própria do email por cima, e o corpo por baixo. */
const page = ({ title, locale }: ComposeContext, photo: EmailPhotoName | null, children: string, subtitle?: string) => {
  const image = photo ? emailPhoto(photo, locale) : null;
  return Header({ title, subtitle, ...(image ? { image: image.src, imageAlt: image.alt } : {}) }) + Section({ children });
};

const hero = (photo: EmailPhotoName): MarketingTemplateDefinition['hero'] => (locale) => emailPhoto(photo, locale);

const yearlyFee = (locale: EmailLocale, text?: string) => Highlight({
  value: locale === 'en' ? '€25 a year' : '25€ por ano',
  text: text ?? (locale === 'en' ? 'Annual membership, with immediate digital access.' : 'Anuidade de membro, com acesso digital imediato.'),
});

/** Boas-vindas: a pintura de Nossa Senhora, o cartão com o nome e o que há na área. */
const memberWelcome: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const name = fullName(payload.name);
  return page(ctx, 'nossa-senhora', [
    hello(payload.name, locale),
    Text(isEn
      ? 'It is a joy to welcome you. From today, you are part of a community united in prayer and in the message of Our Lady.'
      : 'É uma alegria acolher você. A partir de hoje, você faz parte de uma comunidade unida pela oração e pela mensagem de Nossa Senhora.'),
    name ? MemberCard({ name, facts: [], locale }) : '',
    HeadingSmall(isEn ? 'Your place of prayer is ready' : 'Seu lugar de oração está pronto'),
    TitledList(isEn ? [
      { title: 'Join the Holy Mass', body: 'Streamed live from the church of Garabandal.' },
      { title: 'Offer your intentions', body: 'With candles and novenas, together with the community.' },
      { title: 'Deepen your faith', body: 'Exclusive content for members.' },
    ] : [
      { title: 'Acompanhe a Santa Missa', body: 'Transmitida ao vivo da igreja de Garabandal.' },
      { title: 'Entregue suas intenções', body: 'Com velas e novenas, junto com a comunidade.' },
      { title: 'Aprofunde sua fé', body: 'Conteúdos exclusivos para membros.' },
    ]),
    Button({ label: ctaLabel, url: ctaUrl }),
    Text(isEn ? 'May Our Lady of Garabandal accompany you on this path.' : 'Que Nossa Senhora de Garabandal acompanhe você neste caminho.'),
  ].join(''));
};

/**
 * Renovação: público = quota já expirada (segmento 'expired-members'). Tom de porta
 * aberta, sem culpa nem contagem decrescente. O cartão não leva validade: não a recebemos.
 */
const membershipRenewal: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const name = fullName(payload.name);
  return page(ctx, 'aldeia-por-do-sol', [
    hello(payload.name, locale),
    Text(isEn
      ? 'Your membership has expired, but nothing was lost. Your place in this mission is still yours, and you remain in our prayers.'
      : 'Sua anuidade de membro venceu, mas nada se perdeu. Seu lugar nesta missão continua guardado, e você continua nas nossas orações.'),
    name ? MemberCard({ name, facts: [], locale }) : '',
    Text(isEn
      ? 'Renewing takes less than a minute, and everything becomes active again right away.'
      : 'Renovar leva menos de um minuto, e tudo volta a ficar ativo no mesmo instante.'),
    Button({ label: ctaLabel, url: ctaUrl }),
    List(isEn ? 'What you regain' : 'O que você volta a ter', isEn ? [
      'The live Holy Mass from Garabandal',
      'Novenas and candles lit for your intentions',
      'Exclusive content and the spiritual Academy',
    ] : [
      'A Santa Missa ao vivo de Garabandal',
      'Novenas e velas acesas pelas suas intenções',
      'Conteúdos exclusivos e a Academia espiritual',
    ]),
    Text(isEn
      ? 'If this is not the right moment, be at peace. We will be here when the time comes.'
      : 'Se este não for o momento certo, fique em paz. Estaremos aqui quando for a hora.'),
  ].join(''));
};

/** Primeiro convite: uma carta curta, o que se recebe e o valor. */
const leadToMemberWelcome: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  return page(ctx, 'grupo-capela', [
    hello(payload.name, locale),
    Text(isEn
      ? 'At some point your heart drew close to Garabandal. Perhaps through a pilgrimage, a prayer request, a donation, or simply through Our Lady’s message.'
      : 'Em algum momento, seu coração se aproximou de Garabandal. Talvez por uma peregrinação, um pedido de oração, uma doação, ou simplesmente pela mensagem de Nossa Senhora.'),
    Text(isEn
      ? 'Today we invite you to take one more step: <strong>become a member</strong> of a family that prays and works for this message.'
      : 'Hoje convidamos você a dar mais um passo: <strong>ser membro</strong> de uma família que reza e trabalha por esta mensagem.'),
    HeadingSmall(isEn ? 'What awaits you' : 'O que espera por você'),
    TitledList(isEn ? [
      { title: 'The private archive', body: 'Documents, testimonies and historical records of Garabandal, reserved for members.' },
      { title: 'Exclusive videos', body: 'Documentaries and formation on the Apparitions and Marian spirituality.' },
      { title: 'Prayer for your intentions', body: 'The Altar of Intentions and annual Masses for members.' },
      { title: 'Member discounts', body: '€50 off the annual pilgrimages, and 5% off books, conferences and events.' },
      { title: 'A voice in the community', body: 'You take part in the General Assembly, with a vote after two years of membership fees.' },
    ] : [
      { title: 'O arquivo privado', body: 'Documentos, testemunhos e registros históricos de Garabandal, reservados aos membros.' },
      { title: 'Vídeos exclusivos', body: 'Documentários e formação sobre as Aparições e a espiritualidade mariana.' },
      { title: 'Oração pelas suas intenções', body: 'O Altar de Intenções e as Missas anuais pelos membros.' },
      { title: 'Descontos de membro', body: '50€ nas peregrinações anuais e 5% nos livros, conferências e eventos.' },
      { title: 'Voz na comunidade', body: 'Você participa da Assembleia Geral, com direito a voto após dois anos de anuidades.' },
    ]),
    yearlyFee(locale),
    Button({ label: ctaLabel, url: ctaUrl }),
    isEn ? Quote('You must pray much, pray with faith and fervour.', 'Message of Garabandal')
      : Quote('É preciso rezar muito, rezar com fé e fervor.', 'Mensagem de Garabandal'),
  ].join(''));
};

/** Segundo convite: só a intenção da pessoa. */
const leadToMemberFollowup: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const first = firstNameOf(payload.name);
  return page(ctx, 'rosario-murillo', [
    hello(payload.name, locale),
    Text(isEn
      ? 'Before anything else, pause for a moment. Who, or what, would you like to pray for today?'
      : 'Antes de tudo, pare um instante. Por quem, ou pelo quê, você gostaria de rezar hoje?'),
    isEn
      ? IntentionSheet(first ? `${first}’s intention` : 'Your intention', ['For a sick loved one', 'For a hard decision', 'For a grace I await'])
      : IntentionSheet(first ? `A intenção de ${first}` : 'A sua intenção', ['Por um familiar doente', 'Por uma decisão difícil', 'Por uma graça que espero']),
    Text(isEn
      ? 'As a member, your intention is taken to the <strong>candles lit in Garabandal</strong> and to our community’s <strong>novenas</strong>. You do not walk alone.'
      : 'Como membro, sua intenção é levada às <strong>velas acesas em Garabandal</strong> e às <strong>novenas</strong> da nossa comunidade. Você não caminha só.'),
    Button({ label: ctaLabel, url: ctaUrl }),
    Note(isEn
      ? 'Annual membership is €25. Whatever you decide, you remain in our prayers.'
      : 'A anuidade é de 25€. Seja qual for a sua decisão, você fica na nossa oração.'),
  ].join(''));
};

/** Doador: do gesto que já fez para uma ligação durante o ano. */
const donorToMember: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  return page(ctx, 'grupo-pinheiros', [
    hello(payload.name, locale),
    Text(isEn
      ? 'You have already supported the Apostolate with generosity. Thank you. Today we invite you to stay close to this mission all year round, as a member.'
      : 'Você já apoiou o Apostolado com generosidade. Obrigado. Hoje convidamos você a ficar perto desta missão o ano inteiro, como membro.'),
    yearlyFee(locale, isEn
      ? 'It sustains our content, the support given to pilgrims, the headquarters and the spiritual life of the member area.'
      : 'Sustenta os conteúdos, o apoio aos peregrinos, a sede e a vida espiritual da área de membro.'),
    List(isEn ? 'And you also receive' : 'E você também recebe', isEn ? [
      'Access to the private Garabandal archive',
      'Exclusive videos and formation',
      'The Altar of Intentions and annual Masses for members',
      '€50 off the annual pilgrimages',
      '5% off books, conferences and events',
    ] : [
      'Acesso ao arquivo privado de Garabandal',
      'Vídeos exclusivos e formação',
      'Altar de Intenções e Missas anuais pelos membros',
      '50€ de desconto nas peregrinações anuais',
      '5% nos livros, conferências e eventos',
    ]),
    Button({ label: ctaLabel, url: ctaUrl }),
  ].join(''));
};

/** Convite em nome da pessoa, como um bilhete. */
const memberInvitation: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const name = fullName(payload.name);
  return page(ctx, 'grupo-burgos', [
    hello(payload.name, locale),
    Text(isEn
      ? 'We would like to have you with us. Not only to support once, but to belong to this mission throughout the year.'
      : 'Queremos ter você conosco. Não apenas para apoiar uma vez, mas para fazer parte desta missão o ano inteiro.'),
    Ticket({
      title: name ? (isEn ? `Invitation for ${name}` : `Convite para ${name}`) : (isEn ? 'Your invitation' : 'O seu convite'),
      route: [isEn ? 'Member of the Garabandal Apostolate' : 'Membro do Apostolado de Garabandal'],
      facts: isEn
        ? [{ label: 'Annual membership', value: '€25' }, { label: 'Digital access', value: 'Immediate' }]
        : [{ label: 'Anuidade', value: '25€' }, { label: 'Acesso digital', value: 'Imediato' }],
    }),
    Button({ label: ctaLabel, url: ctaUrl }),
    HeadingSmall(isEn ? 'As a member' : 'Como membro'),
    TitledList(isEn ? [
      { title: 'You learn', body: 'Private archive, exclusive videos and documentaries.' },
      { title: 'You pray with us', body: 'Altar of Intentions and annual Masses for members.' },
      { title: 'You take part', body: '€50 off the annual pilgrimages, 5% off books and events, and a voice in the community.' },
    ] : [
      { title: 'Você conhece', body: 'Arquivo privado, vídeos exclusivos e documentários.' },
      { title: 'Você reza conosco', body: 'Altar de Intenções e Missas anuais pelos membros.' },
      { title: 'Você participa', body: '50€ nas peregrinações anuais, 5% nos livros e eventos, e voz na comunidade.' },
    ]),
  ].join(''));
};

/** Lista de espera: o que já pode começar enquanto a viagem não chega. */
const waitlistMemberInvitation: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const pilgrimage = fullName(payload.pilgrimageName);
  return page(ctx, 'aldeia-nevoeiro', [
    hello(payload.name, locale),
    Text(pilgrimage
      ? (isEn ? `You are on the waiting list for <strong>${pilgrimage}</strong>. That already shows a desire to draw closer to Garabandal.`
        : `Você está na lista de espera para <strong>${pilgrimage}</strong>. Isso já mostra o desejo de se aproximar de Garabandal.`)
      : (isEn ? 'Being on the waiting list already shows a desire to draw closer to Garabandal.'
        : 'Estar na lista de espera já mostra o desejo de se aproximar de Garabandal.')),
    Text(isEn ? 'The journey can wait. Prayer can begin today.' : 'A viagem pode esperar. A oração pode começar hoje.'),
    Steps(isEn ? 'While you wait, as a member' : 'Enquanto espera, como membro', isEn ? [
      'Follow the Holy Mass streamed from Garabandal.',
      'Pray the novenas and light candles for your intentions.',
      'Get to know the message through exclusive content.',
    ] : [
      'Acompanhe a Santa Missa transmitida de Garabandal.',
      'Reze as novenas e acenda velas pelas suas intenções.',
      'Conheça a mensagem com conteúdos exclusivos.',
    ]),
    Button({ label: ctaLabel, url: ctaUrl }),
    Note(isEn ? 'Membership is a separate choice and does not change your place on the waiting list.' : 'Ser membro é uma escolha à parte e não altera seu lugar na lista de espera.'),
  ].join(''));
};

/** Convite a um amigo, 1: pensar numa pessoa concreta. */
const memberReferral: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  return page(ctx, 'meninas', [
    hello(payload.name, locale),
    Text(isEn
      ? 'A family member, a friend, someone searching for peace or going through a hard time. Often we already know who it is.'
      : 'Um familiar, um amigo, alguém que busca paz ou atravessa um momento difícil. Muitas vezes já sabemos quem é.'),
    Text(isEn
      ? 'You do not need to explain everything. Send your invitation with care, and let that person discover Garabandal at their own pace.'
      : 'Não precisa explicar tudo. Envie seu convite com carinho e deixe essa pessoa conhecer Garabandal no próprio ritmo.'),
    InvitePanel(payload, locale),
    Button({ label: ctaLabel, url: ctaUrl }),
    Note(isEn
      ? 'If that person becomes a member through your invitation, you both receive {{referral_reward}} in store credit as a thank-you.'
      : 'Se essa pessoa se tornar membro pelo seu convite, vocês dois recebem {{referral_reward}} de saldo na Loja, como agradecimento.'),
  ].join(''));
};

/** Convite a um amigo, 2: o presente para os dois. */
const referralGift: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  return page(ctx, 'grupo-pinheiros-brasil', [
    hello(payload.name, locale),
    Text(isEn
      ? 'If you know someone searching for something deeper, invite them. When they become a member, there is a gift for each of you.'
      : 'Se você conhece alguém que busca algo mais profundo, faça o convite. Quando essa pessoa se tornar membro, há um presente para cada um.'),
    isEn ? GiftPair('for you', 'for your friend') : GiftPair('para você', 'para seu amigo'),
    Steps(isEn ? 'How it works' : 'Como funciona', isEn ? [
      'Share your personal invitation link.',
      'Your friend gets to know the mission and may become a member.',
      'Once the membership is confirmed, you both receive the store credit.',
    ] : [
      'Compartilhe seu link pessoal de convite.',
      'Seu amigo conhece a missão e pode se tornar membro.',
      'Com a adesão confirmada, vocês dois recebem o saldo na Loja.',
    ]),
    InvitePanel(payload, locale),
    Button({ label: ctaLabel, url: ctaUrl }),
  ].join(''));
};

/** Convite a um amigo, 3: uma mensagem pronta para copiar. */
const shareMission: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const link = inviteLink(payload);
  const message = isEn
    ? `I thought of you. I am a member of the Garabandal Apostolate and I would like you to get to know this mission.${link ? ` Here is my invitation: <span style="overflow-wrap:break-word;">${link}</span>` : ''}`
    : `Lembrei de você. Sou membro do Apostolado de Garabandal e gostaria que você conhecesse esta missão.${link ? ` Aqui está o meu convite: <span style="overflow-wrap:break-word;">${link}</span>` : ''}`;
  return page(ctx, 'irmas-pinheiros', [
    hello(payload.name, locale),
    Text(isEn
      ? 'Many people discover Garabandal through someone close to them. If you do not know what to say, you can start like this:'
      : 'Muitas pessoas descobrem Garabandal por alguém próximo. Se não souber o que dizer, pode começar assim:'),
    NotePanel(isEn ? 'A message to copy' : 'Uma mensagem para copiar', message),
    Text(link
      ? (isEn ? 'Send it to one person, when the moment feels right.' : 'Envie a uma pessoa, quando sentir que é o momento certo.')
      : (isEn ? 'Add your invitation link, which is in your member area, and send it when the moment feels right.' : 'Junte seu link de convite, que está na área de membro, e envie quando sentir que é o momento certo.')),
    Button({ label: ctaLabel, url: ctaUrl }),
    Note(isEn
      ? 'When someone becomes a member through your invitation, you both receive {{referral_reward}} in store credit, for books, items or donations. The credit is added once the membership is confirmed.'
      : 'Quando alguém se torna membro pelo seu convite, vocês dois recebem {{referral_reward}} de saldo na Loja, para livros, artigos ou doações. O saldo entra depois da adesão confirmada.'),
  ].join(''));
};

/** Alguém aderiu: quem foi e quanto entrou no saldo. */
const referralRewardInviter: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const invitee = fullName(payload.inviteeName) || (isEn ? 'your friend' : 'a pessoa convidada');
  return page(ctx, 'novenas-restout', [
    hello(payload.name, locale),
    Text(isEn
      ? `Thanks to you, <strong>${invitee}</strong> is now a member of the Apostolate. Thank you for helping this mission grow.`
      : `Graças a você, <strong>${invitee}</strong> agora é membro do Apostolado. Obrigado por ajudar esta missão a crescer.`),
    Highlight({
      value: '+ {{referral_reward}}',
      text: isEn ? 'Added to your store credit, for books, items or donations.' : 'Adicionados ao seu saldo da Loja, para livros, artigos ou doações.',
    }),
    Text(isEn
      ? `${payload.inviteeName ? invitee : 'The person you invited'} received the same credit as a welcome gift.`
      : `${payload.inviteeName ? invitee : 'A pessoa convidada'} recebeu o mesmo saldo como presente de boas-vindas.`),
    Button({ label: ctaLabel, url: ctaUrl }),
    Note(isEn ? 'Your invitation link remains active. Share it again whenever it feels right.' : 'Seu link de convite continua ativo. Compartilhe de novo quando fizer sentido.'),
  ].join(''));
};

/** Novo membro que veio por convite: o saldo primeiro, e onde o usar. */
const referralRewardInvitee: Compose = (ctx) => {
  const { locale, payload, ctaLabel, ctaUrl } = ctx;
  const isEn = locale === 'en';
  const inviter = fullName(payload.inviterName) || (isEn ? 'your inviter' : 'quem convidou você');
  return page(ctx, 'biblia-van-gogh', [
    hello(payload.name, locale),
    Highlight({
      value: '{{referral_reward}}',
      text: isEn ? `In store credit, because you came through the invitation of <strong>${inviter}</strong>.` : `De saldo na Loja, porque você veio pelo convite de <strong>${inviter}</strong>.`,
    }),
    HeadingSmall(isEn ? 'How you can use it' : 'Como você pode usar'),
    TitledList(isEn ? [
      { title: 'Books and items', body: 'In the Apostolate’s online store.' },
      { title: 'Donations', body: 'To support the mission of Garabandal.' },
    ] : [
      { title: 'Livros e artigos', body: 'Na loja online do Apostolado.' },
      { title: 'Doações', body: 'Para apoiar a missão de Garabandal.' },
    ]),
    Button({ label: ctaLabel, url: ctaUrl }),
    Note(isEn
      ? 'You also have your own invitation link in the member area, for when you wish to invite someone.'
      : 'Você também já tem seu próprio link de convite na área de membro, para quando quiser convidar alguém.'),
  ].join(''));
};

/* --------------------------- Emails transacionais --------------------------- */

export const renderMemberReceiptEmail = (payload: MemberReceiptInput) =>
  renderShowroomMemberReceipt({ ...payload, locale: payload.locale === "en" ? "en" : "pt" });

/** Conta criada: ainda pode não ser membro, por isso não leva cartão. */
export const renderWelcomeEmail = (payload: {
  name: string;
  email: string;
}) => {
  const first = firstNameOf(payload.name);
  const photo = emailPhoto('aldeia-verao');
  return {
    subject: `${payload.name.split(' ')[0]}, bem-vindo ao Apostolado de Garabandal`,
    html: Layout({
      title: 'Bem-vindo',
      preview: 'A sua conta está ativa. Tudo pronto para começar.',
      children: Header({
        title: first ? `${first}, sua conta está pronta` : 'Sua conta está pronta',
        image: photo.src,
        imageAlt: photo.alt,
      }) + Section({
        children: [
          Text('É com alegria que acolhemos você nesta comunidade, que mantém viva a mensagem de Nossa Senhora em Garabandal.'),
          Button({ label: 'Explorar a Minha Conta', url: `${APP_URL}/login` }),
          HeadingSmall('Por onde começar'),
          TitledList([
            { title: 'Peregrine a Garabandal', body: 'Conheça as próximas viagens e faça sua inscrição.' },
            { title: 'Aprofunde sua fé', body: 'Livros na Loja e na Biblioteca Digital.' },
            { title: 'Seja membro', body: 'Sustente a missão e receba seu diploma.' },
          ]),
          Text('Que Nossa Senhora de Garabandal acompanhe você neste caminho.'),
        ].join(''),
      }),
    }),
  };
};

/** Antes do prazo: o cartão com a validade. Em atraso: só os factos. Sem fotografia. */
export const renderQuotaReminderEmail = (payload: QuotaReminderInput) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const daysOverdue = payload.daysOverdue || 0;
  const isOverdue = daysOverdue > 0;
  const days = payload.daysUntilDue;
  const firstName = payload.memberName ? payload.memberName.split(' ')[0] : '';
  const namePrefix = firstName ? `${firstName}, ` : '';
  const name = fullName(payload.memberName);
  const number = payload.memberNumber ? String(payload.memberNumber) : '';
  const dueDate = payload.nextQuotaDate ? formatDate(payload.nextQuotaDate, locale) : '';

  const title = isOverdue
    ? isEn ? 'Your membership fee is overdue' : 'Sua anuidade está em atraso'
    : days === 0
      ? isEn ? 'Your membership is due today' : 'Sua anuidade vence hoje'
      : days === 1
        ? isEn ? 'Your membership is due tomorrow' : 'Sua anuidade vence amanhã'
        : days
          ? isEn ? `Your membership is due in ${days}&nbsp;days` : `Sua anuidade vence em ${days}&nbsp;dias`
          : isEn ? 'Your membership is due soon' : 'Sua anuidade vence em breve';

  const overdueText = isEn
    ? `${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'} overdue`
    : `${daysOverdue} ${daysOverdue === 1 ? 'dia' : 'dias'} em atraso`;

  const overdueRows: [string, string][] = [
    ...(number ? [[isEn ? 'Member No.' : 'Nº de membro', number] as [string, string]] : []),
    ...(dueDate ? [[isEn ? 'Due date' : 'Vencimento', dueDate] as [string, string]] : []),
    [isEn ? 'Status' : 'Situação', `<span style="color:${COLORS.error};">${overdueText}</span>`],
  ];

  return {
    subject: isOverdue
      ? isEn
        ? `${namePrefix}we miss you — renew your membership`
        : `${namePrefix}sentimos sua falta — renove sua anuidade`
      : isEn
        ? `${namePrefix}your membership is due soon`
        : `${namePrefix}sua anuidade vence em breve`,
    html: Layout({
      title: isEn ? 'Membership Annuity Status' : 'Estado da Anuidade',
      preview: isOverdue
        ? isEn ? 'You can renew in just a few clicks.' : 'Você pode renovar em poucos cliques.'
        : isEn ? 'Renew to keep your member access active.' : 'Renove para manter seu acesso de membro ativo.',
      locale,
      children: Header({ title }) + Section({
        children: [
          hello(payload.memberName, locale),
          Text(isOverdue
            ? isEn
              ? 'We know life gets busy. In just a few clicks you can renew and stay with us in this mission.'
              : 'Sabemos que a vida corre. Em poucos cliques você renova e continua conosco nesta missão.'
            : isEn
              ? 'Renew to keep your member access and continue to support the message of Garabandal.'
              : 'Renove para manter seu acesso de membro e continuar apoiando a mensagem de Garabandal.'),
          isOverdue || !name
            ? isOverdue
              ? Card({ children: overdueRows.map(([label, value], i) => InfoRow({ label, value, isLast: i === overdueRows.length - 1 })).join('') })
              : dueDate ? Card({ children: InfoRow({ label: isEn ? 'Due date' : 'Vencimento', value: dueDate, isLast: true }) }) : ''
            : MemberCard({
                name,
                locale,
                facts: [
                  ...(number ? [{ label: isEn ? 'Member No.' : 'Nº de membro', value: number }] : []),
                  ...(dueDate ? [{ label: isEn ? 'Valid until' : 'Válido até', value: dueDate }] : []),
                ],
              }),
          Button({ label: isEn ? 'Renew My Membership' : 'Renovar Minha Anuidade', url: payload.membershipUrl || `${APP_URL}/member` }),
        ].join(''),
      }),
    }),
  };
};

export const renderQuotaWarningEmail = (payload: any) => {
  const days = Number(payload.daysRemaining);
  return {
    subject: "Lembrete: anuidade prestes a vencer",
    html: Layout({
      title: "Lembrete de Anuidade",
      children: Header({ title: days === 1 ? 'Falta 1 dia para sua anuidade vencer' : `Faltam ${days} dias para sua anuidade vencer` }) + Section({
        children: hello(payload.name, 'pt')
          + Text('Renove antes do vencimento e seu acesso de membro continua ativo, sem interrupção.')
          + Button({ label: "Regularizar Pagamento", url: payload.payLink }),
      }),
    }),
  };
};

export const renderQuotaOverdueEmail = (payload: any) => ({
  subject: "Anuidade em atraso",
  html: Layout({
    title: "Anuidade em Atraso",
    children: Header({ title: "Sua anuidade está em atraso" }) + Section({
      children: hello(payload.name, 'pt')
        + Text('Regularize para manter ativos seus benefícios de membro. Leva poucos minutos.')
        + Button({ label: "Regularizar Agora", url: payload.payLink }),
    }),
  }),
});

export const renderMembershipRevokedEmail = (payload: { name?: string | null; payLink?: string | null; locale?: EmailLocale }) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const firstName = payload.name && payload.name.trim() ? payload.name.trim().split(' ')[0] : '';
  const namePrefix = firstName ? `${firstName}, ` : '';

  return {
    subject: isEn
      ? `${namePrefix}your place in the mission is still saved`
      : `${namePrefix}sua vaga na missão ainda está guardada`,
    html: Layout({
      title: isEn ? 'We miss you' : 'Sentimos sua falta',
      preview: isEn ? 'Your member access is paused. You can come back whenever you wish.' : 'Seu acesso de membro está pausado. Você pode voltar quando quiser.',
      locale,
      children: Header({ title: isEn ? 'Your member access is paused' : 'Seu acesso de membro está pausado' }) + Section({
        children: [
          hello(payload.name, locale),
          Text(isEn
            ? 'Your membership was not renewed, so your access is paused for now. Your place in this family is still saved.'
            : 'Sua anuidade não foi renovada e, por isso, seu acesso ficou pausado. Seu lugar nesta família continua guardado.'),
          Text(isEn ? 'When you wish to return, just renew your membership.' : 'Quando quiser voltar, basta renovar a anuidade.'),
          payload.payLink ? Button({ label: isEn ? 'Reactivate My Membership' : 'Reativar Minha Anuidade', url: payload.payLink }) : '',
        ].join(''),
      }),
    }),
  };
};

export const renderMemberDiplomaEmail = (payload: MemberDiplomaInput) => {
  const locale = payload.locale === "en" ? "en" : "pt";
  const isEn = locale === "en";
  const name = fullName(payload.memberName);
  return {
    subject: isEn ? "Your Garabandal member certificate has arrived" : "Seu diploma de membro de Garabandal chegou",
    html: Layout({
      title: isEn ? "Member Certificate" : "Diploma de Membro",
      preview: isEn ? 'Your certificate is attached to this email, ready to save or print.' : 'Seu diploma está em anexo, pronto para guardar ou imprimir.',
      locale,
      children: Header({ title: isEn ? "Your member certificate" : "Seu diploma de membro" }) + Section({
        children: [
          hello(payload.memberName, locale),
          Text(isEn
            ? 'It is an honour to send you your certificate. It bears witness to your commitment to keeping Our Lady’s message alive.'
            : 'É com honra que enviamos seu diploma. Ele é testemunho do seu compromisso em manter viva a mensagem de Nossa Senhora.'),
          Certificate({
            name: name || (isEn ? 'Member' : 'Membro'),
            number: payload.memberNumber ? String(payload.memberNumber) : '',
            date: payload.issuedAt ? formatDate(payload.issuedAt, locale) : '',
            locale,
          }),
          Text(isEn
            ? '<strong>The full certificate is attached to this email</strong>, as a PDF. You can save it or print it.'
            : '<strong>O diploma completo está em anexo neste email</strong>, em PDF. Você pode guardar ou imprimir.'),
          Text(isEn ? 'May Our Lady bless you and keep you.' : 'Que Nossa Senhora abençoe e guarde você.'),
        ].join(''),
      }),
    }),
  };
};

export const memberTemplates = {
  waitlist_member_invitation: {
    key: 'waitlist_member_invitation',
    name: 'Lista de espera — convite para membro',
    category: 'Membros',
    goal: 'Convidar contactos em lista de espera a pertencer ao Apostolado antes da peregrinação.',
    defaultSubject: '{{first_name}}, mesmo antes de peregrinar, você pode fazer parte',
    previewText: 'Ser membro é caminhar com o Apostolado, rezar conosco e sustentar esta missão.',
    ctaLabel: 'Ver Como Ser Membro',
    ctaUrl: (payload) => payload.memberUrl || marketingUrl('/tornar-membro', payload),
    title: 'Você não precisa esperar para fazer parte',
    subtitle: 'Um convite do Apostolado',
    requiredVariables: ['name', 'member_url'],
    hero: hero('aldeia-nevoeiro'),
    customHtml: waitlistMemberInvitation,
    paragraphs: [
      '{{greeting}},',
      'Estar na lista de espera já mostra que existe em você um desejo de se aproximar de Garabandal. Mas pertencer ao Apostolado não começa apenas quando a viagem acontece. Pode começar agora, pela oração, pela formação e pelo apoio contínuo à missão.',
      'Como membro, você passa a caminhar conosco de forma mais próxima: recebe acesso a conteúdos exclusivos, novenas, velas pelas suas intenções, transmissão da Santa Missa e a alegria de sustentar concretamente este trabalho.',
      'A anuidade é simples e acessível. Veja com calma como funciona. Se fizer sentido para você, será uma alegria acolhê-lo como membro desta família espiritual.',
    ],
  },
  donor_to_member: {
    key: 'donor_to_member',
    name: 'Doador para membro',
    category: 'Membros',
    goal: 'Converter doador em membro.',
    defaultSubject: '{{first_name}}, dê o próximo passo nesta missão',
    previewText: 'Apoiar foi um gesto; tornar-se membro é pertencer de forma contínua.',
    ctaLabel: 'Ver Benefícios de Membro',
    ctaUrl: (payload) => payload.memberUrl || marketingUrl('/tornar-membro', payload),
    title: 'Faça parte da missão por dentro',
    subtitle: 'Convite especial para membro',
    requiredVariables: ['name', 'member_url'],
    hero: hero('grupo-pinheiros'),
    customHtml: donorToMember,
    paragraphs: [
      '{{greeting}},',
      'Você já demonstrou generosidade com o Apostolado — e isso significa muito para toda a nossa comunidade. Queremos apresentar a você um caminho ainda mais próximo: tornar-se membro.',
      'Como membro, sua ligação com a missão se torna estável e regular, com acesso a conteúdos exclusivos e ao acompanhamento espiritual do Apostolado. É uma forma concreta de dizer "estou aqui" — não uma vez, mas continuamente, ao lado de todos os que compartilham este amor por Garabandal.',
    ],
  },
  member_invitation: {
    key: 'member_invitation',
    name: 'Convite para membro',
    category: 'Membros',
    goal: 'Convidar contacto quente a aderir.',
    defaultSubject: '{{first_name}}, tem um convite especial do Apostolado',
    previewText: 'Uma forma de fazer parte desta missão de modo contínuo.',
    ctaLabel: 'Ver Como Funciona',
    ctaUrl: (payload) => payload.memberUrl || marketingUrl('/tornar-membro', payload),
    title: 'Um convite para fazer parte',
    subtitle: 'Apostolado de Garabandal',
    requiredVariables: ['name', 'member_url'],
    hero: hero('grupo-burgos'),
    customHtml: memberInvitation,
    paragraphs: [
      '{{greeting}},',
      'Queremos convidar você a tornar-se membro do Apostolado — não apenas apoiar pontualmente, mas fazer parte de forma contínua desta missão ao serviço da mensagem de Garabandal.',
      `Como membro, recebe o diploma digital, acesso a conteúdos exclusivos e a satisfação de saber que a sua contribuição sustenta concretamente este trabalho. Pode ver como funciona com calma. Se tiver dúvidas, fale com a gente pelo ${contactWa} ou por ${contactMail}.`,
    ],
  },
  lead_to_member_welcome: {
    key: 'lead_to_member_welcome',
    name: 'Convite a membro — boas-vindas',
    category: 'Membros',
    goal: 'Converter leads, peregrinos antigos e doadores em membros.',
    defaultSubject: '{{first_name}}, há um lugar guardado para você nesta missão',
    previewText: 'Fazer parte do Apostolado de Garabandal, de forma contínua.',
    ctaLabel: 'Tornar-me Membro',
    ctaUrl: (payload) => payload.memberUrl || marketingUrl('/tornar-membro', payload),
    title: 'Há um lugar guardado para você',
    subtitle: 'Apostolado de Garabandal',
    requiredVariables: ['name', 'member_url'],
    hero: hero('grupo-capela'),
    customHtml: leadToMemberWelcome,
    paragraphs: [
      '{{greeting}},',
      'Em algum momento o seu coração aproximou-se de Garabandal — talvez por uma peregrinação, um pedido de oração, um donativo, ou simplesmente pela mensagem de Nossa Senhora. Acreditamos que não foi por acaso. Há caminhos que se abrem quando menos esperamos.',
      'Hoje queremos convidar você a dar um passo a mais: <strong>tornar-se membro do Apostolado de Garabandal</strong>. Não é apenas apoiar pontualmente — é fazer parte, de forma contínua, de uma família que reza e trabalha ao serviço desta mensagem.',
      '<strong>Como membro, você passa a ter:</strong><br>A Santa Missa <strong>ao vivo</strong> desde Garabandal<br>As novenas e as <strong>velas acesas pelas suas intenções</strong><br>Conteúdos exclusivos e a Academia espiritual<br>Seu diploma digital de membro<br>A certeza de que sua contribuição sustenta esta missão',
      'A anuidade é de apenas <strong>25€/ano</strong> — e sustenta concretamente esta missão viva.',
      '<em>"É preciso rezar muito, rezar com fé e fervor."</em> — Mensagem de Garabandal',
      `Se tiver qualquer dúvida, fale com a gente pelo ${contactWa} ou por ${contactMail}. Estamos aqui — e rezamos por você.`,
    ],
  },
  lead_to_member_followup: {
    key: 'lead_to_member_followup',
    name: 'Convite a membro — follow-up (intenção)',
    category: 'Membros',
    goal: 'Recuperar leads que não aderiram, com apelo à intenção de oração.',
    defaultSubject: '{{first_name}}, pense numa intenção que gostaria de ver rezada',
    previewText: 'Como membro, suas intenções são levadas às velas e novenas de Garabandal.',
    ctaLabel: 'Fazer Parte Agora',
    ctaUrl: (payload) => payload.memberUrl || marketingUrl('/tornar-membro', payload),
    title: 'Pense numa intenção',
    subtitle: 'Um convite que fica de pé',
    requiredVariables: ['name', 'member_url'],
    hero: hero('rosario-murillo'),
    customHtml: leadToMemberFollowup,
    paragraphs: [
      '{{greeting}},',
      'Há poucos dias convidamos você a fazer parte do Apostolado. Talvez o momento não tenha sido o certo — a gente entende.',
      'Mas deixe eu pedir só isto: <strong>pense numa intenção</strong> que você traz no coração — um familiar doente, uma decisão difícil, uma graça que espera. Como membro, essa intenção passa a ser levada às <strong>velas acesas em Garabandal</strong> e às <strong>novenas</strong> da nossa comunidade. Você não caminha sozinho.',
      'Seja qual for a sua decisão, você fica na nossa oração.',
    ],
  },
  membership_renewal: {
    key: 'membership_renewal',
    name: 'Renovação de membro',
    category: 'Membros',
    // Segmento 'expired-members' = quota JÁ expirada. A copy fala de renovação
    // pós-vencimento (sem urgência falsa) — nunca de "faltam poucos dias".
    goal: 'Convidar membros com anuidade já expirada a renovar.',
    defaultSubject: '{{first_name}}, seu lugar nesta missão continua guardado',
    previewText: 'Sua anuidade venceu, mas nada se perdeu — renovar leva menos de um minuto.',
    ctaLabel: 'Renovar Minha Anuidade',
    ctaUrl: (payload) => payload.memberUrl || marketingUrl('/member/quota', payload),
    title: 'Seu lugar continua guardado',
    subtitle: 'Área de membro',
    requiredVariables: ['name', 'member_url'],
    hero: hero('aldeia-por-do-sol'),
    customHtml: membershipRenewal,
    paragraphs: [
      '{{greeting}},',
      'Sua anuidade de membro venceu — e queremos que saiba que nada se perdeu: seu lugar nesta missão continua guardado, e você continua presente nas nossas orações.',
      'Quando desejar voltar, renovar leva menos de um minuto. A Missa ao vivo de Garabandal, as novenas, as velas pelas suas intenções e todo o conteúdo espiritual da sua área voltam a ficar ativos no mesmo instante.',
      'E se este não for o momento certo, fique em paz: você continua fazendo parte desta família espiritual, e estaremos aqui quando for a hora.',
    ],
  },
  member_referral_activation: {
    key: 'member_referral_activation',
    name: 'Ativar indicação de membro',
    category: 'Indicações',
    goal: 'Estimular o membro a convidar uma pessoa concreta que tem em mente.',
    defaultSubject: '{{first_name}}, tem alguém que veio à sua mente agora?',
    previewText: 'Pense numa pessoa que precisa de paz e fé. Seu convite pode chegar até ela.',
    ctaLabel: 'Convidar essa Pessoa',
    ctaUrl: shareUrl,
    title: 'Pense numa pessoa',
    subtitle: 'Um convite pessoal',
    requiredVariables: ['name', 'referral_url'],
    hero: hero('meninas'),
    customHtml: memberReferral,
    paragraphs: [
      '{{greeting}},',
      'Pare um instante e pense numa pessoa — um familiar, um amigo, alguém que busca paz ou atravessa um momento difícil. Muitas vezes já sabemos exatamente quem é.',
      'Seu convite pode ser justamente o que falta para essa pessoa se aproximar de Nossa Senhora de Garabandal. E há um sinal de gratidão: quando ela se torna membro pelo seu convite, <strong>vocês dois recebem {{referral_reward}} de saldo</strong> na Loja Online.',
      'Seu código de convite já está pronto na sua área de membro. Convide hoje essa pessoa em quem você pensou — pode mudar a vida dela.',
    ],
  },
  referral_activation: {
    key: 'referral_activation',
    name: 'Ativar convites',
    category: 'Indicações',
    goal: 'Estimular indicação através de convite.',
    defaultSubject: '{{first_name}}, convide um amigo e vocês dois recebem {{referral_reward}}',
    previewText: 'Uma indicação simples pode aproximar alguém da fé — e gerar saldo para os dois.',
    ctaLabel: 'Abrir e Compartilhar o Convite',
    ctaUrl: shareUrl,
    title: 'Um convite simples — com um presente para os dois',
    subtitle: 'Levar Garabandal a mais pessoas',
    requiredVariables: ['name', 'referral_url'],
    hero: hero('grupo-pinheiros-brasil'),
    customHtml: referralGift,
    paragraphs: [
      '{{greeting}},',
      'Se você conhece alguém que busca algo mais profundo — paz, fé, esperança, um caminho espiritual — a mensagem de Garabandal pode ser exatamente o que essa pessoa precisa encontrar.',
      'Quando essa pessoa se torna membro pelo seu convite, <strong>vocês dois recebem {{referral_reward}} de saldo</strong> na Loja Online. O saldo entra só depois da adesão confirmada; é a nossa forma de agradecer a quem ajuda a missão a crescer.',
      'Não precisa explicar tudo — basta compartilhar seu link de convite e deixar a missão falar por si.',
    ],
  },
  share_mission: {
    key: 'share_mission',
    name: 'Compartilhar missão',
    category: 'Indicações',
    goal: 'Reforçar a indicação depois do primeiro convite.',
    defaultSubject: '{{first_name}}, seu convite está ativo para levar a missão adiante',
    previewText: 'Se alguém se tornar membro pelo seu convite, vocês dois recebem {{referral_reward}} de saldo.',
    ctaLabel: 'Compartilhar Novamente',
    ctaUrl: shareUrl,
    title: 'Seu convite está pronto para compartilhar',
    subtitle: 'Um convite simples, sem pressão',
    requiredVariables: ['name', 'referral_url'],
    hero: hero('irmas-pinheiros'),
    customHtml: shareMission,
    paragraphs: [
      '{{greeting}},',
      'Seu convite pessoal está ativo na área de membro. Se houver alguém a quem a mensagem de Garabandal possa fazer bem, você pode compartilhar esse link com calma, no momento certo.',
      'Quando alguém se torna membro pelo seu convite, <strong>vocês dois recebem {{referral_reward}} de saldo</strong> na Loja Online. O saldo entra depois da adesão confirmada, e pode ser usado em livros, artigos ou donativos.',
      'Não precisa explicar tudo nem pressionar ninguém. Uma indicação pessoal, feita com fé e respeito, já é um ato concreto de apostolado.',
    ],
  },
  referral_reward_inviter: {
    key: 'referral_reward_inviter',
    name: 'Convite convertido — quem convidou',
    category: 'Indicações',
    goal: 'Avisar quem convidou que uma pessoa aderiu, explicar o saldo e incentivar novo compartilhamento.',
    defaultSubject: '{{first_name}}, {{invitee_name}} aderiu pelo seu convite',
    previewText: '{{referral_reward}} foram adicionados ao seu saldo da Loja.',
    ctaLabel: 'Ver Saldo e Compartilhar de Novo',
    ctaUrl: shareUrl,
    title: 'Seu convite deu fruto',
    subtitle: 'Saldo confirmado na Loja',
    requiredVariables: ['name', 'invitee_name', 'referral_url'],
    hero: hero('novenas-restout'),
    customHtml: referralRewardInviter,
    paragraphs: [
      '{{greeting}},',
      '{{invitee_name}} se tornou membro pelo seu convite. Obrigado por ajudar a missão a crescer.',
      'Como agradecimento, {{referral_reward}} foram adicionados ao seu saldo da Loja. {{invitee_name}} também recebeu o mesmo saldo como presente de boas-vindas.',
      'Seu link continua ativo. Se houver outra pessoa a quem Garabandal possa fazer bem, compartilhe quando sentir que é o momento certo.',
    ],
  },
  referral_reward_invitee: {
    key: 'referral_reward_invitee',
    name: 'Convite aceite — novo membro',
    category: 'Indicações',
    goal: 'Explicar ao novo membro o saldo recebido pelo convite e abrir o próximo ciclo de compartilhamento.',
    defaultSubject: '{{first_name}}, seu saldo de boas-vindas está disponível',
    previewText: 'Você entrou pelo convite de {{inviter_name}} e recebeu {{referral_reward}} de saldo.',
    ctaLabel: 'Ver Meu Saldo',
    ctaUrl: shareUrl,
    title: 'Seu saldo de boas-vindas está pronto',
    subtitle: 'Bem-vindo ao Apostolado',
    requiredVariables: ['name', 'inviter_name', 'referral_url'],
    hero: hero('biblia-van-gogh'),
    customHtml: referralRewardInvitee,
    paragraphs: [
      '{{greeting}},',
      'Você se tornou membro pelo convite de {{inviter_name}}. Como gesto de boas-vindas, {{referral_reward}} foram adicionados ao seu saldo da Loja.',
      'Você pode usar esse saldo em livros oficiais, artigos ou donativos. Seu próprio link de convite também já está pronto na área de membro.',
      'Quando fizer sentido, compartilhe com alguém que possa precisar de paz, fé ou esperança.',
    ],
  },
  member_welcome: {
    key: 'member_welcome',
    name: 'Acolhimento de novo membro',
    category: 'Vida Espiritual',
    goal: 'Acolher o novo membro e apresentar a área como lugar de oração.',
    defaultSubject: '{{first_name}}, seja bem-vindo a esta missão de oração',
    previewText: 'Seu lugar de oração e recolhimento já está pronto.',
    ctaLabel: 'Entrar na Minha Área',
    ctaUrl: (payload) => marketingUrl('/member', payload),
    title: 'Bem-vindo ao Apostolado de Garabandal',
    subtitle: 'Sua área de membro está pronta',
    requiredVariables: ['name', 'member_area_url'],
    hero: hero('nossa-senhora'),
    customHtml: memberWelcome,
    paragraphs: [
      '{{greeting}},',
      'É com alegria que acolhemos você no Apostolado de Garabandal. A partir de hoje, você faz parte de uma comunidade unida pela oração e pela mensagem de Nossa Senhora.',
      'Na sua área de membro você encontra um lugar de recolhimento: para rezar, entregar suas intenções e aprofundar sua fé — incluindo a Santa Missa transmitida ao vivo da igreja de Garabandal.',
      `Que Nossa Senhora de Garabandal acompanhe você neste caminho. Estamos aqui para o que precisar — fale com a gente pelo ${contactWa} ou por ${contactMail}.`,
    ],
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateDefinition>>;

export const memberTemplatesEn = {
  waitlist_member_invitation: {
    goal: 'Invite waiting-list contacts to belong to the Apostolate before the pilgrimage.',
    defaultSubject: '{{first_name}}, even before you travel, you can belong',
    previewText: 'Being a member means walking with the Apostolate, praying with us and supporting this mission.',
    ctaLabel: 'See How to Become a Member',
    title: 'You do not need to wait to belong',
    subtitle: 'An invitation from the Apostolate',
    paragraphs: [
      '{{greeting}},',
      'Being on the waiting list already shows that there is in you a desire to draw closer to Garabandal. But belonging to the Apostolate does not begin only when the journey happens. It can begin now, through prayer, formation and ongoing support for the mission.',
      'As a member, you walk with us more closely: you receive access to exclusive content, novenas, candles for your intentions, the Holy Mass stream and the joy of sustaining this work concretely.',
      'Membership is simple and accessible. Review how it works calmly. If it makes sense for you, it will be a joy to welcome you as a member of this spiritual family.',
    ],
  },
  donor_to_member: {
    goal: 'Convert a donor into a member.',
    defaultSubject: '{{first_name}}, take the next step in this mission',
    previewText: 'Supporting was a gesture; becoming a member is belonging continuously.',
    ctaLabel: 'View Member Benefits',
    title: 'Belong to the mission from within',
    subtitle: 'Special invitation to become a member',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'You have already shown generosity towards the Apostolate — and that means a great deal to our entire community. We would like to present a path that is even closer: becoming a member.',
      'As a member, your connection to the mission becomes stable and regular, with access to exclusive content and spiritual accompaniment. It is a concrete way of saying "I am here" — not once, but continuously, alongside all those who share this love for Garabandal.',
    ],
  },
  member_invitation: {
    goal: 'Invite a warm contact to become a member.',
    defaultSubject: '{{first_name}}, you have a special invitation from the Apostolate',
    previewText: 'A way to be part of this mission on an ongoing basis.',
    ctaLabel: 'See How It Works',
    title: 'An invitation to be part of it',
    subtitle: 'Apostolate of Garabandal',
    paragraphs: [
      'Hello <strong>{{first_name}}</strong>,',
      'We would like to invite you to become a member of the Apostolate — not just to support occasionally, but to be part of this mission continuously, in the service of Our Lady\'s message of Garabandal.',
      `As a member, you receive the digital certificate, access to exclusive content, and the knowledge that your regular contribution sustains this work concretely. You can review everything at your own pace. If you have any questions, message us on ${contactWa} or email ${contactMail}.`,
    ],
  },
  lead_to_member_welcome: {
    goal: 'Convert leads, past pilgrims and donors into members.',
    defaultSubject: '{{first_name}}, there is a place kept for you in this mission',
    previewText: 'Become part of the Garabandal Apostolate, continuously.',
    ctaLabel: 'Become a Member',
    title: 'There is a place kept for you',
    subtitle: 'Garabandal Apostolate',
    paragraphs: [
      '{{greeting}},',
      'At some point your heart drew close to Garabandal — perhaps through a pilgrimage, a prayer request, a donation, or simply through Our Lady\'s message. We believe it was not by chance. Some paths open when we least expect them.',
      'Today we would like to invite you to take one step further: to <strong>become a member of the Garabandal Apostolate</strong>. It is not only about giving once — it is about belonging, continuously, to a family that prays and works in the service of this message.',
      '<strong>As a member, you receive:</strong><br>The <strong>live</strong> Holy Mass from Garabandal<br>The novenas and <strong>candles lit for your intentions</strong><br>Exclusive content and the spiritual Academy<br>Your digital membership diploma<br>The assurance that your contribution sustains this mission',
      'Annual membership is just <strong>€25/year</strong> — and it concretely sustains this living mission.',
      '<em>"You must pray much, pray with faith and fervour."</em> — Message of Garabandal',
      `If you have any questions, message us on ${contactWa} or email ${contactMail}. We are here — and we pray for you.`,
    ],
  },
  lead_to_member_followup: {
    goal: 'Recover leads who did not join, appealing to a prayer intention.',
    defaultSubject: '{{first_name}}, think of one intention you would like to see prayed for',
    previewText: 'As a member, your intentions are taken to the candles and novenas of Garabandal.',
    ctaLabel: 'Join Now',
    title: 'Think of one intention',
    subtitle: 'An invitation that still stands',
    paragraphs: [
      '{{greeting}},',
      'A few days ago we invited you to become part of the Apostolate. Perhaps the timing was not right — we completely understand.',
      'But let me ask you just this: <strong>think of one intention</strong> you carry in your heart — a sick relative, a difficult decision, a grace you are hoping for. As a member, that intention is brought to the <strong>candles lit in Garabandal</strong> and the <strong>novenas</strong> prayed by our community. You do not walk alone.',
      'Whatever you decide, you remain in our prayers.',
    ],
  },
  membership_renewal: {
    goal: 'Invite members whose membership has already expired to renew.',
    defaultSubject: '{{first_name}}, your place in this mission is still yours',
    previewText: 'Your membership has expired, but nothing was lost — renewing takes less than a minute.',
    ctaLabel: 'Renew My Membership',
    title: 'Your place is still yours',
    subtitle: 'Member area',
    paragraphs: [
      '{{greeting}},',
      'Your membership has expired — and we want you to know that nothing was lost: your place in this mission is still yours, and you remain in our prayers.',
      'Whenever you wish to return, renewing takes less than a minute. The live Mass from Garabandal, the novenas, the candles for your intentions and all the spiritual content in your area become active again right away.',
      `And if this is not the right moment, be at peace: you remain part of this spiritual family. If you have any difficulty, message us on ${contactWa} or email ${contactMail} — we are here to help.`,
    ],
  },
  member_referral_activation: {
    goal: 'Encourage the member to invite one specific person they have in mind.',
    defaultSubject: '{{first_name}}, is there someone who comes to mind?',
    previewText: 'Think of just one person who needs peace and faith. Your invitation can reach them.',
    ctaLabel: 'Invite that Person',
    title: 'Think of one person',
    subtitle: 'A personal invitation',
    paragraphs: [
      '{{greeting}},',
      'Pause for a moment and think of just one person — a family member, a friend, someone searching for peace or going through a hard time. Often we already know exactly who it is.',
      'Your invitation may be precisely what that person needs to draw closer to Our Lady of Garabandal. And there is a token of gratitude: when they become a member through your invite, <strong>you both receive {{referral_reward}} in store credit</strong> for the Online Store.',
      'Your invite code is ready in your member area. Invite today the person you thought of — it may change their life.',
    ],
  },
  referral_activation: {
    goal: 'Encourage sharing through an invitation.',
    defaultSubject: '{{first_name}}, invite a friend and you can both receive {{referral_reward}}',
    previewText: 'A simple share can bring someone closer to faith — and generate credit for both of you.',
    ctaLabel: 'Open and Share the Invitation',
    title: 'A simple invitation — with a gift for both',
    subtitle: 'Bringing Garabandal to more people',
    paragraphs: [
      '{{greeting}},',
      'If you know someone searching for something deeper — peace, faith, hope, a spiritual path — the message of Garabandal may be exactly what they need to find.',
      'When that person becomes a member through your invitation, <strong>you both receive {{referral_reward}} in store credit</strong> for the Online Store. Credit is applied only after the membership is confirmed; it is our way of thanking those who help the mission grow.',
      'There is no need to explain everything — just share your invite link and let the mission speak for itself.',
    ],
  },
  share_mission: {
    goal: 'Reinforce sharing after the first invitation.',
    defaultSubject: '{{first_name}}, your invitation is active to share the mission',
    previewText: 'If someone becomes a member through your invitation, both of you receive {{referral_reward}} in credit.',
    ctaLabel: 'Share Again',
    title: 'Your invitation is ready to be shared',
    subtitle: 'A simple invitation, without pressure',
    paragraphs: [
      '{{greeting}},',
      'Your personal invitation is active in the member area. If there is someone who may benefit from the message of Garabandal, you can share that link calmly, at the right moment.',
      'When someone becomes a member through your invitation, <strong>both of you receive {{referral_reward}} in store credit</strong> for the Online Store. Credit is applied only after the membership is confirmed, and can be used for books, items or donations.',
      'There is no need to explain everything or pressure anyone. A personal share, made with faith and respect, is already a concrete act of apostolate.',
    ],
  },
  referral_reward_inviter: {
    goal: 'Notify the inviter that someone joined, explain the credit and encourage another thoughtful share.',
    defaultSubject: '{{first_name}}, {{invitee_name}} joined through your invitation',
    previewText: '{{referral_reward}} has been added to your store credit.',
    ctaLabel: 'See Credit and Share Again',
    title: 'Your invitation bore fruit',
    subtitle: 'Store credit confirmed',
    paragraphs: [
      '{{greeting}},',
      '{{invitee_name}} became a member through your invitation. Thank you for helping the mission grow.',
      'As a thank-you, {{referral_reward}} has been added to your store credit. {{invitee_name}} also received the same credit as a welcome gift.',
      'Your link remains active. If there is another person who may benefit from Garabandal, share it when the moment feels right.',
    ],
  },
  referral_reward_invitee: {
    goal: 'Explain the welcome credit to the new member and open the next sharing loop.',
    defaultSubject: '{{first_name}}, your welcome credit is available',
    previewText: 'You joined through {{inviter_name}}’s invitation and received {{referral_reward}} in credit.',
    ctaLabel: 'See My Credit',
    title: 'Your welcome credit is ready',
    subtitle: 'Welcome to the Apostolate',
    paragraphs: [
      '{{greeting}},',
      'You became a member through {{inviter_name}}’s invitation. As a welcome thank-you, {{referral_reward}} has been added to your store credit.',
      'You can use this credit for official books, items or donations. Your own invitation link is also ready in the member area.',
      'When it feels right, share it with someone who may need peace, faith or hope.',
    ],
  },
  member_welcome: {
    goal: 'Welcome the new member and present the area as a place of prayer.',
    defaultSubject: '{{first_name}}, welcome to this mission of prayer',
    previewText: 'Your place of prayer and recollection is ready.',
    ctaLabel: 'Enter My Area',
    title: 'Welcome to the Apostolate of Garabandal',
    subtitle: 'Your member area is ready',
    paragraphs: [
      '{{greeting}},',
      'It is with joy that we welcome you to the Apostolate of Garabandal. From today, you are part of a community united in prayer and in the message of Our Lady.',
      'In your member area you will find a place of recollection: to pray, to offer your intentions and to deepen your faith — including the Holy Mass streamed live from the church of Garabandal.',
      `May Our Lady of Garabandal accompany you on this path. We are here for whatever you need — message us on ${contactWa} or email ${contactMail}.`,
    ],
  },
} satisfies Partial<Record<MarketingTemplateKey, MarketingTemplateLocalizedContent>>;
