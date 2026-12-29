"use client";
import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  CreditCard,
  Clock3,
  FileWarning,
  Hourglass,
  PackageOpen,
  PenLine,
  ReceiptText,
  Repeat,
  Truck,
  UserRoundX,
  type LucideIcon,
} from "lucide-react";
import {
  money,
  type AttentionItem,
  type OperationsData,
  type TaskGroup,
} from "../../../lib/admin-dashboard/model";
import { Drawer } from "./Drawer";
import { dayLabel, numberLabel } from "./format";
import s from "./dashboard.module.css";

type Kind = {
  icon: LucideIcon;
  /** Title for two or more, after the number. */
  many: string;
  hint: string;
  href: string;
  all: string;
};
const kinds: Record<TaskGroup, Kind> = {
  receipts: {
    icon: ReceiptText,
    many: "comprovativos por validar",
    hint: "Confirma que o dinheiro entrou antes de validar.",
    href: "/admin/transacoes",
    all: "Abrir transações",
  },
  shipping: {
    icon: Truck,
    many: "encomendas por enviar",
    hint: "Já estão pagas.",
    href: "/admin/encomendas",
    all: "Abrir encomendas",
  },
  failed: {
    icon: CreditCard,
    many: "pagamentos que falharam",
    hint: "O pagamento não passou e a pessoa não voltou a tentar.",
    href: "/admin/transacoes",
    all: "Abrir transações",
  },
  overdue: {
    icon: Clock3,
    many: "reservas em atraso",
    hint: "O prazo para pagar já passou.",
    href: "/admin/peregrinacoes",
    all: "Abrir peregrinações",
  },
  monthly: {
    icon: Repeat,
    many: "donativos mensais por cobrar",
    hint: "A última cobrança não passou.",
    href: "/admin/doacoes?ver=mensais",
    all: "Abrir donativos",
  },
  renewals: {
    icon: Hourglass,
    many: "datas de renovação",
    hint: "Quem não renovar até essa data fica com a quota vencida.",
    href: "/admin/membros",
    all: "Ver membros",
  },
  invoices: {
    icon: FileWarning,
    many: "faturas com problema",
    hint: "Vê o motivo antes de repetir a emissão.",
    href: "/admin/faturacao",
    all: "Abrir faturação",
  },
  members: {
    icon: UserRoundX,
    many: "quotas vencidas",
    hint: "A data de renovação já passou.",
    href: "/admin/membros",
    all: "Ver membros",
  },
  leads: {
    icon: PenLine,
    many: "inscrições a meio",
    hint: "Deixaram o email, mas não chegaram ao fim. Últimos 14 dias.",
    href: "/admin/peregrinacoes",
    all: "Abrir peregrinações",
  },
  stock: {
    icon: PackageOpen,
    many: "produtos com pouco stock",
    hint: "Têm menos de 10 unidades.",
    href: "/admin/loja",
    all: "Abrir loja",
  },
};

type Row = {
  id: string;
  group: TaskGroup;
  title: string;
  detail: string;
  amount?: number;
  since?: string;
  items: AttentionItem[];
  count: number;
};
/** One line for each kind of problem, so twenty invoices never hide a receipt. */
export function attentionRows(data: OperationsData): Row[] {
  const groups = new Map<TaskGroup, AttentionItem[]>();
  for (const task of data.tasks)
    groups.set(task.group, [...(groups.get(task.group) || []), task]);
  return [...groups].flatMap(([group, items]): Row[] => {
    const count = data.counts[group] ?? items.length;
    if (group === "renewals" || count === 1)
      return items.map((item) => ({
        ...item,
        items: [item],
        count: 1,
      }));
    const names = [...new Set(items.map((item) => item.title))];
    const rest = count - Math.min(2, names.length);
    return [
      {
        id: group,
        group,
        title: `${numberLabel(count)} ${kinds[group].many}`,
        detail:
          names.slice(0, 2).join(", ") + (rest > 0 ? ` e mais ${rest}` : ""),
        // A partial sum would be a wrong number.
        amount:
          count === items.length && items.every((item) => item.amount != null)
            ? items.reduce((sum, item) => sum + item.amount!, 0)
            : undefined,
        since: items[0].since,
        items,
        count,
      },
    ];
  });
}

/** The people or things behind a number, each with its way out. */
export function Cases({
  items,
  count,
  hint,
  href,
  all,
}: {
  items: AttentionItem[];
  count: number;
  hint: string;
  href: string;
  all: string;
}) {
  return (
    <>
      <p className={s.hint}>{hint}</p>
      <ul className={s.cases}>
        {items.map((item) => (
          <li key={item.id}>
            <div>
              <strong>{item.title}</strong>
              {item.amount != null && <strong>{money(item.amount)}</strong>}
            </div>
            <small>
              {item.detail}
              {item.since && ` · ${dayLabel(item.since)}`}
            </small>
            {item.note && <p>{item.note}</p>}
            <div className={s.caseActions}>
              <Link href={item.href} prefetch={false} className={s.primary}>
                {item.action}
              </Link>
              {item.email && (
                <a href={`mailto:${item.email}`} className={s.secondary}>
                  Escrever email
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      {count > items.length && (
        <Link href={href} className={s.more}>
          {all} para ver os {numberLabel(count)}
        </Link>
      )}
    </>
  );
}

/** Overdue bookings and invoices have their own place on the page. */
const elsewhere: TaskGroup[] = ["overdue", "invoices"];

export function Attention({
  data,
  failed,
}: {
  data?: OperationsData;
  failed: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const still = useReducedMotion();
  const rows = data
    ? attentionRows(data).filter((row) => !elsewhere.includes(row.group))
    : [];
  const open = rows.find((row) => row.id === openId);
  // A source that did not answer must not look like "nothing to do".
  const unsure = failed || !!data?.errors.length;
  if (!data && !failed) return null;
  return (
    <section className={s.other} aria-labelledby="attention">
      <div className={s.heading}>
        <h2 id="attention">Também por tratar</h2>
      </div>
      <ul>
        <AnimatePresence initial={false}>
          {rows.map((row) => {
            const { icon: Icon } = kinds[row.group];
            return (
              <motion.li
                key={row.id}
                layout={still ? false : "position"}
                exit={still ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <button
                  type="button"
                  className={s.line}
                  onClick={() => setOpenId(row.id)}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span className={s.who}>
                    <strong>{row.title}</strong>
                    <span>{row.detail}</span>
                  </span>
                  {row.amount != null && (
                    <span className={s.sum}>
                      <strong>{money(row.amount)}</strong>
                    </span>
                  )}
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {!rows.length &&
        (unsure ? (
          <p className={s.empty}>Não foi possível confirmar se falta algo.</p>
        ) : (
          <p className={s.clear}>
            <Check size={18} strokeWidth={2.4} />
            Mais nada por tratar
          </p>
        ))}
      <Drawer
        open={!!open}
        onClose={() => setOpenId(null)}
        title={open?.title || ""}
      >
        {open && (
          <Cases
            items={open.items}
            count={open.count}
            hint={kinds[open.group].hint}
            href={kinds[open.group].href}
            all={kinds[open.group].all}
          />
        )}
      </Drawer>
    </section>
  );
}
