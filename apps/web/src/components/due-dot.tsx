'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { hasBilledCardDue, hasDebtDue, hasRecurringDue } from '@/lib/dashboard-lists';
import { todayISO } from '@/lib/date';
import {
  FINANCE_CHANGED, fetchDebts, fetchPaymentMethods, fetchRecurring, fetchTransactionRows,
} from '@/lib/finance-api';
import { t } from '@/i18n';

const ALERTS = {
  card: {
    get label() { return t('มีบิลบัตรรอชำระ', 'Card bill awaiting payment'); },
    check: async (today: string) => hasBilledCardDue(await fetchPaymentMethods(), await fetchTransactionRows(), today),
  },
  recurring: {
    get label() { return t('มีรายจ่ายประจำค้างจ่าย', 'Unpaid recurring expense'); },
    check: async (today: string) => hasRecurringDue(await fetchRecurring(), await fetchPaymentMethods(), today),
  },
  debts: {
    get label() { return t('มีภาระหนี้ค้างชำระ', 'Unpaid debt installment'); },
    check: async (today: string) => hasDebtDue(await fetchDebts(), today),
  },
};

export type DueAlert = keyof typeof ALERTS;

/** จุดแดงเมื่อมีรายการรอชำระ (ไม่ระบุ kind = ทุกประเภท) — ตรวจใหม่เมื่อเปลี่ยนหน้าหรือมีการบันทึกข้อมูล */
export function DueDot({ kind, className = '' }: { kind?: DueAlert; className?: string }) {
  const pathname = usePathname();
  const [due, setDue] = useState(false);

  useEffect(() => {
    let active = true;
    let latest = 0;
    function check() {
      const request = ++latest;
      const today = todayISO();
      const alerts = kind ? [ALERTS[kind]] : Object.values(ALERTS);
      Promise.all(alerts.map((alert) => alert.check(today)))
        .then((results) => {
          if (active && request === latest) setDue(results.some(Boolean));
        })
        // The page itself reports load failures; a hint dot stays as it was.
        .catch(() => {});
    }
    check();
    window.addEventListener(FINANCE_CHANGED, check);
    return () => {
      active = false;
      window.removeEventListener(FINANCE_CHANGED, check);
    };
  }, [pathname, kind]);

  if (!due) return null;
  return (
    <span className={`size-2 shrink-0 rounded-full bg-rose-500 ${className}`}>
      <span className="sr-only">{kind ? ALERTS[kind].label : t('มีรายการรอชำระ', 'Payments due')}</span>
    </span>
  );
}
