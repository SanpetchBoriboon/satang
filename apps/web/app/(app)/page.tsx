'use client';

import { useEffect, useState } from 'react';
import { Button, Card, CardBody } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import { notifyLoadFailed, notifySaved } from '@/lib/toast';
import { AddTransactionSheet } from '@/components/add-transaction-sheet';
import { loadPayments, PAYMENT_KIND_LABEL, type PaymentRecord } from '@/mock/payments';
import { loadTransactions, saveTransactions, type Transaction } from '@/mock/transactions';

/** ยอดยกมาก่อนรายการทั้งหมด — mock จนกว่าจะมี API */
const OPENING_BALANCE_SATANG = 4_821_350;

const UPCOMING = [
  { id: 'u1', name: 'บัตรเครดิต KBank', due: '2026-12-25', amountSatang: 845_000 },
  { id: 'u2', name: 'สินเชื่อส่วนบุคคล', due: '2026-12-28', amountSatang: 612_500 },
];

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

export default function OverviewPage() {
  const [items, setItems] = useState<Transaction[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    Promise.all([
      loadTransactions()
        .then(setItems)
        .catch((error: unknown) => notifyLoadFailed('รายการ', error)),
      loadPayments()
        .then(setPayments)
        .catch((error: unknown) => notifyLoadFailed('ประวัติชำระ', error)),
    ]).finally(() => setIsLoading(false));
  }, []);

  const income = items.reduce((sum, tx) => (tx.amountSatang > 0 ? sum + tx.amountSatang : sum), 0);
  const expense = items.reduce((sum, tx) => (tx.amountSatang < 0 ? sum + Math.abs(tx.amountSatang) : sum), 0);
  const paymentsByMonth = groupByMonth(payments);

  async function addTransaction(tx: Transaction) {
    const next = [tx, ...items];
    setItems(next);
    notifySaved(await saveTransactions(next), 'เพิ่มรายการแล้ว', `${tx.name} ${formatTHB(tx.amountSatang)}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted">ยอดคงเหลือรวม</p>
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
            {UPCOMING.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="flex flex-col">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted">ครบกำหนด {formatDay(item.due)}</span>
                </span>
                <span className="tabular-nums">{formatTHB(item.amountSatang)}</span>
              </div>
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
