'use client';

import { useEffect, useState } from 'react';
import { Card, CardBody } from '@heroui/react';
import { ThemeToggle } from '@/components/theme-toggle';
import { FontSizeToggle } from '@/components/font-size-toggle';
import { HealthCheck } from '@/components/health-check';
import { FinanceManagement } from '@/components/finance-management';
import { SessionControl } from '@/components/session-control';
import { authRequest, type AuthUser } from '@/lib/auth';
import { LanguageToggle } from '@/components/language-toggle';
import { t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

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

      <div className="lg:hidden">
        <FinanceManagement />
      </div>

      <section className="flex min-w-0 flex-col gap-2">
        <h2 className="text-base font-semibold">{t('ทั่วไป', 'General')}</h2>
        <Card shadow="none" className={`flex-1 ${CARD}`}>
          <CardBody className="divide-y divide-border p-0">
            <div className="flex min-h-16 flex-1 items-center justify-between gap-3 px-4 py-2 lg:px-6">
              <span>{t('ธีม', 'Theme')}</span>
              <ThemeToggle />
            </div>
            <div className="flex min-h-16 flex-1 flex-col justify-center gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-6">
              <span>{t('ขนาดตัวอักษร', 'Font size')}</span>
              <FontSizeToggle />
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

      {/* จอกว้างมีปุ่มออกจากระบบในแถบข้างแล้ว */}
      <div className="flex flex-col gap-2 lg:hidden">
        <SessionControl />
      </div>
    </div>
  );
}
