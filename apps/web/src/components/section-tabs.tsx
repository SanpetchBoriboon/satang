'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CardDueDot } from '@/components/card-due-dot';
import { t } from '@/i18n';

const TABS = [
  { href: '/transactions/list', get label() { return t('รายการ', 'Transactions'); } },
  { href: '/transactions/card-upcoming', get label() { return t('รายจ่ายที่จะถึง', 'Upcoming card expenses'); } },
  { href: '/transactions/recurring', get label() { return t('รายจ่ายประจำ', 'Recurring'); } },
  { href: '/transactions/debts', get label() { return t('ภาระหนี้', 'Debts'); } },
] as const;

/** ตัวสลับหน้ารายการที่อยู่ภายใต้เมนูเดียวกัน */
export function SectionTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label={t('ส่วนรายการ', 'Transaction sections')} className="section-tabs flex flex-wrap gap-1 rounded-[1.75rem] border border-border bg-surface p-1">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 flex-auto items-center justify-center whitespace-nowrap rounded-full px-1 py-1 text-sm leading-tight transition-colors sm:px-3 ${
              active ? 'bg-ink font-medium text-canvas dark:bg-primary/20 dark:text-ink' : 'text-muted'
            }`}
          >
            {tab.label}
            {tab.href === '/transactions/card-upcoming' && <CardDueDot className="ml-1.5" />}
          </Link>
        );
      })}
    </nav>
  );
}
