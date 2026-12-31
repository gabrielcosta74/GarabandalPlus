import type { EmailPhotoName } from '../../../../lib/email/photos';
import { EMPTY_DESIGN, type Design, type SenderId } from './email-template';
import type { Address } from './mail-api';

/**
 * Textos prontos da caixa geral@, cada um em duas vozes: o Rui escreve na
 * primeira pessoa, a Equipe em nome de todos. Só factos que o site confirma; o
 * que muda de caso para caso fica entre [parênteses] ou como linha por preencher.
 * Português do Brasil, como os outros emails.
 */
const SITE = 'https://apostoladodegarabandal.com';

export type TemplateContent = {
    subject: string;
    title: string;
    /** HTML de cada parágrafo ou lista, sem a saudação. */
    body: string[];
    rows?: Design['rows'];
    button?: Design['button'];
    closing: string;
    photo?: EmailPhotoName;
    /** Sem isto, «Abraço fraterno,». */
    farewell?: string;
};

export type MailTemplate = { id: string; use: 'reply' | 'new'; topic: string; name: string; build: (sender: SenderId) => TemplateContent };

const p = (text: string) => `<p>${text}</p>`;
const list = (...items: string[]) => `<ul>${items.map((item) => `<li><p>${item}</p></li>`).join('')}</ul>`;
const steps = (...items: string[]) => list(...items).replace(/^<ul>|<\/ul>$/g, (tag) => tag.replace('ul', 'ol'));
const row = (label: string, hint: string, value = '') => ({ label, value, hint });

const MY_BOOKINGS = { label: 'Ver a minha inscrição', url: `${SITE}/peregrinacoes/minhas-inscricoes` };
const PILGRIMAGES = { label: 'Ver as peregrinações', url: `${SITE}/peregrinacoes` };
const BLESSING = 'Que Nossa Senhora de Garabandal interceda por você e pela sua família.';

const template = (
    use: MailTemplate['use'], topic: string, id: string, name: string,
    content: (say: (rui: string, equipe: string) => string) => TemplateContent,
): MailTemplate => ({ use, topic, id, name, build: (sender) => content((rui, equipe) => (sender === 'rui' ? rui : equipe)) });

