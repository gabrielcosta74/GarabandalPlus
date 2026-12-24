/** Família: membros (boas-vindas, quota, diploma, convites). */
import { Button, Card, Feature, Header, InfoRow, Layout, MediaRow, NotePanel, Quote, Section, Text, TitledList, contactMail, contactWa } from './ui';
import { renderShowroomMemberReceipt } from './member-receipt';
import { APP_URL } from '../config';
import type { EmailLocale, MemberReceiptInput, MemberDiplomaInput, QuotaReminderInput, MarketingTemplateKey, MarketingTemplateDefinition, MarketingTemplateLocalizedContent } from './types';
import { COLORS, formatDate, BENEFIT_IMG, benefitChecklist, emailNotePanel, emailSteps, emailFeatureBlock, supportSentence, marketingUrl } from './helpers';

const membershipWelcomeContent = (locale: EmailLocale) => {
  const intro = locale === 'en'
    ? [
        '{{greeting}},',
        'At some point your heart drew close to Garabandal — perhaps through a pilgrimage, a prayer request, a donation, or simply through Our Lady\'s message. We believe it was not by chance.',
        'Today we would like to invite you to take one step further: to <strong>become a member of the Garabandal Apostolate</strong> — to belong, continuously, to a family that prays and works in the service of this message. Here is some of what awaits you:',
      ]
    : [
        '{{greeting}},',
        'Em algum momento o seu coração aproximou-se de Garabandal — talvez por uma peregrinação, um pedido de oração, um donativo, ou simplesmente pela mensagem de Nossa Senhora. Acreditamos que não foi por acaso.',
        'Hoje queremos convidar você a dar um passo a mais: <strong>tornar-se membro do Apostolado de Garabandal</strong> — fazer parte, de forma contínua, de uma família que reza e trabalha ao serviço desta mensagem. Veja um pouco do que espera por você:',
      ];

  const cards = locale === 'en'
    ? Feature({ image: BENEFIT_IMG.archive, title: 'Access to the Private Documentation', desc: 'Our most precious treasure: reserved access to the private Garabandal archive — documents, testimonies and historical records not shared publicly.' })
      + MediaRow({ image: BENEFIT_IMG.videos, title: 'Exclusive Videos', body: 'Unlimited access to video content, documentaries and in-depth study materials on the Apparitions and Marian spirituality.' })
      + MediaRow({ image: BENEFIT_IMG.books, title: '5% off Books', body: 'A permanent direct discount across the entire official bookstore, to deepen your faith.' })
    : Feature({ image: BENEFIT_IMG.archive, title: 'Acesso à Documentação Privada', desc: 'O nosso tesouro mais precioso: acesso reservado ao arquivo privado de Garabandal — documentos, testemunhos e registros históricos que não são compartilhados publicamente.' })
      + MediaRow({ image: BENEFIT_IMG.videos, title: 'Vídeos Exclusivos', body: 'Acesso ilimitado a vídeos, documentários e materiais de estudo aprofundado sobre as Aparições e a espiritualidade mariana.' })
      + MediaRow({ image: BENEFIT_IMG.books, title: '5% nos Livros', body: 'Desconto direto permanente em toda a livraria oficial, para aprofundar a sua fé.' });

  const checklist = locale === 'en'
    ? benefitChecklist('And also, as a member:', [
        '<strong>€50 discount</strong> on the annual pilgrimages',
        '<strong>Altar of Intentions</strong> — your prayers taken to the sacred site of the Apparitions',
        '<strong>Annual Masses</strong> celebrated for the intentions of members',
        '<strong>Community life</strong> — voting rights and a voice in decisions',
        '5% off the annual conferences and events',
      ])
    : benefitChecklist('E ainda, como membro:', [
        '<strong>Desconto de 50€</strong> nas peregrinações anuais',
        '<strong>Altar de Intenções</strong> — as suas orações levadas ao local sagrado das Aparições',
        '<strong>Missas anuais</strong> celebradas pelas intenções dos membros',
        '<strong>Vida associativa</strong> — direito a voto e voz nas decisões',
        '5% nas conferências e eventos anuais',
      ]);

  const offer = locale === 'en'
    ? NotePanel('Belong to this mission the whole year', 'Annual membership is just €25/year')
    : NotePanel('Faça parte desta missão o ano inteiro', 'Anuidade de apenas 25€/ano');

  const quote = locale === 'en'
    ? Quote('You must pray much, pray with faith and fervour.', 'Message of Garabandal')
    : Quote('É preciso rezar muito, rezar com fé e fervor.', 'Mensagem de Garabandal');

  return `${intro.map((p) => Text(p)).join('')}${cards}${checklist}${offer}${quote}`;
};

const membershipRenewalContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  // Audiência = quota já expirada (segmento 'expired-members'). Tom: porta aberta,
  // zero culpa, zero contagem decrescente.
  const intro = isEn
    ? [
        '{{greeting}},',
        'Your membership has expired — and we want you to know that nothing was lost: your place in this mission is still yours, and you remain in our prayers.',
        'Whenever you wish to return, renewing takes less than a minute and everything becomes active again right away:',
      ]
    : [
        '{{greeting}},',
        'Sua anuidade de membro venceu — e queremos que saiba que nada se perdeu: seu lugar nesta missão continua guardado, e você continua presente nas nossas orações.',
        'Quando desejar voltar, renovar leva menos de um minuto e tudo volta a ficar ativo no mesmo instante:',
      ];
  const checklist = isEn
    ? benefitChecklist('By renewing, you regain:', [
        'The <strong>live Holy Mass</strong> from Garabandal',
        '<strong>Novenas</strong> and candles lit for your intentions',
        'Exclusive content and the spiritual Academy',
        'The certainty that your support sustains this mission',
      ])
    : benefitChecklist('Ao renovar, você volta a ter:', [
        'A <strong>Santa Missa ao vivo</strong> desde Garabandal',
        '<strong>Novenas</strong> e velas acesas pelas suas intenções',
        'Conteúdos exclusivos e a Academia espiritual',
        'A certeza de que seu apoio sustenta esta missão',
      ]);
  const closing = isEn
    ? 'And if this is not the right moment, be at peace: you remain part of this spiritual family, and we will be here when the time comes.'
    : 'E se este não for o momento certo, fique em paz: você continua fazendo parte desta família espiritual, e estaremos aqui quando for a hora.';
  return `${intro.map((p) => Text(p)).join('')}${checklist}${Text(closing)}`;
};

const leadToMemberFollowupContent = (locale: EmailLocale) => {
  const isEn = locale === 'en';
  const intro = isEn
    ? [
        '{{greeting}},',
        'A few days ago we invited you to join the Apostolate. Perhaps the timing was not right — we understand.',
        'But let me ask just this: <strong>think of one intention</strong> you carry in your heart — a sick loved one, a hard decision, a grace you await. As a member, that intention is taken to the <strong>candles lit in Garabandal</strong> and to our community\'s <strong>novenas</strong>. You do not walk alone.',
      ]
    : [
        '{{greeting}},',
        'Há poucos dias convidamos você a fazer parte do Apostolado. Talvez o momento não tenha sido o certo — a gente entende.',
        'Mas deixe eu pedir só isto: <strong>pense numa intenção</strong> que você traz no coração — um familiar doente, uma decisão difícil, uma graça que espera. Como membro, essa intenção passa a ser levada às <strong>velas acesas em Garabandal</strong> e às <strong>novenas</strong> da nossa comunidade. Você não caminha sozinho.',
      ];
  const offer = isEn
    ? NotePanel('Belong to this mission the whole year', 'Annual membership is just €25/year')
    : NotePanel('Faça parte desta missão o ano inteiro', 'Anuidade de apenas 25€/ano');
  const closing = isEn
    ? 'Whatever you decide, you remain in our prayers.'
    : 'Seja qual for a sua decisão, você fica na nossa oração.';
  return `${intro.map((p) => Text(p)).join('')}${offer}${Text(closing)}`;
};

