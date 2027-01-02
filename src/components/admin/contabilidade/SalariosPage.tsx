"use client";

import { useLedgerPage } from './LedgerShell';
import SalariesView from './SalariesView';

export default function SalariosPage() {
  const { ledger, openMovement } = useLedgerPage();
  return <SalariesView example={ledger.mode === 'demo'} version={ledger.movements} onOpen={openMovement} onChanged={ledger.reload} />;
}
