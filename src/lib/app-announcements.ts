import { z } from 'zod';

/**
 * Avisos da app (app: docs/PLANO_AVISOS.md). O admin escreve aqui; a app pede um
 * aviso à base de dados quando abre (`get_app_announcement`). As mesmas regras
 * servem o formulário e a API, para o que se guarda ser sempre o que a app sabe mostrar.
 */
export const ANNOUNCEMENT_LIMITS = { title: 80, phrase: 120, message: 3000, button: 28, photos: 5 } as const;

export const ANNOUNCEMENT_KINDS = [
    { value: 'pilgrimage', label: 'Peregrinação', hint: 'Datas e lugares livres vêm sozinhos.' },
    { value: 'book', label: 'Desconto num livro', hint: 'Capa e preço atual vêm da loja.' },
    { value: 'special', label: 'Dia especial', hint: 'Uma imagem grande, um título e uma frase.' },
    { value: 'message', label: 'Mensagem', hint: 'Texto curto ou longo, com ou sem fotografias.' },
] as const;
export type AnnouncementKind = typeof ANNOUNCEMENT_KINDS[number]['value'];

export const ANNOUNCEMENT_AUDIENCES = [
    { value: 'all', label: 'Todos' },
    { value: 'account', label: 'Só com conta' },
    { value: 'guest', label: 'Só sem conta' },
    { value: 'member', label: 'Membros' },
    { value: 'non_member', label: 'Quem não é membro' },
    { value: 'plus', label: 'Com Rezar+' },
    { value: 'non_plus', label: 'Sem Rezar+' },
    { value: 'clergy', label: 'Padres e diáconos' },
] as const;

/** Ecrãs que o botão pode abrir. A app só aceita as áreas que conhece (`APP_AREAS`). */
export const ANNOUNCEMENT_ROUTES = [
    { value: '/pray', label: 'Rezar' },
    { value: '/pray/rosary', label: 'Terço' },
    { value: '/pray/novenas', label: 'Novenas' },
    { value: '/pray/prayers', label: 'Orações' },
    { value: '/pray/liturgy', label: 'Liturgia diária' },
    { value: '/pray/bible', label: 'Bíblia' },
    { value: '/pray/adoration', label: 'Adoração' },
    { value: '/pray/stations', label: 'Via Sacra' },
    { value: '/confession', label: 'Preparar a confissão' },
    { value: '/challenges', label: 'Desafios' },
    { value: '/community', label: 'Comunidade' },
    { value: '/explore', label: 'Apostolado' },
    { value: '/explore/pilgrimages', label: 'Peregrinações' },
    { value: '/explore/live', label: 'Missa ao vivo' },
    { value: '/explore/masses', label: 'Missas em Portugal' },
    { value: '/support', label: 'Apoiar' },
    { value: '/digital', label: 'Rezar+' },
    { value: '/invite', label: 'Convidar amigos' },
    { value: '/profile', label: 'Conta' },
] as const;

export const ANNOUNCEMENT_LANGUAGES = [
    { value: 'pt', label: 'Português' },
    { value: 'en', label: 'Inglês' },
    { value: 'es', label: 'Espanhol' },
] as const;
export type AnnouncementLanguage = typeof ANNOUNCEMENT_LANGUAGES[number]['value'];

const SITE_HOSTS = ['apostoladodegarabandal.com', 'www.apostoladodegarabandal.com'];
const FILES_HOST = 'pntzzuxzjnzksubbjfvj.supabase.co';
const FILES_PATH = '/storage/v1/object/public/';

/** Igual à app: só páginas do Apostolado e ficheiros enviados aqui. */
export function isAnnouncementWebUrl(value: string, filesOnly = false) {
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
        const file = url.hostname === FILES_HOST && url.pathname.startsWith(FILES_PATH);
        return file || (!filesOnly && SITE_HOSTS.includes(url.hostname));
    } catch {
        return false;
    }
}

const optionalText = (max: number, what: string) => z.string().trim().max(max, `${what}: no máximo ${max} letras.`).default('');
const textSchema = z.object({
    title: optionalText(ANNOUNCEMENT_LIMITS.title, 'Título'),
    message: optionalText(ANNOUNCEMENT_LIMITS.message, 'Mensagem'),
    button: optionalText(ANNOUNCEMENT_LIMITS.button, 'Texto do botão'),
});
const photoSchema = z.object({
    url: z.string().max(500).refine((value) => isAnnouncementWebUrl(value, true), 'Envie a fotografia outra vez.'),
    width: z.number().int().positive().max(20000),
    height: z.number().int().positive().max(20000),
    position: z.enum(['top', 'center', 'bottom']).default('center'),
});

