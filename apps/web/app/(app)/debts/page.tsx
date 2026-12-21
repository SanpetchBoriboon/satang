'use client';

import { useEffect, useState } from 'react';
import { Button, Card, CardBody, Progress } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import { formatDay } from '@/lib/date';
import { DEBTS, DEBT_KIND_LABEL, loadDebts, saveDebts, type Debt } from '@/mock/finance';
import {
  SEED_RECURRING,
  loadRecurring,
  recurringFromDebt,
  saveRecurring,
} from '@/mock/recurring';
import { DebtSheet } from '@/components/debt-sheet';

const CARD = 'border border-border bg-surface';

export default function DebtsPage() {
  const [debts, setDebts] = useState<Debt[]>(DEBTS);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  // เปลี่ยน key ทุกครั้งที่เปิด เพื่อให้ฟอร์ม remount และไม่ค้างค่าเดิม
  const [formId, setFormId] = useState(0);

  useEffect(() => {
    const stored = loadDebts();
    if (stored) setDebts(stored);
  }, []);

  const total = debts.reduce((s, d) => s + d.outstandingSatang, 0);
  const minTotal = debts.reduce((s, d) => s + d.minPaymentSatang, 0);

  function openAdd() {
    setEditing(null);
    setFormId((n) => n + 1);
    setIsOpen(true);
  }

  function openEdit(debt: Debt) {
    setEditing(debt);
    setFormId((n) => n + 1);
    setIsOpen(true);
  }

  function upsert(debt: Debt) {
    const next = debts.some((d) => d.id === debt.id)
      ? debts.map((d) => (d.id === debt.id ? debt : d))
      : [debt, ...debts];
    setDebts(next);
    saveDebts(next);

    // link กับรายการประจำ: หนี้เป็นตัวหลัก -> create/update ค่างวดที่ผูกด้วย id r-<debtId>
    const linked = recurringFromDebt(debt);
    const recurring = loadRecurring() ?? SEED_RECURRING;
    const nextRecurring = recurring.some((r) => r.id === linked.id)
      ? recurring.map((r) => (r.id === linked.id ? linked : r))
      : [linked, ...recurring];
    saveRecurring(nextRecurring);

    setIsOpen(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">หนี้</h1>

      <Card shadow="none" className={CARD}>
        <CardBody className="gap-1 p-4">
          <span className="text-xs text-muted">ยอดค้างชำระรวม</span>
          <span className="text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {formatTHB(total)}
          </span>
          <span className="text-xs text-muted">ยอดขั้นต่ำเดือนนี้รวม {formatTHB(minTotal)}</span>
        </CardBody>
      </Card>

      <section className="flex flex-col gap-3">
        {debts.map((debt) => {
          const pct = Math.round((debt.outstandingSatang / debt.totalSatang) * 100);
          return (
            <Card
              key={debt.id}
              shadow="none"
              isPressable
              onPress={() => openEdit(debt)}
              className={`${CARD} w-full text-left`}
            >
              <CardBody className="gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex flex-col">
                    <span className="font-medium">{debt.name}</span>
                    <span className="text-xs text-muted">
                      {DEBT_KIND_LABEL[debt.kind]} · ครบกำหนด {formatDay(debt.dueDate)}
                    </span>
                  </span>
                  <span className="font-medium tabular-nums">{formatTHB(debt.outstandingSatang)}</span>
                </div>

                <Progress aria-label={`สัดส่วนหนี้ ${debt.name}`} value={pct} color="danger" size="sm" />

                <div className="flex items-center justify-between text-xs text-muted">
                  <span>ยอดขั้นต่ำ {formatTHB(debt.minPaymentSatang)}</span>
                  <span>
                    {pct}% ของ{debt.kind === 'credit-card' ? 'วงเงิน' : 'ยอดตั้งต้น'}
                  </span>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </section>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 mx-auto w-full max-w-md px-5">
        <Button
          color="primary"
          radius="full"
          className="pointer-events-auto h-12 w-full text-base font-medium shadow-lg"
          onPress={openAdd}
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
          เพิ่มหนี้
        </Button>
      </div>

      <DebtSheet
        key={formId}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={upsert}
        initial={editing}
      />
    </div>
  );
}
