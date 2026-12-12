import {
  ArrowDownRight,
  ArrowUpRight,
  ArrowRight,
  Activity,
  CalendarCheck,
  Sparkles,
  Repeat2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { fmt, shortDay } from "./primitives";
import { Empty } from "./app-dashboard-ui";
import styles from "./app-analytics.module.css";

export type Week = {
  since: string;
  active: number;
  fresh: number;
  activated: number;
  praying: number;
  habit: number;
  prayers: number;
  eligible: number;
  returned: number;
};
export type Weeks = [Week, Week];
type Target = "features" | "growth" | "retention" | "prayers";
const percentage = (n: number, d: number) => (d ? (n * 100) / d : null);

function Indicator({
  name,
  icon: Icon,
  current,
  previous,
  description,
  rate,
  onClick,
}: {
  name: string;
  icon: LucideIcon;
  current: number | null;
  previous: number | null;
  description: string;
  rate?: boolean;
  onClick: () => void;
}) {
  const delta =
    current === null || previous === null
      ? null
      : rate
        ? current - previous
        : percentage(current - previous, previous);
  const value = delta === null ? null : Math.round(delta * 10) / 10;
  return (
    <button className={styles.indicator} onClick={onClick}>
      <span className={styles.kpiTitle}>
        <Icon size={16} />
        {name}
        <ArrowRight size={14} />
      </span>
      <span className={styles.valueRow}>
        <strong>
          {current === null
            ? "—"
            : fmt(current, rate ? 1 : 0) + (rate ? "%" : "")}
        </strong>
        {value !== null && (
          <span className={styles.delta} data-sign={Math.sign(value)}>
            <span className="sr-only">
              {value < 0
                ? "Descida de "
                : value > 0
                  ? "Subida de "
                  : "Sem variação "}
            </span>
            {value > 0 ? (
              <ArrowUpRight size={13} />
            ) : value < 0 ? (
              <ArrowDownRight size={13} />
            ) : null}
            {fmt(Math.abs(value), 1)}
            {rate ? " pp" : "%"}
          </span>
        )}
      </span>
      <span className={styles.caption}>{description}</span>
    </button>
  );
}

export function WeekView({
  weeks,
  error,
  go,
}: {
  weeks?: Weeks;
  error?: boolean;
  go: (v: Target) => void;
}) {
  if (error)
    return (
      <Empty>
        Não foi possível calcular a semana. Atualize para tentar de novo.
      </Empty>
    );
  if (!weeks)
    return (
      <div className={styles.weekLoading} role="status">
        A comparar os últimos 14 dias…
      </div>
    );
  const [now, prev] = weeks;
  const end = (day: string) =>
    new Date(Date.parse(day + "T12:00Z") + 6 * 86400000)
      .toISOString()
      .slice(0, 10);
  return (
    <section aria-label="Comparação semanal">
      <div className={styles.sectionHead}>
        <h3>Últimos 7 dias completos</h3>
        <span>
          {shortDay(now.since)} – {shortDay(end(now.since))} <b>vs.</b>{" "}
          {shortDay(prev.since)} – {shortDay(end(prev.since))}
        </span>
      </div>
      <div className={styles.kpis}>
        <Indicator
          name="Aparelhos ativos"
          icon={Activity}
          current={now.active}
          previous={prev.active}
          description={fmt(now.praying) + " com orações concluídas"}
          onClick={() => go("features")}
        />
        <Indicator
          name="Primeira atividade"
          icon={Users}
          current={now.fresh}
          previous={prev.fresh}
          description="Aparelhos vistos pela primeira vez"
          onClick={() => go("growth")}
        />
        <Indicator
          name="Ativação"
          icon={Sparkles}
          rate
          current={percentage(now.activated, now.fresh)}
          previous={percentage(prev.activated, prev.fresh)}
          description={
            fmt(now.activated) +
            " de " +
            fmt(now.fresh) +
            " rezaram no dia inicial"
          }
          onClick={() => go("retention")}
        />
        <Indicator
          name="Regresso no dia 7"
          icon={Repeat2}
          rate
          current={percentage(now.returned, now.eligible)}
          previous={percentage(prev.returned, prev.eligible)}
          description={
            fmt(now.returned) + " de " + fmt(now.eligible) + " elegíveis"
          }
          onClick={() => go("retention")}
        />
        <Indicator
          name="Hábito de oração"
          icon={CalendarCheck}
          current={now.habit}
          previous={prev.habit}
          description="Rezaram em 3 ou mais dias"
          onClick={() => go("prayers")}
        />
      </div>
      <p className={styles.weekNote}>
        Ativação e regresso usam os filtros do primeiro dia. O dia 7 mede quem
        podia voltar nessa data. Variações de taxas em pontos percentuais.
      </p>
    </section>
  );
}

export function Signals({
  weeks,
  go,
}: {
  weeks?: Weeks;
  go: (v: Target) => void;
}) {
  if (!weeks) return <Empty>Sem comparação disponível.</Empty>;
  const [a, b] = weeks;
  const known = a.active - a.fresh,
    previousKnown = b.active - b.fresh;
  const gains = a.fresh - b.fresh,
    returns = known - previousKnown;
  const change = (x: number) =>
    x === 0
      ? "o mesmo número de"
      : (x < 0 ? "menos " : "mais ") + fmt(Math.abs(x));
  const action = (title: string, detail: string, view: Target) => (
    <button onClick={() => go(view)} className={styles.signal}>
      <strong>
        {title}
        <ArrowRight size={16} />
      </strong>
      <span>{detail}</span>
    </button>
  );
  return (
    <div className={styles.signals}>
      {action(
        "De onde vem a variação?",
        "Houve " +
          change(gains) +
          " aparelhos novos e " +
          change(returns) +
          " aparelhos já conhecidos. Consulte as origens das visitas.",
        "growth",
      )}
      {action(
        "Primeiro dia",
        a.fresh
          ? fmt(a.fresh - a.activated) +
              " de " +
              fmt(a.fresh) +
              " aparelhos novos não registaram uma oração concluída. Veja os passos da introdução."
          : "Sem novos aparelhos para estes filtros. Reveja o período e a plataforma.",
        "retention",
      )}
      {action(
        "Frequência de oração",
        a.praying
          ? fmt(a.prayers) +
              " conclusões em " +
              fmt(a.praying) +
              " aparelhos. " +
              fmt(a.praying - a.habit) +
              " rezaram apenas um ou dois dias. Consulte as saídas por oração."
          : "Sem conclusões nesta semana. Consulte os inícios e saídas.",
        "prayers",
      )}
    </div>
  );
}
