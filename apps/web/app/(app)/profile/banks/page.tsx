import { Card, CardBody } from '@heroui/react';
import { headers } from 'next/headers';
import type { Bank } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { loadBanks } from '@/lib/finance-server';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

export default async function BanksPage() {
  let banks: Bank[];
  try {
    banks = await loadBanks((await headers()).get('cookie') ?? '');
  } catch {
    return (
      <div className="flex flex-col gap-6">
        <BackLink href="/profile" label="โปรไฟล์" />
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">ธนาคาร</h1>
        <p role="alert" className="text-danger">ไม่สามารถโหลดรายชื่อธนาคารได้ กรุณาลองอีกครั้ง</p>
        <a href="/profile/banks" className="flex min-h-11 items-center underline">ลองอีกครั้ง</a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/profile" label="โปรไฟล์" />
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">ธนาคาร</h1>

      <Card shadow="none" className={CARD}>
        <CardBody className="divide-y divide-border p-0">
          {banks.map((bank) => (
            <div key={bank.code} className="flex items-center gap-3 px-4 py-3">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold text-white"
                style={{ backgroundColor: bank.color }}
              >
                {bank.code}
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-medium">{bank.name}</span>
                <span className="text-xs text-muted">{bank.nameEn}</span>
              </span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
