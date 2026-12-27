'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { APP_NAME } from '@expense-planner/shared';
import { CardDueDot } from '@/components/card-due-dot';
import { SessionControl } from '@/components/session-control';
import { t } from '@/i18n';
import { messages } from '@/i18n/messages';
import logo from '@/logo.png';

// "ประจำ" และ "หนี้" รวมอยู่ใต้เมนู "รายการ" (สลับด้วย SectionTabs) จึงนับเป็นเมนูเดียวกัน
const ITEMS = [
  { href: '/dashboard', get label() { return messages.navigation.dashboard; }, icon: 'M4 10.5L12 4l8 6.5V20H4z', matches: ['/dashboard'] },
  {
    href: '/transactions/list',
    get label() { return messages.navigation.transactions; },
    icon: 'M4 7h16M4 12h16M4 17h10',
    matches: ['/transactions'],
  },
  // วางแผนการเงิน = section แยก (งบรายเดือน) ไม่ได้อยู่ใต้ "รายการ"
  { href: '/planning', get label() { return messages.navigation.planning; }, icon: 'M7 19V9M12 19V5M17 19v-6', matches: ['/planning', '/investments'] },
  { href: '/finance', get label() { return t('จัดการข้อมูล', 'Manage data'); }, icon: 'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M10 16v4', matches: ['/finance'], desktopOnly: true },
  {
    href: '/profile',
    get label() { return messages.navigation.profile; },
    icon: 'M12 11a4 4 0 100-8 4 4 0 000 8zM5 21a7 7 0 0114 0',
    matches: ['/profile'],
  },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label={messages.navigation.main}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:left-0 lg:right-auto lg:w-60 lg:border-r lg:border-t-0 lg:p-4"
    >
      <div className="mb-8 hidden items-center gap-3 px-3 py-1 lg:flex">
        <Image src={logo} alt="" width={44} height={44} className="size-11 shrink-0 rounded-2xl object-cover" />
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-semibold leading-tight tracking-tight text-ink">{APP_NAME}</span>
          <span className="mt-1 text-xs leading-tight text-muted">{t('พื้นที่จัดการเงินของคุณ', 'Your money space')}</span>
        </span>
      </div>
      <ul className="mx-auto flex w-full max-w-md lg:flex-col lg:gap-1">
        {ITEMS.map((item) => {
          const active = item.matches.some((href) => pathname === href || pathname.startsWith(`${href}/`));
          return (
            <li key={item.href} className={'desktopOnly' in item && item.desktopOnly ? 'hidden flex-1 lg:block' : 'flex-1'}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-sm ${
                  active
                    ? 'font-semibold text-[#213f2c] dark:text-[#e7f2e7] lg:bg-[#e8f0e7] lg:hover:bg-[#dbe9dc] lg:dark:bg-[#2f4235] lg:dark:hover:bg-[#3b5541]'
                    : 'text-muted lg:hover:bg-[#f1f5f0] lg:hover:text-[#213f2c] lg:dark:hover:bg-[#29392d] lg:dark:hover:text-[#e7f2e7]'
                }`}
              >
                <span className="relative">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="block size-5"
                  >
                    <path d={item.icon} />
                  </svg>
                  {item.href === '/transactions/list' && <CardDueDot className="absolute -right-1 -top-0.5" />}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 hidden border-t border-border pt-5 lg:block">
        <SessionControl sidebar />
        <div className="px-3 pt-5 text-xs leading-5 text-muted">
          {messages.navigation.tagline}<br />{messages.navigation.taglineDetail}
        </div>
      </div>
    </nav>
  );
}
