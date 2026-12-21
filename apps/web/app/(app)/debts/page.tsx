'use client';

import { useEffect, useState } from 'react';
import { Button, Card, CardBody, Checkbox, Progress } from '@heroui/react';
import { formatTHB, remainingAfterPayment } from '@expense-planner/shared';
import { addMonths, formatDay } from '@/lib/date';
import { notifySaved } from '@/lib/toast';
import { DEBTS, DEBT_KIND_LABEL, loadDebts, saveDebts, type Debt } from '@/mock/finance';
import { recordPayment } from '@/mock/payments';
import { DebtSheet } from '@/components/debt-sheet';
import { ExtraPaymentModal } from '@/components/extra-payment-modal';

const CARD = 'border border-border bg-surface';

export default function DebtsPage() {
  const [debts, setDebts] = useState<Debt[]>(DEBTS);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  // เปลี่ยน key ทุกครั้งที่เปิด เพื่อให้ฟอร์ม remount และไม่ค้างค่าเดิม
  const [formId, setFormId] = useState(0);
  /** หนี้ที่กำลังชำระโป๊ะ (เปิด popup) */
  const [extraFor, setExtraFor] = useState<Debt | null>(null);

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
    const isEdit = debts.some((d) => d.id === debt.id);
    const next = isEdit
      ? debts.map((d) => (d.id === debt.id ? debt : d))
      : [debt, ...debts];
    setDebts(next);
    notifySaved(saveDebts(next), isEdit ? 'บันทึกการแก้ไขหนี้แล้ว' : 'เพิ่มหนี้แล้ว', debt.name);
    setIsOpen(false);
  }

  /**
   * ชำระหนึ่งงวด (ค่าเริ่มต้น = ยอดขั้นต่ำ) หรือโป๊ะ (ส่งยอดที่จ่ายจริงมา): ตัดยอดคงเหลือตามที่จ่าย
   * แล้วเลื่อนวันครบกำหนดไปเดือนถัดไปหนึ่งเดือน — จ่ายจนเหลือ 0 = ผ่อนครบ หยุดที่วันเดิม
   */
  function pay(debt: Debt, amountSatang = debt.minPaymentSatang) {
    const remaining = remainingAfterPayment(debt.outstandingSatang, amountSatang);
    // จ่ายจริง = ส่วนที่ตัดออกได้ (งวดสุดท้ายเหลือน้อยกว่าหนึ่งงวด จ่ายแค่ที่เหลือ)
    const paidSatang = debt.outstandingSatang - remaining;
    const cleared = remaining === 0;
    const next = debts.map((d) =>
      d.id === debt.id
        ? { ...d, outstandingSatang: remaining, dueDate: cleared ? d.dueDate : addMonths(d.dueDate, 1) }
        : d,
    );
    setDebts(next);
    const saved = recordPayment({ sourceId: debt.id, name: debt.name, kind: 'debt', amountSatang: paidSatang });
    notifySaved(
      saveDebts(next) && saved,
      `ชำระ ${debt.name} แล้ว`,
      `${formatTHB(paidSatang)}${cleared ? ' · ผ่อนครบทุกงวดแล้ว' : ''}`,
    );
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
          const finished = debt.outstandingSatang === 0;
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
                      {DEBT_KIND_LABEL[debt.kind]} ·{' '}
                      {finished ? (
                        <span className="text-emerald-600 dark:text-emerald-400">ผ่อนครบทุกงวดแล้ว</span>
                      ) : (
                        `ครบกำหนด ${formatDay(debt.dueDate)}`
                      )}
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

                {/* กัน event ไม่ให้ทะลุไปเปิดฟอร์มแก้ไขของการ์ด; ผ่อนครบแล้วไม่มีปุ่ม */}
                {!finished && (
                  <div
                    className="flex items-center justify-between gap-2 border-t border-border pt-3"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Checkbox
                      size="sm"
                      radius="full"
                      color="success"
                      lineThrough
                      // ติ๊กไม่ค้าง: กดแล้วบันทึกทันที งวดถัดไปกลายเป็น "ยังไม่ชำระ" จึงกลับเป็นไม่ติ๊ก
                      isSelected={false}
                      onValueChange={() => pay(debt)}
                      classNames={{ label: 'text-xs text-ink' }}
                    >
                      ชำระแล้ว
                    </Checkbox>
                    <Button size="sm" variant="flat" className="min-h-11" onPress={() => setExtraFor(debt)}>
                      ชำระโป๊ะ
                    </Button>
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })}
      </section>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto w-full max-w-md px-5">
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

      {extraFor && (
        <ExtraPaymentModal
          key={extraFor.id}
          isOpen
          onClose={() => setExtraFor(null)}
          onConfirm={(paidSatang) => pay(extraFor, paidSatang)}
          name={extraFor.name}
          installmentSatang={extraFor.minPaymentSatang}
          outstandingSatang={extraFor.outstandingSatang}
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
