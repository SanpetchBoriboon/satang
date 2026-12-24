'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/transactions/list', label: 'รายการ' },
  { href: '/transactions/recurring', label: 'ประจำ' },
  { href: '/transactions/debts', label: 'หนี้' },
] as const;

/** ตัวสลับ "รายการ | ประจำ | หนี้" — สามแท็บนี้รวมเป็นเมนูเดียวในแถบล่าง */
export function SectionTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label="ส่วนรายการ" className="flex gap-1 rounded-full border border-border bg-surface p-1">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-full text-sm transition-colors ${
              active ? 'bg-ink font-medium text-canvas' : 'text-muted'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
