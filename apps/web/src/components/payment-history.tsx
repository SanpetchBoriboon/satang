'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, CardFooter, CardHeader, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import type { PaymentRecord } from '@expense-planner/shared';
import { DASHBOARD_LIST_LIMIT, groupPaymentsByMonth } from '@/lib/dashboard-lists';
import { formatFullDate, formatMonthYear } from '@/lib/date';
import { PAYMENT_RECORD_LABEL } from '@/lib/finance';
import { t } from '@/i18n';
import { messages } from '@/i18n/messages';

export function PaymentHistory({ payments, isLoading, error, preview = false }: {
  payments: PaymentRecord[];
  isLoading: boolean;
  error: boolean;
  preview?: boolean;
}) {
  const [selected, setSelected] = useState<PaymentRecord | null>(null);
  const groups = groupPaymentsByMonth(payments, preview ? DASHBOARD_LIST_LIMIT : undefined);
  const rows: [string, string][] = selected ? [
    [messages.transaction.name, selected.name],
    [messages.transaction.type, PAYMENT_RECORD_LABEL[selected.kind]],
    [messages.transaction.amount, formatTHB(selected.amountSatang)],
    [t('วันที่ชำระ', 'Paid on'), formatFullDate(selected.paidAt)],
  ] : [];
  if (selected?.interestSatang !== undefined && selected.principalSatang !== undefined && selected.balanceAfterSatang !== undefined) {
    rows.push(
      [t('ดอกเบี้ย', 'Interest'), formatTHB(selected.interestSatang)],
      [t('เงินต้น', 'Principal'), formatTHB(selected.principalSatang)],
      [t('ยอดคงเหลือ', 'Balance'), `${selected.balanceBeforeSatang !== undefined ? `${formatTHB(selected.balanceBeforeSatang)} → ` : ''}${formatTHB(selected.balanceAfterSatang)}`],
    );
    if (selected.manuallyAdjusted) rows.push([t('หมายเหตุ', 'Note'), t('ปรับยอดเอง', 'Manually adjusted')]);
  }

  return (
    <>
      <Card shadow="none" className="rounded-[1.5rem] border border-border bg-surface shadow-[0_8px_30px_-20px_rgba(39,56,43,0.2)]">
        {preview && (isLoading || error || groups.length === 0) && (
          <CardHeader className="bg-primary/20 px-5 py-3">
            <h2 className="text-sm font-semibold">{messages.dashboard.paymentHistory}</h2>
          </CardHeader>
        )}
        <CardBody className="divide-y divide-border p-0">
          {isLoading ? (
            <p role="status" className="px-5 py-3 text-sm text-muted">{messages.dashboard.paymentHistoryLoading}</p>
          ) : error ? (
            <p role="alert" className="px-5 py-3 text-sm text-danger">{messages.dashboard.paymentHistoryFailed}</p>
          ) : groups.length === 0 ? (
            <p className="px-5 py-3 text-sm text-muted">{messages.dashboard.noPaymentHistory}</p>
          ) : groups.map(([month, group], index) => (
            <div key={month} className="flex flex-col divide-y divide-border">
              <div className="flex items-center justify-between gap-3 bg-primary/20 px-5 py-3">
                {preview && index === 0 ? (
                  <h2 className="min-w-0 text-sm font-semibold">{messages.dashboard.paymentHistory}</h2>
                ) : (
                  <span className="text-sm">{formatMonthYear(new Date(`${month}-01T00:00:00+07:00`))}</span>
                )}
                <span className="shrink-0 text-sm tabular-nums">{t(`รวมทั้งเดือน ${formatTHB(group.totalSatang)}`, `Monthly total ${formatTHB(group.totalSatang)}`)}</span>
              </div>
              {group.items.map((payment) => (
                <button key={payment.id} type="button" className="flex min-h-11 w-full items-center justify-between gap-3 px-5 py-3 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10" onClick={() => setSelected(payment)}>
                  <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{payment.name}</span>
                  <span className="shrink-0 whitespace-nowrap tabular-nums text-rose-600 dark:text-rose-400">{formatTHB(-payment.amountSatang)}</span>
                </button>
              ))}
            </div>
          ))}
        </CardBody>
        {preview && !isLoading && !error && payments.length > DASHBOARD_LIST_LIMIT && (
          <CardFooter className="border-t border-border px-5 py-0">
            <Link href="/transactions/payments" className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#496c4d] hover:underline dark:text-[#b6d2b6]">
              {t('ดูประวัติการชำระทั้งหมด', 'View all payment history')} <span aria-hidden="true">→</span>
            </Link>
          </CardFooter>
        )}
      </Card>
      <Modal isOpen={selected !== null} onOpenChange={(open) => !open && setSelected(null)} size="md" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>{t('รายละเอียดการชำระ', 'Payment details')}</ModalHeader>
          <ModalBody>
            <dl className="divide-y divide-border text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{label}</dt>
                  <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
          </ModalBody>
          <ModalFooter><Button className="min-h-11" onPress={() => setSelected(null)}>{messages.common.close}</Button></ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
