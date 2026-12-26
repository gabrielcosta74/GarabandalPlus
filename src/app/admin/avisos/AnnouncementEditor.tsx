"use client";

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { getBrowserAccessToken } from '../../../lib/supabase-browser';
import {
    ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_KINDS, ANNOUNCEMENT_LANGUAGES, ANNOUNCEMENT_LIMITS, ANNOUNCEMENT_ROUTES, announcementSchema,
    incompleteTranslations, pilgrimageIsOpen, publishProblem,
    type AnnouncementInput, type AnnouncementLanguage, type AnnouncementPilgrimage, type AnnouncementProduct, type AnnouncementState,
} from '../../../lib/app-announcements';
import AnnouncementPreview from './AnnouncementPreview';
import { announcementApi } from './AnnouncementsBoard';

const field = 'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900';
const input = `${field} h-12`;
const ARROW = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23475569' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E\")";
const POSITIONS = [['top', 'Ver: cima'], ['center', 'Ver: meio'], ['bottom', 'Ver: baixo']] as const;

const toLocal = (iso: string) => {
    const date = new Date(iso);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocal = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toISOString(); };

async function upload(file: File): Promise<{ url: string; width: number | null; height: number | null; pdf: boolean }> {
    const token = await getBrowserAccessToken();
    const form = new FormData();
    form.append('file', file);
    const response = await fetch('/api/admin/announcements/upload', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Não foi possível enviar o ficheiro.');
    return body;
}

const message = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir o pedido.';

export default function AnnouncementEditor({ id, initial, onClose, onSaved, pilgrimages, products, state }: {
    id: string | null;
    initial: AnnouncementInput;
    onClose: () => void;
    onSaved: (id: string, published: boolean) => void;
    pilgrimages: AnnouncementPilgrimage[];
    products: AnnouncementProduct[];
    state: AnnouncementState;
}) {
    const [data, setData] = useState(initial);
    const [language, setLanguage] = useState<AnnouncementLanguage>('pt');
    const [previousPrice, setPreviousPrice] = useState(initial.previousPrice === null ? '' : initial.previousPrice.toFixed(2).replace('.', ','));
    const [busy, setBusy] = useState<null | 'save' | 'publish' | 'test' | 'upload'>(null);
    const savedId = useRef(id);
    const [saved, setSaved] = useState(initial);
    const dirty = data !== saved;
    const set = (patch: Partial<AnnouncementInput>) => setData((current) => ({ ...current, ...patch }));
    const setText = (patch: Partial<AnnouncementInput['texts']['pt']>) => setData((current) => ({ ...current, texts: { ...current.texts, [language]: { ...current.texts[language], ...patch } } }));

    // Um texto comprido não se perde por engano.
    useEffect(() => {
        if (!dirty) return undefined;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const { kind } = data;
    const text = data.texts[language];
    const free = kind === 'special' || kind === 'message';
    const pilgrimage = pilgrimages.find((item) => item.slug === data.pilgrimageSlug) ?? null;
    const product = products.find((item) => item.id === data.productId) ?? null;
    const maxPhotos = kind === 'message' ? ANNOUNCEMENT_LIMITS.photos : kind === 'book' ? 0 : 1;
    const onAir = state === 'live' || state === 'scheduled';
    const untranslated = ANNOUNCEMENT_LANGUAGES.filter(({ value }) => value !== 'pt' && data.languages.includes(value) && !Object.values(data.texts[value]).some(Boolean) && Object.values(data.texts.pt).some(Boolean));

    const save = async (publish: boolean) => {
        const parsed = announcementSchema.safeParse(data);
        const [half] = parsed.success ? incompleteTranslations(parsed.data) : [];
        const problem = !parsed.success ? parsed.error.issues[0]?.message ?? 'Faltam dados no aviso.'
            : half ? `Complete a tradução em ${half === 'en' ? 'inglês' : 'espanhol'} ou deixe-a toda vazia.`
                : publish ? publishProblem(parsed.data, pilgrimage, product) : null;
        if (problem) { toast.error(problem); return null; }
        const result = await announcementApi({ action: 'save', id: savedId.current, data, publish });
        savedId.current = result.id;
        setSaved(data);
        return result.id as string;
    };

    const run = async (kindOfRun: 'save' | 'publish' | 'test') => {
        setBusy(kindOfRun);
        try {
            const publish = kindOfRun === 'publish' || (kindOfRun === 'save' && onAir);
            // Testar um aviso que já está no ar não muda o que as pessoas veem.
            const target = kindOfRun === 'test' && onAir ? savedId.current : await save(publish);
            if (!target) return;
            if (kindOfRun === 'test') {
                await announcementApi({ action: 'test', id: target });
                toast.success(`Abra a app com esta conta nos próximos 30 minutos.${onAir && dirty ? ' Mostra a versão que está no ar, sem as alterações por guardar.' : ''}`);
            } else toast.success(kindOfRun === 'publish' ? 'Aviso publicado.' : 'Guardado.');
            onSaved(target, publish);
        } catch (error) { toast.error(message(error)); } finally { setBusy(null); }
    };

    const addPhotos = async (files: File[]) => {
        setBusy('upload');
        try {
            for (const file of files.slice(0, maxPhotos - data.photos.length)) {
                const photo = await upload(file);
                if (photo.pdf || !photo.width || !photo.height) throw new Error('Escolha uma fotografia.');
                const next = { url: photo.url, width: photo.width, height: photo.height, position: 'center' as const };
                setData((current) => current.photos.some((item) => item.url === next.url) || current.photos.length >= maxPhotos ? current : { ...current, photos: [...current.photos, next] });
            }
        } catch (error) { toast.error(message(error)); } finally { setBusy(null); }
    };

    const addPdf = async (file: File) => {
        setBusy('upload');
        try {
            const result = await upload(file);
            if (!result.pdf) throw new Error('Escolha um PDF.');
            set({ buttonTarget: result.url });
        } catch (error) { toast.error(message(error)); } finally { setBusy(null); }
    };

    return (
        <>
        <button type="button" onClick={() => { if (!dirty || window.confirm('Sair sem guardar as alterações?')) onClose(); }} className="mb-5 inline-flex h-11 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" /> Todos os avisos
        </button>
        <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-5">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{ANNOUNCEMENT_KINDS.find((item) => item.value === kind)?.label}</h2>

                <Panel title="O que mostra">
                    {kind === 'pilgrimage' ? (
                        <Field label="Peregrinação" hint={pilgrimage && !pilgrimageIsOpen(pilgrimage) ? 'As inscrições já fecharam: a app não mostra este aviso.' : pilgrimage ? `${pilgrimage.free} de ${pilgrimage.total} lugares livres. A app lê o número na hora.` : undefined}>
                            <Select value={data.pilgrimageSlug} onChange={(event) => set({ pilgrimageSlug: event.target.value })}>
                                <option value="">Escolher…</option>
                                {pilgrimages.map((item) => <option key={item.slug} value={item.slug}>{item.title}{pilgrimageIsOpen(item) ? '' : ' (inscrições fechadas)'}</option>)}
                            </Select>
                        </Field>
                    ) : null}
                    {kind === 'book' ? (
                        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_170px]">
                            <Field label="Livro" hint={product ? `Preço na loja agora: ${product.price.toFixed(2).replace('.', ',')} €` : undefined}>
                                <Select value={data.productId} onChange={(event) => set({ productId: event.target.value })}>
                                    <option value="">Escolher…</option>
                                    {products.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                                </Select>
                            </Field>
                            <Field label="Preço anterior (€)" hint="O que custava antes de baixar.">
                                <input className={input} inputMode="decimal" value={previousPrice} onChange={(event) => {
                                    setPreviousPrice(event.target.value);
                                    const value = Number(event.target.value.trim().replace(',', '.'));
                                    set({ previousPrice: Number.isFinite(value) && value > 0 ? value : null });
                                }} />
                            </Field>
                        </div>
                    ) : null}

                    {maxPhotos ? (
                        <div>
                            <p className="text-sm font-semibold text-slate-800">{maxPhotos > 1 ? 'Fotografias' : 'Fotografia'}</p>
                            <p className="mt-0.5 text-sm text-slate-600">{kind === 'message' ? 'De nenhuma a cinco. Com mais de uma, a pessoa desliza.' : kind === 'pilgrimage' ? 'Opcional. Sem ela aparece a aldeia de Garabandal.' : 'Ao alto fica melhor.'}</p>
                            <div className="mt-3 flex flex-wrap gap-4">
                                {data.photos.map((photo, index) => (
                                    <div key={photo.url} className="w-36">
                                        <div className="relative">
                                            <img alt={`Fotografia ${index + 1}`} src={photo.url} className="h-28 w-36 rounded-xl object-cover" style={{ objectPosition: photo.position }} />
                                            <button type="button" aria-label={`Tirar a fotografia ${index + 1}`} onClick={() => set({ photos: data.photos.filter((item) => item.url !== photo.url) })}
                                                className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-slate-900/75 text-white"><X className="h-4 w-4" /></button>
                                        </div>
                                        <Select small aria-label={`Parte a mostrar da fotografia ${index + 1}`} value={photo.position}
                                            onChange={(event) => set({ photos: data.photos.map((item) => item.url === photo.url ? { ...item, position: event.target.value as typeof photo.position } : item) })}>
                                            {POSITIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                        </Select>
                                    </div>
                                ))}
                                {data.photos.length < maxPhotos ? (
                                    <label className="grid h-28 w-36 cursor-pointer place-items-center rounded-xl border border-dashed border-slate-400 text-center text-sm font-semibold text-slate-800 focus-within:ring-2 focus-within:ring-slate-900 hover:bg-slate-50">
                                        {busy === 'upload' ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Juntar fotografia'}
                                        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" multiple={maxPhotos > 1} disabled={busy !== null}
                                            onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ''; if (files.length) void addPhotos(files); }} />
                                    </label>
                                ) : null}
                            </div>
                        </div>
                    ) : null}
                </Panel>

                <Panel title="Texto">
                    <div role="group" aria-label="Língua do texto" className="flex flex-wrap gap-2">
                        {ANNOUNCEMENT_LANGUAGES.map((item) => (
                            <button key={item.value} type="button" aria-pressed={language === item.value} onClick={() => setLanguage(item.value)}
                                className={`h-11 rounded-full px-4 text-sm font-semibold ${language === item.value ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{item.label}</button>
                        ))}
                    </div>
                    <Field label="Título" hint={free ? undefined : 'Vazio usa o nome que está no site.'} count={[text.title.length, ANNOUNCEMENT_LIMITS.title]}>
                        <input className={input} maxLength={ANNOUNCEMENT_LIMITS.title} value={text.title} placeholder={kind === 'message' ? 'Opcional' : ''} onChange={(event) => setText({ title: event.target.value })} />
                    </Field>
                    {free ? (
                        <Field label={kind === 'special' ? 'Frase' : 'Mensagem'} hint={kind === 'message' ? 'Linha em branco faz parágrafo. *Asteriscos* fazem negrito.' : undefined}
                            count={[text.message.length, kind === 'special' ? ANNOUNCEMENT_LIMITS.phrase : ANNOUNCEMENT_LIMITS.message]}>
                            <textarea className={`${field} py-3 leading-7`} rows={kind === 'special' ? 2 : 9} placeholder="Opcional" value={text.message}
                                maxLength={kind === 'special' ? ANNOUNCEMENT_LIMITS.phrase : ANNOUNCEMENT_LIMITS.message} onChange={(event) => setText({ message: event.target.value })} />
                        </Field>
                    ) : null}
                    {kind === 'message' ? <Check checked={data.signature} label="Mostrar o nome do Apostolado" onChange={(signature) => set({ signature })} /> : null}
                </Panel>

                <Panel title="Botão">
                    {free ? (
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field label="O que faz">
                                <Select value={data.buttonAction} onChange={(event) => set({ buttonAction: event.target.value as AnnouncementInput['buttonAction'], buttonTarget: '' })}>
                                    {kind === 'message' ? <option value="none">Sem botão</option> : null}
                                    <option value="close">Fecha o aviso</option>
                                    <option value="app">Abre um ecrã da app</option>
                                    <option value="web">Abre o site ou um PDF</option>
                                </Select>
                            </Field>
                            {data.buttonAction === 'none' ? null : <ButtonText text={text.button} onChange={(button) => setText({ button })} />}
                            {data.buttonAction === 'app' ? (
                                <Field label="Ecrã da app">
                                    <Select value={data.buttonTarget} onChange={(event) => set({ buttonTarget: event.target.value })}>
                                        <option value="">Escolher…</option>
                                        {ANNOUNCEMENT_ROUTES.map((route) => <option key={route.value} value={route.value}>{route.label}</option>)}
                                    </Select>
                                </Field>
                            ) : null}
                            {data.buttonAction === 'web' ? (
                                <div className="sm:col-span-2">
                                    <Field label="Endereço" hint="Uma página do site do Apostolado, ou um PDF enviado aqui.">
                                        <input className={input} type="url" placeholder="https://apostoladodegarabandal.com/…" value={data.buttonTarget} onChange={(event) => set({ buttonTarget: event.target.value.trim() })} />
                                    </Field>
                                    <label className="mt-3 inline-flex h-11 cursor-pointer items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 focus-within:ring-2 focus-within:ring-slate-900 hover:bg-slate-50">
                                        {busy === 'upload' ? 'A enviar…' : 'Enviar um PDF'}
                                        <input type="file" className="sr-only" accept="application/pdf" disabled={busy !== null} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void addPdf(file); }} />
                                    </label>
                                </div>
                            ) : null}
                        </div>
                    ) : <ButtonText text={text.button} placeholder={kind === 'book' ? 'Ver o livro' : 'Reservar lugar'} onChange={(button) => setText({ button })} />}
                </Panel>

                <Panel title="Quem vê e quando">
                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="Começa"><input type="datetime-local" className={input} value={toLocal(data.startsAt)} onChange={(event) => { const startsAt = fromLocal(event.target.value); if (startsAt) set({ startsAt }); }} /></Field>
                        <Field label="Acaba"><input type="datetime-local" className={input} value={toLocal(data.endsAt)} onChange={(event) => { const endsAt = fromLocal(event.target.value); if (endsAt) set({ endsAt }); }} /></Field>
                        <Field label="Quem vê">
                            <Select value={data.audience} onChange={(event) => set({ audience: event.target.value as AnnouncementInput['audience'] })}>
                                {ANNOUNCEMENT_AUDIENCES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                            </Select>
                        </Field>
                        <Field label="Repetir">
                            <Select value={data.repeatMode} onChange={(event) => set({ repeatMode: event.target.value as AnnouncementInput['repeatMode'] })}>
                                <option value="once">Aparece uma vez</option>
                                <option value="until_tap">Até tocar no botão (3 dias no máximo)</option>
                            </Select>
                        </Field>
                    </div>
                    {kind === 'special' ? null : (
                        <Field label="Fundo">
                            <Select value={data.theme} onChange={(event) => set({ theme: event.target.value as AnnouncementInput['theme'] })}>
                                <option value="dark">Escuro</option>
                                <option value="light">Claro</option>
                            </Select>
                        </Field>
                    )}
                    <Check checked={data.important} label="Importante" detail="Passa à frente de tudo e aparece mesmo a quem viu outro aviso há menos de 3 dias." onChange={(important) => set({ important })} />
                    <details>
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-slate-800">Mais filtros</summary>
                        <div className="mt-3 grid gap-5 sm:grid-cols-2">
                            <div><p className="text-sm font-semibold text-slate-800">Telemóvel</p>{([['ios', 'iPhone'], ['android', 'Android']] as const).map(([value, label]) => <Check key={value} checked={data.platforms.includes(value)} label={label} onChange={(on) => set({ platforms: on ? [...data.platforms, value] : data.platforms.filter((item) => item !== value) })} />)}</div>
                            <div><p className="text-sm font-semibold text-slate-800">Língua da app</p>{ANNOUNCEMENT_LANGUAGES.map(({ value, label }) => <Check key={value} checked={data.languages.includes(value)} label={label} onChange={(on) => set({ languages: on ? [...data.languages, value] : data.languages.filter((item) => item !== value) })} />)}</div>
                            <Field label="Versão mínima da app"><input className={input} placeholder="Qualquer" value={data.minVersion} onChange={(event) => set({ minVersion: event.target.value.trim() })} /></Field>
                        </div>
                    </details>
                </Panel>

                {untranslated.length ? <p className="text-sm leading-6 text-slate-600">Sem {untranslated.map((item) => item.label.toLowerCase()).join(' nem ')}: essas pessoas leem em português.</p> : null}
                <div className="flex flex-wrap gap-3">
                    {onAir ? (
                        <Main busy={busy === 'save'} disabled={busy !== null} label="Guardar alterações" onClick={() => void run('save')} />
                    ) : <>
                        <Main busy={busy === 'publish'} disabled={busy !== null} label={Date.parse(data.startsAt) > Date.now() ? 'Agendar' : 'Publicar'} onClick={() => void run('publish')} />
                        <Second disabled={busy !== null} label={busy === 'save' ? 'A guardar…' : state === 'draft' ? 'Guardar rascunho' : 'Guardar'} onClick={() => void run('save')} />
                    </>}
                    <Second disabled={busy !== null} icon label={busy === 'test' ? 'A preparar…' : 'Testar no meu telemóvel'} onClick={() => void run('test')} />
                </div>
            </div>
            <div className="justify-self-center xl:sticky xl:top-6"><AnnouncementPreview data={data} language={language} pilgrimage={pilgrimage} product={product} /></div>
        </div>
        </>
    );
}

function Select({ small, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { small?: boolean }) {
    return <select {...props} className={`${small ? 'mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white pl-2.5 text-sm' : input} appearance-none bg-no-repeat pr-9`} style={{ backgroundImage: ARROW, backgroundPosition: `right ${small ? 8 : 12}px center` }} />;
}

function Panel({ children, title }: { children: React.ReactNode; title: string }) {
    return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h3 className="text-lg font-semibold text-slate-900">{title}</h3>{children}</section>;
}

function Field({ children, count, hint, label }: { children: React.ReactNode; count?: [number, number]; hint?: string; label: string }) {
    return (
        <label className="block">
            <span className="flex justify-between gap-3 text-sm font-semibold text-slate-800">{label}{count && count[0] > count[1] * 0.7 ? <span className="font-normal tabular-nums text-slate-600">{count[0]}/{count[1]}</span> : null}</span>
            {children}
            {hint ? <span className="mt-1.5 block text-sm leading-6 text-slate-600">{hint}</span> : null}
        </label>
    );
}

function ButtonText({ onChange, placeholder, text }: { onChange: (value: string) => void; placeholder?: string; text: string }) {
    return <Field label="Texto do botão"><input className={input} maxLength={ANNOUNCEMENT_LIMITS.button} placeholder={placeholder} value={text} onChange={(event) => onChange(event.target.value)} /></Field>;
}

function Check({ checked, detail, label, onChange }: { checked: boolean; detail?: string; label: string; onChange: (value: boolean) => void }) {
    return (
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base text-slate-900">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-slate-900" checked={checked} onChange={(event) => onChange(event.target.checked)} />
            <span>{label}{detail ? <span className="block text-sm leading-6 text-slate-600">{detail}</span> : null}</span>
        </label>
    );
}

function Main({ busy, disabled, label, onClick }: { busy: boolean; disabled: boolean; label: string; onClick: () => void }) {
    return <button type="button" disabled={disabled} onClick={onClick} className="inline-flex h-12 items-center gap-2 rounded-xl bg-slate-900 px-6 text-base font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{label}</button>;
}

function Second({ disabled, icon, label, onClick }: { disabled: boolean; icon?: boolean; label: string; onClick: () => void }) {
    return <button type="button" disabled={disabled} onClick={onClick} className="inline-flex h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-base font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">{icon ? <Smartphone className="h-4 w-4" /> : null}{label}</button>;
}
