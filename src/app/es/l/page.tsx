import Archive, { archiveMetadata } from './Archive';

export const revalidate = 600;
export const metadata = archiveMetadata(1);

export default function Page() {
  return <Archive page={1} />;
}
