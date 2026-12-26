import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { countryFromHeaders } from '../../../lib/app-entry';
import { buildAppLinks } from '../../../lib/app-links';
import { recordInviteClick } from '../../../lib/invite-clicks';
import FriendInvite from './FriendInvite';
import { loadFriendInvite, parseCode } from './friend';
import { friendInviteTitle } from './invite-copy';

// O convite pessoal da app Garabandal+: quem o aceita fica amigo de quem o enviou.
// Esta página é para quem ainda não tem a app. Regista o toque (para o iPhone
// reconhecer o convite depois de instalar) e leva à loja com o código no referrer
// da Play. Privada: não entra nos motores de busca.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ codigo: string }> };

const isEnglish = (h: Headers) => (h.get('accept-language') ?? '').toLowerCase().startsWith('en');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = parseCode((await params).codigo);
  const english = isEnglish(await headers());
  const preview = code ? await loadFriendInvite(code) : null;
  const title = friendInviteTitle(preview && preview !== 'unknown' ? preview.name : null, english);
  const description = english ? 'Tap to accept on the Garabandal+ app. It is free.' : 'Toque para aceitar no app Garabandal+. É grátis.';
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
  const h = await headers();
  const english = isEnglish(h);
  const preview = code ? await loadFriendInvite(code) : null;
  if (code && preview) after(() => recordInviteClick({ code, headers: h, kind: 'friend' }));
  const links = buildAppLinks({
    content: code && preview ? `friend_${code}` : null,
    country: countryFromHeaders(h),
    locale: english ? 'en' : 'pt',
    source: 'friend',
  });
  return <FriendInvite code={code} english={english} links={links} preview={preview} />;
}
