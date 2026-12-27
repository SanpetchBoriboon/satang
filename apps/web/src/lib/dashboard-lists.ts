import { cardBills } from '@expense-planner/shared';
import type { Debt, PaymentMethod, PaymentRecord, RecurringItem, Transaction } from '@expense-planner/shared';
import { messages } from '../i18n/messages';
import { isDueByMonth } from './date';
import { cardName } from './finance';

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
    ...cardBills(methods, transactions, [], today).cards.flatMap(({ method, bills }) => bills.flatMap((bill) =>
      bill.dueDate && isDueByMonth(bill.dueDate, today) ? [{
        id: `card:${method.id}:${bill.billingDate}`,
        name: messages.dashboard.cardBill(cardName(method)),
        due: bill.dueDate,
        amountSatang: bill.totalSatang,
        href: '/transactions/card-upcoming',
      }] : [])),
  ].sort((a, b) => a.due.localeCompare(b.due));
}

/** มีบิลบัตรที่เรียกเก็บแล้วและยังไม่ชำระ (รวมที่เลยกำหนด) */
export function hasBilledCardDue(methods: PaymentMethod[], transactions: Transaction[], today: string) {
  return cardBills(methods, transactions, [], today).cards.some(({ bills }) =>
    bills.some((bill) => bill.billingDate !== undefined && bill.billingDate <= today));
}

/** รายจ่ายประจำที่ค้างในเดือนนี้หรือเลยกำหนด — ไม่นับรายการบัตร เพราะเข้าบิลเองและเตือนที่บิลบัตร */
export function hasRecurringDue(recurring: RecurringItem[], methods: PaymentMethod[], today: string) {
  const cards = new Set(methods.filter((method) => method.kind === 'card').map((method) => method.id));
  return recurring.some((item) => !cards.has(item.paymentMethodId ?? '') && isDueByMonth(item.nextDueDate, today));
}

export function hasDebtDue(debts: Debt[], today: string) {
  return debts.some((debt) => debt.outstandingSatang > 0 && isDueByMonth(debt.dueDate, today));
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
