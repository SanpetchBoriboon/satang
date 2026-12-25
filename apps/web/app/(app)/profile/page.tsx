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
  { href: '/profile/categories', get label() { return t('หมวดหมู่', 'Categories'); } },
  { href: '/profile/payment-methods', get label() { return t('วิธีจ่าย', 'Payment methods'); } },
  { href: '/profile/banks', get label() { return t('ธนาคาร', 'Banks'); } },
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
        <CardBody className="flex-row items-center gap-4 p-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-black/5 text-lg font-medium dark:bg-white/10">
            {user ? initials(user.name) : '—'}
          </span>
          <span className="flex flex-col">
            <span className="font-medium">{user?.name ?? t('กำลังโหลดบัญชี', 'Loading account')}</span>
            <span className="text-sm text-muted">{user?.email}</span>
            {error && <span role="alert" className="text-danger">{error}</span>}
          </span>
        </CardBody>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{t('การเงิน', 'Finance')}</h2>
        <BudgetCycleSetting />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{t('จัดการข้อมูล', 'Manage data')}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="p-0">
            {LINKS.map((link, index) => (
              <Link
                key={link.href}
                href={link.href}
                className={`flex min-h-12 items-center justify-between px-4 text-sm ${
                  index > 0 ? 'border-t border-border' : ''
                }`}
              >
                {link.label}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4 text-muted">
                  <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            ))}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{t('ทั่วไป', 'General')}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="flex-row items-center justify-between p-4">
            <span className="text-sm">{t('ธีม', 'Theme')}</span>
            <ThemeToggle />
          </CardBody>
          <CardBody className="flex-row items-center justify-between gap-2 border-t border-border p-4">
            <span className="text-sm">{t('ภาษา', 'Language')}</span>
            <LanguageToggle />
          </CardBody>
        </Card>
        <SessionControl />
      </section>

      <section className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted">{t('สถานะระบบ', 'System status')}</h2>
        <HealthCheck />
      </section>

    </div>
  );
}
