'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { hasBilledCardDue } from '@/lib/dashboard-lists';
import { todayISO } from '@/lib/date';
import { FINANCE_CHANGED, fetchPaymentMethods, fetchTransactionRows } from '@/lib/finance-api';
import { t } from '@/i18n';

/** จุดแดงเมื่อมีบิลบัตรรอชำระ — ตรวจใหม่เมื่อเปลี่ยนหน้าหรือมีการบันทึกข้อมูล */
export function CardDueDot({ className = '' }: { className?: string }) {
  const pathname = usePathname();
  const [due, setDue] = useState(false);

  useEffect(() => {
    let active = true;
    let latest = 0;
    function check() {
      const request = ++latest;
      Promise.all([fetchPaymentMethods(), fetchTransactionRows()])
        .then(([methods, transactions]) => {
          if (active && request === latest) setDue(hasBilledCardDue(methods, transactions, todayISO()));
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
  }, [pathname]);

  if (!due) return null;
  return (
    <span className={`size-2 shrink-0 rounded-full bg-rose-500 ${className}`}>
      <span className="sr-only">{t('มีบิลบัตรรอชำระ', 'Card bill awaiting payment')}</span>
    </span>
  );
}
