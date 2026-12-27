import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_LIST_LIMIT, dueItems, groupPaymentsByMonth, hasBilledCardDue, hasDebtDue, hasRecurringDue,
} from '../src/lib/dashboard-lists';

describe('due dots', () => {
  const recurring = (nextDueDate, paymentMethodId) => [{ nextDueDate, paymentMethodId }];
  const debt = (dueDate, outstandingSatang = 100) => [{ dueDate, outstandingSatang }];
  const methods = [{ id: 'visa', kind: 'card' }, { id: 'bank', kind: 'bank' }];

  it('covers this month and overdue items, not next month', () => {
    for (const [due, expected] of [['2026-12-31', true], ['2027-01-01', false], ['2026-11-01', true]]) {
      expect(hasRecurringDue(recurring(due, 'bank'), methods, '2026-12-26')).toBe(expected);
      expect(hasDebtDue(debt(due), '2026-12-26')).toBe(expected);
    }
  });

  it('ignores paid-off debts and card items, which are alerted by the card bill', () => {
    expect(hasDebtDue(debt('2026-12-26', 0), '2026-12-26')).toBe(false);
    expect(hasRecurringDue(recurring('2026-12-26', 'visa'), methods, '2026-12-26')).toBe(false);
  });
});
import { groupCardPayments } from '../src/lib/finance';

describe('dashboard payment history', () => {
  const payment = (id, paidAt, amountSatang) => ({ id, paidAt, amountSatang });

  it('limits the newest payments across months but keeps each displayed month’s full total', () => {
    const payments = [
      payment('old', '2026-10-15', 100),
      payment('nov-old', '2026-11-01', 200),
      payment('dec-1', '2026-12-01', 300),
      payment('nov-new', '2026-11-20', 400),
      payment('dec-3', '2026-12-03', 500),
      payment('dec-2', '2026-12-02', 600),
    ];
    const preview = groupPaymentsByMonth(payments, DASHBOARD_LIST_LIMIT);
    expect(preview.map(([month, group]) => [month, group.totalSatang, group.items.map((item) => item.id)])).toEqual([
      ['2026-12', 1400, ['dec-3', 'dec-2', 'dec-1']],
      ['2026-11', 600, ['nov-new', 'nov-old']],
    ]);
    expect(groupPaymentsByMonth(payments).flatMap(([, group]) => group.items).map((item) => item.id))
      .toEqual(['dec-3', 'dec-2', 'dec-1', 'nov-new', 'nov-old', 'old']);
  });

  it('keeps hidden payments in the monthly total and handles five or fewer records', () => {
    const payments = Array.from({ length: 6 }, (_, index) => payment(String(index), `2026-12-0${index + 1}`, 100));
    const preview = groupPaymentsByMonth(payments, DASHBOARD_LIST_LIMIT);
    expect(preview[0][1].items.map((item) => item.id)).toEqual(['5', '4', '3', '2', '1']);
    expect(preview[0][1].totalSatang).toBe(600);
    expect(groupPaymentsByMonth(payments.slice(0, 5), DASHBOARD_LIST_LIMIT)[0][1].items).toHaveLength(5);
    expect(groupPaymentsByMonth([], DASHBOARD_LIST_LIMIT)).toEqual([]);
  });
});

describe('card payment rows', () => {
  it('collapses one payment into a single row with its full total even when only some charges matched', () => {
    const charge = (id, cardPaymentId, amountSatang) => ({ id, cardPaymentId, amountSatang, date: '2026-12-10' });
    const all = [charge('a', 'p', -100), charge('b', 'p', -200), { id: 'cash', amountSatang: -5, date: '2026-12-10' }];
    expect(groupCardPayments([all[1], all[2]], all)).toEqual([
      { id: 'p', date: '2026-12-10', totalSatang: -300, items: [all[0], all[1]] },
      all[2],
    ]);
  });
});

describe('card bill dot', () => {
  const methods = [{ id: 'card', name: 'บัตร', kind: 'card', bankCode: 'KBANK', statementDay: 20, dueDay: 28, paymentDeadlineDay: 10 }];
  const charge = { id: 'c', date: '2026-12-10', amountSatang: -500, category: 'อาหาร', paymentKind: 'card', paymentMethodId: 'card', bankCode: 'KBANK' };

  it('shows from the billing date, stays while overdue, and clears once paid', () => {
    expect(hasBilledCardDue(methods, [charge], '2026-12-27')).toBe(false);
    expect(hasBilledCardDue(methods, [charge], '2026-12-28')).toBe(true);
    expect(hasBilledCardDue(methods, [charge], '2027-01-11')).toBe(true);
    expect(hasBilledCardDue(methods, [{ ...charge, cardPaidDate: '2026-12-28', cardPaymentId: 'p' }], '2026-12-28')).toBe(false);
  });
});

describe('dashboard payments due', () => {
  it('prioritizes overdue items and retains links to their source while excluding future and settled debts', () => {
    const debts = [
      { id: 'later', name: 'Later', dueDate: '2026-12-28', outstandingSatang: 300, minPaymentSatang: 400 },
      { id: 'settled', name: 'Settled', dueDate: '2026-10-01', outstandingSatang: 0, minPaymentSatang: 100 },
    ];
    const recurring = [
      { id: 'future', name: 'Future', nextDueDate: '2027-01-01', amountSatang: 100 },
      { id: 'overdue', name: 'Overdue', nextDueDate: '2026-11-15', amountSatang: 200 },
    ];
    const methods = [{ id: 'card', name: 'บัตร', kind: 'card', bankCode: 'KBANK', statementDay: 20, dueDay: 28 }];
    const transactions = [{ date: '2026-12-10', amountSatang: -500, category: 'อาหาร', paymentKind: 'card', paymentMethodId: 'card', bankCode: 'KBANK' }];
    expect(dueItems(debts, recurring, methods, transactions, '2026-12-26')).toEqual([
      { id: 'recurring:overdue', name: 'Overdue', due: '2026-11-15', amountSatang: 200, href: '/transactions/recurring?month=2026-11' },
      { id: 'debt:later', name: 'Later', due: '2026-12-28', amountSatang: 300, href: '/transactions/debts' },
      { id: 'card:card:2026-12-28', name: 'บิลบัตรเครดิต บัตร', due: '2026-12-28', amountSatang: 500, href: '/transactions/card-upcoming' },
    ]);
  });
});
