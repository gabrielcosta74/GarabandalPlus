import { cache } from 'react';
import { notFound } from 'next/navigation';
import { supabaseServer } from '../../../../lib/supabase';
import { isPreLaunch } from '../../../../lib/pilgrimage-early-access';
import { APP_URL } from '../../../../lib/config';
import { publicMetadata } from '../../../../lib/content/public-seo';
import { shortTitleOf } from '../../../../components/pilgrimage/editorial/utils';
import PilgrimageTypeScope from '../../../../components/pilgrimage/cinema/PilgrimageTypeScope';
import PilgrimagePage from '../../../peregrinacoes/[slug]/page';

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 300;

const load = cache(async (slug: string) => {
  if (!supabaseServer) throw new Error('Supabase unavailable');
  const { data, error } = await supabaseServer.from('pilgrimages')
    .select('id, slug, title, start_date, end_date, created_at, pricing_config, status')
    .eq('slug', slug).maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return data;
});

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const trip = await load(slug);
  const path = '/es/peregrinaciones/' + slug;
  if (isPreLaunch(trip)) {
    return { title: 'Acceso privado', robots: { index: false, follow: false }, alternates: { canonical: APP_URL + path } };
  }
  const name = shortTitleOf(trip, false, true);
  const pt = APP_URL + '/peregrinacoes/' + slug;
  return publicMetadata('es', 'Peregrinación · ' + name,
    'Consulta las fechas, el itinerario, los servicios incluidos y las condiciones de inscripción de la peregrinación ' + name + '.',
    path, { 'pt-BR': pt, 'pt-PT': pt, en: APP_URL + '/en/pilgrimages/' + slug, es: APP_URL + path });
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  await load(slug);
  return <PilgrimageTypeScope><PilgrimagePage /></PilgrimageTypeScope>;
}
