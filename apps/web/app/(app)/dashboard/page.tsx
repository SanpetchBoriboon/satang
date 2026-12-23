'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import { notifyLoadFailed, notifySaved } from '@/lib/toast';
import { AddTransactionSheet } from '@/components/add-transaction-sheet';
import { todayISO } from '@/lib/date';
import { loadDebts, type Debt } from '@/mock/finance';
import { loadPayments, PAYMENT_KIND_LABEL, type PaymentRecord } from '@/mock/payments';
import { loadRecurring, type RecurringItem } from '@/mock/recurring';
import { loadTransactions, saveTransactions, type Transaction } from '@/mock/transactions';
import { isMockup } from '@/mock/mode';

/** ยอดยกมาก่อนรายการทั้งหมด — mock จนกว่าจะมี API */
const OPENING_BALANCE_SATANG = isMockup ? 4_821_350 : 0;

const CARD = 'border border-border bg-surface';

const DAY_MONTH = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Bangkok',
});

function formatDay(iso: string) {
  return DAY_MONTH.format(new Date(`${iso}T00:00:00+07:00`));
}

const MONTH_YEAR = new Intl.DateTimeFormat('th-TH', {
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Bangkok',
});

/** `YYYY-MM` -> "ธันวาคม 2569" */
function formatMonth(key: string) {
  return MONTH_YEAR.format(new Date(`${key}-01T00:00:00+07:00`));
}