export const TEMPLATES: MailTemplate[] = [
    /* ------------------------------- Responder ------------------------------- */
    template('reply', 'Geral', 'recebida', 'Mensagem recebida', (say) => ({
        subject: say('Recebi a sua mensagem', 'Recebemos a sua mensagem'),
        title: say('Recebi a sua mensagem', 'Recebemos a sua mensagem'),
        photo: 'aldeia-verao',
        body: [
            p(say('Obrigado por escrever. Já li a sua mensagem e quero responder com a atenção que ela merece.', 'Obrigado por escrever. A sua mensagem já está com a nossa equipe.')),
            p(say('Volto a escrever até [dia da resposta].', 'Voltamos a escrever até [dia da resposta].')),
            p('Se for urgente, fale conosco pelo WhatsApp. O contato está no fim deste email.'),
        ],
        closing: BLESSING,
    })),
    template('reply', 'Geral', 'falta-informacao', 'Falta uma informação', (say) => ({
        subject: 'Falta uma informação',
        title: 'Falta só um detalhe',
        body: [
            p(say('Obrigado pela sua mensagem. Para poder ajudar, ainda preciso saber:', 'Obrigado pela sua mensagem. Para podermos ajudar, ainda precisamos saber:')),
            list('[informação em falta]'),
            p(say('Basta responder a este email e eu trato do resto.', 'Basta responder a este email e nós tratamos do resto.')),
            p(say('Assim que receber a sua resposta, o pedido segue em frente.', 'Assim que recebermos a sua resposta, o pedido segue em frente.')),
        ],
        closing: 'Obrigado pela paciência.',
    })),
    template('reply', 'Geral', 'agradecer', 'Agradecer uma mensagem ou testemunho', (say) => ({
        subject: 'Obrigado pelo seu testemunho',
        title: 'Obrigado por compartilhar',
        photo: 'grupo-pinheiros',
        body: [
            p(say('Li a sua mensagem com muita alegria. Obrigado por ter tirado um momento para escrever.', 'Lemos a sua mensagem com muita alegria. Obrigado por ter tirado um momento para escrever.')),
            p(say('Testemunhos como o seu dão força a esta missão. Posso compartilhá-lo com outras pessoas? Se preferir, retiro o seu nome.', 'Testemunhos como o seu dão força a esta missão. Podemos compartilhá-lo com outras pessoas? Se preferir, retiramos o seu nome.')),
            p('Se tiver uma fotografia que queira juntar, envie também. Ajuda muito a contar esta história.'),
        ],
        closing: BLESSING,
    })),
    template('reply', 'Peregrinações', 'info-peregrinacao', 'Informações sobre uma peregrinação', (say) => ({
        subject: 'Informações sobre a peregrinação',
        title: 'Sobre a peregrinação',
        photo: 'grupo-burgos',
        body: [
            p(say('Que bom saber do seu interesse. Deixo aqui o essencial; na página encontra o programa de cada dia.', 'Que bom saber do seu interesse. Deixamos aqui o essencial; na página encontra o programa de cada dia.')),
            p('<strong>Como garantir o seu lugar</strong>'),
            steps('Abra a página da peregrinação e preencha a inscrição.', 'Pague a taxa de inscrição.', 'Receba a confirmação por email.'),
        ],
        rows: [row('Peregrinação', 'nome'), row('Datas', 'de … a …'), row('Saída', 'cidade'), row('Valor por pessoa', 'valor')],
        button: PILGRIMAGES,
        closing: say('Se tiver alguma dúvida, responda a este email. Terei gosto em ajudar.', 'Se tiver alguma dúvida, responda a este email. Teremos gosto em ajudar.'),
    })),
    template('reply', 'Peregrinações', 'comprovante', 'Comprovante de pagamento recebido', (say) => ({
        subject: say('Recebi o seu comprovante', 'Recebemos o seu comprovante'),
        title: say('Recebi o seu comprovante', 'Recebemos o seu comprovante'),
        body: [
            p(say('Obrigado pelo envio. Vou conferir o pagamento e, assim que estiver registrado, ele aparece na sua inscrição.', 'Obrigado pelo envio. Vamos conferir o pagamento e, assim que estiver registrado, ele aparece na sua inscrição.')),
            p('Guarde o comprovante até ver o pagamento na sua página.'),
        ],
        rows: [row('Referente a', 'peregrinação ou parcela'), row('Valor', 'valor'), row('Data do pagamento', 'data')],
        button: MY_BOOKINGS,
        closing: 'Obrigado por caminhar conosco.',
    })),
    template('reply', 'Peregrinações', 'sem-vagas', 'Peregrinação sem vagas', (say) => ({
        subject: 'Sobre as vagas da peregrinação',
        title: 'Esta peregrinação já está completa',
        photo: 'aldeia-nevoeiro',
        body: [
            p('Obrigado pelo seu interesse. Neste momento já não há vagas para [peregrinação].'),
            p(say('Se quiser, coloco o seu nome na lista de espera e aviso logo que alguém desista. Basta responder a este email com o número de pessoas.', 'Se quiser, colocamos o seu nome na lista de espera e avisamos logo que alguém desista. Basta responder a este email com o número de pessoas.')),
            p('Pode também ver as outras peregrinações no nosso site. Talvez uma delas seja o caminho certo para você.'),
        ],
        button: { ...PILGRIMAGES, label: 'Ver outras peregrinações' },
        closing: say('Espero encontrar você em breve no caminho.', 'Esperamos encontrar você em breve no caminho.'),
    })),
    template('reply', 'Peregrinações', 'alteracao', 'Pedido de alteração ou desistência', (say) => ({
        subject: 'Sobre o seu pedido',
        title: say('Recebi o seu pedido', 'Recebemos o seu pedido'),
        body: [
            p(say('Lamento que os planos tenham mudado. Vou ver as condições da sua inscrição e o que já foi pago.', 'Lamentamos que os planos tenham mudado. Vamos ver as condições da sua inscrição e o que já foi pago.')),
            p(say('Até [dia da resposta] envio tudo por escrito, com os valores. Até lá, não precisa fazer mais nada.', 'Até [dia da resposta] enviamos tudo por escrito, com os valores. Até lá, não precisa fazer mais nada.')),
            p(say('Se preferir falar por telefone, diga-me o número e a melhor hora para ligar.', 'Se preferir falar por telefone, diga-nos o número e a melhor hora para ligar.')),
        ],
        rows: [row('Peregrinação', 'nome'), row('Pedido', 'alteração ou desistência')],
        closing: say('Conte com a minha oração.', 'Conte com a nossa oração.'),
    })),
    template('reply', 'Membros', 'ser-membro', 'Como ser membro', (say) => ({
        subject: 'Como ser membro do Apostolado',
        title: 'Faça parte desta missão',
        photo: 'nossa-senhora',
        body: [
            p(say('Fico feliz com a sua vontade de caminhar conosco. Ser membro é apoiar o Apostolado o ano inteiro e fazer parte de uma comunidade unida pela oração.', 'Ficamos felizes com a sua vontade de caminhar conosco. Ser membro é apoiar o Apostolado o ano inteiro e fazer parte de uma comunidade unida pela oração.')),
            p('A inscrição é feita no site e leva poucos minutos.'),
            p('<strong>O que recebe como membro</strong>'),
            list('A Santa Missa ao vivo de Garabandal', 'Novenas e intenções de oração no app Garabandal+', 'Conteúdos exclusivos e a Academia espiritual', '50€ de desconto nas peregrinações anuais', '5% nos livros, conferências e eventos'),
        ],
        rows: [row('Anuidade', 'valor', '25€'), row('Acesso digital', '', 'Imediato')],
        button: { label: 'Tornar-me membro', url: `${SITE}/tornar-membro` },
        closing: 'Se precisar de ajuda com a inscrição, responda a este email.',
    })),
    template('reply', 'Loja', 'encomenda', 'Situação de uma encomenda', (say) => ({
        subject: 'Sobre a sua encomenda',
        title: 'A sua encomenda',
        body: [
            p(say('Obrigado pela sua compra. Fui ver a sua encomenda e esta é a situação de hoje:', 'Obrigado pela sua compra. Fomos ver a sua encomenda e esta é a situação de hoje:')),
            p('Com o código de rastreio, pode seguir a entrega passo a passo.'),
        ],
        rows: [row('Pedido', 'número'), row('Situação', 'em preparação, enviada…'), row('Data de envio', 'data'), row('Código de rastreio', 'código')],
        closing: say('Se não chegar nos próximos dias, escreva e eu trato do assunto.', 'Se não chegar nos próximos dias, escreva e nós tratamos do assunto.'),
    })),
    template('reply', 'Oração', 'oracao', 'Pedido de oração', (say) => ({
        subject: 'Em oração por você',
        title: say('Rezo com você', 'Rezamos com você'),
        photo: 'rosario-murillo',
        body: [
            p(say('Obrigado por confiar esta intenção. Vou levá-la à oração e entregá-la a Nossa Senhora.', 'Obrigado por confiar esta intenção. Vamos levá-la à oração e entregá-la a Nossa Senhora.')),
            p('Nas horas difíceis, saiba que não está só. Sempre que quiser, pode também deixar as suas intenções no nosso site.'),
            p('Se quiser, conte depois como está tudo. Cada notícia sua é recebida com carinho.'),
        ],
        button: { label: 'Deixar uma intenção', url: `${SITE}/intencoes` },
        closing: BLESSING,
    })),
    template('reply', 'Convites', 'convite-recebido', 'Convite para palestra ou evento', (say) => ({
        subject: 'Obrigado pelo convite',
        title: 'Obrigado pelo convite',
        photo: 'grupo-capela',
        body: [
            p(say('É uma alegria receber o seu convite e poder falar de Garabandal na sua comunidade.', 'É uma alegria receber o seu convite e podermos falar de Garabandal na sua comunidade.')),
            p(say('Antes de confirmar, preciso saber:', 'Antes de confirmar, precisamos saber:')),
            list('Data, hora e local', 'Duração prevista e número de pessoas', 'Se há projetor e som na sala', 'O nome e o telefone de quem organiza'),
            p('Se já houver um programa ou cartaz, envie junto.'),
        ],
        closing: say('Com estes dados, confirmo a minha disponibilidade.', 'Com estes dados, confirmamos a nossa disponibilidade.'),
    })),

    /* -------------------------------- Escrever -------------------------------- */
    template('new', 'Peregrinações', 'parcela', 'Lembrar uma parcela', (say) => ({
        subject: 'Lembrete da sua parcela',
        title: 'A próxima parcela da sua peregrinação',
        body: [
            p(say('Escrevo só para lembrar que se aproxima a data da próxima parcela.', 'Escrevemos só para lembrar que se aproxima a data da próxima parcela.')),
            p('Pode pagar na página da sua inscrição. Se já pagou, não precisa fazer nada.'),
            p('Se precisar de outra forma de pagamento, responda a este email.'),
        ],
        rows: [row('Peregrinação', 'nome'), row('Valor', 'valor'), row('Pagar até', 'data')],
        button: MY_BOOKINGS,
        closing: say('Se tiver alguma dificuldade com a data, fale comigo.', 'Se tiver alguma dificuldade com a data, fale conosco.'),
    })),
    template('new', 'Peregrinações', 'documento', 'Pedir um documento em falta', (say) => ({
        subject: 'Falta um documento da sua inscrição',
        title: 'Falta um documento',
        body: [
            p(say('Estou preparando a viagem e falta um documento na sua inscrição.', 'Estamos preparando a viagem e falta um documento na sua inscrição.')),
            p('Pode enviá-lo em resposta a este email. Uma fotografia nítida é suficiente.'),
            p('Antes de enviar, confira se o nome está completo e se a validade cobre as datas da viagem.'),
        ],
        rows: [row('Documento', 'qual'), row('Peregrinação', 'nome'), row('Enviar até', 'data')],
        closing: 'Obrigado pela ajuda.',
    })),
    template('new', 'Peregrinações', 'antes-da-viagem', 'Últimas informações antes da viagem', (say) => ({
        subject: 'Tudo pronto para a peregrinação',
        title: 'Está quase na hora de partir',
        photo: 'grupo-pinheiros',
        body: [
            p(say('Falta pouco para nos encontrarmos. Deixo o essencial para o dia da partida.', 'Falta pouco para nos encontrarmos. Deixamos o essencial para o dia da partida.')),
            p('Não se esqueça de levar:'),
            list('Documento de identificação válido', 'Cartão de saúde ou seguro', 'Medicamentos habituais', 'Calçado confortável e um agasalho'),
            p('<strong>No dia da partida</strong>'),
            list('Chegue com 30 minutos de antecedência', 'Tenha o documento à mão', 'Avise logo se houver um atraso'),
        ],
        rows: [row('Data', 'data'), row('Hora', 'hora'), row('Ponto de encontro', 'local'), row('Contato no dia', 'nome e telefone')],
        closing: 'Boa preparação e até breve. Que Nossa Senhora acompanhe o nosso caminho.',
    })),
    template('new', 'Peregrinações', 'depois-da-viagem', 'Agradecer depois da peregrinação', (say) => ({
        subject: 'Obrigado por ter vindo conosco',
        title: 'Obrigado por este caminho',
        photo: 'aldeia-por-do-sol',
        body: [
            p(say('Foi uma graça fazer esta peregrinação com você. Guardo cada momento no coração.', 'Foi uma graça fazer esta peregrinação com você. Guardamos cada momento no coração.')),
            p(say('Gostaria muito de saber como a viveu. Se puder, responda com algumas palavras ou uma fotografia. O seu testemunho pode ajudar alguém a dar o primeiro passo.', 'Gostaríamos muito de saber como a viveu. Se puder, responda com algumas palavras ou uma fotografia. O seu testemunho pode ajudar alguém a dar o primeiro passo.')),
            p('E se um dia quiser voltar, ou trazer alguém da família, será uma alegria.'),
        ],
        closing: BLESSING,
    })),
    template('new', 'Membros', 'anuidade', 'Renovar a anuidade', (say) => ({
        subject: 'A sua anuidade de membro',
        title: 'O seu lugar continua guardado',
        photo: 'nossa-senhora',
        body: [
            p(say('Vi que a sua anuidade de membro venceu. Nada se perdeu: pode renovar quando quiser e tudo volta a ficar ativo.', 'Vimos que a sua anuidade de membro venceu. Nada se perdeu: pode renovar quando quiser e tudo volta a ficar ativo.')),
            p('Se este não for o momento certo, fique em paz. Estaremos aqui.'),
            p('<strong>O que volta a ter</strong>'),
            list('A Santa Missa ao vivo de Garabandal', 'Novenas e intenções de oração no app Garabandal+', 'Conteúdos exclusivos e a Academia espiritual'),
        ],
        button: { label: 'Renovar a anuidade', url: `${SITE}/member/quota` },
        closing: 'Obrigado por tudo o que já fez por esta missão.',
    })),
    template('new', 'Doações', 'doacao', 'Agradecer uma doação', (say) => ({
        subject: 'Deus lhe pague',
        title: 'Deus lhe pague',
        photo: 'irmas-pinheiros',
        body: [
            p(say('Recebi a notícia da sua doação e quis agradecer pessoalmente. É com gestos como o seu que esta missão continua.', 'Recebemos a sua doação com gratidão. É com gestos como o seu que esta missão continua.')),
            p('A sua ajuda sustenta a divulgação da mensagem de Garabandal, o apoio aos peregrinos e a vida de oração do Apostolado.'),
        ],
        rows: [row('Valor', 'valor'), row('Data', 'data')],
        closing: BLESSING,
    })),
    template('new', 'Convites', 'apresentacao', 'Apresentar o Apostolado a uma paróquia', (say) => ({
        subject: 'Apostolado de Garabandal: uma proposta de encontro',
        title: 'Garabandal na sua comunidade',
        photo: 'meninas',
        body: [
            p(say('O meu nome é Rui Costa e escrevo em nome do Apostolado de Garabandal, que divulga a mensagem de Garabandal e organiza peregrinações.', 'Escrevemos em nome do Apostolado de Garabandal, que divulga a mensagem de Garabandal e organiza peregrinações.')),
            p(say('Gostaria de propor um encontro na sua comunidade, com uma apresentação simples e um tempo de oração, na data que for melhor para todos.', 'Gostaríamos de propor um encontro na sua comunidade, com uma apresentação simples e um tempo de oração, na data que for melhor para todos.')),
            p('<strong>Uma proposta simples</strong>'),
            list('Apresentação da história e das mensagens de Garabandal', 'Tempo para perguntas', 'Terço ou outro momento de oração em comunidade'),
        ],
        button: { label: 'Conhecer o Apostolado', url: `${SITE}/sobre-nos` },
        closing: say('Fico à disposição para conversar.', 'Ficamos à disposição para conversar.'),
    })),
    template('new', 'Fornecedores', 'orcamento', 'Pedir um orçamento', (say) => ({
        subject: 'Pedido de orçamento',
        title: 'Pedido de orçamento',
        body: [
            p(say('Estou preparando uma viagem de grupo do Apostolado de Garabandal e gostaria de receber a sua proposta.', 'Estamos preparando uma viagem de grupo do Apostolado de Garabandal e gostaríamos de receber a sua proposta.')),
            p('Pedimos o valor total com impostos, as condições de pagamento e o prazo para cancelar.'),
            p('Se tiver alternativas de data ou de categoria, envie também.'),
        ],
        rows: [row('Serviço', 'hotel, ônibus, refeições…'), row('Datas', 'de … a …'), row('Número de pessoas', 'número'), row('Responder até', 'data')],
        closing: say('Obrigado pela atenção. Aguardo a sua resposta.', 'Obrigado pela atenção. Aguardamos a sua resposta.'),
        farewell: 'Com os melhores cumprimentos,',
    })),
];

