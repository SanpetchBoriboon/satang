'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody } from '@heroui/react';
import { budgetPeriodForSchedule, cardBillsDue, formatTHB, summarizeMonthlyExpenses, summarizePeriodBudgets } from '@expense-planner/shared';
import type { Budget, BudgetCycle, Category, Debt, PaymentMethod, PaymentRecord, RecurringItem, Transaction } from '@expense-planner/shared';
import { notifyLoadFailed, notifySaved, notifySaveFailed } from '@/lib/toast';
import { AddTransactionSheet, EditTransactionSheet } from '@/components/add-transaction-sheet';
import { formatFullDate, formatPeriod, isDueByMonth, todayISO } from '@/lib/date';
import { maskDetail, PAYMENT_RECORD_LABEL, paymentSuffix } from '@/lib/finance';
import { createTransaction, fetchBudgetCycle, fetchBudgets, fetchCategories, fetchDebts, fetchPaymentMethods, fetchPayments, fetchRecurring, fetchTransactionRows, type TransactionRow } from '@/lib/finance-api';
import { displayName, locale } from '@/i18n';
import { messages } from '@/i18n/messages';

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';
const CHART_COLORS = ['#719473', '#bd987e', '#7696ad', '#bb808b', '#c4a754', '#8e88a4'];