/** ประวัติการชำระทั้งหมด จัดกลุ่มรายเดือน (ใหม่ -> เก่า) พร้อมยอดรวมที่จ่ายจริงในเดือนนั้น */
function groupByMonth(payments: PaymentRecord[]) {
  const groups = new Map<string, { totalSatang: number; items: PaymentRecord[] }>();
  for (const payment of payments) {
    const key = payment.paidAt.slice(0, 7);
    const group = groups.get(key) ?? { totalSatang: 0, items: [] };
    group.totalSatang += payment.amountSatang;
    group.items.push(payment);
    groups.set(key, group);
  }
  return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

export default function DashboardPage() {
  const [items, setItems] = useState<Transaction[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [upcomingError, setUpcomingError] = useState(false);
  const [paymentsError, setPaymentsError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [today, setToday] = useState(todayISO);

  useEffect(() => {
    const nextMidnight = new Date(`${today}T00:00:00+07:00`).getTime() + 86_400_000;
    const timer = setTimeout(() => setToday(todayISO()), Math.max(0, nextMidnight - Date.now()) + 100);
    return () => clearTimeout(timer);
  }, [today]);

  useEffect(() => {
    Promise.all([
      loadTransactions()
        .then(setItems)
        .catch((error: unknown) => notifyLoadFailed('รายการ', error)),
      loadPayments()
        .then(setPayments)
        .catch((error: unknown) => {
          setPaymentsError(true);
          notifyLoadFailed('ประวัติชำระ', error);
        }),
      Promise.all([loadDebts(), loadRecurring()])
        .then(([loadedDebts, loadedRecurring]) => {
          setDebts(loadedDebts);
          setRecurring(loadedRecurring);
        })
        .catch((error: unknown) => {
          setUpcomingError(true);
          notifyLoadFailed('งวดที่ใกล้ถึง', error);
        }),
    ]).finally(() => setIsLoading(false));
  }, []);

  const income = items.reduce((sum, tx) => (tx.amountSatang > 0 ? sum + tx.amountSatang : sum), 0);
  const expense = items.reduce((sum, tx) => (tx.amountSatang < 0 ? sum + Math.abs(tx.amountSatang) : sum), 0);
  const paymentsByMonth = groupByMonth(payments);
  const paidThisMonth = new Set(
    payments
      .filter((payment) => payment.paidAt.slice(0, 7) === today.slice(0, 7) && payment.paidAt <= today)
      .map((payment) => `${payment.kind}:${payment.sourceId}`),
  );
  const upcoming = [
    ...debts
      .filter((debt) =>
        debt.outstandingSatang > 0 && debt.dueDate >= today && !paidThisMonth.has(`debt:${debt.id}`),
      )
      .map((debt) => ({
        id: `debt:${debt.id}`,
        name: debt.name,
        due: debt.dueDate,
        amountSatang: Math.min(debt.minPaymentSatang, debt.outstandingSatang),
        href: '/debts',
      })),
    ...recurring
      .filter((item) => item.nextDueDate >= today && !paidThisMonth.has(`subscription:${item.id}`))
      .map((item) => ({
        id: `recurring:${item.id}`,
        name: item.name,
        due: item.nextDueDate,
        amountSatang: item.amountSatang,
        href: `/recurring?month=${item.nextDueDate.slice(0, 7)}`,
      })),
  ].sort((a, b) => a.due.localeCompare(b.due));

  async function addTransaction(tx: Transaction) {
    try {
      const next = [tx, ...await loadTransactions()];
      const saved = await saveTransactions(next);
      if (saved) setItems(next);
      notifySaved(saved, 'เพิ่มรายการแล้ว', `${tx.name} ${formatTHB(tx.amountSatang)}`);
    } catch (error: unknown) {
      notifyLoadFailed('รายการ', error);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted">{isMockup ? 'ยอดคงเหลือรวม' : 'คงเหลือจากรายการ'}</p>
        <p className="text-3xl font-semibold tabular-nums">
          {isLoading ? 'กำลังโหลด...' : formatTHB(OPENING_BALANCE_SATANG + income - expense)}
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">รายรับรวม</span>
            <span className="text-lg font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
              {isLoading ? 'กำลังโหลด...' : formatTHB(income)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">รายจ่ายรวม</span>
            <span className="text-lg font-medium tabular-nums text-rose-600 dark:text-rose-400">
              {isLoading ? 'กำลังโหลด...' : formatTHB(expense)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={`col-span-2 ${CARD}`}>
          <CardBody className="flex-row items-center justify-between p-4">
            <span className="text-xs text-muted">คงเหลือจากรายการ</span>
            <span className="font-medium tabular-nums">
              {isLoading ? 'กำลังโหลด...' : formatTHB(income - expense)}
            </span>
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">งวดที่ใกล้ถึง</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">กำลังโหลดงวดที่ใกล้ถึง...</p>
            ) : upcomingError || paymentsError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">โหลดงวดที่ใกล้ถึงไม่สำเร็จ</p>
            ) : upcoming.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">ไม่มีรายการที่ยังไม่ชำระและครบกำหนดตั้งแต่วันนี้</p>
            ) : upcoming.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                aria-label={`ไปหน้าชำระ ${item.name}`}
                className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted">ครบกำหนด {formatDay(item.due)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">{formatTHB(item.amountSatang)}</span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="size-4 text-muted">
                    <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </Link>
            ))}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">ประวัติชำระค่างวด</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">กำลังโหลดประวัติ...</p>
            ) : paymentsError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">โหลดประวัติชำระไม่สำเร็จ</p>
            ) : paymentsByMonth.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">
                ยังไม่มีประวัติ — กด “ชำระแล้ว” ในหน้าหนี้หรือรายการประจำ
              </p>
            ) : (
              paymentsByMonth.map(([month, group]) => (
                <div key={month} className="flex flex-col divide-y divide-border">
                  <div className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="text-xs font-medium text-ink">{formatMonth(month)}</span>
                    <span className="text-xs text-muted tabular-nums">
                      รวม {formatTHB(group.totalSatang)}
                    </span>
                  </div>
                  {group.items.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="flex flex-col">
                        <span className="font-medium">{payment.name}</span>
                        <span className="text-xs text-muted">
                          {PAYMENT_KIND_LABEL[payment.kind]} · {formatDay(payment.paidAt)}
                        </span>
                        {payment.interestSatang !== undefined &&
                          payment.principalSatang !== undefined &&
                          payment.balanceAfterSatang !== undefined && (
                            <span className="text-xs text-muted">
                              ดอกเบี้ย {formatTHB(payment.interestSatang)} · ตัดต้น{' '}
                              {formatTHB(payment.principalSatang)} · ยอด{' '}
                              {payment.balanceBeforeSatang !== undefined
                                ? `${formatTHB(payment.balanceBeforeSatang)} → `
                                : ''}
                              {formatTHB(payment.balanceAfterSatang)}
                              {payment.manuallyAdjusted ? ' · ปรับเอง' : ''}
                            </span>
                          )}
                      </span>
                      <span className="tabular-nums text-rose-600 dark:text-rose-400">
                        {formatTHB(-payment.amountSatang)}
                      </span>
                    </div>
                  ))}
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">รายการล่าสุด</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">กำลังโหลดรายการ...</p>
            ) : items.slice(0, 5).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="flex flex-col">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted">
                    {item.category} · {formatDay(item.date)}
                  </span>
                </span>
                <span
                  className={`tabular-nums ${
                    item.amountSatang < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatTHB(item.amountSatang)}
                </span>
              </div>
            ))}
          </CardBody>
        </Card>
      </section>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto w-full max-w-md px-5">
        <Button
          color="primary"
          radius="full"
          className="pointer-events-auto h-12 w-full text-base font-medium shadow-lg"
          isDisabled={isLoading}
          onPress={() => setIsAdding(true)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="size-5"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          เพิ่มรายการ
        </Button>
      </div>

      <AddTransactionSheet
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        onSubmit={addTransaction}
      />
    </div>
  );
}
