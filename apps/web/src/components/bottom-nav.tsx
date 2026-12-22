'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

// "ประจำ" และ "หนี้" รวมอยู่ใต้เมนู "รายการ" (สลับด้วย SectionTabs) จึงนับเป็นเมนูเดียวกัน
const ITEMS = [
  { href: '/', label: 'ภาพรวม', icon: 'M4 10.5L12 4l8 6.5V20H4z', matches: ['/'] },
  {
    href: '/transactions',
    label: 'รายการ',
    icon: 'M4 7h16M4 12h16M4 17h10',
    matches: ['/transactions', '/recurring', '/debts'],
  },
  // วางแผนการเงิน = section แยก (งบรายเดือน) ไม่ได้อยู่ใต้ "รายการ"
  { href: '/planning', label: 'วางแผน', icon: 'M7 19V9M12 19V5M17 19v-6', matches: ['/planning'] },
  {
    href: '/profile',
    label: 'โปรไฟล์',
    icon: 'M12 11a4 4 0 100-8 4 4 0 000 8zM5 21a7 7 0 0114 0',
    matches: ['/profile'],
  },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="เมนูหลัก"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex w-full max-w-md">
        {ITEMS.map((item) => {
          const active = item.matches.some((href) =>
            href === '/' ? pathname === '/' : pathname.startsWith(href),
          );
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${
                  active ? 'text-ink' : 'text-muted'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-5"
                >
                  <path d={item.icon} />
                </svg>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
