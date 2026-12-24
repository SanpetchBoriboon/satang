'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Checkbox, Chip } from '@heroui/react';
import { calculateInvestmentSummary, formatTHB } from '@expense-planner/shared';
import type { InvestmentPlan, Transaction } from '@expense-planner/shared';
import { formatDay, formatFullDate, formatMonthYear, isoFromParts, monthMatrix, todayISO } from '@/lib/date';
import { notifyLoadFailed, notifySaved } from '@/lib/toast';
import {
  DEBT_KIND_LABEL,
  PAY_TO_BY_CODE,
  maskDetail,
  payDebtOnce,
  saveDebts,
  type Debt,
  type PaymentMethod,
} from '@/local/finance';
import { recordPayment } from '@/local/payments';
import { RecurringSheet } from '@/components/recurring-sheet';
import { SectionTabs } from '@/components/section-tabs';
import { loadSectionDebts, loadSectionInvestments, loadSectionRecurring, loadSectionSources, loadSectionTransactions } from '@/local/transaction-section';
import {
  CYCLE_LABEL,
  advanceDueDate,
  saveRecurring,
  type Cycle,
  type RecurringItem,
} from '@/local/recurring';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';
/** รอบนี้จ่ายแล้ว — เขียวอ่อนเพื่อบอกสถานะโดยไม่ต้องอ่านตัวอักษร */
const PAID_CARD = 'border border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40';
// ponytail: ไม่มี token พื้นเทาในธีม -> ใช้ alpha overlay โดย overlay ให้ "เข้มลง" ทั้งสองธีม
// (light: ดำทับพื้นขาว = เทา, dark: ดำทับพื้นเข้ม = เข้มลง) ถ้าใช้ white ทับใน dark การ์ดจะสว่างขึ้นจนดูเหมือนถูกเลือก
/** เดือนที่ยังมาไม่ถึง — พื้นหรี่ลงพร้อมปิดการจ่ายล่วงหน้า */
const MUTED_CARD = 'border border-border bg-black/5 dark:bg-black/30';
const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

/** ชื่อเดือนไทยแบบย่อ 12 เดือน — สร้างครั้งเดียว ที่ UTC เพื่อไม่ให้เลื่อนตาม timezone */
const MONTH_SHORT = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('th-TH', { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2020, i, 1)),
  ),
);

const pad = (n: number) => String(n).padStart(2, '0');
const monthlyOccurrence = (day: number, year: number, month: number) =>
  isoFromParts(year, month, Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate()));

/** ประมาณยอดต่อเดือน (satang) — รายปีหาร 12 แบบปัดเต็มสตางค์ ใช้เพื่อสรุปเท่านั้น */
const perMonth = (item: RecurringItem) =>
  item.cycle === 'monthly' ? item.amountSatang : Math.round(item.amountSatang / 12);

/** รอบนี้จ่ายไปแล้วในเดือนนั้นหรือยัง (เทียบเดือน/ปี ไม่คิดรายวัน) */
const paidIn = (lastPaidDate: string | undefined, monthPrefix: string) =>
  Boolean(lastPaidDate?.startsWith(monthPrefix));

/**
 * วันครบกำหนดของ "รอบ" ที่ตกในเดือนที่เลือก — ให้ list ตรงกับปฏิทิน
 * รายเดือน: มีทุกรอบเดือน (วันเดิมของเดือนนั้น, ถ้าเดือนสั้นกว่า clamp ไปวันสุดท้าย)
 * รายปี: มีเฉพาะเดือนครบรอบ เดือนอื่นคืน null -> รายการนั้นไม่ถูกแสดงในเดือนนี้
 */
function occurrenceIn(dueDate: string, cycle: Cycle, year: number, month: number): string | null {
  const day = Number(dueDate.slice(8, 10));
  if (cycle === 'yearly' && Number(dueDate.slice(5, 7)) !== month) return null;
  return monthlyOccurrence(day, year, month);
}

