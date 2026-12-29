import { StorePageServer } from './StorePageServer';

export const revalidate = 3600;

export default function StorePage() {
  return <StorePageServer locale="pt" />;
}
