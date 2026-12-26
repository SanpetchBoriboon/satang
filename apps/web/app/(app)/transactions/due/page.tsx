'use client';

import { useEffect, useState } from 'react';
import type { Debt, PaymentMethod, RecurringItem, Transaction } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { DuePayments } from '@/components/due-payments';
import { dueItems } from '@/lib/dashboard-lists';
import { todayISO } from '@/lib/date';
import { fetchDebts, fetchPaymentMethods, fetchRecurring, fetchTransactions } from '@/lib/finance-api';
import { notifyLoadFailed } from '@/lib/toast';
import { t } from '@/i18n';
import { messages } from '@/i18n/messages';

export default function DuePage() {
  const [data, setData] = useState<{ debts: Debt[]; recurring: RecurringItem[]; methods: PaymentMethod[]; transactions: Transaction[] }>({
    debts: [], recurring: [], methods: [], transactions: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [today, setToday] = useState(todayISO);

  useEffect(() => {
    const nextMidnight = new Date(`${today}T00:00:00+07:00`).getTime() + 86_400_000;
    const timer = setTimeout(() => setToday(todayISO()), Math.max(0, nextMidnight - Date.now()) + 100);
    return () => clearTimeout(timer);
  }, [today]);

  useEffect(() => {
    Promise.all([fetchDebts(), fetchRecurring(), fetchPaymentMethods(), fetchTransactions()])
      .then(([debts, recurring, methods, transactions]) => {
        setData({ debts, recurring, methods, transactions });
        setError(false);
      })
      .catch((reason: unknown) => {
        setError(true);
        notifyLoadFailed(messages.dashboard.upcoming, reason);
      })
      .finally(() => setLoading(false));
  }, [today]);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/dashboard" label={t('ภาพรวม', 'Dashboard')} />
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('รายการที่ต้องชำระ', 'Payments due')}</h1>
      <DuePayments items={dueItems(data.debts, data.recurring, data.methods, data.transactions, today)} today={today} isLoading={loading} error={error} />
    </div>
  );
}
