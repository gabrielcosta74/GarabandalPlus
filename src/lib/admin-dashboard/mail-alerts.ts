import type { Activity } from "./activity";

/** O que o admin precisa de saber da caixa: quantos por ler e quem escreveu há pouco. */
export type MailNews = {
  /** Hora do servidor em que se foi ver. */
  at: string;
  unseen: number;
  /** Por ler, dos últimos dias, só de pessoas (sem newsletters nem automáticos). */
  messages: NewMail[];
};
export type NewMail = {
  uid: number;
  name: string;
  address: string;
  subject: string;
  date: string;
  photo?: string;
};
export type MailWatch = { since: number; seen: Set<number> };

// Folga entre o relógio do Zoho e o nosso.
const CLOCK_SLACK_MS = 2 * 60_000;

/**
 * Emails que chegaram desde que o admin foi aberto. A primeira resposta é o
 * ponto de partida. Um email que se volta a marcar como não lido não é novo.
 */
export function mailArrivals(watch: MailWatch | undefined, news: MailNews) {
  if (!watch)
    return {
      watch: {
        since: Date.parse(news.at) - CLOCK_SLACK_MS,
        seen: new Set(news.messages.map((m) => m.uid)),
      },
      arrived: [],
    };
  const arrived = news.messages.filter(
    (m) => !watch.seen.has(m.uid) && Date.parse(m.date) >= watch.since,
  );
  return {
    watch: {
      ...watch,
      seen: new Set([...watch.seen, ...news.messages.map((m) => m.uid)]),
    },
    arrived,
  };
}

/** Um aviso só, mesmo que cheguem vários ao mesmo tempo. */
export function mailNotice(mails: NewMail[]): Activity {
  const [first] = mails;
  const names = [...new Set(mails.map((m) => m.name || m.address))];
  const rest = names.length - 2;
  const one = mails.length === 1;
  return {
    id: `mail:${mails.map((m) => m.uid).join("-")}`,
    type: "email",
    title: one ? names[0] : `${mails.length} emails novos`,
    detail: one
      ? first.subject
      : rest > 0
        ? `${names.slice(0, 2).join(", ")} e mais ${rest}`
        : names.join(" e "),
    date: first.date,
    href: one ? `/admin/email?uid=${first.uid}` : "/admin/email",
    person: one ? first : undefined,
    paid: false,
    unread: true,
  };
}
