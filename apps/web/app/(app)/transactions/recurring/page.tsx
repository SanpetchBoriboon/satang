'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, Checkbox, Chip } from '@heroui/react';
import { calculateDebtInterestSatang, calculateInvestmentSummary, formatTHB } from '@expense-planner/shared';
import type { Debt, InvestmentPlan, PaymentMethod, RecurringItem, Transaction } from '@expense-planner/shared';
import { compareDueDay, formatDay, formatFullDate, formatMonthYear, isoFromParts, monthMatrix, recurringOccurrenceIn, todayISO } from '@/lib/date';
import { CYCLE_LABEL, DEBT_KIND_LABEL, maskDetail, paymentProviderName } from '@/lib/finance';
import {
  deleteRecurring, fetchDebts, fetchInvestmentPlans, fetchPaymentMethods, fetchRecurring, fetchTransactions,
  payDebt as payDebtInstallment, payRecurring, saveRecurring, type Stored,
} from '@/lib/finance-api';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { runAutoPay } from '@/lib/auto-pay';
import { RecurringSheet } from '@/components/recurring-sheet';
import { ProviderBadge } from '@/components/provider-badge';
import { SectionTabs } from '@/components/section-tabs';
import { displayName, locale, t } from '@/i18n';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';
/** รอบนี้จ่ายแล้ว — เขียวอ่อนเพื่อบอกสถานะโดยไม่ต้องอ่านตัวอักษร */
const PAID_CARD = 'border border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40';
// ponytail: ไม่มี token พื้นเทาในธีม -> ใช้ alpha overlay โดย overlay ให้ "เข้มลง" ทั้งสองธีม
// (light: ดำทับพื้นขาว = เทา, dark: ดำทับพื้นเข้ม = เข้มลง) ถ้าใช้ white ทับใน dark การ์ดจะสว่างขึ้นจนดูเหมือนถูกเลือก
/** เดือนที่ยังมาไม่ถึง — พื้นหรี่ลงพร้อมปิดการจ่ายล่วงหน้า */
const MUTED_CARD = 'border border-border bg-black/5 dark:bg-black/30';
const weekdays = () => [
  t('อา', 'Su'), t('จ', 'Mo'), t('อ', 'Tu'), t('พ', 'We'), t('พฤ', 'Th'), t('ศ', 'Fr'), t('ส', 'Sa'),
];

/** ชื่อเดือนแบบย่อ 12 เดือนตามภาษา — ที่ UTC เพื่อไม่ให้เลื่อนตาม timezone */
const monthShortNames = () => {
  const format = new Intl.DateTimeFormat(locale(), { month: 'short', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2020, i, 1))));
};

/** พ.ศ. ในภาษาไทย, ค.ศ. ในภาษาอังกฤษ */
const displayYear = (year: number) => t(String(year + 543), String(year));

const pad = (n: number) => String(n).padStart(2, '0');
const monthlyOccurrence = (day: number, year: number, month: number) =>
  isoFromParts(year, month, Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate()));

/** ประมาณยอดต่อเดือน (satang) — รายปีหาร 12 แบบปัดเต็มสตางค์ ใช้เพื่อสรุปเท่านั้น */
const perMonth = (item: RecurringItem) =>
  item.cycle === 'monthly' ? item.amountSatang : Math.round(item.amountSatang / 12);

/** รอบนี้จ่ายไปแล้วในเดือนนั้นหรือยัง (เทียบเดือน/ปี ไม่คิดรายวัน) */
const paidIn = (lastPaidDate: string | undefined, monthPrefix: string) =>
  Boolean(lastPaidDate?.startsWith(monthPrefix));

/** แถวในลิสต์: รายการประจำ หรือ หนี้ที่ยังไม่ผ่อนครบ */
type Row =
  | { type: 'recurring'; item: Stored<RecurringItem>; due: string }
  | { type: 'debt'; debt: Stored<Debt>; due: string };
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
  days > 0
    ? t(`อีก ${days} วัน`, `in ${days} ${days === 1 ? 'day' : 'days'}`)
    : days === 0
      ? t('ครบกำหนดวันนี้', 'due today')
      : t(`เลยกำหนด ${-days} วัน`, `${-days} ${days === -1 ? 'day' : 'days'} overdue`);