/** หนี้มีงวดทุกเดือน -> ใช้ occurrenceIn แบบรายเดือนด้วยวันครบกำหนดเดิมของหนี้ */
const debtOccurrenceIn = (debt: Debt, year: number, month: number) =>
  occurrenceIn(debt.dueDate, 'monthly', year, month) as string;

/** แถวในลิสต์: รายการประจำ หรือ หนี้ที่ยังไม่ผ่อนครบ */
type Row =
  | { type: 'recurring'; item: RecurringItem; due: string }
  | { type: 'debt'; debt: Debt; due: string };
type DisplayRow = Row | { type: 'investment'; plan: InvestmentPlan; due: string };

const rowLastPaid = (row: Row) => (row.type === 'recurring' ? row.item.lastPaidDate : row.debt.lastPaidDate);

const MS_PER_DAY = 86_400_000;

/** จำนวนวันจากวันนี้ถึง `iso` (บวก = ยังไม่ถึงกำหนด, ลบ = เลยกำหนด) — เทียบวันล้วนแบบ UTC */
function daysUntil(iso: string, todayIso: string): number {
  const [y1, m1, d1] = iso.split('-').map(Number);
  const [y2, m2, d2] = todayIso.split('-').map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / MS_PER_DAY);
}

/** ข้อความนับวันถึงกำหนด */
const dueLabel = (days: number) =>
  days > 0 ? `อีก ${days} วัน` : days === 0 ? 'ครบกำหนดวันนี้' : `เลยกำหนด ${-days} วัน`;

