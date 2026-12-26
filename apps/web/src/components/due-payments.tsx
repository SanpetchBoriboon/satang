'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, CardFooter, CardHeader, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import { DASHBOARD_LIST_LIMIT, type dueItems } from '@/lib/dashboard-lists';
import { formatFullDate } from '@/lib/date';
import { t } from '@/i18n';
import { messages } from '@/i18n/messages';

type DueItem = ReturnType<typeof dueItems>[number];

export function DuePayments({ items, today, isLoading, error, preview = false }: {
  items: DueItem[];
  today: string;
  isLoading: boolean;
  error: boolean;
  preview?: boolean;
}) {
  const [selected, setSelected] = useState<DueItem | null>(null);
  const visible = preview ? items.slice(0, DASHBOARD_LIST_LIMIT) : items;

  return (
    <>
      <Card shadow="none" className="flex-1 rounded-[1.5rem] border border-border bg-surface shadow-[0_8px_30px_-20px_rgba(39,56,43,0.2)]">
        <CardHeader className="bg-primary/20 px-5 py-3">
          <h2 className="text-sm font-semibold">{messages.dashboard.upcoming}</h2>
        </CardHeader>
        <CardBody className="divide-y divide-border p-0">
          {isLoading ? (
            <p role="status" className="px-5 py-3 text-sm text-muted">{messages.dashboard.upcomingLoading}</p>
          ) : error ? (
            <p role="alert" className="px-5 py-3 text-sm text-danger">{messages.dashboard.upcomingFailed}</p>
          ) : visible.length === 0 ? (
            <p className="px-5 py-3 text-sm text-muted">{messages.dashboard.noUpcoming}</p>
          ) : visible.map((item) => (
            <button key={item.id} type="button" className="flex min-h-11 w-full items-center justify-between gap-3 px-5 py-3 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10" onClick={() => setSelected(item)}>
              <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                {item.name}
                {item.due < today && (
                  <span className="block text-xs text-rose-600 dark:text-rose-400">
                    {t(`เลยกำหนด ${formatFullDate(item.due)}`, `Overdue since ${formatFullDate(item.due)}`)}
                  </span>
                )}
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums text-rose-600 dark:text-rose-400">{formatTHB(-item.amountSatang)}</span>
            </button>
          ))}
        </CardBody>
        {preview && !isLoading && !error && items.length > DASHBOARD_LIST_LIMIT && (
          <CardFooter className="border-t border-border px-5 py-0">
            <Link href="/transactions/due" className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#496c4d] hover:underline dark:text-[#b6d2b6]">
              {t('ดูรายการที่ต้องชำระทั้งหมด', 'View all payments due')} <span aria-hidden="true">→</span>
            </Link>
          </CardFooter>
        )}
      </Card>
      <Modal isOpen={selected !== null} onOpenChange={(open) => !open && setSelected(null)} size="md" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>{t('รายละเอียดที่ต้องชำระ', 'Payment due details')}</ModalHeader>
          <ModalBody>
            {selected && (
              <dl className="divide-y divide-border text-sm">
                {([
                  [messages.transaction.name, selected.name],
                  [messages.transaction.amount, formatTHB(selected.amountSatang)],
                  [t('วันครบกำหนด', 'Due date'), formatFullDate(selected.due)],
                ]).map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 py-3">
                    <dt className="shrink-0 text-muted">{label}</dt>
                    <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </ModalBody>
          <ModalFooter>
            <Button className="min-h-11" variant="light" onPress={() => setSelected(null)}>{messages.common.close}</Button>
            {selected && <Button as={Link} href={selected.href} color="primary" className="min-h-11">{selected.id.startsWith('card:') ? t('ดูรายการ', 'View transactions') : t('ไปหน้าชำระ', 'Go to pay')}</Button>}
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