function formatDay(iso: string) {
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })
    .format(new Date(`${iso}T00:00:00+07:00`));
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
  const [editing, setEditing] = useState<TransactionRow | null>(null);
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
  const [today, setToday] = useState(todayISO);

  useEffect(() => {
    const nextMidnight = new Date(`${today}T00:00:00+07:00`).getTime() + 86_400_000;
    const timer = setTimeout(() => setToday(todayISO()), Math.max(0, nextMidnight - Date.now()) + 100);
    return () => clearTimeout(timer);
  }, [today]);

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
  let chartOffset = 0;
  const chartSegments = monthlyExpenses.categories.map((category, index) => {
    const start = chartOffset;
    chartOffset += (category.amountSatang / monthlyExpenses.totalSatang) * 100;
    return `${CHART_COLORS[index % CHART_COLORS.length]} ${start}% ${chartOffset}%`;
  });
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
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#587859] dark:text-[#a6c4a6]">{messages.dashboard.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{messages.dashboard.title}</h1>
          <p className="mt-2 text-sm text-muted">{messages.dashboard.monthDescription(formatMonth(today.slice(0, 7)))}</p>
        </div>
        <Button color="primary" className="hidden min-h-11 px-6 font-medium lg:flex" radius="full" isDisabled={isLoading || transactionsError} onPress={() => setIsAdding(true)}>
          + {messages.transaction.add}
        </Button>
      </header>

      {transactionsError && <p role="alert" className="text-sm text-danger">{messages.dashboard.loadTransactionsFailed}</p>}
      <section aria-label={messages.dashboard.summary} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{messages.dashboard.transactionBalance}</span>
            <span className="text-lg font-semibold tabular-nums">
              {isLoading ? messages.common.loading : transactionsError ? messages.common.unavailable : formatTHB(income - expense)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{messages.dashboard.totalIncome}</span>
            <span className="text-lg font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
              {isLoading ? messages.common.loading : transactionsError ? messages.common.unavailable : formatTHB(income)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{messages.dashboard.totalExpense}</span>
            <span className="text-lg font-medium tabular-nums text-rose-700 dark:text-rose-400">
              {isLoading ? messages.common.loading : transactionsError ? messages.common.unavailable : formatTHB(expense)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{messages.dashboard.transactionBalance}</span>
            <span className="text-lg font-medium tabular-nums">
              {isLoading ? messages.common.loading : transactionsError ? messages.common.unavailable : formatTHB(income - expense)}
            </span>
          </CardBody>
        </Card>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{messages.dashboard.expenseTitle(formatMonth(today.slice(0, 7)))}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-5 p-5">
            {isLoading ? (
              <p role="status" className="text-sm text-muted">{messages.dashboard.expenseLoading}</p>
            ) : transactionsError ? (
              <p role="alert" className="text-sm text-danger">{messages.dashboard.expenseFailed}</p>
            ) : monthlyExpenses.totalSatang === 0 ? (
              <p className="text-sm text-muted">{messages.dashboard.noExpenses}</p>
            ) : (
              <>
                <div className="mx-auto flex size-36 items-center justify-center rounded-full" aria-hidden="true" style={{ background: `conic-gradient(${chartSegments.join(', ')})` }}>
                  <div className="flex size-24 flex-col items-center justify-center rounded-full bg-surface">
                    <span className="text-xs text-muted">{messages.dashboard.monthlyExpense}</span>
                  </div>
                </div>
                <p className="text-center text-sm font-semibold tabular-nums">{messages.dashboard.monthlyExpense} {formatTHB(monthlyExpenses.totalSatang)}</p>
                <ul className="space-y-3">
                  {monthlyExpenses.categories.map((category, index) => (
                    <li key={category.category} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                        <span>{displayName(category.category)}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{formatTHB(category.amountSatang)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{messages.dashboard.budgetTitle(formatPeriod(budgetPeriod))}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-4 p-5">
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
                  <summary className="flex min-h-11 cursor-pointer list-none flex-col justify-center gap-2 [&::-webkit-details-marker]:hidden">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                      <span className="font-medium">
                        <span aria-hidden="true" className="mr-1 inline-block text-muted transition-transform group-open:rotate-90">›</span>
                        {displayName(category)}
                      </span>
                      <span className={`text-xs tabular-nums ${over ? 'text-rose-700 dark:text-rose-400' : 'text-muted'}`}>
                        {formatTHB(spentSatang)} / {limitSatang === null ? messages.dashboard.noLimit : formatTHB(limitSatang)}{over ? ` · ${messages.dashboard.overBudget}` : ''}
                      </span>
                    </span>
                    {limitSatang !== null && (
                      <span role="progressbar" aria-label={messages.dashboard.budgetLabel(displayName(category))} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percentage)} aria-valuetext={messages.dashboard.budgetValue(formatTHB(spentSatang), formatTHB(limitSatang), over)} className="block h-1.5 overflow-hidden rounded-full bg-[#e5ece5] dark:bg-[#3a473b]">
                        <span className={`block h-full rounded-full ${over ? 'bg-rose-600' : 'bg-[#719473]'}`} style={{ width: `${percentage}%` }} />
                      </span>
                    )}
                  </summary>
                  {names.length === 0 ? (
                    <p className="py-2 pl-4 text-sm text-muted">{messages.dashboard.noTransactions}</p>
                  ) : (
                    <ul className="space-y-1 py-2 pl-4 text-sm text-muted">
                      {names.map((item) => <li key={item.id} className="break-words">{item.name}</li>)}
                    </ul>
                  )}
                </details>
              );
            })}
          </CardBody>
        </Card>
        <Link href="/planning" className="flex min-h-11 items-center self-start text-sm font-medium text-[#496c4d] underline underline-offset-4 dark:text-[#a6c4a6]">
          {messages.dashboard.viewBudget}
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{messages.dashboard.recentTransactions}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">{messages.dashboard.transactionsLoading}</p>
            ) : transactionsError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">{messages.dashboard.transactionsFailed}</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">{messages.dashboard.noTransactions}</p>
            ) : items.slice(0, 5).map((item) => (
              <button key={item.id} type="button" onClick={() => setEditing(item)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10">
                <span className="flex flex-col">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted">
                    {displayName(item.category)}{item.subcategory && ` / ${displayName(item.subcategory)}`}{paymentSuffix(item)} · {formatDay(item.date)}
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
              </button>
            ))}
          </CardBody>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{messages.dashboard.upcoming}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">{messages.dashboard.upcomingLoading}</p>
            ) : upcomingError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">{messages.dashboard.upcomingFailed}</p>
            ) : upcoming.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">{messages.dashboard.noUpcoming}</p>
            ) : upcoming.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                aria-label={item.id.startsWith('card:') ? undefined : messages.dashboard.payItem(item.name)}
                className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted">{messages.dashboard.dueDate(formatFullDate(item.due))}</span>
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
        <h2 className="text-sm font-medium text-muted">{messages.dashboard.paymentHistory}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">{messages.dashboard.paymentHistoryLoading}</p>
            ) : paymentsError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">{messages.dashboard.paymentHistoryFailed}</p>
            ) : paymentsByMonth.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">
                {messages.dashboard.noPaymentHistory}
              </p>
            ) : (
              paymentsByMonth.map(([month, group]) => (
                <div key={month} className="flex flex-col divide-y divide-border">
                  <div className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="text-xs font-medium text-ink">{formatMonth(month)}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {messages.dashboard.total(formatTHB(group.totalSatang))}
                    </span>
                  </div>
                  {group.items.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="flex flex-col">
                        <span className="font-medium">{payment.name}</span>
                        <span className="text-xs text-muted">
                          {PAYMENT_RECORD_LABEL[payment.kind]} · {formatDay(payment.paidAt)}
                        </span>
                        {payment.interestSatang !== undefined &&
                          payment.principalSatang !== undefined &&
                          payment.balanceAfterSatang !== undefined && (
                            <span className="text-xs text-muted">
                              {messages.dashboard.paymentDetails(
                                formatTHB(payment.interestSatang),
                                formatTHB(payment.principalSatang),
                                `${payment.balanceBeforeSatang !== undefined ? `${formatTHB(payment.balanceBeforeSatang)} → ` : ''}${formatTHB(payment.balanceAfterSatang)}`,
                                Boolean(payment.manuallyAdjusted),
                              )}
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
      <EditTransactionSheet transaction={editing} onClose={() => setEditing(null)} onChanged={() => void loadTransactions()} />
    </div>
  );
}
