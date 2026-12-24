'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { APP_NAME } from '@expense-planner/shared';
import { DemoSessionControl } from '@/components/demo-session-control';
import { th } from '@/i18n/th';

// "ประจำ" และ "หนี้" รวมอยู่ใต้เมนู "รายการ" (สลับด้วย SectionTabs) จึงนับเป็นเมนูเดียวกัน
const ITEMS = [
  { href: '/dashboard', label: th.navigation.dashboard, icon: 'M4 10.5L12 4l8 6.5V20H4z', matches: ['/dashboard'] },
  {
    href: '/transactions/list',
    label: th.navigation.transactions,
    icon: 'M4 7h16M4 12h16M4 17h10',
    matches: ['/transactions'],
  },
  // วางแผนการเงิน = section แยก (งบรายเดือน) ไม่ได้อยู่ใต้ "รายการ"
  { href: '/planning', label: th.navigation.planning, icon: 'M7 19V9M12 19V5M17 19v-6', matches: ['/planning', '/investments'] },
  {
    href: '/profile',
    label: th.navigation.profile,
    icon: 'M12 11a4 4 0 100-8 4 4 0 000 8zM5 21a7 7 0 0114 0',
    matches: ['/profile'],
  },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label={th.navigation.main}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:left-0 lg:right-auto lg:w-60 lg:border-r lg:border-t-0 lg:p-4"
    >
      <div className="mb-8 hidden min-h-11 items-center gap-3 px-3 text-sm font-semibold lg:flex">
        <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-primary text-lg text-primary-foreground">฿</span>
        {APP_NAME}
      </div>
      <ul className="mx-auto flex w-full max-w-md lg:flex-col lg:gap-1">
        {ITEMS.map((item) => {
          const active = item.matches.some((href) => pathname === href || pathname.startsWith(`${href}/`));
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-sm ${
                  active ? 'text-ink' : 'text-muted'
                } ${active ? 'lg:bg-[#e8f0e7] lg:text-[#385a40] lg:dark:bg-[#2f4235] lg:dark:text-[#d4e5d3]' : ''}`}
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
      <div className="mt-8 hidden border-t border-border pt-5 lg:block">
        <DemoSessionControl sidebar />
        <div className="px-3 pt-5 text-xs leading-5 text-muted">
          {th.navigation.tagline}<br />{th.navigation.taglineDetail}
        </div>
      </div>
    </nav>
  );
}
