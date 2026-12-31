import {
  Church,
  ChartPie,
  ClipboardList,
  CreditCard,
  Globe,
  HandHeart,
  Landmark,
  LayoutDashboard,
  Mail,
  Megaphone,
  Package,
  Plane,
  ReceiptText,
  Settings,
  ShoppingBag,
  Smartphone,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type MenuCounts = {
  orders: number;
  members: number;
  bookings: number;
  factpt: number;
  emails: number;
};
export type MenuPage = {
  label: string;
  href: string;
  /** Opens in its own browser tab. */
  newTab?: boolean;
  count?: keyof MenuCounts;
  /** Other words people search for. */
  also?: string;
};
export type MenuEntry = {
  label: string;
  icon: LucideIcon;
  /** Without an address, the entry only opens its pages. */
  href?: string;
  count?: keyof MenuCounts;
  also?: string;
  pages?: MenuPage[];
};
export type MenuSection = { label?: string; entries: MenuEntry[] };

export const MENU: MenuSection[] = [
  {
    entries: [
      { label: "Dashboard", icon: LayoutDashboard, href: "/admin/dashboard", also: "início" },
      { label: "Peregrinações", icon: Plane, href: "/admin/peregrinacoes", count: "bookings", also: "viagens reservas" },
      { label: "Encomendas", icon: Package, href: "/admin/encomendas", count: "orders", also: "envios" },
      {
        label: "Membros",
        icon: UsersRound,
        href: "/admin/membros",
        count: "members",
        also: "quotas",
        pages: [
          { label: "Atividade", href: "/admin/membros/atividade" },
          { label: "Convites", href: "/admin/convites" },
          { label: "Voluntariado", href: "/admin/membros/voluntariado" },
          { label: "Casa do Apostolado", href: "/admin/casa" },
          { label: "Documentação privada", href: "/admin/membros/documentacao" },
        ],
      },
      {
        label: "Loja e stock",
        icon: ShoppingBag,
        href: "/admin/loja",
        also: "produtos livros",
        pages: [{ label: "Leilão", href: "/admin/leilao" }],
      },
    ],
  },
  {
    label: "Finanças",
    entries: [
      { label: "Transações", icon: CreditCard, href: "/admin/transacoes", also: "pagamentos" },
      { label: "Contabilidade", icon: Landmark, href: "/admin/contabilidade", also: "banco montepio" },
      { label: "Faturação", icon: ReceiptText, href: "/admin/faturacao", count: "factpt", also: "faturas recibos fact.pt" },
      { label: "Doações", icon: HandHeart, href: "/admin/doacoes", also: "donativos" },
      { label: "Análise", icon: ChartPie, href: "/admin/financas", also: "financeira previsão" },
    ],
  },
  {
    label: "Mais",
    entries: [
      {
        label: "Inscrições",
        icon: ClipboardList,
        also: "leads",
        pages: [
          { label: "Leads e inscrições", href: "/admin/leads" },
          { label: "Interessados (novembro)", href: "/admin/leads/interessados" },
          { label: "Acesso antecipado 2027", href: "/admin/leads/acesso-antecipado", also: "outubro" },
        ],
      },
      {
        label: "Emails",
        icon: Mail,
        count: "emails",
        pages: [
          { label: "Email geral", href: "/admin/email", count: "emails", also: "caixa de entrada" },
          { label: "Emails do sistema", href: "/admin/emails" },
          { label: "Emails enviados", href: "/admin/notificacoes-email", also: "atividade" },
        ],
      },
      {
        label: "Marketing",
        icon: Megaphone,
        pages: [
          { label: "Campanhas", href: "/admin/marketing", newTab: true, also: "plataforma platform newsletter" },
          { label: "Conversão do site", href: "/admin/conversao" },
          { label: "Search Console", href: "/admin/search-console", also: "google" },
        ],
      },
      {
        label: "Site",
        icon: Globe,
        also: "cms",
        pages: [
          { label: "Resumo", href: "/admin/cms", also: "dashboard" },
          { label: "Páginas", href: "/admin/cms/pages" },
          { label: "Artigos", href: "/admin/cms/posts" },
          { label: "Categorias", href: "/admin/cms/categories" },
          { label: "Conteúdo global", href: "/admin/conteudo" },
          { label: "Assistente IA", href: "/admin/chat-kb", also: "chat base de conhecimento" },
        ],
      },
      {
        label: "App",
        icon: Smartphone,
        pages: [
          { label: "Utilização", href: "/admin/app-metrics", also: "análise métricas" },
          { label: "Notificações push", href: "/admin/push-notifications" },
          { label: "Avisos", href: "/admin/avisos" },
        ],
      },
      {
        label: "Espiritualidade",
        icon: Church,
        pages: [
          { label: "Novenas", href: "/admin/novenas" },
          { label: "Orações", href: "/admin/prayers" },
          { label: "Intenções", href: "/admin/intentions" },
          { label: "Salas de oração", href: "/admin/salas" },
          { label: "Padres", href: "/admin/padres" },
          { label: "Cursos e vídeos", href: "/admin/academy" },
          { label: "Eventos online", href: "/admin/events" },
          { label: "Moderação", href: "/admin/moderacao" },
        ],
      },
      {
        label: "Sistema",
        icon: Settings,
        pages: [
          { label: "Definições", href: "/admin/configuracoes", also: "configurações" },
          { label: "Relatórios", href: "/admin/relatorios" },
          { label: "Registos", href: "/admin/logs", also: "audit logs" },
        ],
      },
    ],
  },
];

const entries = MENU.flatMap((section) => section.entries);
const pages = entries.flatMap((entry) => [
  ...(entry.href ? [{ label: entry.label, href: entry.href, also: entry.also, entry }] : []),
  ...(entry.pages || []).map((page) => ({ ...page, entry })),
]);

/** The most specific menu page, so that detail pages keep their place marked. */
export function currentPage(pathname: string | null): string | null {
  return (
    pages
      .map((page) => page.href)
      .filter((href) => pathname === href || pathname?.startsWith(`${href}/`))
      .sort((a, b) => b.length - a.length)[0] ?? null
  );
}

/** The entry that has to be open for a page to be visible. */
export const entryWith = (href: string | null): string | null =>
  entries.find((entry) => entry.pages?.some((page) => page.href === href))
    ?.label ?? null;

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export type MenuResult = MenuPage & { entry: MenuEntry };
export function searchMenu(query: string): MenuResult[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const starts = (page: MenuResult) =>
    plain(page.label).startsWith(words[0]) ? 0 : 1;
  return pages
    .filter((page) => {
      const text = plain(
        [page.label, page.also, page.entry.label, page.entry.also].join(" "),
      );
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => starts(a) - starts(b));
}
