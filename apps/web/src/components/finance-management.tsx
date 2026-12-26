'use client';

import Link from 'next/link';
import { BudgetCycleSetting } from '@/components/budget-cycle-setting';
import { t } from '@/i18n';

const LINKS = [
  { href: '/profile/categories', get label() { return t('หมวดหมู่', 'Categories'); }, get hint() { return t('จัดหมวดรายรับและรายจ่าย', 'Organize income and expenses'); } },
  { href: '/profile/payment-methods', get label() { return t('วิธีจ่าย', 'Payment methods'); }, get hint() { return t('บัตร บัญชี และเงินสดที่ใช้จ่าย', 'Cards, accounts and cash'); } },
  { href: '/profile/banks', get label() { return t('ธนาคาร', 'Banks'); }, get hint() { return t('รายชื่อธนาคารที่รองรับ', 'Supported banks'); } },
];

export function FinanceManagement() {
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{t('จัดการข้อมูล', 'Manage data')}</h2>
        <div className="grid gap-3 lg:grid-cols-3 lg:gap-6">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="flex min-h-16 items-center justify-between gap-3 rounded-3xl border border-border bg-surface px-4 py-3 shadow-sm transition-colors hover:border-muted lg:px-6 lg:py-5"
            >
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{link.label}</span>
                <span className="text-sm text-muted">{link.hint}</span>
              </span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5 shrink-0">
                <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex min-w-0 flex-col gap-2">
        <h2 className="text-base font-semibold">{t('การเงิน', 'Finance')}</h2>
        <BudgetCycleSetting />
      </section>
    </div>
  );
}
