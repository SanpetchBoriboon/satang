'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Progress } from '@heroui/react';
import { formatPercentBps, formatTHB } from '@expense-planner/shared';
import type { Debt } from '@expense-planner/shared';
import { formatDay, compareDueDay } from '@/lib/date';
import { DEBT_KIND_LABEL } from '@/lib/finance';
import { fetchDebts, payDebt, saveDebt, type Stored } from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { DebtSheet } from '@/components/debt-sheet';
import { DebtPaymentModal } from '@/components/debt-payment-modal';
import { SectionTabs } from '@/components/section-tabs';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';

export default function DebtsPage() {
  const [debts, setDebts] = useState<Stored<Debt>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Stored<Debt> | null>(null);
  // เปลี่ยน key ทุกครั้งที่เปิด เพื่อให้ฟอร์ม remount และไม่ค้างค่าเดิม
  const [formId, setFormId] = useState(0);
  /** หนี้ที่กำลังชำระ (ยอดเริ่มต้นในฟอร์มคือค่างวดขั้นต่ำ) */
  const [payFor, setPayFor] = useState<Stored<Debt> | null>(null);

  const load = () =>
    fetchDebts()
      .then(setDebts)
      .catch((error: unknown) => notifyLoadFailed('หนี้', error));

  useEffect(() => {
    void load().finally(() => setIsLoading(false));
  }, []);

  const total = debts.reduce((s, d) => s + d.outstandingSatang, 0);
  const minTotal = debts.reduce((s, d) => s + d.minPaymentSatang, 0);

  function openAdd() {
    setEditing(null);
    setFormId((n) => n + 1);
    setIsOpen(true);
  }

  function openEdit(debt: Stored<Debt>) {
    setEditing(debt);
    setFormId((n) => n + 1);
    setIsOpen(true);
  }

  async function upsert(debt: Debt) {
    try {
      const saved = await saveDebt(debt, editing?.version);
      setDebts((current) => editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...current]);
      notifySaved(editing ? 'บันทึกการแก้ไขหนี้แล้ว' : 'เพิ่มหนี้แล้ว', saved.name);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void load();
      return false;
    }
  }

  /**
   * ชำระหนึ่งงวด (ค่าเริ่มต้น = ยอดขั้นต่ำ) หรือโป๊ะ (ส่งยอดที่จ่ายจริงมา): ระบบตัดยอดคงเหลือ
   * เลื่อนวันครบกำหนด และบันทึกประวัติกับรายจ่ายพร้อมกัน — จ่ายจนเหลือ 0 = ผ่อนครบ หยุดที่วันเดิม
   */
  async function pay(
    debt: Stored<Debt>,
    { paidSatang, manuallyAdjusted, ...adjustment }: {
      paidSatang: number;
      interestSatang: number;
      principalSatang: number;
      remainingBalanceSatang: number;
      manuallyAdjusted: boolean;
    },
  ) {
    try {
      const result = await payDebt(debt, { amountSatang: paidSatang, ...(manuallyAdjusted ? { adjustment } : {}) });
      setDebts((current) => current.map((item) => (item.id === result.debt.id ? result.debt : item)));
      const { interestSatang = 0, principalSatang = 0 } = result.payment;
      notifySaved(
        `ชำระ ${debt.name} แล้ว`,
        `${formatTHB(result.payment.amountSatang)} · ดอกเบี้ย ${formatTHB(interestSatang)} · ตัดต้น ${formatTHB(principalSatang)}${result.debt.outstandingSatang === 0 ? ' · ผ่อนครบทุกงวดแล้ว' : ''}`,
      );
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void load();
      return false;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">หนี้</h1>
      <SectionTabs />

      <Card shadow="none" className={CARD}>
        <CardBody className="gap-1 p-4">
          <span className="text-xs text-muted">ยอดค้างชำระรวม</span>
          <span className="text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {isLoading ? 'กำลังโหลด...' : formatTHB(total)}
          </span>
          <span className="text-xs text-muted">
            {isLoading ? 'กำลังโหลดข้อมูลหนี้...' : `ยอดขั้นต่ำเดือนนี้รวม ${formatTHB(minTotal)}`}
          </span>
        </CardBody>
      </Card>

      <nav aria-label="เครื่องมือหนี้" className="grid grid-cols-2 gap-3">
        <Link
          href="/transactions/debts/statements"
          className="flex min-h-11 items-center justify-center rounded-full border border-border bg-surface px-3 text-center text-sm font-medium"
        >
          ใบแจ้งยอด
        </Link>
        <Link
          href="/transactions/debts/calculator"
          className="flex min-h-11 items-center justify-center rounded-full border border-border bg-surface px-3 text-center text-sm font-medium"
        >
          คำนวณสินเชื่อ
        </Link>
      </nav>

      <section className="flex flex-col gap-3">
        {isLoading ? (
          <p role="status" className="text-sm text-muted">กำลังโหลดหนี้...</p>
        ) : [...debts].sort((a, b) => compareDueDay({ date: a.dueDate, name: a.name }, { date: b.dueDate, name: b.name })).map((debt) => {
          const pct = Math.round((debt.outstandingSatang / debt.totalSatang) * 100);
          const finished = debt.outstandingSatang === 0;
          const installmentStatus =
            debt.installmentsTotal !== undefined
              ? debt.installmentsPaid !== undefined
                ? `ชำระแล้ว ${finished ? debt.installmentsTotal : debt.installmentsPaid}/${debt.installmentsTotal} เดือน · เหลือ ${
                    finished ? 0 : Math.max(0, debt.installmentsTotal - debt.installmentsPaid)
                  } เดือน · `
                : `ระยะเวลา ${debt.installmentsTotal} เดือน · ไม่ระบุจำนวนงวดที่ชำระแล้ว · `
              : 'ไม่ระบุระยะเวลา · ';
          return (
            <Card key={debt.id} shadow="none" className={`${CARD} w-full`}>
              <CardBody className="gap-3 p-4">
                {/* แตะหัวการ์ดเพื่อแก้ไข: ต้องเป็น <button> จริงเพื่อ a11y แต่ห้ามซ้อนปุ่ม
                    (การ์ดห้าม isPressable เพราะจะกลายเป็น <button> แล้วซ้อนกับปุ่มด้านใน) */}
                <button
                  type="button"
                  onClick={() => openEdit(debt)}
                  aria-label={`แก้ไข ${debt.name}`}
                  className="flex min-h-11 w-full items-start justify-between gap-3 text-left"
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{debt.name}</span>
                    <span className="text-xs text-muted">
                      {DEBT_KIND_LABEL[debt.kind]} ·{' '}
                      {debt.interestMethod === 'flat' ? 'อัตราคงที่' : 'ลดต้นลดดอก'}{' '}
                      {formatPercentBps(debt.annualInterestRateBps)}% · {installmentStatus}
                      {finished ? (
                        <span className="text-emerald-600 dark:text-emerald-400">ผ่อนครบทุกงวดแล้ว</span>
                      ) : (
                        `ครบกำหนด ${formatDay(debt.dueDate)}`
                      )}
                    </span>
                  </span>
                  <span className="font-medium tabular-nums">{formatTHB(debt.outstandingSatang)}</span>
                </button>

                <Progress aria-label={`สัดส่วนหนี้ ${debt.name}`} value={pct} color="danger" size="sm" />

                <div className="flex items-center justify-between text-xs text-muted">
                  <span>ยอดขั้นต่ำ {formatTHB(debt.minPaymentSatang)}</span>
                  <span>
                    {pct}% ของ{debt.kind === 'credit-card' ? 'วงเงิน' : 'ยอดตั้งต้น'}
                  </span>
                </div>

                {/* ผ่อนครบแล้วไม่มีปุ่มชำระ; แก้ไขทำได้จากหัวการ์ดด้านบน */}
                {!finished && (
                  <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-xs text-muted">
                      ยอดชำระเริ่มต้น {formatTHB(Math.min(debt.minPaymentSatang, debt.outstandingSatang))}
                    </span>
                    <Button
                      size="sm"
                      color="primary"
                      className="min-h-11"
                      aria-label={`ชำระ ${debt.name}`}
                      onPress={() => setPayFor(debt)}
                    >
                      ชำระ
                    </Button>
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })}
      </section>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto w-full max-w-md px-5 lg:bottom-6 lg:left-60">
        <Button
          color="primary"
          radius="full"
          className="pointer-events-auto h-12 w-full text-base font-medium shadow-lg"
          isDisabled={isLoading}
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

      {payFor && (
        <DebtPaymentModal
          key={payFor.id}
          isOpen
          onClose={() => setPayFor(null)}
          debt={payFor}
          onConfirm={(payment) => pay(payFor, payment)}
        />
      )}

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
