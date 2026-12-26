'use client';

import { FinanceManagement } from '@/components/finance-management';
import { t } from '@/i18n';

export default function FinancePage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('ตั้งค่าการเงิน', 'Finance settings')}</h1>
      <FinanceManagement />
    </div>
  );
}