const BLANK = /\[[^[\]\n]{2,40}\]/g;

/** Espaços por preencher que os modelos trazem. Outros [parênteses] são texto normal. */
export const BLANKS = new Set(TEMPLATES.flatMap((t) => (['rui', 'equipe'] as const).flatMap((s) => t.build(s).body.join(' ').match(BLANK) || [])));

export const findBlanks = (text: string) => [...text.matchAll(BLANK)].filter((m) => BLANKS.has(m[0])).map((m) => ({ index: m.index, text: m[0] }));

/** O que o modelo põe à volta do texto. */
export const designOf = (content: TemplateContent): Design => ({
    title: content.title,
    photo: content.photo ?? null,
    rows: content.rows ?? [],
    button: content.button ?? null,
    closing: content.closing,
    farewell: content.farewell ?? EMPTY_DESIGN.farewell,
});

/* -------------------------------- Saudação -------------------------------- */

const TITLES = new Set(['padre', 'pe', 'pe.', 'frei', 'irmã', 'irmão', 'dom', 'dona', 'd.', 'sr.', 'sra.', 'dr.', 'dra.', 'pr.']);
const ORGANIZATIONS = /\b(hotel|hostal|par[oó]quia|parroquia|igreja|santu[aá]rio|diocese|transportes|viagens|viajes|associa[cç][aã]o|asociaci[oó]n|funda[cç][aã]o|editora|livraria|banco|equip[ea]|apoio|suporte|support|info|geral|reservas|bookings?|team|google|paypal|lda|ltda|s\.?a|gmbh|inc)\b/i;

/** «Olá Teresa,»; «Olá,» quando não se sabe o nome ou não é uma pessoa. */
export function greetingFor(person?: Address | null) {
    const name = (person?.name || '').trim().replace(/^["']|["']$/g, '');
    // «Silva, Teresa»: o nome próprio vem depois da vírgula.
    const words = (name.includes(',') ? name.split(',')[1].trim() : name).split(/\s+/).filter(Boolean);
    if (!words.length || /[@\d]/.test(name) || ORGANIZATIONS.test(name)) return 'Olá,';
    const titled = TITLES.has(words[0].toLowerCase()) && words.length > 1;
    const nice = (word: string) => (word === word.toUpperCase() || word === word.toLowerCase() ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word);
    const first = words.slice(0, titled ? 2 : 1).map(nice).join(' ');
    return first.length < 2 ? 'Olá,' : `Olá ${first},`;
}
