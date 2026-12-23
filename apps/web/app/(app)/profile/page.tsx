import Link from 'next/link';
import { Button, Card, CardBody } from '@heroui/react';
import { BackLink } from '@/components/back-link';
import { ThemeToggle } from '@/components/theme-toggle';
import { HealthCheck } from '@/components/health-check';
import { MonthlyIncomeSetting } from '@/components/monthly-income-setting';
import { PROFILE } from '@/mock/finance';

const CARD = 'border border-border bg-surface';

const LINKS = [
  { href: '/profile/categories', label: 'หมวดหมู่' },
  { href: '/profile/payment-methods', label: 'วิธีจ่าย' },
  { href: '/profile/banks', label: 'ธนาคาร' },
] as const;

const initials = (name: string) =>
  name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('');

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">โปรไฟล์</h1>

      <Card shadow="none" className={CARD}>
        <CardBody className="flex-row items-center gap-4 p-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-black/5 text-lg font-medium dark:bg-white/10">
            {initials(PROFILE.name)}
          </span>
          <span className="flex flex-col">
            <span className="font-medium">{PROFILE.name}</span>
            <span className="text-sm text-muted">{PROFILE.email}</span>
          </span>
        </CardBody>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">การเงิน</h2>
        <MonthlyIncomeSetting />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">จัดการข้อมูล</h2>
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
        <h2 className="text-sm font-medium text-muted">ทั่วไป</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="flex-row items-center justify-between p-4">
            <span className="text-sm">ธีม</span>
            <ThemeToggle />
          </CardBody>
        </Card>
        <Button className="min-h-11" variant="flat" isDisabled>
          ออกจากระบบ
        </Button>
        <p className="text-xs text-muted">
          ยังไม่เชื่อมต่อระบบ (Phase 1) — ปุ่มจะใช้งานได้เมื่อเชื่อม backend แล้ว
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">สถานะระบบ</h2>
        <HealthCheck />
      </section>

      <BackLink href="/login" label="ไปหน้าเข้าสู่ระบบ (ตัวอย่าง)" />
    </div>
  );
}