const memberInvitationContent = (locale: EmailLocale, variant: 'donor' | 'general') => {
  const isEn = locale === 'en';
  const intro = variant === 'donor'
    ? (isEn
      ? 'You have already supported the Apostolate with generosity. Today we would like to invite you to take a deeper and more stable step: becoming a member of this living mission.'
      : 'Você já apoiou o Apostolado com generosidade. Hoje queremos convidar você a dar um passo mais profundo e estável: tornar-se membro desta missão viva.')
    : (isEn
      ? 'We would like to invite you to become a member of the Garabandal Apostolate: not only to support once, but to belong continuously to this mission.'
      : 'Queremos convidar você a tornar-se membro do Apostolado de Garabandal: não apenas apoiar uma vez, mas fazer parte continuamente desta missão.');

  return isEn
    ? `${Text('{{greeting}},')}${Text(intro)}
      ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: 'Belong to the Apostolate, not only to a mailing list', desc: 'Membership opens a real spiritual area: private documentation, exclusive videos, prayer resources, intentions, discounts and a more direct participation in the life of the Apostolate.' })}
      ${benefitChecklist('What you receive as a member', ['Access to the private Garabandal documentation archive', 'Exclusive videos, documentaries and formation content', 'Altar of Intentions and annual Masses for members', '€50 discount on annual pilgrimages', '5% off books, conferences and Apostolate events', 'Community life with voice and voting rights'])}
      ${emailNotePanel('Annual membership: €25/year', 'This is a small annual commitment with immediate digital access. It sustains content production, pilgrim support, the headquarters and the spiritual life offered through the member area.')}
      ${Text(supportSentence(locale))}`
    : `${Text('{{greeting}},')}${Text(intro)}
      ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: 'Pertencer ao Apostolado, não apenas receber emails', desc: 'A adesão abre uma área espiritual real: documentação privada, vídeos exclusivos, recursos de oração, intenções, descontos e uma participação mais próxima na vida do Apostolado.' })}
      ${benefitChecklist('O que você recebe como membro', ['Acesso ao arquivo privado de documentação de Garabandal', 'Vídeos exclusivos, documentários e conteúdos de formação', 'Altar de Intenções e Missas anuais pelos membros', 'Desconto de 50€ nas peregrinações anuais', '5% nos livros, conferências e eventos do Apostolado', 'Vida comunitária com voz e direito de voto'])}
      ${emailNotePanel('Anuidade: 25€/ano', 'É um compromisso anual simples, com acesso digital imediato. Ele sustenta a produção de conteúdos, o apoio aos peregrinos, a sede e a vida espiritual oferecida na área de membro.')}
      ${Text(supportSentence(locale))}`;
};

