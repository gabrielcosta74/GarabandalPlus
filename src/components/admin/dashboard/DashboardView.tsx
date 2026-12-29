"use client";
import { useEffect, useRef } from "react";
import { Menu } from "lucide-react";
import { useAdminNotifications } from "../../../context/AdminNotificationContext";
import type {
  AccountingData,
  FinanceData,
  OperationsData,
} from "../../../lib/admin-dashboard/model";
import { useAdminMenu } from "../AdminLayout";
import { Accounting } from "./Accounting";
import { Attention } from "./Attention";
import { Inbox } from "./Inbox";
import { Income } from "./Income";
import { Owed } from "./Owed";
import { Payments } from "./Payments";
import s from "./dashboard.module.css";

export type DashboardViewProps = {
  operations?: OperationsData;
  finance?: FinanceData;
  /** The last 30 days, whatever period is chosen above. */
  recent?: FinanceData;
  accounting?: AccountingData;
  operationsError?: string;
  financeError?: string;
  recentError?: string;
  accountingError?: string;
  onRefresh: () => void;
  range: string;
  onRange: (value: string) => void;
  customFrom: string;
  customTo: string;
  onCustom: (from: string, to: string) => void;
};

export default function DashboardView(props: DashboardViewProps) {
  const {
    operations: ops,
    accounting,
    recent,
    operationsError,
    financeError,
    recentError,
    accountingError,
    onRefresh,
  } = props;
  const openMenu = useAdminMenu();
  const { notifications } = useAdminNotifications();
  // A new notice means money moved: read the figures again at once.
  const newest = notifications[0]?.id;
  const seen = useRef<string>();
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;
  useEffect(() => {
    if (seen.current && newest && seen.current !== newest) refresh.current();
    if (newest) seen.current = newest;
  }, [newest]);
  const problems = [
    ...new Set(
      [
        financeError,
        operationsError,
        ...(ops?.errors.map((name) => `${name} sem resposta`) || []),
      ].filter(Boolean),
    ),
  ];
  return (
    <div className={s.dashboard}>
      <h1 className="sr-only">Resumo</h1>
      <Income
        {...props}
        actions={
          <>
            <button
              type="button"
              className={s.menu}
              aria-label="Abrir menu"
              onClick={openMenu}
            >
              <Menu size={20} />
            </button>
            <Inbox />
          </>
        }
      />
      {problems.length > 0 && (
        <div role="alert" className={s.warning}>
          {problems.join(". ")}{" "}
          <button type="button" onClick={onRefresh}>
            Tentar outra vez
          </button>
        </div>
      )}
      <div className={s.columns}>
        <Payments data={recent} error={recentError} />
        <div className={s.side}>
          <Owed data={ops} failed={!!operationsError && !ops} />
          <Accounting
            data={accounting}
            failed={!!accountingError}
            operations={ops}
          />
          <Attention data={ops} failed={!!operationsError && !ops} />
        </div>
      </div>
    </div>
  );
}
