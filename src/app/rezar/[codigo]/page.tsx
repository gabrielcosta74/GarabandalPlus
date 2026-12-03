import type { Metadata } from 'next';
import { headers } from 'next/headers';
import RezarInvite from './RezarInvite';
import { loadInvite, parseCode } from './invite';

// Convite para "Rezar juntos" da app Garabandal+. Quem tem a app instalada abre-a
// logo pelo link (links universais / App Links) e nem chega aqui; esta página é
// para quem ainda não a tem, ou quando o link abre dentro de outra app.
// Privado: não entra nos motores de busca.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ codigo: string }> };

async function isEnglish() {
  return ((await headers()).get('accept-language') ?? '').toLowerCase().startsWith('en');
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = parseCode((await params).codigo);
  const english = await isEnglish();
  const preview = code ? await loadInvite(code) : null;
  const details = preview && preview !== 'unknown' ? preview : null;
  // No WhatsApp: a imagem diz "Vamos rezar juntos", o título do cartão é a oração
  // e a descrição diz quem convida. A mensagem de quem partilha fica curta.
  const title = details?.title ?? (english ? 'Invitation to pray together' : 'Convite para rezar juntos');
  const join = english ? 'Tap to join on the Garabandal+ app.' : 'Toque para entrar no app Garabandal+.';
  const description = details?.creatorName
    ? `${english ? `Invitation from ${details.creatorName}` : `Convite de ${details.creatorName}`} · ${join}`
    : join;
  return {
    title: `${title} · Garabandal+`,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: 'website', siteName: 'Garabandal+' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }: Props) {
  const code = parseCode((await params).codigo);
  const english = await isEnglish();
  const preview = code ? await loadInvite(code) : null;
  return <RezarInvite code={code} english={english} preview={code ? preview : null} />;
}