const referralContent = (locale: EmailLocale, variant: 'member' | 'general' | 'share') => {
  const isEn = locale === 'en';
  if (variant === 'share') {
    return isEn
      ? `${Text('{{greeting}},')}${Text('Your personal invitation is active in the member area. Many people discover Garabandal because someone close to them shares a simple, thoughtful invitation.')}
        ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: 'Credit is only applied after a confirmed membership', desc: 'If someone becomes a member through your invitation, both of you receive {{referral_reward}} store credit. The credit can be used for books, items or donations.' })}
        ${emailSteps('Share when it feels right', ['Open your member area.', 'Copy your invitation link.', 'Send it personally to someone who may need peace, faith or hope.'])}`
      : `${Text('{{greeting}},')}${Text('Seu convite pessoal está ativo na área de membro. Muitas pessoas descobrem Garabandal porque alguém próximo compartilha um convite simples, com cuidado e no momento certo.')}
        ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: 'O saldo só entra quando uma adesão é confirmada', desc: 'Se alguém se tornar membro através do seu convite, ambos recebem {{referral_reward}} de saldo na Loja. Esse saldo pode ser usado em livros, artigos ou donativos.' })}
        ${emailSteps('Compartilhe quando fizer sentido', ['Abra sua área de membro.', 'Copie seu link de convite.', 'Envie pessoalmente a alguém que possa precisar de paz, fé ou esperança.'])}`;
  }

  return isEn
    ? `${Text('{{greeting}},')}${Text(variant === 'member' ? 'Think of one person: a family member, a friend, someone searching for peace or going through a difficult moment.' : 'If you know someone looking for something deeper, the message of Garabandal may be exactly what that person needs to discover.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.archive, title: 'A simple link can open a real path', desc: 'You do not need to explain everything. Share your invitation with care and let the person discover the Apostolate at their own pace.' })}
      ${emailSteps('How it works', ['Share your personal invitation link.', 'Your friend discovers the mission and may become a member.', 'When that happens, both receive {{referral_reward}} store credit as a thank-you.'])}`
    : `${Text('{{greeting}},')}${Text(variant === 'member' ? 'Pense numa pessoa: um familiar, um amigo, alguém que procura paz ou atravessa um momento difícil.' : 'Se você conhece alguém que busca algo mais profundo, a mensagem de Garabandal pode ser exatamente o que essa pessoa precisa encontrar.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: 'Um link simples pode abrir um caminho real', desc: 'Não precisa explicar tudo. Compartilhe seu convite com cuidado e deixe a pessoa conhecer o Apostolado no próprio ritmo.' })}
      ${emailSteps('Como funciona', ['Compartilhe seu link pessoal de convite.', 'Seu amigo conhece a missão e pode se tornar membro.', 'Quando isso acontece, ambos recebem {{referral_reward}} de saldo na Loja como agradecimento.'])}`;
};

const referralRewardContent = (locale: EmailLocale, variant: 'inviter' | 'invitee') => {
  const isEn = locale === 'en';

  if (variant === 'inviter') {
    return isEn
      ? `${Text('{{greeting}},')}${Text('<strong>{{invitee_name}}</strong> has become a member through your invitation. Thank you: your personal share helped someone take a real step into the Apostolate.')}
        ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: '{{referral_reward}} has been added to your store credit', desc: 'The credit is available in your member area and can be used for official books, items or donations. {{invitee_name}} also received the same credit as a welcome gift.' })}
        ${emailSteps('Keep the invitation alive', ['Open your member area and check your credit.', 'Copy your personal invitation link again.', 'Share it with one person who may need peace, faith or hope.'])}`
      : `${Text('{{greeting}},')}${Text('<strong>{{invitee_name}}</strong> se tornou membro através do seu convite. Obrigado: sua indicação pessoal ajudou alguém a dar um passo real dentro do Apostolado.')}
        ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: '{{referral_reward}} foram adicionados ao seu saldo da Loja', desc: 'O saldo está disponível na sua área de membro e pode ser usado em livros oficiais, artigos ou donativos. {{invitee_name}} também recebeu o mesmo saldo como presente de boas-vindas.' })}
        ${emailSteps('Mantenha o convite vivo', ['Abra sua área de membro e veja o saldo.', 'Copie novamente seu link pessoal de convite.', 'Compartilhe com uma pessoa que possa precisar de paz, fé ou esperança.'])}`;
  }

  return isEn
    ? `${Text('{{greeting}},')}${Text('You became a member through the invitation of <strong>{{inviter_name}}</strong>. As a welcome thank-you, <strong>{{referral_reward}}</strong> has been added to your store credit.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: 'Your credit is ready in the member area', desc: 'You can use it for official books, items or donations. Your own invitation link is also ready, so you can invite someone else when the time feels right.' })}
      ${emailSteps('What you can do now', ['Open your member area and check your credit.', 'Use the credit in the Online Store when you wish.', 'Share your own invitation with someone who may benefit from the mission.'])}`
    : `${Text('{{greeting}},')}${Text('Você se tornou membro através do convite de <strong>{{inviter_name}}</strong>. Como gesto de boas-vindas, <strong>{{referral_reward}}</strong> foram adicionados ao seu saldo da Loja.')}
      ${emailFeatureBlock({ image: BENEFIT_IMG.association, title: 'Seu saldo está pronto na área de membro', desc: 'Você pode usá-lo em livros oficiais, artigos ou donativos. Seu próprio link de convite também já está pronto, para compartilhar com alguém quando fizer sentido.' })}
      ${emailSteps('O que você pode fazer agora', ['Abrir a área de membro e ver o saldo.', 'Usar o saldo na Loja Online quando desejar.', 'Compartilhar seu próprio convite com alguém que possa se beneficiar da missão.'])}`;
};