export const announcementSchema = z.object({
    kind: z.enum(['pilgrimage', 'book', 'special', 'message']),
    theme: z.enum(['dark', 'light']),
    important: z.boolean(),
    repeatMode: z.enum(['once', 'until_tap']),
    texts: z.object({ pt: textSchema, en: textSchema, es: textSchema }),
    photos: z.array(photoSchema).max(ANNOUNCEMENT_LIMITS.photos, 'No máximo 5 fotografias.'),
    signature: z.boolean(),
    buttonAction: z.enum(['none', 'close', 'app', 'web']),
    buttonTarget: z.string().trim().max(500).default(''),
    pilgrimageSlug: z.string().trim().max(200).default(''),
    productId: z.string().trim().max(200).default(''),
    previousPrice: z.number().positive().max(10000).nullable(),
    audience: z.enum(['all', 'account', 'guest', 'member', 'non_member', 'plus', 'non_plus', 'clergy']),
    platforms: z.array(z.enum(['ios', 'android'])).min(1, 'Escolha iPhone, Android ou os dois.'),
    languages: z.array(z.enum(['pt', 'en', 'es'])).min(1, 'Escolha pelo menos uma língua.'),
    minVersion: z.string().trim().regex(/^(\d{1,4}\.\d{1,4}\.\d{1,4})?$/, 'A versão escreve-se assim: 1.2.0.').default(''),
    startsAt: z.string().datetime({ offset: true, message: 'Escolha a data de início.' }),
    endsAt: z.string().datetime({ offset: true, message: 'Escolha a data de fim.' }),
}).superRefine((data, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    const pt = data.texts.pt;
    if (Date.parse(data.endsAt) <= Date.parse(data.startsAt)) fail('A data de fim tem de ser depois do início.');
    if (data.kind === 'pilgrimage' && !data.pilgrimageSlug) fail('Escolha a peregrinação.');
    if (data.kind === 'pilgrimage' && data.photos.length > 1) fail('A peregrinação leva uma só fotografia.');
    if (data.kind === 'book' && !data.productId) fail('Escolha o livro.');
    if (data.kind === 'book' && !data.previousPrice) fail('Escreva o preço anterior.');
    if (data.kind === 'special' && data.photos.length !== 1) fail('O dia especial leva uma fotografia.');
    if (data.kind === 'special' && !pt.title) fail('Escreva o título em português.');
    if (data.kind === 'special' && Object.values(data.texts).some((text) => text.message.length > ANNOUNCEMENT_LIMITS.phrase)) {
        fail(`A frase do dia especial tem no máximo ${ANNOUNCEMENT_LIMITS.phrase} letras.`);
    }
    if (data.kind === 'message' && !pt.title && !pt.message && !data.photos.length) fail('Escreva um texto ou junte uma fotografia.');
    if (data.kind === 'special' && data.buttonAction === 'none') fail('O dia especial precisa de um botão.');
    if (data.kind === 'special' || data.kind === 'message') {
        if (data.buttonAction !== 'none' && !pt.button) fail('Escreva o texto do botão em português.');
        if (data.buttonAction === 'app' && !ANNOUNCEMENT_ROUTES.some((route) => route.value === data.buttonTarget)) fail('Escolha o ecrã que o botão abre.');
        if (data.buttonAction === 'web' && !isAnnouncementWebUrl(data.buttonTarget)) fail('O botão só pode abrir uma página do site do Apostolado ou um PDF enviado aqui.');
    }
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;

const hasText = (text: { title: string; message: string; button: string }) => Boolean(text.title || text.message || text.button);

/** Uma tradução a meio mostrava um cartão sem botão: ou está toda, ou lê-se em português. */
export function incompleteTranslations(data: AnnouncementInput): AnnouncementLanguage[] {
    const pt = data.texts.pt;
    return (['en', 'es'] as const).filter((language) => {
        const text = data.texts[language];
        return hasText(text) && (['title', 'message', 'button'] as const).some((field) => Boolean(pt[field]) && !text[field]);
    });
}

/** O que se guarda na tabela: só o que este tipo de aviso usa. */
export function announcementRow(data: AnnouncementInput) {
    const fixed = data.kind === 'pilgrimage' || data.kind === 'book';
    const clean = (text: AnnouncementInput['texts']['pt']) => Object.fromEntries(
        Object.entries(fixed ? { title: text.title, button: text.button } : text).filter(([, value]) => value),
    );
    const texts: Record<string, Record<string, string>> = { pt: clean(data.texts.pt) };
    for (const language of ['en', 'es'] as const) {
        const text = clean(data.texts[language]);
        if (Object.keys(text).length) texts[language] = text;
    }
    return {
        kind: data.kind,
        theme: data.kind === 'special' ? 'dark' : data.theme,
        important: data.important,
        repeat_mode: data.repeatMode,
        texts,
        photos: data.kind === 'book' ? [] : data.photos,
        signature: data.kind === 'message' && data.signature,
        button_action: fixed ? 'app' : data.buttonAction,
        button_target: !fixed && (data.buttonAction === 'app' || data.buttonAction === 'web') ? data.buttonTarget : null,
        pilgrimage_slug: data.kind === 'pilgrimage' ? data.pilgrimageSlug : null,
        product_id: data.kind === 'book' ? data.productId : null,
        previous_price: data.kind === 'book' ? data.previousPrice : null,
        audience: data.audience,
        platforms: data.platforms,
        languages: data.languages,
        min_version: data.minVersion || null,
        starts_at: data.startsAt,
        ends_at: data.endsAt,
    };
}

export type AnnouncementRow = ReturnType<typeof announcementRow> & {
    id: string;
    status: 'draft' | 'published' | 'stopped';
    created_by: string | null;
    updated_at: string;
    seen: number;
    tapped: number;
    closed: number;
};

/** Da tabela para o formulário (também para duplicar). */
export function announcementInput(row: AnnouncementRow): AnnouncementInput {
    const text = (language: AnnouncementLanguage) => ({ title: '', message: '', button: '', ...row.texts[language] });
    return {
        kind: row.kind, theme: row.theme as 'dark' | 'light', important: row.important, repeatMode: row.repeat_mode,
        texts: { pt: text('pt'), en: text('en'), es: text('es') },
        photos: row.photos, signature: row.signature,
        buttonAction: row.button_action as AnnouncementInput['buttonAction'], buttonTarget: row.button_target ?? '',
        pilgrimageSlug: row.pilgrimage_slug ?? '', productId: row.product_id ?? '',
        previousPrice: row.previous_price === null ? null : Number(row.previous_price),
        audience: row.audience, platforms: row.platforms, languages: row.languages, minVersion: row.min_version ?? '',
        startsAt: new Date(row.starts_at).toISOString(), endsAt: new Date(row.ends_at).toISOString(),
    };
}

export type AnnouncementState = 'draft' | 'scheduled' | 'live' | 'stopped' | 'ended';
export function announcementState(row: Pick<AnnouncementRow, 'status' | 'starts_at' | 'ends_at'>, now = Date.now()): AnnouncementState {
    if (row.status === 'draft') return 'draft';
    if (Date.parse(row.ends_at) <= now) return 'ended';
    if (row.status === 'stopped') return 'stopped';
    return Date.parse(row.starts_at) > now ? 'scheduled' : 'live';
}

export type AnnouncementPilgrimage = { slug: string; title: string; startDate: string; endDate: string; free: number; total: number; status: string; deadline: string | null };
export type AnnouncementProduct = { id: string; name: string; price: number; currency: string; image: string | null; soldOut: boolean };

/** O mesmo prazo da base de dados: vale até ao fim desse dia (UTC). */
export const pilgrimageIsOpen = (item: AnnouncementPilgrimage, now = new Date()) =>
    ['open', 'waitlist'].includes(item.status) && Date.parse(item.startDate) > now.getTime()
    && (!item.deadline || new Date(item.deadline).toISOString().slice(0, 10) >= now.toISOString().slice(0, 10));

/** Porque é que a app não mostraria este aviso, mesmo publicado. */
export function publishProblem(data: AnnouncementInput, pilgrimage: AnnouncementPilgrimage | null, product: AnnouncementProduct | null, now = Date.now()): string | null {
    if (Date.parse(data.endsAt) <= now) return 'A data de fim já passou.';
    if (data.kind === 'pilgrimage' && (!pilgrimage || !pilgrimageIsOpen(pilgrimage, new Date(now)))) return 'As inscrições desta peregrinação já fecharam.';
    if (data.kind === 'book') {
        if (!product) return 'Este livro não está à venda na loja.';
        if (product.soldOut) return 'Este livro está esgotado.';
        if ((data.previousPrice ?? 0) <= product.price) return 'O preço anterior tem de ser maior do que o da loja. Baixe primeiro o preço na loja.';
    }
    return null;
}

/** Igual à app (`tripDates`), para a pré-visualização dizer as mesmas datas. */
export function tripDates(start: string, end: string, language: 'pt' | 'en' | 'es') {
  const from = new Date(start);
  const to = new Date(end);
  const locale = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' }[language];
  const format = (value: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(value);
  const whole = { day: 'numeric', month: 'long', year: 'numeric' } as const;
  const sameYear = from.getUTCFullYear() === to.getUTCFullYear();
  const sameMonth = sameYear && from.getUTCMonth() === to.getUTCMonth();
  if (sameMonth && from.getUTCDate() === to.getUTCDate()) return format(from, whole);
  const first = format(from, sameYear ? { day: 'numeric', month: 'long' } : whole);
  if (language === 'en') return sameMonth ? `${first} – ${to.getUTCDate()}, ${to.getUTCFullYear()}` : `${first} – ${format(to, whole)}`;
  return `${sameMonth ? from.getUTCDate() : first} ${language === 'es' ? 'al' : 'a'} ${format(to, whole)}`;
}
