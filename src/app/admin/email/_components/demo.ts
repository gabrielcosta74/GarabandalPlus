import type { Folder, Message, Summary } from './mail-api';

/** Dados inventados para ver a página sem ligar à caixa (?demo=1). Nada é enviado nem guardado. */
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const me = { name: 'Apostolado de Garabandal', address: 'geral@apostoladodegarabandal.com' };

type Seed = [name: string, address: string, subject: string, hours: number, text: string, flags?: string, files?: [string, number][]];
const SEEDS: Seed[] = [
    ['Teresa Vasconcelos', 'teresa.v@exemplo.pt', 'Dúvida sobre a peregrinação de maio', 0.4, 'Boa tarde,\n\nGostava de saber se ainda há lugar para duas pessoas na peregrinação de maio e se o quarto pode ser duplo.\n\nFico à espera da vossa resposta. Que Nossa Senhora vos proteja.\n\nTeresa Vasconcelos', 'unread'],
    ['António Meireles', 'a.meireles@exemplo.pt', 'Comprovativo da segunda prestação', 2, 'Boa tarde,\n\nSegue em anexo o comprovativo da transferência da segunda prestação.\n\nCumprimentos,\nAntónio Meireles', 'unread', [['comprovativo-prestacao-2.pdf', 184_320]]],
    ['Lurdes Pacheco', 'lurdes.p@exemplo.pt', 'Re: Confirmação da inscrição', 4, 'Muito obrigada pela confirmação. Já recebi tudo.\n\nLurdes', 'answered'],
    ['Paróquia de São Bento', 'paroquia@exemplo.pt', 'Convite para uma palestra sobre Garabandal', 27, 'Caros amigos,\n\nGostaríamos de convidar o Apostolado para uma palestra na nossa paróquia, em fevereiro.\n\nEm Cristo,\nPe. Joaquim', 'star'],
    ['Cecília Andrade', 'cecilia@exemplo.com', 'Livro das crianças: prazo de entrega', 30, 'Olá,\n\nEncomendei o livro na semana passada. Podem dizer-me quando chega?\n\nObrigada,\nCecília'],
    ['Hotel Mirador', 'reservas@exemplo.es', 'Confirmação de quartos para outubro', 52, 'Buenos días,\n\nAdjuntamos la confirmación de las habitaciones para octubre.\n\nUn saludo', '', [['confirmacion-octubre.pdf', 412_672], ['tarifas-2027.xlsx', 38_912]]],
    ['Rosa Quintela', 'rosa.q@exemplo.pt', 'Pedido de oração pela minha mãe', 75, 'Peço por favor uma oração pela minha mãe, que vai ser operada na quinta-feira.\n\nBem hajam,\nRosa', 'star'],
    ['Marcos Oliveira', 'marcos@exemplo.com.br', 'Como posso ser membro a partir do Brasil?', 101, 'Olá! Moro em Recife e gostaria de ser membro do Apostolado. Como faço o pagamento da quota?\n\nMarcos', 'answered'],
    ['Transportes Beira', 'orcamentos@exemplo.pt', 'Orçamento do autocarro de 55 lugares', 190, 'Exmos. Senhores,\n\nEnviamos o orçamento pedido.\n\nCom os melhores cumprimentos', '', [['orcamento-55-lugares.pdf', 96_256]]],
    ['Inês Falcão', 'ines.falcao@exemplo.pt', 'Atualização dos meus dados de membro', 260, 'Boa tarde,\n\nMudei de morada. Podem atualizar a minha ficha?\n\nInês Falcão'],
    ['Joaquim Teles', 'j.teles@exemplo.pt', 'Agradecimento pela peregrinação', 420, 'Voltámos muito felizes. Obrigado por todo o cuidado convosco.\n\nJoaquim e Amélia'],
];

let messages: Message[] = SEEDS.map(([name, address, subject, hours, text, flags = '', files = []], index) => ({
    uid: SEEDS.length - index, subject, from: [{ name, address }], to: [me], cc: [], replyTo: [], date: ago(hours),
    seen: !flags.includes('unread'), flagged: flags.includes('star'), answered: flags.includes('answered'),
    hasAttachments: files.length > 0, size: 4_000, messageId: `<demo-${index}@exemplo.pt>`, references: [], text,
    html: text.split('\n\n').map((part) => `<p>${part.replace(/\n/g, '<br>')}</p>`).join(''),
    attachments: files.map(([filename, size], i) => ({ index: i, filename, contentType: 'application/pdf', size })),
}));

const folder = (path: string, name: string, specialUse: string | null, total: number, unseen = 0): Folder => ({ path, name, specialUse, total, unseen });
const summary = ({ uid, subject, from, to, date, seen, flagged, answered, hasAttachments, size }: Message): Summary =>
    ({ uid, subject, from, to, date, seen, flagged, answered, hasAttachments, size });

export async function demoApi(params: Record<string, string | number>, body?: { action?: string; op?: string; uids?: number[] }) {
    await new Promise((resolve) => setTimeout(resolve, 180));
    if (body?.action === 'photos') return { photos: {} };
    if (body) {
        const uids = body.uids || [];
        const patch: Record<string, Partial<Message>> = { seen: { seen: true }, unseen: { seen: false }, flag: { flagged: true }, unflag: { flagged: false } };
        if (body.action === 'update' && body.op) {
            messages = patch[body.op] ? messages.map((m) => (uids.includes(m.uid) ? { ...m, ...patch[body.op!] } : m)) : messages.filter((m) => !uids.includes(m.uid));
        }
        return { ok: true, sent: 48, failed: [] };
    }
    switch (params.view) {
        case 'folders':
            return {
                address: me.address,
                folders: [
                    folder('INBOX', 'Caixa de entrada', '\\Inbox', messages.length, messages.filter((m) => !m.seen).length),
                    folder('Enviado', 'Enviados', '\\Sent', 4707), folder('Rascunho', 'Rascunhos', '\\Drafts', 101), folder('Spam', 'Spam', '\\Junk', 28, 2),
                    folder('Archive', 'Arquivo', '\\Archive', 1), folder('Lixo', 'Lixo', '\\Trash', 1),
                    folder('Autocarros', 'Autocarros, orçamentos', null, 4), folder('Junk', 'Junk', null, 127, 127), folder('Newsletter', 'Newsletter', null, 0),
                ],
            };
        case 'messages': {
            const query = String(params.q || '').toLowerCase();
            const list = params.folder === 'INBOX'
                ? messages.filter((m) => (!params.unseen || !m.seen) && (!query || `${m.subject} ${m.from[0].name}`.toLowerCase().includes(query)))
                : params.folder === 'Enviado' ? messages.slice(2, 8).map((m) => ({ ...m, seen: true, from: [me], to: m.from })) : [];
            return { messages: list.map(summary), total: list.length, page: 1, pageSize: 40 };
        }
        case 'message': {
            messages = messages.map((m) => (m.uid === params.uid ? { ...m, seen: true } : m));
            return messages.find((m) => m.uid === params.uid);
        }
        case 'groups':
            return { groups: [{ id: 'members:active', label: 'Membros com quota em dia', description: 'Membros ativos', count: 48 }] };
        case 'group':
            return { recipients: [{ email: 'ana@exemplo.pt', name: 'Ana Serra' }, { email: 'rui@exemplo.pt', name: 'Rui Mota' }] };
        default:
            return { contacts: [{ name: 'Ana Serra', email: 'ana@exemplo.pt', tag: 'Membro 412' }] };
    }
}
