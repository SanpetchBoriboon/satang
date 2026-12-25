'use client';

import { Card, CardBody } from '@heroui/react';
import type { Bank } from '@expense-planner/shared';
import { BackLink } from '@/components/back-link';
import { t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

/** null = the list could not be loaded */
export function BanksView({ banks }: { banks: Bank[] | null }) {
  const header = (
    <>
      <BackLink href="/profile" label={t('โปรไฟล์', 'Profile')} />
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('ธนาคาร', 'Banks')}</h1>
    </>
  );

  if (!banks) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <p role="alert" className="text-danger">{t('ไม่สามารถโหลดรายชื่อธนาคารได้ กรุณาลองอีกครั้ง', 'Could not load banks. Please try again')}</p>
        <a href="/profile/banks" className="flex min-h-11 items-center underline">{t('ลองอีกครั้ง', 'Try again')}</a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {header}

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
                <span className="text-sm font-medium">{t(bank.name, bank.nameEn)}</span>
                <span className="text-xs text-muted">{t(bank.nameEn, bank.name)}</span>
              </span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