function InvestmentCard({ plan, contributions, due, isFuture }: {
  plan: InvestmentPlan;
  contributions: Transaction[];
  due?: string;
  isFuture: boolean;
}) {
  const invested = calculateInvestmentSummary(contributions).investedSatang;
  const params = new URLSearchParams({ contribute: plan.id, date: due ?? '' });
  return (
    <Card shadow="none" className={CARD}>
      <CardBody className="gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-medium">{plan.name}</p>
            <p className="text-xs text-muted">แผนลงทุน · รายเดือน</p>
          </div>
          <div className="text-right text-sm tabular-nums">
            <p>ลงทุนแล้ว {formatTHB(invested)}</p>
            <p className="text-xs text-muted">{plan.monthlySatang ? `เป้าหมาย ${formatTHB(plan.monthlySatang)}` : 'ไม่ได้ตั้งเป้าหมายรายเดือน'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-border pt-3 text-xs">
          <span className="text-muted">{due ? `วันที่ลงทุน ${formatDay(due)}` : 'ยังไม่ได้ตั้งวันที่ลงทุน'}</span>
          <div className="flex flex-wrap items-center gap-x-4">
            {isFuture ? (
              <span className="text-muted">ยังบันทึกเดือนอนาคตไม่ได้</span>
            ) : (
              <Link href={`/investments?${params}#investment-${encodeURIComponent(plan.id)}`} aria-label={`บันทึกเงินลงทุน ${plan.name}`} className="flex min-h-11 items-center font-medium text-primary">
                บันทึกเงินลงทุน
              </Link>
            )}
            <Link href={`/investments#investment-${encodeURIComponent(plan.id)}`} aria-label={`จัดการแผนลงทุน ${plan.name}`} className="flex min-h-11 items-center text-primary">
              จัดการแผนลงทุน
            </Link>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

export default function RecurringPage() {
  const today = todayISO();
  const [items, setItems] = useState<RecurringItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  /** ตัวเลือกเดือน/ปีพับไว้ก่อน — กดที่แถบจึงขยาย */
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [sources, setSources] = useState<PaymentMethod[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [investments, setInvestments] = useState<InvestmentPlan[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [investmentError, setInvestmentError] = useState(false);

  useEffect(() => {
    const selectedMonth = new URLSearchParams(window.location.search).get('month');
    if (selectedMonth === null) return;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth) || Number(selectedMonth.slice(0, 4)) === 0) {
      notifyLoadFailed('เดือนที่เลือก', new Error('รูปแบบเดือนไม่ถูกต้อง'));
      return;
    }
    setYear(Number(selectedMonth.slice(0, 4)));
    setMonth(Number(selectedMonth.slice(5, 7)));
  }, []);

  useEffect(() => {
    Promise.all([
      loadSectionRecurring()
        .then(setItems)
        .catch((error: unknown) => notifyLoadFailed('รายการประจำ', error)),
      loadSectionSources()
        .then(setSources)
        .catch((error: unknown) => notifyLoadFailed('วิธีจ่าย', error)),
      loadSectionDebts()
        .then(setDebts)
        .catch((error: unknown) => notifyLoadFailed('หนี้', error)),
      Promise.all([loadSectionInvestments(), loadSectionTransactions()])
        .then(([plans, loadedTransactions]) => {
          for (const plan of plans) {
            calculateInvestmentSummary(loadedTransactions.filter((tx) => tx.investmentPlanId === plan.id));
          }
          setInvestments(plans);
          setTransactions(loadedTransactions);
        })
        .catch((error: unknown) => {
          setInvestmentError(true);
          notifyLoadFailed('แผนลงทุน', error);
        }),
    ]).finally(() => setIsLoading(false));
  }, []);

  /** วิธีจ่ายที่ผู้ใช้จัดการไว้ (หน้าโปรไฟล์) — ตัวเลือก "ตัดจาก" */
  const methodById = useMemo(() => new Map(sources.map((m) => [m.id, m])), [sources]);

  const monthPrefix = `${year}-${pad(month)}`;

  /** เดือนที่ยังมาไม่ถึง (เทียบกับเดือนจริงของวันนี้) — ยังจ่ายล่วงหน้าไม่ได้ */
  const isFuture = monthPrefix > today.slice(0, 7);

  /**
   * รอบที่ตกในเดือนที่เลือก พร้อมวันครบกำหนด — รายการที่เดือนนี้ไม่มีรอบไม่ถูกแสดง
   * หนี้ยังไม่ผ่อนครบถือเป็นงวดรายเดือน จึงขึ้นทุกเดือนเหมือนรายการรายเดือน
   */
  const monthRows = useMemo<Row[]>(() => {
    const rows: Row[] = [];
    for (const item of items) {
      const due = item.lastPaidDate?.startsWith(monthPrefix)
        ? item.lastPaidDate
        : occurrenceIn(item.nextDueDate, item.cycle, year, month);
      if (due) rows.push({ type: 'recurring', item, due });
    }
    for (const debt of debts) {
      if (debt.outstandingSatang > 0) {
        const due = debt.lastPaidDate?.startsWith(monthPrefix) ? debt.lastPaidDate : debtOccurrenceIn(debt, year, month);
        rows.push({ type: 'debt', debt, due });
      }
    }
    return rows.sort((a, b) => a.due.localeCompare(b.due));
  }, [items, debts, year, month, monthPrefix]);
  const investmentRows: DisplayRow[] = investments
    .filter((plan): plan is InvestmentPlan & { monthlyDay: number } => plan.monthlyDay !== undefined)
    .map((plan) => ({ type: 'investment', plan, due: monthlyOccurrence(plan.monthlyDay, year, month) }));
  const displayRows: DisplayRow[] = [...monthRows, ...investmentRows].sort((a, b) => a.due.localeCompare(b.due));
  const visible = selectedDate ? displayRows.filter((row) => row.due === selectedDate) : displayRows;
  const unscheduledInvestments = investments.filter((plan) => plan.monthlyDay === undefined);
  const contributionsFor = (plan: InvestmentPlan) =>
    transactions.filter((tx) => tx.investmentPlanId === plan.id && tx.date.startsWith(monthPrefix));
  const dueCounts = new Map<string, number>();
  for (const row of displayRows) dueCounts.set(row.due, (dueCounts.get(row.due) ?? 0) + 1);

  const isPaid = (row: Row) => paidIn(rowLastPaid(row), monthPrefix);

  /** ยอดที่ต้องจ่ายของรอบนี้ — หนี้จ่ายเป็นงวด (ยอดขั้นต่ำ) ไม่ใช่ยอดคงเหลือทั้งหมด */
  const dueSatang = (row: Row) =>
    row.type === 'recurring' ? row.item.amountSatang : row.debt.minPaymentSatang;

  const paidCount = monthRows.filter(isPaid).length;
  const dueTotal = monthRows.reduce((s, row) => (isPaid(row) ? s : s + dueSatang(row)), 0);

  /** เดือน (YYYY-MM) ที่มีรายการครบกำหนด — ใช้วาดจุดในตารางเดือน */
  const monthsWithItems = useMemo(() => {
    const set = new Set<string>();
    // หนี้มีงวดทุกเดือน -> ถ้ามีหนี้ค้างอยู่ เดือนไหนก็มีรายการ
    const everyMonth = debts.some((debt) => debt.outstandingSatang > 0) || investments.some((plan) => plan.monthlyDay !== undefined);
    for (let m = 1; m <= 12; m++) {
      if (everyMonth || items.some((item) => occurrenceIn(item.nextDueDate, item.cycle, year, m) !== null)) {
        set.add(`${year}-${pad(m)}`);
      }
    }
    return set;
  }, [items, debts, investments, year]);

  function moveMonth(delta: number) {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth() + 1);
    setSelectedDate(null);
  }

  function moveYear(delta: number) {
    setYear((current) => current + delta);
    setSelectedDate(null);
  }

  function openAdd() {
    setEditing(null);
    setIsOpen(true);
  }

  function openEdit(item: RecurringItem) {
    setEditing(item);
    setIsOpen(true);
  }

  async function upsert(item: RecurringItem) {
    const isEdit = items.some((i) => i.id === item.id);
    // ฟอร์มไม่แก้สถานะที่จ่ายแล้ว -> คงค่าเดิมไว้
    const next = isEdit
      ? items.map((i) => (i.id === item.id ? { ...item, lastPaidDate: i.lastPaidDate } : i))
      : [item, ...items];
    setItems(next);
    // ให้การ์ดที่เพิ่งบันทึกโผล่ในเดือนของวันครบกำหนดเสมอ
    setYear(Number(item.nextDueDate.slice(0, 4)));
    setMonth(Number(item.nextDueDate.slice(5, 7)));
    setSelectedDate(null);
    notifySaved(await saveRecurring(next), isEdit ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มรายการประจำแล้ว', item.name);
    setIsOpen(false);
  }

  /** ลบรายการออกจาก list (กู้คืนไม่ได้) */
  async function remove(item: RecurringItem) {
    const next = items.filter((i) => i.id !== item.id);
    setItems(next);
    notifySaved(await saveRecurring(next), 'ลบรายการแล้ว', item.name);
    setIsOpen(false);
  }

  /**
   * กด "ชำระแล้ว": จ่ายรอบของเดือนที่เลือก จำรอบนั้นไว้เป็น lastPaidDate (การ์ดเปลี่ยนเป็นสีเขียว)
   * แล้วเลื่อนวันครบกำหนดไปรอบถัดไป — เดือนที่ไม่มีรอบ (การ์ดเทา) จ่ายไม่ได้ จึงเรียกไม่ถึง
   */
  async function pay(item: RecurringItem) {
    const due = occurrenceIn(item.nextDueDate, item.cycle, year, month);
    if (!due) return;
    const savedPayment = recordPayment({
      sourceId: item.id,
      name: item.name,
      kind: 'subscription',
      amountSatang: item.amountSatang,
      category: item.category,
    });
    const next = items.map((i) =>
      i.id === item.id
        ? { ...i, lastPaidDate: due, nextDueDate: advanceDueDate(due, i.cycle) }
        : i,
    );
    setItems(next);
    const [savedRecurring, saved] = await Promise.all([saveRecurring(next), savedPayment]);
    notifySaved(savedRecurring && saved, `ชำระ ${item.name} แล้ว`, formatTHB(item.amountSatang));
  }

  /** ชำระหนี้หนึ่งงวดจากลิสต์นี้ — สูตรเดียวกับหน้า "หนี้" (ตัดยอดคงเหลือ + เลื่อนงวดถัดไป) */
  async function payDebt(debt: Debt, due: string) {
    const {
      paidSatang,
      interestSatang,
      principalSatang,
      remainingBalanceSatang,
      cleared,
      next,
    } = payDebtOnce(debt);
    const nextDebts = debts.map((d) => (d.id === debt.id ? { ...next, lastPaidDate: due } : d));
    setDebts(nextDebts);
    const [savedDebts, saved] = await Promise.all([
      saveDebts(nextDebts),
      recordPayment({
        sourceId: debt.id,
        name: debt.name,
        kind: 'debt',
        amountSatang: paidSatang,
        category: debt.category,
        balanceBeforeSatang: debt.outstandingSatang,
        interestSatang,
        principalSatang,
        balanceAfterSatang: remainingBalanceSatang,
        manuallyAdjusted: false,
      }),
    ]);
    notifySaved(
      savedDebts && saved,
      `ชำระ ${debt.name} แล้ว`,
      `${formatTHB(paidSatang)} · ดอกเบี้ย ${formatTHB(interestSatang)} · ตัดต้น ${formatTHB(principalSatang)}${cleared ? ' · ผ่อนครบทุกงวดแล้ว' : ''}`,
    );
  }

  /** แถวไหนถูกกด "ชำระแล้ว" ก็แยกไปตามชนิด */
  async function payRow(row: Row) {
    if (row.type === 'debt') await payDebt(row.debt, row.due);
    else await pay(row.item);
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">รายการประจำ</h1>
      <SectionTabs />

      <Card shadow="none" className={CARD}>
        <CardBody className="p-0">
          <div className="flex items-center gap-1 px-2 py-1">
            <Button
              isIconOnly
              variant="light"
              aria-label={isPickerOpen ? 'ปีก่อนหน้า' : 'เดือนก่อนหน้า'}
              className="size-11 shrink-0"
              onPress={() => isPickerOpen ? moveYear(-1) : moveMonth(-1)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
                <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>

            <button
              type="button"
              aria-label={isPickerOpen ? `ปิดตัวเลือกเดือน ปี ${year + 543}` : undefined}
              aria-expanded={isPickerOpen}
              aria-controls="recurring-months"
              onClick={() => setIsPickerOpen((open) => !open)}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
            >
              {!isPickerOpen && (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted"
                >
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M8 3v4M16 3v4M3 10h18" strokeLinecap="round" />
                </svg>
              )}
              <span>{isPickerOpen ? year + 543 : formatMonthYear(new Date(Date.UTC(year, month - 1, 1)))}</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
                className={`size-4 shrink-0 text-muted transition-transform ${isPickerOpen ? 'rotate-180' : ''}`}
              >
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <Button
              isIconOnly
              variant="light"
              aria-label={isPickerOpen ? 'ปีถัดไป' : 'เดือนถัดไป'}
              className="size-11 shrink-0"
              onPress={() => isPickerOpen ? moveYear(1) : moveMonth(1)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
                <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>
          </div>

          {isPickerOpen && (
            <div id="recurring-months" className="border-t border-border p-4">
              <div className="grid grid-cols-3 gap-1">
                {MONTH_SHORT.map((label, i) => {
                  const m = i + 1;
                  const isSelected = m === month;
                  const hasItems = monthsWithItems.has(`${year}-${pad(m)}`);
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-label={`${label} ${year + 543}`}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setMonth(m);
                        setSelectedDate(null);
                        setIsPickerOpen(false);
                      }}
                      className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-sm transition-colors ${
                        isSelected ? 'bg-ink font-medium text-canvas' : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <span>{label}</span>
                      <span className={`size-1.5 rounded-full bg-current ${hasItems ? 'opacity-60' : 'opacity-0'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div hidden={isPickerOpen} className="overflow-x-auto border-t border-border px-2 py-3" aria-label="ปฏิทินวันครบกำหนด">
            <div className="mx-auto min-w-[315px] max-w-lg">
              <div className="grid grid-cols-7 text-center text-xs text-muted" aria-hidden="true">
                {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
              </div>
              <div className="grid grid-cols-7">
                {monthMatrix(year, month).flat().map((day, index) => {
                  if (day === null) return <span key={index} />;
                  const date = isoFromParts(year, month, day);
                  const count = dueCounts.get(date) ?? 0;
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-label={`${formatFullDate(date)}${count ? ` · ${count} รายการในวันนี้` : ''}`}
                      aria-pressed={selectedDate === date}
                      aria-current={date === today ? 'date' : undefined}
                      onClick={() => setSelectedDate((current) => current === date ? null : date)}
                      className={`flex min-h-[45px] min-w-[45px] flex-col items-center justify-center gap-0.5 rounded-md text-sm ${
                        selectedDate === date
                          ? 'bg-ink font-medium text-canvas'
                          : date === today
                            ? 'bg-black/5 dark:bg-white/10'
                            : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="tabular-nums">{day}</span>
                      <span aria-hidden="true" className={`size-1.5 rounded-full bg-current ${count ? 'opacity-70' : 'opacity-0'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card shadow="none" className={CARD}>
        <CardBody className="gap-1 p-4">
          <span className="text-xs text-muted">ยอดที่ต้องจ่ายในเดือนนี้</span>
          <span className="text-2xl font-semibold tabular-nums">
            {isLoading ? 'กำลังโหลด...' : formatTHB(dueTotal)}
          </span>
          <span className="text-xs text-muted">
            {isLoading
              ? 'กำลังโหลดรายการ...'
              : `${monthRows.length - paidCount} รายการ${paidCount > 0 ? ` · จ่ายแล้ว ${paidCount}` : ''}`}
          </span>
        </CardBody>
      </Card>

      {investmentError && <p role="alert" className="text-sm text-danger">โหลดแผนลงทุนไม่สำเร็จ กรุณารีเฟรชเพื่อลองอีกครั้ง</p>}
      {!investmentError && investments.length > 0 && (
        <p className="text-xs text-muted">เป้าหมายลงทุนแสดงแยกจากยอดที่ต้องจ่าย และไม่ถือเป็นรายการบังคับชำระ</p>
      )}

      {selectedDate && (
        <div className="flex min-h-11 items-center justify-between gap-2">
          <span className="text-sm text-muted">{isPickerOpen ? 'กรองตามวันที่' : formatFullDate(selectedDate)}</span>
          <Button size="sm" variant="light" className="min-h-11" onPress={() => setSelectedDate(null)}>
            แสดงทั้งเดือน
          </Button>
        </div>
      )}

      <section className="flex flex-col gap-3" aria-label="รายการครบกำหนด">
        {isLoading ? (
          <p role="status" className="text-sm text-muted">กำลังโหลดรายการ...</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-muted">
            {selectedDate ? 'ไม่มีรายการครบกำหนดในวันที่เลือก' : 'ไม่มีรายการที่ต้องจ่ายในเดือนนี้'}
          </p>
        ) : (
          visible.map((row) => {
            if (row.type === 'investment') {
              return <InvestmentCard key={`investment-${row.plan.id}`} plan={row.plan} contributions={contributionsFor(row.plan)} due={row.due} isFuture={isFuture} />;
            }
            /** รอบนี้จ่ายไปแล้วหรือยัง — จ่ายแล้ว = การ์ดเขียว กดซ้ำไม่ได้ */
            const paid = isPaid(row);
            /** เทา = จ่ายไม่ได้: เดือนที่ยังมาไม่ถึง (จ่ายล่วงหน้าไม่ได้) */
            const locked = isFuture;
            // ค่าที่ต่างกันระหว่างรายการประจำกับหนี้ — รวมไว้ตรงนี้เพื่อใช้ markup การ์ดเดียวกัน
            const isDebt = row.type === 'debt';
            const edit = isDebt ? undefined : row.item;
            const kindLabel = isDebt ? DEBT_KIND_LABEL[row.debt.kind] : CYCLE_LABEL[row.item.cycle];
            const amountSatang = isDebt ? row.debt.minPaymentSatang : row.item.amountSatang;
            const amountNote = isDebt
              ? `คงเหลือ ${formatTHB(row.debt.outstandingSatang)}`
              : row.item.cycle === 'yearly'
                ? `~${formatTHB(perMonth(row.item))}/เดือน`
                : '';
            const method =
              !isDebt && row.item.paymentMethodId ? methodById.get(row.item.paymentMethodId) : undefined;
            const lastPaid = rowLastPaid(row);
            const due = paid && lastPaid ? lastPaid : row.due;
            return (
              <Card
                key={isDebt ? row.debt.id : row.item.id}
                shadow="none"
                // หนี้แก้ไขที่หน้า "หนี้" — การ์ดนี้กดเปิดฟอร์มไม่ได้
                isPressable={!isDebt}
                onPress={edit ? () => openEdit(edit) : undefined}
                className={`w-full text-left ${paid ? PAID_CARD : locked ? MUTED_CARD : CARD}`}
              >
                <CardBody className="gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex flex-col gap-1">
                      <span className="font-medium">{isDebt ? row.debt.name : row.item.name}</span>
                      <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span>{kindLabel}</span>
                        {isDebt && (
                          <Chip size="sm" variant="flat" className="h-5 text-[10px]">
                            หนี้
                          </Chip>
                        )}
                        {!isDebt && row.item.autoPay && (
                          <Chip size="sm" variant="flat" className="h-5 text-[10px]">
                            ตัดอัตโนมัติ
                          </Chip>
                        )}
                        {paid && (
                          <Chip size="sm" color="success" variant="flat" className="h-5 text-[10px]">
                            จ่ายแล้ว
                          </Chip>
                        )}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="font-medium tabular-nums">{formatTHB(amountSatang)}</span>
                      <span className="text-xs text-muted">{amountNote}</span>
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
                              style={{ backgroundColor: PAY_TO_BY_CODE.get(method.bankCode)?.color }}
                            />
                          )}
                          <span className="text-ink">{method.name}</span>
                          <span className="text-muted">({maskDetail(method.detail)})</span>
                        </span>
                      </div>
                    )}

                    <span className="text-muted">
                      ครบกำหนด {formatDay(due)}
                      {!paid && ` · ${dueLabel(daysUntil(due, today))}`}
                    </span>

                    {/* กดแล้วเลื่อนไปรอบถัดไปทันที — กัน event ไม่ให้ทะลุไปเปิดฟอร์มแก้ไขของการ์ด */}
                    <div
                      className="flex items-center justify-between gap-2 pt-0.5"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Checkbox
                        size="sm"
                        radius="full"
                        color="success"
                        lineThrough
                        // จ่ายแล้ว หรือเดือนอนาคต (เทา) -> ปิดการใช้งาน, ยังไม่จ่าย: กดแล้วบันทึกทันที
                        isSelected={paid}
                        isDisabled={paid || locked}
                        onValueChange={() => {
                          void payRow(row).catch((error: unknown) =>
                            notifyLoadFailed('ประวัติชำระ', error),
                          );
                        }}
                        classNames={{ label: 'text-xs text-ink' }}
                      >
                        {paid ? 'จ่ายแล้ว' : 'ชำระแล้ว'}
                      </Checkbox>
                      {isDebt && (
                        <Link href="/transactions/debts" className="flex min-h-11 items-center text-xs text-muted">
                          จัดการในหนี้
                        </Link>
                      )}
                    </div>
                  </div>
                </CardBody>
              </Card>
            );
          })
        )}
      </section>

      {!isLoading && !selectedDate && unscheduledInvestments.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="แผนลงทุนที่ยังไม่ได้ตั้งวัน">
          <h2 className="text-sm font-medium text-muted">แผนลงทุนที่ยังไม่ได้ตั้งวัน</h2>
          {unscheduledInvestments.map((plan) => (
            <InvestmentCard key={plan.id} plan={plan} contributions={contributionsFor(plan)} isFuture={isFuture} />
          ))}
        </section>
      )}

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
          เพิ่มรายการประจำ
        </Button>
      </div>

      <RecurringSheet
        key={editing?.id ?? 'new'}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={upsert}
        initial={editing}
        onDelete={editing ? () => remove(editing) : undefined}
        sources={sources}
      />
    </div>
  );
}
