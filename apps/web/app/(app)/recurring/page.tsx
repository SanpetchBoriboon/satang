'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Checkbox, Chip } from '@heroui/react';
import { formatTHB } from '@expense-planner/shared';
import { formatDay, todayISO } from '@/lib/date';
import { PAYMENT_SOURCES, THAI_BANKS } from '@/mock/finance';
import { recordPayment } from '@/mock/payments';
import { notifySaved } from '@/lib/toast';
import { RecurringSheet } from '@/components/recurring-sheet';
import { SectionTabs } from '@/components/section-tabs';
import {
  CYCLE_LABEL,
  SEED_RECURRING,
  advanceDueDate,
  loadRecurring,
  saveRecurring,
  type RecurringItem,
} from '@/mock/recurring';

const CARD = 'border border-border bg-surface';

const bankByCode = new Map(THAI_BANKS.map((b) => [b.code, b]));
const methodById = new Map(PAYMENT_SOURCES.map((m) => [m.id, m]));

/** ประมาณยอดต่อเดือน (satang) — รายปีหาร 12 แบบปัดเต็มสตางค์ ใช้เพื่อสรุปเท่านั้น */
const perMonth = (item: RecurringItem) =>
  item.cycle === 'monthly' ? item.amountSatang : Math.round(item.amountSatang / 12);

/** จำนวนวันถึงกำหนด (ติดลบ = เลยกำหนดแล้ว) — เทียบแบบ UTC เพื่อไม่ให้ขยับตาม timezone */
const daysUntil = (iso: string) =>
  Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${todayISO()}T00:00:00Z`)) / 86_400_000);

export default function RecurringPage() {
  const [items, setItems] = useState<RecurringItem[]>(SEED_RECURRING);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  useEffect(() => {
    const stored = loadRecurring();
    if (stored) setItems(stored);
  }, []);

  const sorted = useMemo(
    () => [...items].sort((a, b) => (a.nextDueDate < b.nextDueDate ? -1 : 1)),
    [items],
  );

  const monthlyTotal = items.reduce((s, item) => s + perMonth(item), 0);

  function openAdd() {
    setEditing(null);
    setIsOpen(true);
  }

  function openEdit(item: RecurringItem) {
    setEditing(item);
    setIsOpen(true);
  }

  function upsert(item: RecurringItem) {
    const isEdit = items.some((i) => i.id === item.id);
    const next = isEdit
      ? items.map((i) => (i.id === item.id ? item : i))
      : [item, ...items];
    setItems(next);
    notifySaved(saveRecurring(next), isEdit ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มรายการประจำแล้ว', item.name);
    setIsOpen(false);
  }

  /** กด "ชำระแล้ว": บันทึกการจ่าย แล้วเลื่อนวันครบกำหนดไปรอบถัดไปทันที */
  function pay(item: RecurringItem) {
    const saved = recordPayment({
      sourceId: item.id,
      name: item.name,
      kind: 'subscription',
      amountSatang: item.amountSatang,
    });
    const next = items.map((i) =>
      i.id === item.id ? { ...i, nextDueDate: advanceDueDate(i.nextDueDate, i.cycle) } : i,
    );
    setItems(next);
    notifySaved(saveRecurring(next) && saved, `ชำระ ${item.name} แล้ว`, formatTHB(item.amountSatang));
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">รายการประจำ</h1>
      <SectionTabs />

      <Card shadow="none" className={CARD}>
        <CardBody className="gap-3 p-4">
          <span className="flex flex-col gap-1">
            <span className="text-xs text-muted">ยอดต่อเดือนรวม (ประมาณ)</span>
            <span className="text-2xl font-semibold tabular-nums">{formatTHB(monthlyTotal)}</span>
          </span>
        </CardBody>
      </Card>

      <section className="flex flex-col gap-3">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted">ไม่พบรายการ</p>
        ) : (
          sorted.map((item) => {
            const method = item.paymentMethodId ? methodById.get(item.paymentMethodId) : undefined;
            const days = daysUntil(item.nextDueDate);
            const overdue = days < 0;
            const soon = !overdue && days <= 7;
            return (
              <Card
                key={item.id}
                shadow="none"
                isPressable
                onPress={() => openEdit(item)}
                className={`${CARD} w-full text-left`}
              >
                <CardBody className="gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex flex-col gap-1">
                      <span className="font-medium">{item.name}</span>
                      <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span>{CYCLE_LABEL[item.cycle]}</span>
                        {item.autoPay && (
                          <Chip size="sm" variant="flat" className="h-5 text-[10px]">
                            ตัดอัตโนมัติ
                          </Chip>
                        )}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="font-medium tabular-nums">{formatTHB(item.amountSatang)}</span>
                      <span className="text-xs text-muted">
                        {item.cycle === 'yearly' ? `~${formatTHB(perMonth(item))}/เดือน` : ''}
                      </span>
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-border pt-3 text-xs">
                    {method && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted">ตัดจาก</span>
                        <span className="flex items-center gap-2 text-right">
                          {method.bankCode && (
                            <span
                              className="size-2.5 rounded-full"
                              style={{ backgroundColor: bankByCode.get(method.bankCode)?.color }}
                            />
                          )}
                          <span className="text-ink">{method.name}</span>
                          <span className="text-muted">({method.detail})</span>
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={overdue ? 'text-rose-600 dark:text-rose-400' : 'text-muted'}
                      >
                        ครบกำหนด {formatDay(item.nextDueDate)}
                      </span>
                      <span className="flex items-center gap-2">
                        {overdue && (
                          <Chip size="sm" color="danger" variant="flat" className="h-5 text-[10px]">
                            เลยกำหนด
                          </Chip>
                        )}
                        {soon && (
                          <Chip size="sm" color="warning" variant="flat" className="h-5 text-[10px]">
                            อีก {days} วัน
                          </Chip>
                        )}
                      </span>
                    </div>

                    {/* กดแล้วเลื่อนไปรอบถัดไปทันที — กัน event ไม่ให้ทะลุไปเปิดฟอร์มแก้ไขของการ์ด */}
                    <div
                      className="pt-0.5"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Checkbox
                        size="sm"
                        radius="full"
                        color="success"
                        lineThrough
                        // ติ๊กไม่ค้าง: กดแล้วบันทึกทันที รอบถัดไปกลายเป็น "ยังไม่ชำระ" จึงกลับเป็นไม่ติ๊ก
                        isSelected={false}
                        onValueChange={() => pay(item)}
                        classNames={{ label: 'text-xs text-ink' }}
                      >
                        ชำระแล้ว
                      </Checkbox>
                    </div>
                  </div>
                </CardBody>
              </Card>
            );
          })
        )}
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
          เพิ่มรายการประจำ
        </Button>
      </div>

      <RecurringSheet
        key={editing?.id ?? 'new'}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={upsert}
        initial={editing}
      />
    </div>
  );
}
