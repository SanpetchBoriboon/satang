'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Checkbox, Chip, Tab, Tabs } from '@heroui/react';
import { formatTHB, remainingAfterPayment } from '@expense-planner/shared';
import { formatDay, todayISO } from '@/lib/date';
import { DEBTS, PAYMENT_SOURCES, THAI_BANKS, loadDebts, saveDebts, type Debt } from '@/mock/finance';
import { loadPayments, savePayments, type PaymentRecord } from '@/mock/payments';
import {
  loadTransactions,
  saveTransactions,
  SEED_TRANSACTIONS,
  type Transaction,
} from '@/mock/transactions';
import { RecurringSheet } from '@/components/recurring-sheet';
import { SectionTabs } from '@/components/section-tabs';
import {
  CYCLE_LABEL,
  RECURRING_KIND_LABEL,
  SEED_RECURRING,
  advanceDueDate,
  debtIdFromRecurring,
  loadRecurring,
  saveRecurring,
  type RecurringItem,
} from '@/mock/recurring';

type Filter = 'all' | 'debt' | 'subscription';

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
  const [debts, setDebts] = useState<Debt[]>(DEBTS);
  const [filter, setFilter] = useState<Filter>('all');
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);

  useEffect(() => {
    const storedRecurring = loadRecurring();
    if (storedRecurring) setItems(storedRecurring);
    const storedDebts = loadDebts();
    if (storedDebts) setDebts(storedDebts);
  }, []);

  const debtById = useMemo(() => new Map(debts.map((d) => [d.id, d])), [debts]);

  /** หนี้ที่ผูกกับค่างวดนี้ (id `r-<debtId>`) — ใช้ตัดยอดคงเหลือตอนกดชำระ */
  const linkedDebt = (item: RecurringItem) =>
    item.kind === 'debt' ? debtById.get(debtIdFromRecurring(item.id)) : undefined;

  const sorted = useMemo(
    () => [...items].sort((a, b) => (a.nextDueDate < b.nextDueDate ? -1 : 1)),
    [items],
  );
  const visible = sorted.filter((item) => filter === 'all' || item.kind === filter);

  const monthlyTotal = items.reduce((s, item) => s + perMonth(item), 0);
  const debtTotal = items.reduce((s, item) => (item.kind === 'debt' ? s + perMonth(item) : s), 0);
  const subTotal = monthlyTotal - debtTotal;

  function openAdd() {
    setEditing(null);
    setIsOpen(true);
  }

  function openEdit(item: RecurringItem) {
    setEditing(item);
    setIsOpen(true);
  }

  function upsert(item: RecurringItem) {
    const next = items.some((i) => i.id === item.id)
      ? items.map((i) => (i.id === item.id ? item : i))
      : [item, ...items];
    setItems(next);
    saveRecurring(next);
    setIsOpen(false);
  }

  /**
   * กด "ชำระแล้ว": ตัดยอดคงเหลือของหนี้หนึ่งงวด แล้วเลื่อนวันครบกำหนดไปรอบถัดไปทันที
   * ถ้างวดนี้จ่ายจนยอดเหลือ 0 = หมดงวด -> หยุดที่รอบเดิม แล้วขึ้น "ผ่อนครบทุกงวดแล้ว"
   * สมาชิกรายเดือน (ไม่มีหนี้ผูก) เลื่อนรอบไปเรื่อย ๆ ไม่มีวันจบ
   * บันทึกประวัติการชำระ + สร้างรายจ่าย เพื่อให้ยอดคงเหลือรวมบนหน้าภาพรวมลดลงจริง
   */
  function pay(item: RecurringItem) {
    const debt = linkedDebt(item);
    const remaining = debt ? remainingAfterPayment(debt.outstandingSatang, item.amountSatang) : null;
    const cleared = remaining === 0;
    const nextDue = cleared ? item.nextDueDate : advanceDueDate(item.nextDueDate, item.cycle);
    // จ่ายจริง = ส่วนที่ตัดออกได้ (กรณีเหลือน้อยกว่าหนึ่งงวด จ่ายแค่ที่เหลือ)
    const paidSatang = debt && remaining !== null ? debt.outstandingSatang - remaining : item.amountSatang;
    const today = todayISO();

    if (debt && remaining !== null) {
      // เก็บยอดคงเหลือ + วันครบกำหนดของหนี้ให้ตรงกับค่างวด (หน้ารายการหนี้อ่านค่าจากที่นี่)
      const nextDebts = debts.map((d) =>
        d.id === debt.id ? { ...d, outstandingSatang: remaining, dueDate: nextDue } : d,
      );
      setDebts(nextDebts);
      saveDebts(nextDebts);
    }

    const payment: PaymentRecord = {
      id: crypto.randomUUID(),
      recurringId: item.id,
      name: item.name,
      kind: item.kind,
      amountSatang: paidSatang,
      paidAt: today,
    };
    savePayments([payment, ...(loadPayments() ?? [])]);

    // ลงเป็นรายจ่าย: สมาชิกรายเดือนใช้หมวดของตัวเอง ที่เหลือเข้าหมวด "อื่น ๆ"
    const tx: Transaction = {
      id: crypto.randomUUID(),
      name: item.name,
      category: item.kind === 'subscription' ? 'สมาชิกรายเดือน' : 'อื่น ๆ',
      date: today,
      amountSatang: -paidSatang,
    };
    saveTransactions([tx, ...(loadTransactions() ?? SEED_TRANSACTIONS)]);

    const nextItems = items.map((i) => (i.id === item.id ? { ...i, nextDueDate: nextDue } : i));
    setItems(nextItems);
    saveRecurring(nextItems);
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
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-2 rounded-full bg-rose-500" />
              ค่างวดหนี้
            </span>
            <span className="tabular-nums text-rose-600 dark:text-rose-400">{formatTHB(debtTotal)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-2 rounded-full bg-sky-500" />
              สมาชิกรายเดือน
            </span>
            <span className="tabular-nums text-sky-600 dark:text-sky-400">{formatTHB(subTotal)}</span>
          </div>
        </CardBody>
      </Card>

      <Tabs
        aria-label="กรองประเภทรายการประจำ"
        variant="light"
        selectedKey={filter}
        onSelectionChange={(key) => setFilter(key as Filter)}
      >
        <Tab key="all" title="ทั้งหมด" />
        <Tab key="debt" title="ค่างวดหนี้" />
        <Tab key="subscription" title="สมาชิกรายเดือน" />
      </Tabs>

      <section className="flex flex-col gap-3">
        {visible.length === 0 ? (
          <p className="text-sm text-muted">ไม่พบรายการ</p>
        ) : (
          visible.map((item) => {
            const bank = item.bankCode ? bankByCode.get(item.bankCode) : undefined;
            const method = item.paymentMethodId ? methodById.get(item.paymentMethodId) : undefined;
            const debt = linkedDebt(item);
            const finished = debt?.outstandingSatang === 0;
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
                        <span>{RECURRING_KIND_LABEL[item.kind]}</span>
                        <span>·</span>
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
                    {bank && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted">ต้องชำระกับ</span>
                        <span className="flex items-center gap-2 text-right text-ink">
                          <span className="size-2.5 rounded-full" style={{ backgroundColor: bank.color }} />
                          {bank.name}
                        </span>
                      </div>
                    )}

                    {item.kind === 'subscription' && method && (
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
                        className={
                          finished
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : overdue
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-muted'
                        }
                      >
                        {finished ? 'ผ่อนครบทุกงวดแล้ว' : `ครบกำหนด ${formatDay(item.nextDueDate)}`}
                      </span>
                      {!finished && (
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
                      )}
                    </div>

                    {/* reminder: กดแล้วตัดยอดคงเหลือหนึ่งงวด + เลื่อนไปงวดถัดไปทันที (หมดงวดแล้วไม่มีปุ่ม)
                        กัน event ไม่ให้ทะลุไปเปิดฟอร์มแก้ไขของการ์ด */}
                    {!finished && (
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
                          // ติ๊กไม่ค้าง: กดแล้วบันทึกทันที งวดถัดไปกลายเป็น "ยังไม่ชำระ" จึงกลับเป็นไม่ติ๊ก
                          isSelected={false}
                          onValueChange={() => pay(item)}
                          classNames={{ label: 'text-xs text-ink' }}
                        >
                          ชำระแล้ว
                        </Checkbox>
                      </div>
                    )}
                  </div>
                </CardBody>
              </Card>
            );
          })
        )}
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