export const renderMemberReceiptEmail = (payload: MemberReceiptInput) =>
  renderShowroomMemberReceipt({ ...payload, locale: payload.locale === "en" ? "en" : "pt" });

export const renderWelcomeEmail = (payload: {
  name: string;
  email: string;
}) => {
  return {
    subject: `${payload.name.split(' ')[0]}, bem-vindo ao Apostolado de Garabandal`,
    html: Layout({
      title: "Bem-vindo",
      preview: "A sua conta está ativa. Tudo pronto para começar.",
      children: `
                ${Header({
        title: "Bem-vindo à família",
        subtitle: "Apostolado de Garabandal em Língua Portuguesa",
      })}
                ${Section({
        children: `
                        ${Text(`Olá ${payload.name.split(' ')[0]},`)}
                        ${Text("É com alegria que acolhemos você. A sua conta está ativa — e, a partir de hoje, faz parte de uma comunidade que mantém viva a mensagem que Nossa Senhora confiou às crianças de Garabandal.")}
                        ${Text("Veja o que você pode fazer a partir de agora:")}

                        ${TitledList([
                          { title: "Peregrine a Garabandal", body: "Inscreva-se em minutos." },
                          { title: "Aprofunde a sua fé", body: "Loja e Biblioteca Digital." },
                          { title: "Torne-se membro", body: "Sustente a missão e receba o seu diploma." },
                        ])}

                        ${Button({ label: "Explorar a Minha Conta", url: `${APP_URL}/login` })}
                        ${Text("Que Nossa Senhora de Garabandal o abençoe e acompanhe neste caminho.")}
                    `,
      })}
            `,
    }),
  };
};

