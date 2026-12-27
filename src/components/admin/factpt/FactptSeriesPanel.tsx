"use client";

import { useState } from 'react';
import {
    AlertTriangle, ArrowRight, CalendarClock, Check, CheckCircle2, Heart, IdCard, LoaderCircle, Pause, Play, ShoppingBag,
    type LucideIcon,
} from 'lucide-react';

import type { SeriesAction, SeriesOverview, SeriesView } from '../../../lib/factpt/series-store';
import type { FactPtSeriesLetter } from '../../../lib/factpt/types';
import { cn } from '../../../lib/utils';
import { formatCount, formatMoney, TONE_BADGE, TONE_CHIP, TONE_DOT, type Tone } from './ui';

const ICON: Record<FactPtSeriesLetter, LucideIcon> = { D: Heart, Q: IdCard, L: ShoppingBag };
const CARD = 'rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
const BUTTON = 'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const QUIET = 'border border-slate-200/80 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50';
const STRONG = 'bg-slate-900 text-white hover:bg-slate-800';

const invoices = (count: number) => `${formatCount(count)} ${count === 1 ? 'fatura' : 'faturas'}`;

function daysLeft(today: string) {
    const days = Math.round((Date.parse(`${today.slice(0, 4)}-12-31T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    if (days === 0) return 'Param hoje à meia-noite';
    return days === 1 ? 'Falta 1 dia' : `Faltam ${days} dias`;
}

type Heading = { tone: Tone; icon: LucideIcon; title: string; text: string };

/** The most urgent thing to say. Null while everything simply works. */
function headingOf({ series, today }: SeriesOverview): Heading | null {
    const has = (...states: SeriesView['state'][]) => series.some((item) => states.includes(item.state));
    const year = Number(today.slice(0, 4));
    const count = series.reduce((sum, item) => sum + item.waiting.count, 0);
    const amount = series.reduce((sum, item) => sum + item.waiting.amount, 0);
    const queue = count
        ? `${invoices(count)} à espera, no total de ${formatMoney(amount)}. Saem assim que a emissão voltar.`
        : 'Os pagamentos continuam a entrar e as faturas ficam à espera.';
    // What is still waiting at midnight on 31 December is invoiced by hand.
    const yearEnd = `As que não saírem até 31 de dezembro terão de ser feitas à mão.`;

    if (has('wrong', 'stuck')) {
        return { tone: 'rose', icon: AlertTriangle, title: 'Uma série parou e precisa de verificação', text: 'As séries sem problema continuam a emitir.' };
    }
    if (has('stopped')) return { tone: 'amber', icon: Pause, title: `Emissão parada até passar para ${year}`, text: queue };
    if (has('paused')) return { tone: 'amber', icon: Pause, title: 'Emissão em pausa', text: series.some((item) => item.nextYear) ? `${queue} ${yearEnd}` : queue };
    if (has('checking') || series.some((item) => item.state === 'first' && item.waiting.count > 0)) {
        return {
            tone: 'sky', icon: LoaderCircle, title: `${year} ativado, a confirmar os números`,
            text: 'Sai uma fatura de cada série. Quando o número estiver certo, seguem as outras.',
        };
    }
    if (has('scheduled')) {
        const all = series.every((item) => item.state === 'scheduled');
        return {
            tone: 'sky', icon: CalendarClock, title: all ? `Tudo pronto para ${year + 1}` : `Passagem para ${year + 1} a meio`,
            text: `As séries já mudadas recomeçam sozinhas a 1 de janeiro. ${count ? `Já há ${invoices(count)} de ${year} (${formatMoney(amount)}) para fazer à mão` : `Os pagamentos que entrarem até lá terão de ser faturados à mão`}.`,
        };
    }
    if (series.some((item) => item.nextYear)) {
        return {
            tone: 'slate', icon: CalendarClock, title: `Passagem para ${year + 1}`,
            text: `As faturas saem na série ${year} até 31 de dezembro à meia-noite. Depois param sozinhas até mudar as séries. Se algum pagamento de ${year} ficar sem fatura, aparece aqui para a fazer à mão.`,
        };
    }
    return null;
}

/** State of the FACT.pt series: a thin line most of the year, a guided change in January. */
export default function FactptSeriesPanel({
    overview, busy, error, onAction,
}: {
    overview: SeriesOverview;
    busy: boolean;
    error: string | null;
    onAction: (action: SeriesAction) => void;
}) {
    const { series, today } = overview;
    const [picked, setPicked] = useState<FactPtSeriesLetter[]>([]);
    const [early, setEarly] = useState(false);

    const year = Number(today.slice(0, 4));
    const heading = headingOf(overview);
    const stopped = series.some((item) => item.state === 'stopped');
    const changeable = series.filter((item) => item.nextYear);
    // In December the change is offered, never pushed: it stops the emission at once.
    const choosing = changeable.length > 0 && (stopped || early);
    const chosen = picked.filter((letter) => changeable.some((item) => item.letter === letter));
    const target = changeable[0]?.nextYear;
    const paused = Boolean(overview.pausedAt);
    const canPause = series.some((item) => ['on', 'first', 'checking'].includes(item.state));

    const pauseButton = (paused || canPause) && (
        <button
            type="button"
            disabled={busy}
            onClick={() => onAction({ action: paused ? 'resume' : 'pause' })}
            className={cn(BUTTON, paused ? STRONG : QUIET)}
        >
            {paused
                ? <Play className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
                : <Pause className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />}
            {paused ? 'Retomar' : 'Pausar'}
        </button>
    );
    const problem = error && <p className="text-[14px] font-medium text-rose-700" role="alert">{error}</p>;

    if (!heading) {
        return (
            <section className={cn(CARD, 'flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3.5')} aria-label="Séries de faturação">
                <p className="flex items-center gap-2.5 text-[15px] font-semibold text-slate-900">
                    <span className={cn('h-2 w-2 rounded-full ring-4 ring-emerald-100', TONE_DOT.emerald)} aria-hidden="true" />
                    Emissão ligada
                </p>
                <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13.5px] text-slate-500">
                    {series.map((item) => (
                        <li key={item.letter}>
                            {item.label}{' '}
                            <span className="font-semibold text-slate-800 tabular-nums">
                                {item.year}{item.letter}{item.lastNumber ? `/${item.lastNumber}` : ''}
                            </span>
                            {item.state === 'first' && ' · por estrear'}
                        </li>
                    ))}
                </ul>
                <div className="ml-auto flex items-center gap-3">{problem}{pauseButton}</div>
            </section>
        );
    }

    const HeadingIcon = heading.icon;
    return (
        <section className={cn(CARD, 'overflow-hidden')} aria-label="Séries de faturação">
            <header className="flex flex-wrap items-start gap-4 px-5 py-5">
                <span className={cn('flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ring-1 ring-inset', TONE_CHIP[heading.tone])}>
                    <HeadingIcon className={cn('h-5 w-5', heading.icon === LoaderCircle && 'animate-spin motion-reduce:animate-none')} strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 basis-64">
                    <h2 className="text-[18px] font-bold tracking-tight text-slate-900">{heading.title}</h2>
                    <p className="mt-1 max-w-[62ch] text-[14.5px] leading-relaxed text-slate-600">{heading.text}</p>
                </div>
                <div className="flex items-center gap-3 max-sm:w-full max-sm:pl-[60px]">
                    {!stopped && !paused && changeable.length > 0 && (
                        <span className="text-[13.5px] font-semibold text-slate-500 tabular-nums">
                            {daysLeft(today)}
                        </span>
                    )}
                    {pauseButton}
                </div>
            </header>

            {choosing && (
                <ol className="grid gap-x-8 gap-y-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-[14px] text-slate-700 sm:grid-cols-2">
                    <Instruction n={1}>Na FACT.pt, ligue a chave API de cada série à série de {target}.</Instruction>
                    <Instruction n={2}>Marque aqui as que já mudou e carregue em «Ativar {target}».</Instruction>
                </ol>
            )}

            <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {series.map((item) => (
                    <SeriesRow
                        key={item.letter}
                        item={item}
                        busy={busy}
                        checked={choosing && item.nextYear ? chosen.includes(item.letter) : null}
                        onCheck={(checked) => setPicked((current) => (checked
                            ? [...current, item.letter]
                            : current.filter((letter) => letter !== item.letter)))}
                        canUndo={item.year === year + 1}
                        onAction={onAction}
                    />
                ))}
            </ul>

            {(changeable.length > 0 || problem) && (
                <footer className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-slate-100 px-5 py-4">
                    {problem}
                    {choosing ? (
                        <>
                            <p className="min-w-0 flex-1 basis-64 text-[13.5px] leading-relaxed text-slate-500">
                                {stopped
                                    ? 'Sai primeiro uma fatura de cada série, para confirmar o número. Uma fatura emitida não se apaga.'
                                    : `As séries que ativar param já. Os pagamentos que entrarem até à meia-noite de 31 terão de ser faturados à mão. Para evitar isso, mude as séries só a 1 de janeiro.`}
                            </p>
                            {!stopped && (
                                <button type="button" className={cn(BUTTON, QUIET)} disabled={busy} onClick={() => { setEarly(false); setPicked([]); }}>
                                    Cancelar
                                </button>
                            )}
                            <button
                                type="button"
                                className={cn(BUTTON, STRONG, 'max-sm:w-full')}
                                disabled={busy || chosen.length === 0}
                                onClick={() => { onAction({ action: 'activate', letters: chosen }); setPicked([]); }}
                            >
                                {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                                Ativar {target}
                            </button>
                        </>
                    ) : changeable.length > 0 && (
                        <button type="button" className={cn(BUTTON, QUIET, 'ml-auto max-sm:w-full')} disabled={busy} onClick={() => setEarly(true)}>
                            Já mudei as séries na FACT.pt
                        </button>
                    )}
                </footer>
            )}
        </section>
    );
}

function Instruction({ n, children }: { n: number; children: React.ReactNode }) {
    return (
        <li className="flex gap-2.5">
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-slate-900 text-[12.5px] font-bold text-white" aria-hidden="true">{n}</span>
            <span className="pt-0.5 leading-relaxed">{children}</span>
        </li>
    );
}

const STATE: Record<SeriesView['state'], { tone: Tone; label: string }> = {
    on: { tone: 'emerald', label: 'A emitir' },
    paused: { tone: 'amber', label: 'Em pausa' },
    stopped: { tone: 'amber', label: 'Parada' },
    scheduled: { tone: 'sky', label: 'Começa a 1 de janeiro' },
    first: { tone: 'sky', label: 'À espera da 1.ª fatura' },
    checking: { tone: 'sky', label: 'A confirmar o número' },
    stuck: { tone: 'amber', label: 'Por confirmar' },
    wrong: { tone: 'rose', label: 'Série errada' },
};

function SeriesRow({
    item, busy, checked, onCheck, canUndo, onAction,
}: {
    item: SeriesView;
    busy: boolean;
    /** Null when this series is not being changed. */
    checked: boolean | null;
    onCheck: (checked: boolean) => void;
    canUndo: boolean;
    onAction: (action: SeriesAction) => void;
}) {
    const Icon = ICON[item.letter];
    const code = `${item.year}${item.letter}`;
    const state = STATE[item.state];
    const details = [
        item.lastNumber ? `Última: ${code}/${item.lastNumber}` : null,
        item.waiting.count > 0 ? `${invoices(item.waiting.count)} à espera · ${formatMoney(item.waiting.amount)}` : null,
    ].filter(Boolean).join(' · ');

    const Wrapper = (checked === null ? 'div' : 'label') as 'label';
    return (
        <li>
            <Wrapper className={cn(
                'flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4',
                checked !== null && 'cursor-pointer transition-colors hover:bg-slate-50/80 has-[:focus-visible]:bg-slate-50',
            )}>
                <span className={cn('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ring-1 ring-inset', TONE_CHIP.slate)}>
                    <Icon className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 basis-48">
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[15px] font-semibold text-slate-900">
                        {item.label}
                        <span className="inline-flex items-center gap-1.5 text-[14px] text-slate-500 tabular-nums">
                            {code}
                            {checked !== null && item.nextYear && (
                                <>
                                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-label="passa a" />
                                    <span className="text-slate-900">{item.nextYear}{item.letter}</span>
                                </>
                            )}
                        </span>
                    </span>
                    {details && <span className="mt-0.5 block text-[13.5px] text-slate-500 tabular-nums">{details}</span>}
                </span>

                {checked === null ? (
                    <span className="flex items-center gap-3 max-sm:w-full max-sm:pl-14">
                        <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12.5px] font-semibold ring-1 ring-inset', TONE_BADGE[state.tone])}>
                            {item.state === 'on' && <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />}
                            {item.state === 'checking' && <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                            {state.label}
                        </span>
                        {item.state === 'scheduled' && canUndo && (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => onAction({ action: 'undo', letters: [item.letter] })}
                                className="text-[13.5px] font-semibold text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline disabled:opacity-50"
                            >
                                Anular
                            </button>
                        )}
                    </span>
                ) : (
                    <span className="flex items-center gap-2.5 text-[14px] font-medium text-slate-700 max-sm:w-full max-sm:pl-14">
                        <input
                            type="checkbox"
                            className="peer sr-only"
                            checked={checked}
                            disabled={busy}
                            onChange={(event) => onCheck(event.target.checked)}
                        />
                        <span aria-hidden="true" className={cn(
                            'flex h-6 w-6 items-center justify-center rounded-lg border transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-slate-200',
                            checked ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-transparent',
                        )}>
                            <Check className="h-4 w-4" strokeWidth={3} />
                        </span>
                        Já mudei na FACT.pt
                    </span>
                )}
            </Wrapper>

            {(item.state === 'wrong' || item.state === 'stuck') && (
                <div className={cn('mx-5 mb-4 rounded-xl px-4 py-3.5 text-[14px] leading-relaxed', item.state === 'wrong' ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-900')}>
                    <p>
                        {item.state === 'wrong' ? (
                            <>
                                A <strong>{item.problemNumber}</strong> devia ter saído na série {code}. O cliente não a recebeu.
                                Corrija a série ligada à chave na FACT.pt e trate lá dessa fatura.
                            </>
                        ) : (
                            <>A primeira fatura da série {code} pode ter saído, mas não foi possível ler o número. Veja na FACT.pt em que série ficou.</>
                        )}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2.5">
                        {item.state === 'stuck' && (
                            <button type="button" className={cn(BUTTON, STRONG)} disabled={busy} onClick={() => onAction({ action: 'confirm', letter: item.letter })}>
                                Está na série {code}: continuar
                            </button>
                        )}
                        <button type="button" className={cn(BUTTON, item.state === 'wrong' ? STRONG : QUIET)} disabled={busy} onClick={() => onAction({ action: 'retry', letter: item.letter })}>
                            {item.state === 'wrong' ? 'Já corrigi: tentar com a seguinte' : 'Não saiu: tentar com a seguinte'}
                        </button>
                    </div>
                </div>
            )}
        </li>
    );
}
