import { useSiteLocale } from '../../../contexts/LocaleContext';
import Image from 'next/image';
import { readQuota, type QuotaMember } from '../../../lib/quota-view';
import { isHonoraryType } from '../../../lib/membership-status';
import s from './quota.module.css';

/** O cartão de membro: diz quem é, o número e até quando está em dia. */
export function QuotaCard({ isEn, member, now }: {
    isEn: boolean;
    member: QuotaMember & { nome?: string | null; data_adesao?: string | null };
    now?: Date;
}) {
    const isEs = useSiteLocale().locale === 'es';
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    const { kind, due } = readQuota(member, now);
    const name = member.nome?.trim() || t('Membro', 'Member', 'Miembro');
    const number = member.numero_socio ? String(member.numero_socio) : null;
    const since = member.data_adesao ? String(new Date(member.data_adesao).getUTCFullYear()) : null;
    const until = due && kind !== 'founder'
        ? due.toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
        : null;
    const status = kind === 'founder' ? isHonoraryType(member.tipo_subscricao) ? t('Honorífico', 'Honorary', 'Honorífico') : t('Fundador', 'Founder', 'Fundador') : kind === 'late' ? t('Em atraso', 'Overdue', 'Pendiente') : kind === 'first' ? t('Por ativar', 'Not active yet', 'Pendiente de activación') : t('Em dia', 'Up to date', 'Al día');
    const facts = [
        number && [t('Membro n.º', 'Member no.', 'Miembro n.º'), number],
        since && [t('Desde', 'Since', 'Desde'), since],
        until && [kind === 'late' ? t('Venceu', 'Expired', 'Venció') : t('Válida até', 'Valid until', 'Válida hasta'), until],
    ].filter(Boolean) as [string, string][];

    return (
        <div className={s.card} data-kind={kind}>
            <Image src="/images/nossasenhoragarabandal.jpg" alt="" fill sizes="(max-width: 640px) 60vw, 300px" className={s.art} priority />
            <div className={s.cardTop}>
                <p>Apostolado<br />de Garabandal</p>
            </div>
            <div>
                <span className={s.status}><i aria-hidden="true" />{status}</span>
                <p className={s.holder}>{name}</p>
                {facts.length > 0 && (
                    <dl className={s.facts}>
                        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                    </dl>
                )}
            </div>
        </div>
    );
}
