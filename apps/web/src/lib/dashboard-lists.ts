import { cardBillsDue } from '@expense-planner/shared';
import type { Debt, PaymentMethod, PaymentRecord, RecurringItem, Transaction } from '@expense-planner/shared';
import { displayName } from '../i18n';
import { messages } from '../i18n/messages';
import { isDueByMonth } from './date';
import { maskDetail } from './finance';

export const DASHBOARD_LIST_LIMIT = 5;

export function dueItems(
  debts: Debt[], recurring: RecurringItem[], methods: PaymentMethod[], transactions: Transaction[], today: string,
) {
  return [
    ...debts.filter((debt) => debt.outstandingSatang > 0 && isDueByMonth(debt.dueDate, today)).map((debt) => ({
      id: `debt:${debt.id}`,
      name: debt.name,
      due: debt.dueDate,
      amountSatang: Math.min(debt.minPaymentSatang, debt.outstandingSatang),
      href: '/transactions/debts',
    })),
    ...recurring.filter((item) => isDueByMonth(item.nextDueDate, today)).map((item) => ({
      id: `recurring:${item.id}`,
      name: item.name,
      due: item.nextDueDate,
      amountSatang: item.amountSatang,
      href: `/transactions/recurring?month=${item.nextDueDate.slice(0, 7)}`,
    })),
    ...cardBillsDue(methods, transactions, today).map((bill) => ({
      id: `card:${bill.method.id}:${bill.closingDate}`,
      name: messages.dashboard.cardBill(
        `${displayName(bill.method.name)}${bill.method.detail ? ` ${maskDetail(bill.method.detail)}` : ''}`,
      ),
      due: bill.dueDate,
      amountSatang: bill.amountSatang,
      href: '/transactions/list',
    })),
  ].sort((a, b) => a.due.localeCompare(b.due));
}

export function groupPaymentsByMonth(payments: PaymentRecord[], limit = payments.length) {
  const groups = new Map<string, { totalSatang: number; items: PaymentRecord[] }>();
  const sorted = [...payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  sorted.forEach((payment, index) => {
    const month = payment.paidAt.slice(0, 7);
    const group = groups.get(month) ?? { totalSatang: 0, items: [] };
    group.totalSatang += payment.amountSatang;
    if (index < limit) group.items.push(payment);
    groups.set(month, group);
  });
  return [...groups.entries()].filter(([, group]) => group.items.length > 0);
}
