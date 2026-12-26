'use client';

import { useEffect, useState } from 'react';
import type { PaymentRecord } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { PaymentHistory } from '@/components/payment-history';
import { fetchPayments } from '@/lib/finance-api';
import { notifyLoadFailed } from '@/lib/toast';
import { t } from '@/i18n';
import { messages } from '@/i18n/messages';

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetchPayments()
      .then(setPayments)
      .catch((reason: unknown) => {
        setError(true);
        notifyLoadFailed(messages.dashboard.paymentHistoryEntity, reason);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/dashboard" label={t('ภาพรวม', 'Dashboard')} />
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{messages.dashboard.paymentHistory}</h1>
      <PaymentHistory payments={payments} isLoading={loading} error={error} />
    </div>
  );
}
