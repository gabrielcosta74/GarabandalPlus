import { notFound } from 'next/navigation';
import Archive, { archiveMetadata } from '../../Archive';

export const revalidate = 600;
type Props = { params: Promise<{ numero: string }> };

async function pageNumber({ params }: Props) {
  const { numero } = await params;
  if (!/^[1-9]\d{0,4}$/.test(numero) || Number(numero) < 2) notFound();
  return Number(numero);
}

export async function generateMetadata(props: Props) {
  return archiveMetadata(await pageNumber(props));
}

export default async function Page(props: Props) {
  return <Archive page={await pageNumber(props)} />;
}