export const renderQuotaReminderEmail = (payload: QuotaReminderInput) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const isOverdue = (payload.daysOverdue || 0) > 0;
  const daysText = isOverdue
    ? isEn
      ? `${payload.daysOverdue} days overdue`
      : `${payload.daysOverdue} dias em atraso`
    : payload.daysUntilDue === 0
      ? isEn ? 'due today' : 'vence hoje'
      : payload.daysUntilDue === 1
        ? isEn ? '1 day until due' : '1 dia para vencer'
        : isEn
          ? `${payload.daysUntilDue} days until due`
          : `${payload.daysUntilDue} dias para vencer`;

  const greetingName = payload.memberName
    || (isEn ? 'Apostolate member' : 'membro(a) do Apostolado');
  const firstName = payload.memberName ? payload.memberName.split(' ')[0] : '';
  const namePrefix = firstName ? `${firstName}, ` : '';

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
      locale,
      children: `
                ${Header({
        title: isOverdue
          ? isEn ? 'Annuity Overdue' : 'Anuidade em Atraso'
          : isEn ? 'Annuity Renewal' : 'Renovação de Anuidade',
        subtitle: isOverdue
          ? isEn ? 'Come back to the mission' : 'Volte a fazer parte da missão'
          : isEn ? 'Stay with us on this mission' : 'Continue conosco nesta missão',
      })}
                ${Section({
        children: `
                        ${Text(`${isEn ? 'Hello' : 'Olá'} ${greetingName},`)}
                        ${Text(
          isOverdue
            ? isEn
              ? 'We noticed your membership is pending. We know life gets busy — but your presence is missed. In just a few clicks you can renew and keep sustaining the message of Garabandal.'
              : 'Notamos que sua anuidade está pendente. Sabemos que a vida corre — mas sua presença faz falta. Em poucos cliques você regulariza e continua sustentando a mensagem de Garabandal.'
            : isEn
              ? 'Your membership is approaching its renewal date. By renewing, you keep the message of Garabandal alive — and remain part of this family that prays and works for Our Lady.'
              : 'Sua anuidade está próxima do vencimento. Renovando, você mantém viva a difusão da mensagem de Garabandal — e continua fazendo parte desta família que reza e trabalha por Nossa Senhora.',
        )}

                        ${Card({
          children: `
                                ${InfoRow({ label: isEn ? 'Member No.' : 'Nº de Membro', value: payload.memberNumber || '-' })}
                                ${InfoRow({ label: isEn ? 'Due date' : 'Vencimento', value: formatDate(payload.nextQuotaDate, locale) })}
                                ${InfoRow({ label: 'Status', value: isOverdue ? `<span style="color:${COLORS.error};">${daysText}</span>` : daysText, isLast: true })}
                            `,
        })}

                        ${Button({ label: isEn ? 'Renew My Membership' : 'Renovar Minha Anuidade', url: payload.membershipUrl || `${APP_URL}/member` })}
                    `,
      })}
            `,
    }),
  };
};

export const renderQuotaWarningEmail = (payload: any) => ({
  subject: "Lembrete: anuidade prestes a vencer",
  html: Layout({
    title: "Lembrete de Anuidade",
    children: Header({ title: "Sua anuidade está quase vencendo" }) + Section({
      children: `
                ${Text(`Olá ${payload.name || "membro"},`)}
                ${Text(`A sua anuidade vence em ${payload.daysRemaining} dia(s). Para manter o acesso ativo, regularize atempadamente.`)}
                ${Button({ label: "Regularizar Pagamento", url: payload.payLink })}
`,
    }),
  }),
});

export const renderQuotaOverdueEmail = (payload: any) => ({
  subject: "Anuidade em atraso",
  html: Layout({
    title: "Anuidade em Atraso",
    children: Header({ title: "Anuidade em atraso" }) + Section({
      children: `
                ${Text(`Olá ${payload.name || "membro"},`)}
                ${Text("A sua anuidade encontra-se em atraso. Regularize para manter os benefícios de membro ativos.")}
                ${Button({ label: "Regularizar Agora", url: payload.payLink })}
`,
    }),
  }),
});

export const renderMembershipRevokedEmail = (payload: { name?: string | null; payLink?: string | null; locale?: EmailLocale }) => {
  const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'pt';
  const isEn = locale === 'en';
  const greetingName = payload.name && payload.name.trim()
    ? payload.name.trim()
    : isEn ? 'Apostolate member' : 'membro(a) do Apostolado';
  const firstName = payload.name && payload.name.trim() ? payload.name.trim().split(' ')[0] : '';
  const namePrefix = firstName ? `${firstName}, ` : '';

  return {
    subject: isEn
      ? `${namePrefix}your place in the mission is still saved`
      : `${namePrefix}sua vaga na missão ainda está guardada`,
    html: Layout({
      title: isEn ? 'We miss you' : 'Sentimos sua falta',
      locale,
      children: `
                ${Header({
        title: isEn ? 'We miss you' : 'Sentimos sua falta',
        subtitle: isEn ? 'Your place is still here' : 'Sua vaga continua aqui',
      })}
                ${Section({
        children: `
                ${Text(`${isEn ? 'Hello' : 'Olá'} ${greetingName},`)}
                ${Text(
                  isEn
                    ? 'We noticed your membership was not renewed, so your member access is currently paused. But we want you to know: your place in this family is still saved. The message of Garabandal needs people like you — and it takes just one click to come back.'
                    : 'Percebemos que sua anuidade não foi renovada e, por isso, seu acesso de membro ficou pausado. Mas queremos que você saiba: seu lugar nesta família continua guardado. A mensagem de Garabandal precisa de pessoas como você — e basta um clique para voltar.'
                )}
                ${payload.payLink ? Button({ label: isEn ? 'Reactivate My Membership' : 'Reativar Minha Anuidade', url: payload.payLink }) : ''}
`,
      })}`,
    }),
  };
};

