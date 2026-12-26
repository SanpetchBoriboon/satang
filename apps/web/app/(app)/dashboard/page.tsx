'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, CardFooter, CardHeader, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { budgetPeriodForSchedule, cardBillsDue, formatTHB, summarizeMonthlyExpenses, summarizePeriodBudgets } from '@expense-planner/shared';
import type { Budget, BudgetCycle, Category, Debt, PaymentMethod, PaymentRecord, RecurringItem, Transaction } from '@expense-planner/shared';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { AddTransactionSheet } from '@/components/add-transaction-sheet';
import { formatFullDate, formatPeriod, isDueByMonth, todayISO } from '@/lib/date';
import { maskDetail, PAYMENT_RECORD_LABEL, paymentSuffix } from '@/lib/finance';
import { createTransaction, fetchBudgetCycle, fetchBudgets, fetchCategories, fetchDebts, fetchPaymentMethods, fetchPayments, fetchRecurring, fetchTransactionRows, type TransactionRow } from '@/lib/finance-api';
import { displayName, locale, t } from '@/i18n';
import { messages } from '@/i18n/messages';

const CARD = 'rounded-[1.5rem] border border-border bg-surface shadow-[0_8px_30px_-20px_rgba(39,56,43,0.2)]';
const CHART_COLORS = ['#719473', '#bd987e', '#7696ad', '#bb808b', '#c4a754', '#8e88a4'];
const BAND = 'bg-primary/20 px-5 py-3';
const ROW = 'flex min-h-11 w-full items-center justify-between gap-3 px-5 py-3 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10';

type Detail = { title: string; rows: [string, string][]; link?: { href: string; label: string } };

function paymentDetail(payment: PaymentRecord): Detail {
  const rows: Detail['rows'] = [
    [messages.transaction.name, payment.name],
    [messages.transaction.type, PAYMENT_RECORD_LABEL[payment.kind]],
    [messages.transaction.amount, formatTHB(payment.amountSatang)],
    [t('วันที่ชำระ', 'Paid on'), formatFullDate(payment.paidAt)],
  ];
  const { interestSatang, principalSatang, balanceBeforeSatang, balanceAfterSatang } = payment;
  if (interestSatang !== undefined && principalSatang !== undefined && balanceAfterSatang !== undefined) {
    rows.push(
      [t('ดอกเบี้ย', 'Interest'), formatTHB(interestSatang)],
      [t('เงินต้น', 'Principal'), formatTHB(principalSatang)],
      [t('ยอดคงเหลือ', 'Balance'), `${balanceBeforeSatang !== undefined ? `${formatTHB(balanceBeforeSatang)} → ` : ''}${formatTHB(balanceAfterSatang)}`],
    );
    if (payment.manuallyAdjusted) rows.push([t('หมายเหตุ', 'Note'), t('ปรับยอดเอง', 'Manually adjusted')]);
  }
  return { title: t('รายละเอียดการชำระ', 'Payment details'), rows };
}

