'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { t } from '@/i18n';

const TABS = [
  { href: '/transactions/list', get label() { return t('รายการ', 'Transactions'); } },
  { href: '/transactions/recurring', get label() { return t('รายจ่ายประจำ', 'Recurring'); } },
  { href: '/transactions/debts', get label() { return t('ภาระหนี้', 'Debts'); } },
] as const;

/** ตัวสลับ "รายการ | รายจ่ายประจำ | ภาระหนี้" — สามแท็บนี้รวมเป็นเมนูเดียวในแถบล่าง */
export function SectionTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label={t('ส่วนรายการ', 'Transaction sections')} className="flex gap-1 rounded-full border border-border bg-surface p-1">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-full text-sm transition-colors ${
              active ? 'bg-ink font-medium text-canvas dark:bg-primary/20 dark:text-ink' : 'text-muted'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