function InvestmentCard({ plan, contributions, due, isFuture }: {
  plan: InvestmentPlan;
  contributions: Transaction[];
  due?: string;
  isFuture: boolean;
}) {
  const invested = calculateInvestmentSummary(contributions).investedSatang;
  /** ครบ = ลงแล้วและถึงเป้ารายเดือน (ไม่ได้ตั้งเป้า ลงเท่าไรก็นับ) */
  const done = invested > 0 && invested >= (plan.monthlySatang ?? 0);
  const params = new URLSearchParams({ contribute: plan.id, date: due ?? '' });
  return (
    <Card shadow="none" className={done ? PAID_CARD : CARD}>
      <CardBody className="gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium">{plan.name}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{t('แผนลงทุน · รายเดือน', 'Investment plan · Monthly')}</span>
              {invested > 0 && (
                <Chip size="sm" color={done ? 'success' : 'warning'} variant="flat" className="h-5 text-xs">
                  {done ? t('ลงทุนเดือนนี้แล้ว', 'Invested this month') : t('ลงทุนแล้วบางส่วน', 'Partly invested')}
                </Chip>
              )}
            </div>
          </div>
          <div className="text-right text-sm tabular-nums">
            <p>{t('ลงทุนแล้ว', 'Invested')} {formatTHB(invested)}</p>
            <p className="text-xs text-muted">{plan.monthlySatang ? t(`เป้าหมาย ${formatTHB(plan.monthlySatang)}`, `Target ${formatTHB(plan.monthlySatang)}`) : t('ไม่ได้ตั้งเป้าหมายรายเดือน', 'No monthly target')}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-border pt-3 text-xs">
          <span className="text-muted">{due ? t(`วันที่ลงทุน ${formatDay(due)}`, `Invest on ${formatDay(due)}`) : t('ยังไม่ได้ตั้งวันที่ลงทุน', 'No investment day set')}</span>
          <div className="flex flex-wrap items-center gap-x-4">
            {isFuture ? (
              <span className="text-muted">{t('ยังบันทึกเดือนอนาคตไม่ได้', 'Future months can’t be recorded yet')}</span>
            ) : (
              <Link href={`/investments?${params}#investment-${encodeURIComponent(plan.id)}`} aria-label={t(`บันทึกเงินลงทุน ${plan.name}`, `Record investment ${plan.name}`)} className="flex min-h-11 items-center font-medium text-primary">
                {t('บันทึกเงินลงทุน', 'Record investment')}
              </Link>
            )}
            <Link href={`/investments#investment-${encodeURIComponent(plan.id)}`} aria-label={t(`จัดการแผนลงทุน ${plan.name}`, `Manage investment plan ${plan.name}`)} className="flex min-h-11 items-center text-primary">
              {t('จัดการแผนลงทุน', 'Manage plan')}
            </Link>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

export default function RecurringPage() {
  const today = todayISO();
  const [items, setItems] = useState<Stored<RecurringItem>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Stored<RecurringItem> | null>(null);
  const [formId, setFormId] = useState(0);
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  /** ตัวเลือกเดือน/ปีพับไว้ก่อน — กดที่แถบจึงขยาย */
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [sources, setSources] = useState<PaymentMethod[]>([]);
  const [sourcesStatus, setSourcesStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [debts, setDebts] = useState<Stored<Debt>[]>([]);
  /** รหัสรายการที่กำลังบันทึกการชำระ */
  const [paying, setPaying] = useState<string | null>(null);
  const [investments, setInvestments] = useState<InvestmentPlan[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [investmentError, setInvestmentError] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all');

  useEffect(() => {
    const selectedMonth = new URLSearchParams(window.location.search).get('month');
    if (selectedMonth === null) return;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth) || Number(selectedMonth.slice(0, 4)) === 0) {
      notifyLoadFailed(t('เดือนที่เลือก', 'selected month'), new Error(t('รูปแบบเดือนไม่ถูกต้อง', 'Invalid month format')));
      return;
    }
    setYear(Number(selectedMonth.slice(0, 4)));
    setMonth(Number(selectedMonth.slice(5, 7)));
  }, []);

  const loadRecurring = () =>
    fetchRecurring()
      .then(setItems)
      .catch((error: unknown) => notifyLoadFailed(t('รายการประจำ', 'recurring items'), error));
  const loadDebts = () =>
    fetchDebts()
      .then(setDebts)
      .catch((error: unknown) => notifyLoadFailed(t('หนี้', 'debts'), error));

  useEffect(() => {
    Promise.all([
      loadRecurring(),
      fetchPaymentMethods()
        .then((methods) => {
          setSources(methods);
          setSourcesStatus('ready');
        })
        .catch((error: unknown) => {
          setSourcesStatus('error');
          notifyLoadFailed(t('วิธีจ่าย', 'payment methods'), error);
        }),
      loadDebts(),
      Promise.all([fetchInvestmentPlans(), fetchTransactions()])
        .then(([plans, loadedTransactions]) => {
          for (const plan of plans) {
            calculateInvestmentSummary(loadedTransactions.filter((tx) => tx.investmentPlanId === plan.id));
          }
          setInvestments(plans);
          setTransactions(loadedTransactions);
        })
        .catch((error: unknown) => {
          setInvestmentError(true);
          notifyLoadFailed(t('แผนลงทุน', 'investment plans'), error);
        }),
    ]).finally(() => setIsLoading(false));
  }, []);

  /** วิธีจ่ายที่ผู้ใช้จัดการไว้ (หน้าโปรไฟล์) — ตัวเลือก "จ่ายด้วย" */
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
        : recurringOccurrenceIn(item.nextDueDate, item.cycle, year, month);
      if (due) rows.push({ type: 'recurring', item, due });
    }
    for (const debt of debts) {
      if (debt.outstandingSatang > 0) {
        const due = debt.lastPaidDate?.startsWith(monthPrefix)
          ? debt.lastPaidDate
          : recurringOccurrenceIn(debt.dueDate, 'monthly', year, month);
        if (due) rows.push({ type: 'debt', debt, due });
      }
    }
    return rows;
  }, [items, debts, year, month, monthPrefix]);
  const investmentRows: DisplayRow[] = investments
    .filter((plan): plan is InvestmentPlan & { monthlyDay: number } => plan.monthlyDay !== undefined)
    .map((plan) => ({ type: 'investment', plan, due: monthlyOccurrence(plan.monthlyDay, year, month) }));
  const sortKey = (row: DisplayRow) => ({
    date: row.due,
    name: row.type === 'recurring' ? row.item.name : row.type === 'debt' ? row.debt.name : row.plan.name,
  });
  const displayRows: DisplayRow[] = [...monthRows, ...investmentRows].sort((a, b) => compareDueDay(sortKey(a), sortKey(b)));
  const unscheduledInvestments = investments.filter((plan) => plan.monthlyDay === undefined);
  const contributionsFor = (plan: InvestmentPlan) =>
    transactions.filter((tx) => tx.investmentPlanId === plan.id && tx.date.startsWith(monthPrefix));
  const dueCounts = new Map<string, number>();
  for (const row of displayRows) dueCounts.set(row.due, (dueCounts.get(row.due) ?? 0) + 1);

  const isPaid = (row: Row) => paidIn(rowLastPaid(row), monthPrefix);

  // แผนลงทุนไม่มีสถานะชำระ จึงแสดงเฉพาะใน "ทั้งหมด"
  const visible = displayRows.filter((row) =>
    (!selectedDate || row.due === selectedDate) &&
    (statusFilter === 'all' || (row.type !== 'investment' && isPaid(row) === (statusFilter === 'paid'))));

  /** ยอดที่ต้องจ่ายของรอบนี้ — หนี้จ่ายเป็นงวด (ยอดขั้นต่ำ) ไม่ใช่ยอดคงเหลือทั้งหมด */
  const dueSatang = (row: Row) =>
    row.type === 'recurring' ? row.item.amountSatang : row.debt.minPaymentSatang;

  const paidCount = monthRows.filter(isPaid).length;
  const dueTotal = monthRows.reduce((s, row) => (isPaid(row) ? s : s + dueSatang(row)), 0);

  /** เดือน (YYYY-MM) ที่มีรายการครบกำหนด — ใช้วาดจุดในตารางเดือน */
  const monthsWithItems = useMemo(() => {
    const set = new Set<string>();
    const everyMonth = investments.some((plan) => plan.monthlyDay !== undefined);
    for (let m = 1; m <= 12; m++) {
      const monthKey = `${year}-${pad(m)}`;
      if (everyMonth ||
        items.some((item) => item.lastPaidDate?.startsWith(monthKey) || recurringOccurrenceIn(item.nextDueDate, item.cycle, year, m)) ||
        debts.some((debt) => debt.outstandingSatang > 0 &&
          (debt.lastPaidDate?.startsWith(monthKey) || recurringOccurrenceIn(debt.dueDate, 'monthly', year, m)))) {
        set.add(monthKey);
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
    setFormId((n) => n + 1);
    setIsOpen(true);
  }

  function openEdit(item: Stored<RecurringItem>) {
    setEditing(item);
    setFormId((n) => n + 1);
    setIsOpen(true);
  }

  async function upsert(item: RecurringItem) {
    try {
      const saved = await saveRecurring(item, editing?.version);
      setItems((current) => editing ? current.map((i) => (i.id === saved.id ? saved : i)) : [saved, ...current]);
      // ให้การ์ดที่เพิ่งบันทึกโผล่ในเดือนของวันครบกำหนดเสมอ
      setYear(Number(saved.nextDueDate.slice(0, 4)));
      setMonth(Number(saved.nextDueDate.slice(5, 7)));
      setSelectedDate(null);
      setStatusFilter('all');
      notifySaved(editing ? t('บันทึกการแก้ไขแล้ว', 'Changes saved') : t('เพิ่มรายการประจำแล้ว', 'Recurring item added'), saved.name);
      // ตัดอัตโนมัติหรือจ่ายด้วยบัตร และถึงกำหนดแล้ว บันทึกรายจ่ายทันที
      const auto = saved.autoPay || methodById.get(saved.paymentMethodId ?? '')?.kind === 'card';
      if (auto && saved.nextDueDate <= today) void runAutoPay().then(loadRecurring);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void loadRecurring();
      return false;
    }
  }

  /** ลบรายการออกจาก list (กู้คืนไม่ได้) */
  async function remove(item: Stored<RecurringItem>) {
    try {
      await deleteRecurring(item);
      setItems((current) => current.filter((i) => i.id !== item.id));
      notifySaved(t('ลบรายการแล้ว', 'Item deleted'), item.name);
      setIsOpen(false);
    } catch (error: unknown) {
      notifySaveFailed(error);
      void loadRecurring();
    }
  }

  /**
   * กด "ชำระแล้ว": จ่ายรอบของเดือนที่เลือก ระบบจำรอบนั้นเป็น lastPaidDate (การ์ดเปลี่ยนเป็นสีเขียว)
   * เลื่อนวันครบกำหนดไปรอบถัดไป และบันทึกประวัติกับรายจ่ายพร้อมกัน
   */
  async function pay(item: Stored<RecurringItem>, due: string) {
    const saved = await payRecurring(item, due);
    setItems((current) => current.map((i) => (i.id === saved.id ? saved : i)));
    notifySaved(t(`ชำระ ${item.name} แล้ว`, `Paid ${item.name}`), formatTHB(item.amountSatang));
  }

  /** ชำระหนี้หนึ่งงวดจากลิสต์นี้ — ยอดขั้นต่ำ หรือยอดปิดหนี้หากน้อยกว่า */
  async function payDebt(debt: Stored<Debt>) {
    const amountSatang = Math.min(debt.minPaymentSatang, debt.outstandingSatang + calculateDebtInterestSatang(debt));
    const { debt: saved, payment } = await payDebtInstallment(debt, { amountSatang });
    setDebts((current) => current.map((d) => (d.id === saved.id ? saved : d)));
    notifySaved(
      t(`ชำระ ${debt.name} แล้ว`, `Paid ${debt.name}`),
      `${formatTHB(payment.amountSatang)} · ${t('ดอกเบี้ย', 'Interest')} ${formatTHB(payment.interestSatang ?? 0)} · ${t('ตัดต้น', 'Principal')} ${formatTHB(payment.principalSatang ?? 0)}${saved.outstandingSatang === 0 ? t(' · ผ่อนครบทุกงวดแล้ว', ' · Fully paid off') : ''}`,
    );
  }

  /** แถวไหนถูกกด "ชำระแล้ว" ก็แยกไปตามชนิด */
  async function payRow(row: Row) {
    if (paying) return;
    setPaying(row.type === 'debt' ? row.debt.id : row.item.id);
    try {
      if (row.type === 'debt') await payDebt(row.debt);
      else await pay(row.item, row.due);
    } catch (error: unknown) {
      notifySaveFailed(error);
      await (row.type === 'debt' ? loadDebts() : loadRecurring());
    } finally {
      setPaying(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('รายการประจำ', 'Recurring')}</h1>
        <Button color="primary" radius="full" className="hidden min-h-11 px-6 font-medium lg:flex" isDisabled={isLoading} onPress={openAdd}>
          + {t('เพิ่มรายการประจำ', 'Add recurring item')}
        </Button>
      </header>
      <SectionTabs />

      <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[24rem_minmax(0,1fr)] xl:items-start">
      <div className="flex min-w-0 flex-col gap-6">
      <Card shadow="none" className={CARD}>
        <CardBody className="p-0">
          <div className="flex items-center gap-1 px-2 py-1">
            <Button
              isIconOnly
              variant="light"
              aria-label={isPickerOpen ? t('ปีก่อนหน้า', 'Previous year') : t('เดือนก่อนหน้า', 'Previous month')}
              className="size-11 shrink-0"
              onPress={() => isPickerOpen ? moveYear(-1) : moveMonth(-1)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
                <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>

            <button
              type="button"
              aria-label={isPickerOpen ? t(`ปิดตัวเลือกเดือน ปี ${displayYear(year)}`, `Close month picker, ${displayYear(year)}`) : undefined}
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
              <span>{isPickerOpen ? displayYear(year) : formatMonthYear(new Date(Date.UTC(year, month - 1, 1)))}</span>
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
              aria-label={isPickerOpen ? t('ปีถัดไป', 'Next year') : t('เดือนถัดไป', 'Next month')}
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
                {monthShortNames().map((label, i) => {
                  const m = i + 1;
                  const isSelected = m === month;
                  const hasItems = monthsWithItems.has(`${year}-${pad(m)}`);
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-label={`${label} ${displayYear(year)}`}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setMonth(m);
                        setSelectedDate(null);
                        setIsPickerOpen(false);
                      }}
                      className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-sm transition-colors ${
                        isSelected ? 'bg-ink font-medium text-canvas dark:bg-primary dark:text-primary-foreground' : 'hover:bg-black/5 dark:hover:bg-white/10'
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

          <div hidden={isPickerOpen} className="overflow-x-auto border-t border-border px-2 py-3" aria-label={t('ปฏิทินวันครบกำหนด', 'Due date calendar')}>
            <div className="mx-auto min-w-[315px] max-w-lg">
              <div className="grid grid-cols-7 text-center text-xs text-muted" aria-hidden="true">
                {weekdays().map((day) => <span key={day}>{day}</span>)}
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
                      aria-label={`${formatFullDate(date)}${count ? t(` · ${count} รายการในวันนี้`, ` · ${count} ${count === 1 ? 'item' : 'items'} on this day`) : ''}`}
                      aria-pressed={selectedDate === date}
                      aria-current={date === today ? 'date' : undefined}
                      onClick={() => setSelectedDate((current) => current === date ? null : date)}
                      className={`flex min-h-[45px] min-w-[45px] flex-col items-center justify-center gap-0.5 rounded-md text-sm ${
                        selectedDate === date
                          ? 'bg-ink font-medium text-canvas dark:bg-primary dark:text-primary-foreground'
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
          <span className="text-xs text-muted">{t('ยอดที่ต้องจ่ายในเดือนนี้', 'Due this month')}</span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
            {isLoading ? t('กำลังโหลด...', 'Loading...') : formatTHB(dueTotal)}
          </span>
          <span className="text-xs text-muted">
            {isLoading
              ? t('กำลังโหลดรายการ...', 'Loading items...')
              : `${t(`${monthRows.length - paidCount} รายการ`, `${monthRows.length - paidCount} ${monthRows.length - paidCount === 1 ? 'item' : 'items'}`)}${paidCount > 0 ? t(` · จ่ายแล้ว ${paidCount}`, ` · ${paidCount} paid`) : ''}`}
          </span>
        </CardBody>
      </Card>

      {investmentError && <p role="alert" className="text-sm text-danger">{t('โหลดแผนลงทุนไม่สำเร็จ กรุณารีเฟรชเพื่อลองอีกครั้ง', 'Could not load investment plans. Refresh to try again.')}</p>}
      {!investmentError && investments.length > 0 && (
        <p className="text-xs text-muted">{t('เป้าหมายลงทุนแสดงแยกจากยอดที่ต้องจ่าย และไม่ถือเป็นรายการบังคับชำระ', 'Investment targets are shown separately and are not required payments')}</p>
      )}

      {selectedDate && (
        <div className="flex min-h-11 items-center justify-between gap-2">
          <span className="text-sm text-muted">{isPickerOpen ? t('กรองตามวันที่', 'Filtered by date') : formatFullDate(selectedDate)}</span>
          <Button size="sm" variant="light" className="min-h-11" onPress={() => setSelectedDate(null)}>
            {t('แสดงทั้งเดือน', 'Show whole month')}
          </Button>
        </div>
      )}
      </div>

      <div className="flex min-w-0 flex-col gap-6">
      <section className="flex flex-col gap-3" aria-label={t('รายการครบกำหนด', 'Due items')}>
        <div role="group" aria-label={t('กรองสถานะการชำระ', 'Filter by payment status')} className="flex flex-wrap gap-2">
          {([
            ['all', t('ทั้งหมด', 'All')],
            ['paid', t('จ่ายแล้ว', 'Paid')],
            ['unpaid', t('ค้างจ่าย', 'Unpaid')],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={statusFilter === key}
              onClick={() => setStatusFilter(key)}
              className="min-h-11 rounded-full border border-border px-4 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-medium aria-pressed:text-canvas dark:aria-pressed:border-primary dark:aria-pressed:bg-primary/20 dark:aria-pressed:text-ink"
            >
              {label}
            </button>
          ))}
        </div>
        {isLoading ? (
          <p role="status" className="text-sm text-muted">{t('กำลังโหลดรายการ...', 'Loading items...')}</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-muted">
            {statusFilter === 'paid'
              ? t('ไม่มีรายการที่จ่ายแล้ว', 'No paid items')
              : statusFilter === 'unpaid'
                ? t('ไม่มีรายการค้างจ่าย', 'No unpaid items')
                : selectedDate ? t('ไม่มีรายการครบกำหนดในวันที่เลือก', 'Nothing due on this date') : t('ไม่มีรายการที่ต้องจ่ายในเดือนนี้', 'Nothing to pay this month')}
          </p>
        ) : (
          visible.map((row) => {
            if (row.type === 'investment') {
              return <InvestmentCard key={`investment-${row.plan.id}`} plan={row.plan} contributions={contributionsFor(row.plan)} due={row.due} isFuture={isFuture} />;
            }
            /** รอบนี้จ่ายไปแล้วหรือยัง — จ่ายแล้ว = การ์ดเขียว กดซ้ำไม่ได้ */
            const paid = isPaid(row);
            /** จ่ายได้เฉพาะงวดที่ค้างอยู่ */
            const skipped = !paid && !isFuture && (row.type === 'debt'
              ? row.due !== row.debt.dueDate
              : row.due !== row.item.nextDueDate);
            /** เทา = จ่ายไม่ได้: เดือนที่ยังมาไม่ถึง หรือไม่ใช่รอบที่ต้องจ่าย */
            const locked = isFuture || skipped;
            // ค่าที่ต่างกันระหว่างรายการประจำกับหนี้ — รวมไว้ตรงนี้เพื่อใช้ markup การ์ดเดียวกัน
            const isDebt = row.type === 'debt';
            const edit = isDebt ? undefined : row.item;
            const kindLabel = isDebt ? DEBT_KIND_LABEL[row.debt.kind] : CYCLE_LABEL[row.item.cycle];
            const amountSatang = isDebt ? row.debt.minPaymentSatang : row.item.amountSatang;
            const amountNote = isDebt
              ? t(`คงเหลือ ${formatTHB(row.debt.outstandingSatang)}`, `${formatTHB(row.debt.outstandingSatang)} left`)
              : row.item.cycle === 'yearly'
                ? t(`~${formatTHB(perMonth(row.item))}/เดือน`, `~${formatTHB(perMonth(row.item))}/month`)
                : '';
            const method =
              !isDebt && row.item.paymentMethodId ? methodById.get(row.item.paymentMethodId) : undefined;
            // รายการบัตรเครดิตเข้าบิลเองเมื่อถึงกำหนด ไม่มีการกดจ่าย
            const onCard = method?.kind === 'card';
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
                      <span className="text-sm font-medium">{isDebt ? row.debt.name : row.item.name}</span>
                      <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span>{kindLabel}</span>
                        {isDebt && (
                          <Chip size="sm" variant="flat" className="h-5 text-xs">
                            {t('ภาระหนี้', 'Debt')}
                          </Chip>
                        )}
                        {!isDebt && (row.item.autoPay || onCard) && (
                          <Chip size="sm" variant="flat" className="h-5 text-xs">
                            {t('ตัดอัตโนมัติ', 'Auto-pay')}
                          </Chip>
                        )}
                        {paid && (
                          <Chip size="sm" color="success" variant="flat" className="h-5 text-xs">
                            {onCard ? t('เข้าบิลบัตรแล้ว', 'Added to card bill') : t('จ่ายแล้ว', 'Paid')}
                          </Chip>
                        )}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="text-sm font-medium tabular-nums">{formatTHB(amountSatang)}</span>
                      <span className="text-xs text-muted">{amountNote}</span>
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-border pt-3 text-xs">
                    {method && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted">{!isDebt && (row.item.autoPay || onCard) ? t('ตัดจาก', 'Charged to') : t('จ่ายด้วย', 'Pay with')}</span>
                        <span className="flex min-w-0 items-center gap-2 text-right">
                          {method.bankCode && <ProviderBadge code={method.bankCode} />}
                          <span className="min-w-0">
                            <span className="block break-words text-ink">{displayName(method.name)} {method.detail && <span className="text-muted">({maskDetail(method.detail)})</span>}</span>
                            {method.bankCode && <span className="block text-muted">{paymentProviderName(method.bankCode)}</span>}
                          </span>
                        </span>
                      </div>
                    )}

                    <span className={!paid && !skipped && daysUntil(due, today) < 0 ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-muted'}>
                      {t('ครบกำหนด', 'Due')} {formatDay(due)}
                      {!paid && !skipped && ` · ${dueLabel(daysUntil(due, today))}`}
                      {skipped && ` · ${t('งวดที่ต้องชำระคือ', 'Payment due is')} ${formatFullDate(row.type === 'debt' ? row.debt.dueDate : row.item.nextDueDate)}`}
                    </span>

                    {/* กดแล้วเลื่อนไปรอบถัดไปทันที — กัน event ไม่ให้ทะลุไปเปิดฟอร์มแก้ไขของการ์ด */}
                    <div
                      className="flex items-center justify-between gap-2 pt-0.5"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {onCard ? (
                        <Link href="/transactions/card-upcoming" className="flex min-h-11 items-center text-xs text-muted">
                          {paid ? t('ดูบิลบัตร', 'View card bill') : t('เข้าบิลบัตรอัตโนมัติเมื่อถึงกำหนด', 'Added to the card bill when due')}
                        </Link>
                      ) : (
                        <Checkbox
                          size="sm"
                          radius="full"
                          color="success"
                          lineThrough
                          // จ่ายแล้ว หรือเดือนอนาคต (เทา) -> ปิดการใช้งาน, ยังไม่จ่าย: กดแล้วบันทึกทันที
                          isSelected={paid}
                          isDisabled={paid || locked || paying !== null}
                          onValueChange={() => void payRow(row)}
                          classNames={{ label: 'text-xs text-ink' }}
                        >
                          {paid ? t('จ่ายแล้ว', 'Paid') : t('ชำระแล้ว', 'Mark paid')}
                        </Checkbox>
                      )}
                      {isDebt && (
                        <Link href="/transactions/debts" className="flex min-h-11 items-center text-xs text-muted">
                          {t('จัดการในหนี้', 'Manage in Debts')}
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
        <section className="flex flex-col gap-3" aria-label={t('แผนลงทุนที่ยังไม่ได้ตั้งวัน', 'Investment plans without a day')}>
          <h2 className="text-base font-semibold">{t('แผนลงทุนที่ยังไม่ได้ตั้งวัน', 'Investment plans without a day')}</h2>
          {unscheduledInvestments.map((plan) => (
            <InvestmentCard key={plan.id} plan={plan} contributions={contributionsFor(plan)} isFuture={isFuture} />
          ))}
        </section>
      )}
      </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto w-full max-w-md px-5 lg:hidden">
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
          {t('เพิ่มรายการประจำ', 'Add recurring item')}
        </Button>
      </div>

      <RecurringSheet
        key={formId}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={upsert}
        initial={editing}
        onDelete={editing ? () => remove(editing) : undefined}
        sources={sources}
        sourcesStatus={sourcesStatus}
      />
    </div>
  );
}