/** `YYYY-MM` -> "ธันวาคม 2569" */
function formatMonth(key: string) {
  return new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' })
    .format(new Date(`${key}-01T00:00:00+07:00`));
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
  const [items, setItems] = useState<TransactionRow[]>([]);
  const [selectedTransaction, setSelectedTransaction] = useState<TransactionRow | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [budgetCycle, setBudgetCycle] = useState<BudgetCycle | null>(null);
  const [budgetError, setBudgetError] = useState(false);
  const [upcomingError, setUpcomingError] = useState(false);
  const [paymentsError, setPaymentsError] = useState(false);
  const [transactionsError, setTransactionsError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<string | null>(null);
  const [today, setToday] = useState(todayISO);
  const selectedExpenseButton = useRef<HTMLButtonElement>(null);
  const expenseTooltip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nextMidnight = new Date(`${today}T00:00:00+07:00`).getTime() + 86_400_000;
    const timer = setTimeout(() => setToday(todayISO()), Math.max(0, nextMidnight - Date.now()) + 100);
    return () => clearTimeout(timer);
  }, [today]);

  useEffect(() => {
    if (!selectedExpense) return;
    const dismissWithKeyboard = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (expenseTooltip.current?.contains(document.activeElement)) selectedExpenseButton.current?.focus();
      setSelectedExpense(null);
    };
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-expense-control]')) return;
      setSelectedExpense(null);
    };
    document.addEventListener('keydown', dismissWithKeyboard);
    document.addEventListener('pointerdown', dismissOutside);
    return () => {
      document.removeEventListener('keydown', dismissWithKeyboard);
      document.removeEventListener('pointerdown', dismissOutside);
    };
  }, [selectedExpense]);

  const loadTransactions = () =>
    fetchTransactionRows()
      .then((loaded) => {
        setItems(loaded);
        setTransactionsError(false);
      })
      .catch((error: unknown) => {
        setTransactionsError(true);
        notifyLoadFailed(messages.dashboard.transactionsEntity, error);
      });

  useEffect(() => {
    Promise.all([
      loadTransactions(),
      fetchPayments()
        .then(setPayments)
        .catch((error: unknown) => {
          setPaymentsError(true);
          notifyLoadFailed(messages.dashboard.paymentHistoryEntity, error);
        }),
      Promise.all([fetchCategories(), fetchBudgets(), fetchBudgetCycle()])
        .then(([loadedCategories, loadedBudgets, loadedCycle]) => {
          setCategories(loadedCategories);
          setBudgets(loadedBudgets);
          setBudgetCycle(loadedCycle);
        })
        .catch((error: unknown) => {
          setBudgetError(true);
          notifyLoadFailed(messages.dashboard.budgetEntity, error);
        }),
      Promise.all([fetchDebts(), fetchRecurring(), fetchPaymentMethods()])
        .then(([loadedDebts, loadedRecurring, loadedMethods]) => {
          setDebts(loadedDebts);
          setRecurring(loadedRecurring);
          setMethods(loadedMethods);
        })
        .catch((error: unknown) => {
          setUpcomingError(true);
          notifyLoadFailed(messages.dashboard.upcoming, error);
        }),
    ]).finally(() => setIsLoading(false));
  }, [today]); // reload at midnight: a new budget period may have started

  const income = items.reduce((sum, tx) => (tx.amountSatang > 0 ? sum + tx.amountSatang : sum), 0);
  const expense = items.reduce((sum, tx) => (tx.amountSatang < 0 ? sum + Math.abs(tx.amountSatang) : sum), 0);
  const monthlyExpenses = summarizeMonthlyExpenses(items, today.slice(0, 7));
  const budgetPeriod = budgetPeriodForSchedule(today, budgetCycle);
  const periodBudgets = summarizePeriodBudgets(categories, budgets, items, budgetPeriod);
  const selectedMethod = methods.find((method) => method.id === selectedTransaction?.paymentMethodId);
  const selectedPayment = selectedTransaction && [
    selectedMethod && displayName(selectedMethod.name),
    selectedMethod?.detail && maskDetail(selectedMethod.detail),
    paymentSuffix(selectedTransaction).slice(' · '.length),
  ].filter(Boolean).join(' · ');
  let chartOffset = 0;
  const chartSegments = monthlyExpenses.categories.map((category, index) => {
    const start = chartOffset;
    const percentage = (category.amountSatang / monthlyExpenses.totalSatang) * 100;
    chartOffset += percentage;
    return { ...category, start, percentage, color: CHART_COLORS[index % CHART_COLORS.length] };
  });
  const selectedSegment = chartSegments.find((segment) => segment.category === selectedExpense);
  const selectedAngle = selectedSegment ? (selectedSegment.start + selectedSegment.percentage / 2) * 2 * Math.PI / 100 : 0;
  const tooltipX = 50 + 43 * Math.sin(selectedAngle);
  const tooltipY = 50 - 43 * Math.cos(selectedAngle);
  const tooltipAbove = tooltipY < 50;
  const percentFormatter = new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 2 });
  const selectedShare = selectedSegment && (selectedSegment.percentage < 0.01
    ? `<${percentFormatter.format(0.0001)}`
    : selectedSegment.percentage > 99.99 && selectedSegment.percentage < 100
      ? `>${percentFormatter.format(0.9999)}`
      : percentFormatter.format(selectedSegment.percentage / 100));
  const toggleExpense = (category: string) => setSelectedExpense((current) => current === category ? null : category);
  const paymentsByMonth = groupByMonth(payments);
  const upcoming = [
    ...debts
      .filter((debt) =>
        debt.outstandingSatang > 0 && isDueByMonth(debt.dueDate, today),
      )
      .map((debt) => ({
        id: `debt:${debt.id}`,
        name: debt.name,
        due: debt.dueDate,
        amountSatang: Math.min(debt.minPaymentSatang, debt.outstandingSatang),
        href: '/transactions/debts',
      })),
    ...recurring
      .filter((item) => isDueByMonth(item.nextDueDate, today))
      .map((item) => ({
        id: `recurring:${item.id}`,
        name: item.name,
        due: item.nextDueDate,
        amountSatang: item.amountSatang,
        href: `/transactions/recurring?month=${item.nextDueDate.slice(0, 7)}`,
      })),
    ...cardBillsDue(methods, items, today).map((bill) => ({
      id: `card:${bill.method.id}:${bill.closingDate}`,
      name: messages.dashboard.cardBill(
        `${displayName(bill.method.name)}${bill.method.detail ? ` ${maskDetail(bill.method.detail)}` : ''}`,
      ),
      due: bill.dueDate,
      amountSatang: bill.amountSatang,
      href: '/transactions/list',
    })),
  ].sort((a, b) => a.due.localeCompare(b.due));

  async function addTransaction(tx: Transaction) {
    try {
      const created = await createTransaction(tx);
      setItems((current) => [{ ...created, version: 0, editable: true }, ...current].sort((a, b) => b.date.localeCompare(a.date)));
      notifySaved(messages.transaction.added, `${created.name} ${formatTHB(created.amountSatang)}`);
      return true;
    } catch (error: unknown) {
      notifySaveFailed(error);
      void loadTransactions();
      return false;
    }
  }

  return (
    <div className="flex flex-col gap-7 lg:gap-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-[#587859] dark:text-[#b6d2b6]">{messages.dashboard.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{messages.dashboard.title}</h1>
          <p className="mt-2 text-sm leading-6 text-muted">{messages.dashboard.monthDescription(formatMonth(today.slice(0, 7)))}</p>
        </div>
        <Button color="primary" className="hidden min-h-11 px-6 font-semibold shadow-md shadow-[#496c4d]/15 lg:flex" radius="full" isDisabled={isLoading || transactionsError} onPress={() => setIsAdding(true)}>
          <span aria-hidden="true" className="text-xl font-normal leading-none">+</span> {messages.transaction.add}
        </Button>
      </header>

      {transactionsError && <p role="alert" className="text-sm text-danger">{messages.dashboard.loadTransactionsFailed}</p>}
      <section aria-label={messages.dashboard.summary} className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <Card shadow="none" className="col-span-2 rounded-[1.5rem] bg-[#365d42] text-white shadow-[0_12px_30px_-16px_rgba(39,78,49,0.65)] lg:col-span-1">
          <CardBody className="min-h-32 justify-between gap-4 p-5 sm:p-6">
            <span className="text-sm font-medium text-white/85">{messages.dashboard.transactionBalance}</span>
            <span className="break-all text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
              {isLoading ? messages.common.loading : transactionsError ? messages.common.unavailable : formatTHB(income - expense)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="min-h-32 justify-between gap-4 p-5 sm:p-6">
            <span className="flex items-center gap-2 text-sm font-medium text-muted">
              <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-emerald-50 text-base text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">↗</span>
              {messages.dashboard.totalIncome}
            </span>
            <span className="break-all text-lg font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400 sm:text-2xl">
              {isLoading ? messages.common.loading : transactionsError ? messages.common.unavailable : formatTHB(income)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="min-h-32 justify-between gap-4 p-5 sm:p-6">
            <span className="flex items-center gap-2 text-sm font-medium text-muted">
              <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-rose-50 text-base text-rose-700 dark:bg-rose-400/15 dark:text-rose-300">↘</span>
              {messages.dashboard.totalExpense}
            </span>
            <span className="break-all text-lg font-semibold tracking-tight tabular-nums text-rose-700 dark:text-rose-400 sm:text-2xl">
              {isLoading ? messages.common.loading : transactionsError ? messages.common.unavailable : formatTHB(expense)}
            </span>
          </CardBody>
        </Card>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="flex flex-col gap-3 lg:self-stretch">
        <Card shadow="none" className={`${CARD} flex-1`}>
          <CardHeader className={BAND}>
            <h2 className="text-sm font-semibold">{messages.dashboard.expenseTitle(formatMonth(today.slice(0, 7)))}</h2>
          </CardHeader>
          <CardBody className="gap-6 p-5 lg:justify-center">
            {isLoading ? (
              <p role="status" className="text-sm text-muted">{messages.dashboard.expenseLoading}</p>
            ) : transactionsError ? (
              <p role="alert" className="text-sm text-danger">{messages.dashboard.expenseFailed}</p>
            ) : monthlyExpenses.totalSatang === 0 ? (
              <p className="text-sm text-muted">{messages.dashboard.noExpenses}</p>
            ) : (
              <>
                <div className="mx-auto flex w-44 flex-col gap-2 sm:w-48">
                  <div className="relative flex aspect-square w-full items-center justify-center">
                    <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
                      {chartSegments.map((segment) => (
                        <circle
                          key={segment.category}
                          cx="50" cy="50" r="43" fill="none" stroke={segment.color} strokeWidth="12"
                          pathLength="100" strokeDasharray={`${segment.percentage} ${100 - segment.percentage}`}
                          strokeDashoffset={-segment.start} transform="rotate(-90 50 50)"
                          className="cursor-pointer"
                          data-expense-control
                          onClick={() => toggleExpense(segment.category)}
                        />
                      ))}
                      {selectedSegment && (
                        <line x1={tooltipX} y1={tooltipY} x2={tooltipX} y2={tooltipAbove ? 0 : 100} strokeWidth="0.6" className="pointer-events-none stroke-[#273e2e] dark:stroke-[#c1dbc4]" />
                      )}
                    </svg>
                    <div className="pointer-events-none flex size-32 flex-col items-center justify-center px-2 text-center sm:size-36">
                      <span className="text-xs text-muted">{messages.dashboard.monthlyExpense}</span>
                      <span className="mt-1 max-w-full break-all text-sm font-semibold tracking-tight tabular-nums sm:text-base">{formatTHB(monthlyExpenses.totalSatang)}</span>
                    </div>
                  </div>
                  {selectedSegment && (
                    <div
                      ref={expenseTooltip}
                      data-expense-control
                      className={`relative z-10 w-full rounded-xl border-2 bg-surface text-left text-ink shadow-lg ${tooltipAbove ? 'order-first' : 'order-last'}`}
                      style={{ borderColor: selectedSegment.color }}
                    >
                      <div className="max-h-40 overflow-auto rounded-xl">
                        <div className="flex items-start justify-between gap-1 pl-3">
                          <div role="status" className="min-w-0 py-3">
                            <div className="text-xs font-medium">
                              <span className="break-words">{displayName(selectedSegment.category)}</span>
                            </div>
                             <p className="mt-1 text-sm font-semibold tabular-nums">{selectedShare} {t('ของรายจ่ายเดือนนี้', 'of this month’s expenses')}</p>
                          </div>
                          <button
                            type="button"
                            aria-label={messages.common.close}
                            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-xl leading-none hover:bg-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current dark:hover:bg-white/10"
                            onClick={() => {
                              selectedExpenseButton.current?.focus();
                              setSelectedExpense(null);
                            }}
                          >
                            <span aria-hidden="true">×</span>
                          </button>
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`absolute h-2 w-px -translate-x-1/2 bg-[#273e2e] dark:bg-[#c1dbc4] ${tooltipAbove ? 'top-full' : 'bottom-full'}`}
                        style={{ left: `${tooltipX}%` }}
                      />
                      <span
                        aria-hidden="true"
                        className={`absolute size-2 -translate-x-1/2 rotate-45 ${tooltipAbove ? '-bottom-1' : '-top-1'}`}
                        style={{ left: `${tooltipX}%`, backgroundColor: selectedSegment.color }}
                      />
                    </div>
                  )}
                </div>
                <ul className="divide-y divide-border">
                  {chartSegments.map((segment) => (
                    <li key={segment.category}>
                      <button ref={selectedExpense === segment.category ? selectedExpenseButton : undefined} type="button" data-expense-control aria-pressed={selectedExpense === segment.category} onClick={() => toggleExpense(segment.category)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#719473]">
                        <span className="flex min-w-0 items-center gap-3">
                          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                          <span className={selectedExpense === segment.category ? 'font-semibold text-ink' : ''}>{displayName(segment.category)}</span>
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">{formatTHB(segment.amountSatang)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-3 lg:self-stretch">
        <Card shadow="none" className={`${CARD} flex-1`}>
          <CardHeader className={BAND}>
            <h2 className="text-sm font-semibold">{messages.dashboard.budgetTitle(formatPeriod(budgetPeriod))}</h2>
          </CardHeader>
          <CardBody className="divide-y divide-border px-5 py-2">
            {isLoading ? (
              <p role="status" className="text-sm text-muted">{messages.dashboard.budgetLoading}</p>
            ) : budgetError || transactionsError ? (
              <p role="alert" className="text-sm text-danger">{messages.dashboard.budgetFailed}</p>
            ) : periodBudgets.length === 0 ? (
              <p className="text-sm text-muted">{messages.dashboard.noBudgets}</p>
            ) : periodBudgets.map(({ category, limitSatang, spentSatang }) => {
              const over = limitSatang !== null && spentSatang > limitSatang;
              const percentage = !limitSatang
                ? (spentSatang > 0 && limitSatang === 0 ? 100 : 0)
                : Math.min(100, (spentSatang / limitSatang) * 100);
              const names = items.filter((item) => item.category === category && item.amountSatang < 0 &&
                item.date >= budgetPeriod.startDate && item.date < budgetPeriod.endDateExclusive);
              return (
                <details key={category} className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none flex-col justify-center gap-2.5 rounded-lg py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#719473] [&::-webkit-details-marker]:hidden">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                      <span className="font-medium">
                        <span aria-hidden="true" className="mr-2 inline-block text-base text-muted transition-transform group-open:rotate-90">›</span>
                        {displayName(category)}
                      </span>
                      <span className={`text-xs tabular-nums ${over ? 'text-rose-700 dark:text-rose-400' : 'text-muted'}`}>
                        {formatTHB(spentSatang)} / {limitSatang === null ? messages.dashboard.noLimit : formatTHB(limitSatang)}{over ? ` · ${messages.dashboard.overBudget}` : ''}
                      </span>
                    </span>
                    {limitSatang !== null && (
                      <span role="progressbar" aria-label={messages.dashboard.budgetLabel(displayName(category))} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percentage)} aria-valuetext={messages.dashboard.budgetValue(formatTHB(spentSatang), formatTHB(limitSatang), over)} className="block h-2 overflow-hidden rounded-full bg-[#e5ece5] dark:bg-[#3a473b]">
                        <span className={`block h-full rounded-full ${over ? 'bg-rose-600' : 'bg-[#719473]'}`} style={{ width: `${percentage}%` }} />
                      </span>
                    )}
                  </summary>
                  {names.length === 0 ? (
                    <p className="py-2 pl-4 text-sm text-muted">{messages.dashboard.noTransactions}</p>
                  ) : (
                    <ul className="space-y-1 py-2 pl-4 text-sm text-muted">
                      {names.map((item) => (
                        <li key={item.id} className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 break-words">{item.name}</span>
                          <span className="shrink-0 tabular-nums">{formatTHB(-item.amountSatang)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              );
            })}
          </CardBody>
          <CardFooter className="border-t border-border px-5 py-0">
            <Link href="/planning" className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#496c4d] hover:underline dark:text-[#b6d2b6]">
              {messages.dashboard.viewBudget} <span aria-hidden="true">→</span>
            </Link>
          </CardFooter>
        </Card>
      </section>

      <section className="flex flex-col gap-3 lg:self-stretch">
        <Card shadow="none" className={`${CARD} flex-1`}>
          <CardHeader className={BAND}>
            <h2 className="text-sm font-semibold">{messages.dashboard.recentTransactions}</h2>
          </CardHeader>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-5 py-3 text-sm text-muted">{messages.dashboard.transactionsLoading}</p>
            ) : transactionsError ? (
              <p role="alert" className="px-5 py-3 text-sm text-danger">{messages.dashboard.transactionsFailed}</p>
            ) : items.length === 0 ? (
              <p className="px-5 py-3 text-sm text-muted">{messages.dashboard.noTransactions}</p>
            ) : items.slice(0, 5).map((item) => (
              <button key={item.id} type="button" onClick={() => setSelectedTransaction(item)} className={ROW}>
                <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{item.name}</span>
                <span
                  className={`shrink-0 whitespace-nowrap tabular-nums ${
                    item.amountSatang < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatTHB(item.amountSatang)}
                </span>
              </button>
            ))}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-3 lg:self-stretch">
        <Card shadow="none" className={`${CARD} flex-1`}>
          <CardHeader className={BAND}>
            <h2 className="text-sm font-semibold">{messages.dashboard.upcoming}</h2>
          </CardHeader>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-5 py-3 text-sm text-muted">{messages.dashboard.upcomingLoading}</p>
            ) : upcomingError ? (
              <p role="alert" className="px-5 py-3 text-sm text-danger">{messages.dashboard.upcomingFailed}</p>
            ) : upcoming.length === 0 ? (
              <p className="px-5 py-3 text-sm text-muted">{messages.dashboard.noUpcoming}</p>
            ) : upcoming.map((item) => (
              <button
                key={item.id}
                type="button"
                className={ROW}
                onClick={() => setDetail({
                  title: t('รายละเอียดที่ต้องชำระ', 'Payment due details'),
                  rows: [
                    [messages.transaction.name, item.name],
                    [messages.transaction.amount, formatTHB(item.amountSatang)],
                    [t('วันครบกำหนด', 'Due date'), formatFullDate(item.due)],
                  ],
                  link: {
                    href: item.href,
                    label: item.id.startsWith('card:') ? t('ดูรายการ', 'View transactions') : t('ไปหน้าชำระ', 'Go to pay'),
                  },
                })}
              >
                <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                  {item.name}
                  {item.due < today && (
                    <span className="block text-xs text-rose-600 dark:text-rose-400">
                      {t(`เลยกำหนด ${formatFullDate(item.due)}`, `Overdue since ${formatFullDate(item.due)}`)}
                    </span>
                  )}
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums text-rose-600 dark:text-rose-400">
                  {formatTHB(-item.amountSatang)}
                </span>
              </button>
            ))}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-3 lg:col-span-2">
        <Card shadow="none" className={CARD}>
          {/* With history, the first month band below doubles as the card title. */}
          {(isLoading || paymentsError || paymentsByMonth.length === 0) && (
            <CardHeader className={BAND}>
              <h2 className="text-sm font-semibold">{messages.dashboard.paymentHistory}</h2>
            </CardHeader>
          )}
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-5 py-3 text-sm text-muted">{messages.dashboard.paymentHistoryLoading}</p>
            ) : paymentsError ? (
              <p role="alert" className="px-5 py-3 text-sm text-danger">{messages.dashboard.paymentHistoryFailed}</p>
            ) : paymentsByMonth.length === 0 ? (
              <p className="px-5 py-3 text-sm text-muted">
                {messages.dashboard.noPaymentHistory}
              </p>
            ) : (
              paymentsByMonth.map(([month, group], index) => (
                <div key={month} className="flex flex-col divide-y divide-border">
                  <div className={`${BAND} flex items-center justify-between gap-3`}>
                    {index === 0 ? (
                      <h2 className="min-w-0 text-sm font-semibold">{messages.dashboard.paymentHistory}</h2>
                    ) : (
                      <span className="text-sm">{formatMonth(month)}</span>
                    )}
                    <span className="shrink-0 text-sm tabular-nums">
                      {messages.dashboard.total(formatTHB(group.totalSatang))}
                    </span>
                  </div>
                  {group.items.map((payment) => (
                    <button key={payment.id} type="button" className={ROW} onClick={() => setDetail(paymentDetail(payment))}>
                      <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{payment.name}</span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums text-rose-600 dark:text-rose-400">
                        {formatTHB(-payment.amountSatang)}
                      </span>
                    </button>
                  ))}
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </section>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto w-full max-w-md px-5 lg:hidden">
        <Button
          color="primary"
          radius="full"
          className="pointer-events-auto h-12 w-full text-base font-medium shadow-lg"
          isDisabled={isLoading || transactionsError}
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
          {messages.transaction.add}
        </Button>
      </div>

      <AddTransactionSheet
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        onSubmit={addTransaction}
      />
      <Modal isOpen={selectedTransaction !== null} onOpenChange={(open) => !open && setSelectedTransaction(null)} size="md" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>{t('รายละเอียดรายการ', 'Transaction details')}</ModalHeader>
          <ModalBody>
            {selectedTransaction && (
              <dl className="divide-y divide-border text-sm">
                <div className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{messages.transaction.name}</dt>
                  <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{selectedTransaction.name}</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{messages.transaction.type}</dt>
                  <dd>{selectedTransaction.amountSatang < 0 ? messages.transaction.expense : messages.transaction.income}</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{messages.transaction.amount}</dt>
                  <dd className={`min-w-0 break-all text-right font-semibold tabular-nums ${selectedTransaction.amountSatang < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {formatTHB(selectedTransaction.amountSatang)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{messages.transaction.category}</dt>
                  <dd className="min-w-0 text-right [overflow-wrap:anywhere]">
                    {displayName(selectedTransaction.category)}{selectedTransaction.subcategory && ` / ${displayName(selectedTransaction.subcategory)}`}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{selectedTransaction.amountSatang < 0 ? t('วิธีจ่าย', 'Paid by') : t('วิธีรับเงิน', 'Received by')}</dt>
                  <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{selectedPayment || t('ไม่ระบุ', 'Not specified')}</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{t('วันที่ทำรายการ', 'Transaction date')}</dt>
                  <dd className="text-right">{formatFullDate(selectedTransaction.date)}</dd>
                </div>
              </dl>
            )}
          </ModalBody>
          <ModalFooter>
            <Button className="min-h-11" onPress={() => setSelectedTransaction(null)}>{messages.common.close}</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal isOpen={detail !== null} onOpenChange={(open) => !open && setDetail(null)} size="md" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>{detail?.title}</ModalHeader>
          <ModalBody>
            <dl className="divide-y divide-border text-sm">
              {detail?.rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted">{label}</dt>
                  <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
          </ModalBody>
          <ModalFooter>
            <Button className="min-h-11" variant={detail?.link ? 'light' : 'solid'} onPress={() => setDetail(null)}>{messages.common.close}</Button>
            {detail?.link && (
              <Button as={Link} href={detail.link.href} color="primary" className="min-h-11">{detail.link.label}</Button>
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