export const renderMemberDiplomaEmail = (payload: MemberDiplomaInput) => {
  const locale = payload.locale === "en" ? "en" : "pt";
  const isEn = locale === "en";
  return {
    subject: isEn ? "Your Garabandal member certificate has arrived" : "Seu diploma de membro de Garabandal chegou",
    html: Layout({
      title: isEn ? "Member Certificate" : "Diploma de Membro",
      locale,
      children: Header({ title: isEn ? "Your member certificate" : "O seu diploma de membro" }) + Section({
        children: `
                ${Text(isEn ? `Hello ${payload.memberName || "member"},` : `Olá ${payload.memberName || "membro"},`)}
                ${Text(isEn ? "It is with honour that we send you, attached, your <strong>member certificate of the Apostolate of Garabandal</strong>. More than a document, it is a testament to your commitment to keeping Our Lady's message alive. Keep it with care." : "É com honra que enviamos, em anexo, o seu <strong>diploma de membro do Apostolado de Garabandal</strong>. Mais que um documento, ele é o testemunho do seu compromisso em manter viva a mensagem de Nossa Senhora. Guarde-o com carinho.")}
                ${Text(isEn ? "May Our Lady bless you and keep you." : "Que Nossa Senhora o abençoe e o guarde.")}
`,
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
    contentHtml: (locale) => memberInvitationContent(locale, 'donor'),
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
    contentHtml: (locale) => memberInvitationContent(locale, 'general'),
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
    contentHtml: (locale) => membershipWelcomeContent(locale),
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
    contentHtml: (locale) => leadToMemberFollowupContent(locale),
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
    contentHtml: (locale) => membershipRenewalContent(locale),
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
    ctaUrl: (payload) => payload.referralUrl || marketingUrl('/member', payload),
    title: 'Pense numa pessoa',
    subtitle: 'Um convite pessoal',
    requiredVariables: ['name', 'referral_url'],
    contentHtml: (locale) => referralContent(locale, 'member'),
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
    ctaUrl: (payload) => payload.referralUrl || marketingUrl('/member', payload),
    title: 'Um convite simples — com um presente para os dois',
    subtitle: 'Levar Garabandal a mais pessoas',
    requiredVariables: ['name', 'referral_url'],
    contentHtml: (locale) => referralContent(locale, 'general'),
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
    ctaUrl: (payload) => payload.referralUrl || marketingUrl('/member', payload),
    title: 'Seu convite está pronto para compartilhar',
    subtitle: 'Um convite simples, sem pressão',
    requiredVariables: ['name', 'referral_url'],
    contentHtml: (locale) => referralContent(locale, 'share'),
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
    ctaUrl: (payload) => payload.referralUrl || marketingUrl('/member', payload),
    title: 'Seu convite deu fruto',
    subtitle: 'Saldo confirmado na Loja',
    requiredVariables: ['name', 'invitee_name', 'referral_url'],
    contentHtml: (locale) => referralRewardContent(locale, 'inviter'),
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
    ctaUrl: (payload) => payload.referralUrl || marketingUrl('/member', payload),
    title: 'Seu saldo de boas-vindas está pronto',
    subtitle: 'Bem-vindo ao Apostolado',
    requiredVariables: ['name', 'inviter_name', 'referral_url'],
    contentHtml: (locale) => referralRewardContent(locale, 'invitee'),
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
