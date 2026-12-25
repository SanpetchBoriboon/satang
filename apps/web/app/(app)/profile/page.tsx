'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Card, CardBody } from '@heroui/react';
import { ThemeToggle } from '@/components/theme-toggle';
import { HealthCheck } from '@/components/health-check';
import { BudgetCycleSetting } from '@/components/budget-cycle-setting';
import { SessionControl } from '@/components/session-control';
import { authRequest, type AuthUser } from '@/lib/auth';
import { LanguageToggle } from '@/components/language-toggle';
import { t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

const LINKS = [
  { href: '/profile/categories', get label() { return t('หมวดหมู่', 'Categories'); }, get hint() { return t('จัดหมวดรายรับและรายจ่าย', 'Organize income and expenses'); } },
  { href: '/profile/payment-methods', get label() { return t('วิธีจ่าย', 'Payment methods'); }, get hint() { return t('บัตร บัญชี และเงินสดที่ใช้จ่าย', 'Cards, accounts and cash'); } },
  { href: '/profile/banks', get label() { return t('ธนาคาร', 'Banks'); }, get hint() { return t('รายชื่อธนาคารที่รองรับ', 'Supported banks'); } },
];

const initials = (name: string) =>
  name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('');

export default function ProfilePage() {
  const [user, setUser] = useState<AuthUser>();
  const [error, setError] = useState('');
  useEffect(() => {
    authRequest('me').then(setUser).catch(() => setError(t('ไม่สามารถโหลดข้อมูลบัญชีได้', 'Could not load account details')));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('โปรไฟล์', 'Profile')}</h1>

      <Card shadow="none" className={CARD}>
        <CardBody className="flex-row items-center gap-4 p-4 lg:gap-6 lg:p-6">
          <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary lg:size-20 lg:text-2xl">
            {user ? initials(user.name) : '—'}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="break-words text-lg font-semibold lg:text-2xl">{user?.name ?? t('กำลังโหลดบัญชี', 'Loading account')}</span>
            <span className="break-all text-sm text-muted lg:text-base">{user?.email}</span>
            {error && <span role="alert" className="text-danger">{error}</span>}
          </span>
        </CardBody>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{t('จัดการข้อมูล', 'Manage data')}</h2>
        <div className="grid gap-3 lg:grid-cols-3 lg:gap-6">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`flex min-h-16 items-center justify-between gap-3 px-4 py-3 transition-colors hover:border-muted lg:px-6 lg:py-5 ${CARD}`}
            >
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{link.label}</span>
                <span className="text-sm text-muted">{link.hint}</span>
              </span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5 shrink-0 text-muted">
                <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="text-sm font-medium text-muted">{t('การเงิน', 'Finance')}</h2>
          <BudgetCycleSetting />
        </section>

        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="text-sm font-medium text-muted">{t('ทั่วไป', 'General')}</h2>
          <Card shadow="none" className={`flex-1 ${CARD}`}>
            <CardBody className="divide-y divide-border p-0">
              <div className="flex min-h-16 flex-1 items-center justify-between gap-3 px-4 py-2 lg:px-6">
                <span>{t('ธีม', 'Theme')}</span>
                <ThemeToggle />
              </div>
              <div className="flex min-h-16 flex-1 items-center justify-between gap-3 px-4 py-2 lg:px-6">
                <span>{t('ภาษา', 'Language')}</span>
                <LanguageToggle />
              </div>
              <div className="flex min-h-16 flex-1 items-center justify-between gap-3 px-4 py-2 lg:px-6">
                <span>{t('สถานะระบบ', 'System status')}</span>
                <HealthCheck />
              </div>
            </CardBody>
          </Card>
        </section>
      </div>

      {/* จอกว้างมีปุ่มออกจากระบบในแถบข้างแล้ว */}
      <div className="flex flex-col gap-2 lg:hidden">
        <SessionControl />
      </div>
    </div>
  );
}
