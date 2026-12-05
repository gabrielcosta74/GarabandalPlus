import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { countryFromHeaders } from '../../../lib/app-entry';
import { buildAppLinks } from '../../../lib/app-links';
import { recordInviteClick } from '../../../lib/invite-clicks';
import ParishInvite from './ParishInvite';
import { loadParish, parseParishCode } from './parish';

// Convite do padre para a paróquia na app Garabandal+ (QR no fim da Missa, cartaz,
// WhatsApp). Com a app instalada o link abre-a (links universais / App Links) e
// nem chega aqui. Sem ela: esta página regista o clique (para a app o reconhecer
// no iOS) e leva à loja com o código no referrer da Play. Privada: sem indexar.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ codigo: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = parseParishCode((await params).codigo);
  const parish = code ? await loadParish(code) : null;
  const details = parish && parish !== 'unknown' ? parish : null;
  const title = details?.name ?? 'Convite para a paróquia';
  const description = details?.priestName
    ? `${details.priestName} convida você · Toque para entrar no app Garabandal+.`
    : 'Toque para entrar na paróquia no app Garabandal+.';
  return {
    title: `${title} · Garabandal+`,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: 'website', siteName: 'Garabandal+' },
  };
}

export default async function Page({ params }: Props) {
  const code = parseParishCode((await params).codigo);
  const h = await headers();
  const parish = code ? await loadParish(code) : null;
  if (code && parish) after(() => recordInviteClick({ code, headers: h, kind: 'parish' }));
  const links = buildAppLinks({ content: code ? `parish_${code}` : null, country: countryFromHeaders(h), locale: 'pt', source: 'parish' });
  return <ParishInvite code={code} links={links} parish={code ? parish : null} />;
}
