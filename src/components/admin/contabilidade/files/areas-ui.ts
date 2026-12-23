import { Calculator, Cloud, House, Landmark, Package, Plane, Undo2, UserRound, type LucideIcon } from 'lucide-react';

import type { AreaCode } from '../../../../lib/ledger/areas';

export const AREA_ICONS: Record<AreaCode, LucideIcon> = {
  viagens: Plane, casa: House, software: Cloud, pessoas: UserRound, impostos: Calculator, banco: Landmark, compras: Package, doacoes: Undo2,
};
