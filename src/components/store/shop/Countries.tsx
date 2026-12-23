/* eslint-disable @next/next/no-img-element -- bandeiras em SVG, o otimizador não as altera */
type Country = 'pt' | 'br';

export function Flag({ country }: { country: Country }) {
    return <img src={`/flags/${country}.svg`} alt="" width={27} height={18} className="h-[18px] w-[27px] shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgba(15,27,51,0.12)]" />;
}

/** Países onde o livro em papel é entregue, com a bandeira ao lado do nome. */
export default function Countries({ names }: { names: Record<Country, string> }) {
    return (
        <span className="inline-flex flex-wrap items-center gap-x-5 gap-y-1.5">
            {(['pt', 'br'] as const).map((country) => (
                <span key={country} className="inline-flex items-center gap-2 whitespace-nowrap"><Flag country={country} />{names[country]}</span>
            ))}
        </span>
    );
}
