'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody } from '@heroui/react';
import { formatTHB, summarizeMonthlyBudgets, summarizeMonthlyExpenses, type Budget, type Category } from '@expense-planner/shared';
import { notifyLoadFailed, notifySaved } from '@/lib/toast';
import { AddTransactionSheet } from '@/components/add-transaction-sheet';
import { todayISO } from '@/lib/date';
import { loadCategories, loadDebts, type Debt } from '@/mock/finance';
import { loadBudgets } from '@/mock/budget';
import { loadPayments, PAYMENT_KIND_LABEL, type PaymentRecord } from '@/mock/payments';
import { loadRecurring, type RecurringItem } from '@/mock/recurring';
import { loadTransactions, saveTransactions, type Transaction } from '@/mock/transactions';
import { isMockup } from '@/mock/mode';
import { th } from '@/i18n/th';

/** ยอดยกมาก่อนรายการทั้งหมด — mock จนกว่าจะมี API */
const OPENING_BALANCE_SATANG = isMockup ? 4_821_350 : 0;

const CARD = 'rounded-3xl border border-border bg-surface shadow-sm';
const CHART_COLORS = ['#719473', '#bd987e', '#7696ad', '#bb808b', '#c4a754', '#8e88a4'];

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

export default function DashboardPage() {
  const [items, setItems] = useState<Transaction[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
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

  useEffect(() => {
    Promise.all([
      loadTransactions()
        .then(setItems)
        .catch((error: unknown) => {
          setTransactionsError(true);
          notifyLoadFailed(th.dashboard.transactionsEntity, error);
        }),
      loadPayments()
        .then(setPayments)
        .catch((error: unknown) => {
          setPaymentsError(true);
          notifyLoadFailed(th.dashboard.paymentHistoryEntity, error);
        }),
      Promise.all([loadCategories(), loadBudgets()])
        .then(([loadedCategories, loadedBudgets]) => {
          setCategories(loadedCategories);
          setBudgets(loadedBudgets);
        })
        .catch((error: unknown) => {
          setBudgetError(true);
          notifyLoadFailed(th.dashboard.budgetEntity, error);
        }),
      Promise.all([loadDebts(), loadRecurring()])
        .then(([loadedDebts, loadedRecurring]) => {
          setDebts(loadedDebts);
          setRecurring(loadedRecurring);
        })
        .catch((error: unknown) => {
          setUpcomingError(true);
          notifyLoadFailed(th.dashboard.upcoming, error);
        }),
    ]).finally(() => setIsLoading(false));
  }, []);

  const income = items.reduce((sum, tx) => (tx.amountSatang > 0 ? sum + tx.amountSatang : sum), 0);
  const expense = items.reduce((sum, tx) => (tx.amountSatang < 0 ? sum + Math.abs(tx.amountSatang) : sum), 0);
  const monthlyExpenses = summarizeMonthlyExpenses(items, today.slice(0, 7));
  const monthlyBudgets = summarizeMonthlyBudgets(categories, budgets, items, today.slice(0, 7));
  let chartOffset = 0;
  const chartSegments = monthlyExpenses.categories.map((category, index) => {
    const start = chartOffset;
    chartOffset += (category.amountSatang / monthlyExpenses.totalSatang) * 100;
    return `${CHART_COLORS[index % CHART_COLORS.length]} ${start}% ${chartOffset}%`;
  });
  const paymentsByMonth = groupByMonth(payments);
  const paidThisMonth = new Set(
    payments
      .filter((payment) => payment.paidAt.slice(0, 7) === today.slice(0, 7) && payment.paidAt <= today)
      .map((payment) => `${payment.kind}:${payment.sourceId}`),
  );
  const upcoming = [
    ...debts
      .filter((debt) =>
        debt.outstandingSatang > 0 && debt.dueDate >= today && !paidThisMonth.has(`debt:${debt.id}`),
      )
      .map((debt) => ({
        id: `debt:${debt.id}`,
        name: debt.name,
        due: debt.dueDate,
        amountSatang: Math.min(debt.minPaymentSatang, debt.outstandingSatang),
        href: '/transactions/debts',
      })),
    ...recurring
      .filter((item) => item.nextDueDate >= today && !paidThisMonth.has(`subscription:${item.id}`))
      .map((item) => ({
        id: `recurring:${item.id}`,
        name: item.name,
        due: item.nextDueDate,
        amountSatang: item.amountSatang,
        href: `/transactions/recurring?month=${item.nextDueDate.slice(0, 7)}`,
      })),
  ].sort((a, b) => a.due.localeCompare(b.due));

  async function addTransaction(tx: Transaction) {
    try {
      const next = [tx, ...await loadTransactions()];
      const saved = await saveTransactions(next);
      if (saved) setItems(next);
      notifySaved(saved, th.transaction.added, `${tx.name} ${formatTHB(tx.amountSatang)}`);
    } catch (error: unknown) {
      notifyLoadFailed(th.dashboard.transactionsEntity, error);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#587859] dark:text-[#a6c4a6]">{th.dashboard.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{th.dashboard.title}</h1>
          <p className="mt-2 text-sm text-muted">{th.dashboard.monthDescription(formatMonth(today.slice(0, 7)))}</p>
        </div>
        <Button color="primary" className="hidden min-h-11 px-6 font-medium lg:flex" radius="full" isDisabled={isLoading || transactionsError} onPress={() => setIsAdding(true)}>
          + {th.transaction.add}
        </Button>
      </header>

      {transactionsError && <p role="alert" className="text-sm text-danger">{th.dashboard.loadTransactionsFailed}</p>}
      <section aria-label={th.dashboard.summary} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{isMockup ? th.dashboard.totalBalance : th.dashboard.transactionBalance}</span>
            <span className="text-lg font-semibold tabular-nums">
              {isLoading ? th.common.loading : transactionsError ? th.common.unavailable : formatTHB(OPENING_BALANCE_SATANG + income - expense)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{th.dashboard.totalIncome}</span>
            <span className="text-lg font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
              {isLoading ? th.common.loading : transactionsError ? th.common.unavailable : formatTHB(income)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{th.dashboard.totalExpense}</span>
            <span className="text-lg font-medium tabular-nums text-rose-700 dark:text-rose-400">
              {isLoading ? th.common.loading : transactionsError ? th.common.unavailable : formatTHB(expense)}
            </span>
          </CardBody>
        </Card>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-1 p-4">
            <span className="text-xs text-muted">{th.dashboard.transactionBalance}</span>
            <span className="text-lg font-medium tabular-nums">
              {isLoading ? th.common.loading : transactionsError ? th.common.unavailable : formatTHB(income - expense)}
            </span>
          </CardBody>
        </Card>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{th.dashboard.recentTransactions}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">{th.dashboard.transactionsLoading}</p>
            ) : transactionsError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">{th.dashboard.transactionsFailed}</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">{th.dashboard.noTransactions}</p>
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

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{th.dashboard.upcoming}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">{th.dashboard.upcomingLoading}</p>
            ) : upcomingError || paymentsError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">{th.dashboard.upcomingFailed}</p>
            ) : upcoming.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">{th.dashboard.noUpcoming}</p>
            ) : upcoming.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                aria-label={th.dashboard.payItem(item.name)}
                className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted">{th.dashboard.dueDate(formatDay(item.due))}</span>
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
        <h2 className="text-sm font-medium text-muted">{th.dashboard.paymentHistory}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="divide-y divide-border p-0">
            {isLoading ? (
              <p role="status" className="px-4 py-3 text-sm text-muted">{th.dashboard.paymentHistoryLoading}</p>
            ) : paymentsError ? (
              <p role="alert" className="px-4 py-3 text-sm text-danger">{th.dashboard.paymentHistoryFailed}</p>
            ) : paymentsByMonth.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">
                {th.dashboard.noPaymentHistory}
              </p>
            ) : (
              paymentsByMonth.map(([month, group]) => (
                <div key={month} className="flex flex-col divide-y divide-border">
                  <div className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="text-xs font-medium text-ink">{formatMonth(month)}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {th.dashboard.total(formatTHB(group.totalSatang))}
                    </span>
                  </div>
                  {group.items.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="flex flex-col">
                        <span className="font-medium">{payment.name}</span>
                        <span className="text-xs text-muted">
                          {PAYMENT_KIND_LABEL[payment.kind]} · {formatDay(payment.paidAt)}
                        </span>
                        {payment.interestSatang !== undefined &&
                          payment.principalSatang !== undefined &&
                          payment.balanceAfterSatang !== undefined && (
                            <span className="text-xs text-muted">
                              {th.dashboard.paymentDetails(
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

      <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted">{th.dashboard.expenseTitle(formatMonth(today.slice(0, 7)))}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-5 p-5">
            {isLoading ? (
              <p role="status" className="text-sm text-muted">{th.dashboard.expenseLoading}</p>
            ) : transactionsError ? (
              <p role="alert" className="text-sm text-danger">{th.dashboard.expenseFailed}</p>
            ) : monthlyExpenses.totalSatang === 0 ? (
              <p className="text-sm text-muted">{th.dashboard.noExpenses}</p>
            ) : (
              <>
                <div className="mx-auto flex size-36 items-center justify-center rounded-full" aria-hidden="true" style={{ background: `conic-gradient(${chartSegments.join(', ')})` }}>
                  <div className="flex size-24 flex-col items-center justify-center rounded-full bg-surface">
                    <span className="text-xs text-muted">{th.dashboard.monthlyExpense}</span>
                  </div>
                </div>
                <p className="text-center text-sm font-semibold tabular-nums">{th.dashboard.monthlyExpense} {formatTHB(monthlyExpenses.totalSatang)}</p>
                <ul className="space-y-3">
                  {monthlyExpenses.categories.map((category, index) => (
                    <li key={category.category} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                        <span>{category.category}</span>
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
        <h2 className="text-sm font-medium text-muted">{th.dashboard.budgetTitle(formatMonth(today.slice(0, 7)))}</h2>
        <Card shadow="none" className={CARD}>
          <CardBody className="gap-4 p-5">
            {isLoading ? (
              <p role="status" className="text-sm text-muted">{th.dashboard.budgetLoading}</p>
            ) : budgetError || transactionsError ? (
              <p role="alert" className="text-sm text-danger">{th.dashboard.budgetFailed}</p>
            ) : monthlyBudgets.length === 0 ? (
              <p className="text-sm text-muted">{th.dashboard.noBudgets}</p>
            ) : monthlyBudgets.map((budget) => {
              const over = budget.spentSatang > budget.limitSatang;
              const percentage = budget.limitSatang === 0
                ? (budget.spentSatang > 0 ? 100 : 0)
                : Math.min(100, (budget.spentSatang / budget.limitSatang) * 100);
              return (
                <div key={budget.category} className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                    <span className="font-medium">{budget.category}</span>
                    <span className={`text-xs tabular-nums ${over ? 'text-rose-700 dark:text-rose-400' : 'text-muted'}`}>
                      {formatTHB(budget.spentSatang)} / {formatTHB(budget.limitSatang)}{over ? ` · ${th.dashboard.overBudget}` : ''}
                    </span>
                  </div>
                  <div role="progressbar" aria-label={th.dashboard.budgetLabel(budget.category)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percentage)} aria-valuetext={th.dashboard.budgetValue(formatTHB(budget.spentSatang), formatTHB(budget.limitSatang), over)} className="h-1.5 overflow-hidden rounded-full bg-[#e5ece5] dark:bg-[#3a473b]">
                    <div className={`h-full rounded-full ${over ? 'bg-rose-600' : 'bg-[#719473]'}`} style={{ width: `${percentage}%` }} />
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
        <Link href="/planning" className="flex min-h-11 items-center self-start text-sm font-medium text-[#496c4d] underline underline-offset-4 dark:text-[#a6c4a6]">
          {th.dashboard.viewBudget}
        </Link>
      </section>
      </div>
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
          {th.transaction.add}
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
