import { describe, expect, it } from 'vitest';
import {
  BudgetSchema,
  budgetPeriodForDate,
  budgetPeriodForSchedule,
  calculateDebtPayment,
  calculateDebtPaymentFromBalance,
  calculateInvestmentSummary,
  calculateLoanPlan,
  cardBills,
  cashTransactions,
  nextCardBillingDate,
  paymentOf,
  CategorySchema,
  DebtSchema,
  formatPercentBps,
  InvestmentPlanSchema,
  parseTHB,
  parsePercentBps,
  parentBudgetLimit,
  payDebtOnce,
  PaymentMethodSchema,
  PaymentRecordSchema,
  RecurringItemSchema,
  remainingAfterPayment,
  scheduleBudgetCycleChange,
  splitExtraPayment,
  StatementSchema,
  subBudgetCap,
  summarizeBudgetPeriod,
  summarizePeriodBudgets,
  summarizeMonthlyExpenses,
  THAI_BANKS,
  TransactionSchema,
} from './index';

describe('next card billing date', () => {
  it('uses the first billing day strictly after the purchase date', () => {
    expect(nextCardBillingDate('2026-12-26', 5)).toBe('2027-01-05');
    expect(nextCardBillingDate('2026-12-04', 5)).toBe('2026-12-05');
    expect(nextCardBillingDate('2026-12-05', 5)).toBe('2027-01-05');
  });

  it('clamps short months without shifting the following billing day', () => {
    expect(nextCardBillingDate('2026-01-31', 31)).toBe('2026-02-28');
    expect(nextCardBillingDate('2026-02-28', 31)).toBe('2026-03-31');
    expect(nextCardBillingDate('2028-02-28', 31)).toBe('2028-02-29');
  });

  it('rejects invalid dates, days and dates beyond the supported range', () => {
    expect(() => nextCardBillingDate('2026-02-30', 5)).toThrow(RangeError);
    expect(() => nextCardBillingDate('2026-01-01', 0)).toThrow(RangeError);
    expect(() => nextCardBillingDate('2026-01-01', 1.5)).toThrow(RangeError);
    expect(() => nextCardBillingDate('9999-12-31', 31)).toThrow(RangeError);
  });
});

describe('salary budget periods', () => {
  it('extends the current period to the next new payday without changing earlier periods', () => {
    const cycle = { changes: [{ effectiveDate: '2026-12-25', startDay: 25 }] };
    const changed = scheduleBudgetCycleChange(cycle, '2026-12-26', 1);
    expect(changed.changes).toEqual([
      { effectiveDate: '2026-12-25', startDay: 25 },
      { effectiveDate: '2027-02-01', startDay: 1, previousPeriodStart: '2026-12-25' },
    ]);
    expect(budgetPeriodForSchedule('2026-12-24', changed)).toEqual({
      startDate: '2026-11-25', endDateExclusive: '2026-12-25',
    });
    for (const date of ['2026-12-26', '2027-01-25', '2027-01-31']) {
      expect(budgetPeriodForSchedule(date, changed)).toEqual({
        startDate: '2026-12-25', endDateExclusive: '2027-02-01',
      });
    }
    expect(budgetPeriodForSchedule('2027-02-01', changed)).toEqual({
      startDate: '2027-02-01', endDateExclusive: '2027-03-01',
    });
    expect(scheduleBudgetCycleChange(changed, '2026-12-27', 25)).toEqual(cycle);
    const changedAgain = scheduleBudgetCycleChange(changed, '2027-01-27', 15);
    expect(changedAgain.changes[1]).toEqual({
      effectiveDate: '2027-02-15', startDay: 15, previousPeriodStart: '2026-12-25',
    });
    expect(budgetPeriodForSchedule('2027-01-27', changedAgain)).toEqual({
      startDate: '2026-12-25', endDateExclusive: '2027-02-15',
    });
  });

  it('uses the next boundary when changing to a short-month payday', () => {
    const cycle = { changes: [{ effectiveDate: '2026-01-01', startDay: 1 }] };
    const changed = scheduleBudgetCycleChange(cycle, '2026-01-15', 31);
    expect(changed.changes[1]).toEqual({ effectiveDate: '2026-02-28', startDay: 31, previousPeriodStart: '2026-01-01' });
    expect(budgetPeriodForSchedule('2026-02-15', changed)).toEqual({
      startDate: '2026-01-01', endDateExclusive: '2026-02-28',
    });
  });

  it('uses the configured day and clamps short months without shifting subsequent periods', () => {
    expect(budgetPeriodForDate('2026-02-27', 31)).toEqual({
      startDate: '2026-01-31', endDateExclusive: '2026-02-28',
    });
    expect(budgetPeriodForDate('2026-02-28', 31)).toEqual({
      startDate: '2026-02-28', endDateExclusive: '2026-03-31',
    });
    expect(budgetPeriodForDate('2028-02-29', 31)).toEqual({
      startDate: '2028-02-29', endDateExclusive: '2028-03-31',
    });
    expect(budgetPeriodForDate('2026-01-01', 25)).toEqual({
      startDate: '2025-12-25', endDateExclusive: '2026-01-25',
    });
    expect(() => budgetPeriodForDate('2026-02-30', 25)).toThrow(RangeError);
    expect(() => budgetPeriodForDate('2026-02-01', 32)).toThrow(RangeError);
  });

  it('sums actual income and spending and carries a negative balance forward', () => {
    expect(summarizeBudgetPeriod([
      { date: '2026-01-10', amountSatang: 100 },
      { date: '2026-01-24', amountSatang: -150 },
      { date: '2026-01-25', amountSatang: 1000 },
      { date: '2026-02-01', amountSatang: 200 },
      { date: '2026-02-24', amountSatang: -300 },
      { date: '2026-02-25', amountSatang: 5000 },
    ], '2026-01-25', '2026-02-25', '2026-02-24')).toEqual({
      carryoverSatang: -50, incomeSatang: 1200, expensesSatang: 300, remainingSatang: 850,
    });
  });

  it('counts income only from its date, but expenses immediately', () => {
    const transactions = [
      { date: '2026-01-25', amountSatang: 1000 },
      { date: '2026-01-26', amountSatang: -400 },
    ];
    expect(summarizeBudgetPeriod(transactions, '2026-01-01', '2026-02-01', '2026-01-24')).toMatchObject({
      incomeSatang: 0, expensesSatang: 400, remainingSatang: -400,
    });
    expect(summarizeBudgetPeriod(transactions, '2026-01-01', '2026-02-01', '2026-01-25')).toMatchObject({
      incomeSatang: 1000, remainingSatang: 600,
    });
  });

  it('rejects invalid and unsafe totals without losing integer precision', () => {
    expect(() => summarizeBudgetPeriod([
      { date: '2026-01-01', amountSatang: Number.MAX_SAFE_INTEGER },
      { date: '2026-01-02', amountSatang: 1 },
    ], '2026-01-01', '2026-02-01', '2026-01-31')).toThrow(RangeError);
    expect(() => summarizeBudgetPeriod([
      { date: '2026-01-01', amountSatang: 0.1 },
    ], '2026-01-01', '2026-02-01', '2026-01-31')).toThrow(RangeError);
    expect(() => summarizeBudgetPeriod([], '2026-02-01', '2026-02-01', '2026-02-01')).toThrow(RangeError);
  });
});

describe('monthly expenses', () => {
  const transaction = (amountSatang: number, date: string, category = 'อาหาร') =>
    ({ id: `${date}-${amountSatang}`, name: 'รายการ', category, date, amountSatang });

  it('groups only expenses in the selected month using exact satang', () => {
    expect(summarizeMonthlyExpenses([
      transaction(-101, '2026-12-01'),
      transaction(-20, '2026-12-02'),
      transaction(-300, '2026-12-03', 'เดินทาง'),
      transaction(500, '2026-12-04'),
      transaction(-700, '2026-11-30'),
    ], '2026-12')).toEqual({
      totalSatang: 421,
      categories: [{ category: 'เดินทาง', amountSatang: 300 }, { category: 'อาหาร', amountSatang: 121 }],
    });
    expect(summarizeMonthlyExpenses([], '2026-12')).toEqual({ totalSatang: 0, categories: [] });
  });

  it('rejects totals outside the safe satang range', () => {
    expect(() => summarizeMonthlyExpenses([
      transaction(-Number.MAX_SAFE_INTEGER, '2026-12-01'),
      transaction(-1, '2026-12-02'),
    ], '2026-12')).toThrow(RangeError);
  });

  it('uses parent budgets or child totals without counting both', () => {
    const categories = [
      { id: '1', name: 'อาหาร', kind: 'expense' as const },
      { id: '2', name: 'กาแฟ', kind: 'expense' as const, parent: 'อาหาร' },
      { id: '3', name: 'เดินทาง', kind: 'expense' as const },
      { id: '4', name: 'รถไฟ', kind: 'expense' as const, parent: 'เดินทาง' },
    ];
    const budgets = [
      { category: 'อาหาร', limitSatang: 1000 },
      { category: 'กาแฟ', limitSatang: 400 },
      { category: 'รถไฟ', limitSatang: 300 },
    ];
    expect(summarizePeriodBudgets(categories, budgets, [
      transaction(-101, '2026-11-25'),
      transaction(-50, '2026-11-24'),
      transaction(-60, '2026-12-25'),
    ], { startDate: '2026-11-25', endDateExclusive: '2026-12-25' })).toEqual([
      { category: 'อาหาร', limitSatang: 1000, spentSatang: 101 },
      { category: 'เดินทาง', limitSatang: 300, spentSatang: 0 },
    ]);
  });

  it('lists categories that have spending but no budget', () => {
    expect(summarizePeriodBudgets([], [], [transaction(-101, '2026-12-01'), transaction(500, '2026-12-02')],
      { startDate: '2026-12-01', endDateExclusive: '2027-01-01' })).toEqual([
      { category: transaction(-1, '2026-12-01').category, limitSatang: null, spentSatang: 101 },
    ]);
  });
});

describe('credit card bills', () => {
  const card = { id: 'card', name: 'บัตร', kind: 'card' as const, bankCode: 'KBANK', statementDay: 25, dueDay: 10 };
  const charge = (date: string, amountSatang: number, paymentMethodId?: string) => ({
    id: `${date}:${amountSatang}`, name: 'ซื้อ', category: 'อื่น ๆ', date, amountSatang: -amountSatang,
    paymentKind: 'card' as const, bankCode: 'KBANK', paymentMethodId,
  });

  it('groups unpaid charges by the first billing day after the purchase, never guessing the card', () => {
    const other = { ...card, id: 'other' };
    const paid = { ...charge('2026-12-02', 50, 'card'), cardPaidDate: '2026-12-10', cardPaymentId: 'p' };
    const charges = [
      charge('2026-12-09', 100, 'card'), charge('2026-12-10', 200, 'card'), charge('2027-01-09', 400, 'card'),
      charge('2026-12-03', 500, 'other'), charge('2026-12-04', 600), charge('2026-12-05', 700, 'deleted'), paid,
    ];
    const result = cardBills([card, other], charges, [], '2027-01-20');
    expect(result.cards[0].bills.map((bill) => [bill.billingDate, bill.dueDate, bill.totalSatang])).toEqual([
      ['2026-12-10', '2026-12-10', 100],
      ['2027-01-10', '2027-01-10', 600],
    ]);
    expect(result.cards[1].bills.map((bill) => bill.totalSatang)).toEqual([500]);
    expect(result.unassigned.map((item) => item.id)).toEqual([charges[4].id, charges[5].id]);
  });

  it('sets the due date on the first deadline day from billing, clamped in short months', () => {
    const due = (method: typeof card & { paymentDeadlineDay?: number }, date: string) =>
      cardBills([method], [charge(date, 1, 'card')], [], date).cards[0].bills[0];
    expect(due({ ...card, dueDay: 28, paymentDeadlineDay: 5 }, '2026-12-01')).toMatchObject({ billingDate: '2026-12-28', dueDate: '2027-01-05' });
    expect(due({ ...card, dueDay: 25, paymentDeadlineDay: 25 }, '2026-12-01')).toMatchObject({ billingDate: '2026-12-25', dueDate: '2026-12-25' });
    expect(due({ ...card, dueDay: 31, paymentDeadlineDay: 30 }, '2027-02-01')).toMatchObject({ billingDate: '2027-02-28', dueDate: '2027-02-28' });
  });

  it('keeps charges payable on a card without billing days', () => {
    const unset = { ...card, statementDay: undefined, dueDay: undefined };
    const [bill] = cardBills([unset], [charge('2026-12-01', 100, 'card')], [], '2026-12-02').cards[0].bills;
    expect(bill).toMatchObject({ billingDate: undefined, dueDate: undefined, totalSatang: 100 });
  });

  it('projects recurring occurrences up to the next bill separately from payable bills', () => {
    const item = (id: string, nextDueDate: string, autoPay: boolean) =>
      ({ id, name: id, amountSatang: 300, cycle: 'monthly' as const, nextDueDate, paymentMethodId: 'card', autoPay });
    const result = cardBills([card], [], [
      item('manual-overdue', '2026-11-28', false), item('auto', '2027-01-09', true), item('later', '2027-01-10', false),
    ], '2026-12-20').cards[0];
    expect(result.bills).toEqual([]);
    expect(result.projected.map((entry) => [entry.id, entry.date, entry.billingDate])).toEqual([
      ['manual-overdue', '2026-11-28', '2026-12-10'],
      ['manual-overdue', '2026-12-28', '2027-01-10'],
      ['auto', '2027-01-09', '2027-01-10'],
    ]);
  });

  it('counts card charges as money out only once paid, on the payment date', () => {
    const paid = { ...charge('2026-12-02', 50, 'card'), cardPaidDate: '2027-01-10', cardPaymentId: 'p' };
    const cash = { ...charge('2026-12-03', 70), paymentKind: 'cash' as const, bankCode: undefined };
    expect(cashTransactions([paid, charge('2026-12-04', 80, 'card'), cash]).map((item) => [item.date, item.amountSatang]))
      .toEqual([['2027-01-10', -50], ['2026-12-03', -70]]);
  });

  it('rejects bill totals outside the exact satang range', () => {
    expect(() => cardBills([card], [
      charge('2026-12-01', Number.MAX_SAFE_INTEGER, 'card'),
      charge('2026-12-02', 1, 'card'),
    ], [], '2026-12-20')).toThrow(RangeError);
  });

  it('keeps statement and due days together on credit cards only', () => {
    expect(PaymentMethodSchema.safeParse(card).success).toBe(true);
    expect(PaymentMethodSchema.safeParse({ ...card, dueDay: undefined }).success).toBe(false);
    expect(PaymentMethodSchema.safeParse({ ...card, kind: 'account' }).success).toBe(false);
    expect(PaymentMethodSchema.safeParse({ ...card, paymentDeadlineDay: 5 }).success).toBe(true);
    expect(PaymentMethodSchema.safeParse({ ...card, paymentDeadlineDay: 32 }).success).toBe(false);
    expect(PaymentMethodSchema.safeParse({ ...card, statementDay: undefined, dueDay: undefined, paymentDeadlineDay: 5 }).success).toBe(false);
  });

  it('rejects payment details that do not fit the payment kind', () => {
    const base = charge('2026-12-01', 100, 'card');
    expect(TransactionSchema.safeParse(base).success).toBe(true);
    expect(TransactionSchema.safeParse({ ...base, cardPaidDate: '2026-12-02', cardPaymentId: 'p' }).success).toBe(true);
    expect(TransactionSchema.safeParse({ ...base, cardPaidDate: '2026-12-02' }).success).toBe(false);
    expect(TransactionSchema.safeParse({ ...base, paymentKind: 'cash', bankCode: undefined, cardPaidDate: '2026-12-02', cardPaymentId: 'p' }).success).toBe(false);
    expect(TransactionSchema.safeParse({ ...base, paymentKind: 'cash' }).success).toBe(false);
    expect(TransactionSchema.safeParse({ ...base, paymentKind: undefined, bankCode: undefined }).success).toBe(false);
    expect(TransactionSchema.safeParse({ ...base, amountSatang: 100 }).success).toBe(false);
  });

  it('derives transaction payment details from a saved method', () => {
    expect(paymentOf(card)).toEqual({ paymentKind: 'card', bankCode: 'KBANK', paymentMethodId: 'card' });
    expect(paymentOf({ ...card, kind: 'account' }).paymentKind).toBe('transfer');
    expect(paymentOf({ ...card, kind: 'paylater', bankCode: 'ATOME' })).toEqual({ paymentKind: 'paylater', bankCode: undefined, paymentMethodId: 'card' });
  });
});

describe('investments', () => {
  const contribution = (amountSatang: number, date: string) => ({
    id: date, name: 'ลงทุน', category: 'ลงทุน', date, amountSatang, investmentPlanId: 'plan',
  });

  it('uses exact satang and rejects unsafe amounts', () => {
    expect(parseTHB('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER);
    expect(parseTHB('90071992547409.92')).toBeNull();
    expect(parseTHB('0.01')).toBe(1);
    expect(InvestmentPlanSchema.safeParse({ id: 'p', name: 'แผน', goalSatang: 0, valuations: [] }).success).toBe(false);
  });

  it('accepts an optional monthly investment day from 1 to 31', () => {
    const plan = { id: 'p', name: 'แผน', valuations: [] };
    expect(InvestmentPlanSchema.safeParse(plan).success).toBe(true);
    for (const monthlyDay of [1, 31]) expect(InvestmentPlanSchema.safeParse({ ...plan, monthlyDay }).success).toBe(true);
    for (const monthlyDay of [0, 32, 1.5]) expect(InvestmentPlanSchema.safeParse({ ...plan, monthlyDay }).success).toBe(false);
  });

  it('preserves no valuation and computes returns as of the valuation date', () => {
    const transactions = [contribution(-10000, '2026-01-01'), contribution(-5000, '2026-02-01')];
    expect(calculateInvestmentSummary(transactions)).toEqual({ investedSatang: 15000 });
    expect(calculateInvestmentSummary(transactions, { date: '2026-01-01', valueSatang: 0 }))
      .toEqual({ investedSatang: 15000, returnSatang: -10000 });
    expect(calculateInvestmentSummary(transactions, { date: '2026-02-01', valueSatang: 16000 }))
      .toEqual({ investedSatang: 15000, returnSatang: 1000 });
  });

  it('counts money invested before tracking in the total and in returns', () => {
    const transactions = [contribution(-5000, '2026-02-01')];
    expect(calculateInvestmentSummary(transactions, { date: '2026-01-01', valueSatang: 12000 }, 10000))
      .toEqual({ investedSatang: 15000, returnSatang: 2000 });
    expect(() => calculateInvestmentSummary(transactions, undefined, Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });

  it('rejects invalid contributions, totals over the safe range and duplicate valuation dates', () => {
    expect(() => calculateInvestmentSummary([contribution(1, '2026-01-01')])).toThrow(RangeError);
    expect(() => calculateInvestmentSummary([
      contribution(-Number.MAX_SAFE_INTEGER, '2026-01-01'), contribution(-1, '2026-01-02'),
    ])).toThrow(RangeError);
    expect(InvestmentPlanSchema.safeParse({
      id: 'p', name: 'แผน',
      valuations: [{ date: '2026-01-01', valueSatang: 0 }, { date: '2026-01-01', valueSatang: 1 }],
    }).success).toBe(false);
    expect(TransactionSchema.safeParse({ ...contribution(1, '2026-01-01') }).success).toBe(false);
  });
});

describe('parsePercentBps', () => {
  it('converts percentage text to integer basis points', () => {
    expect(parsePercentBps('17.95')).toBe(1_795);
    expect(parsePercentBps('0')).toBe(0);
    expect(parsePercentBps('1.2')).toBe(120);
    expect(formatPercentBps(1_795)).toBe('17.95');
  });

  it('rejects invalid or over-precise rates', () => {
    expect(parsePercentBps('-1')).toBeNull();
    expect(parsePercentBps('1.234')).toBeNull();
    expect(parsePercentBps('abc')).toBeNull();
  });
});

describe('remainingAfterPayment', () => {
  it('หักยอดคงเหลือตามค่างวด', () => {
    expect(remainingAfterPayment(1_500_000, 250_000)).toBe(1_250_000);
  });

  it('จ่ายพอดีงวดสุดท้าย -> เหลือ 0 (ชำระครบ)', () => {
    expect(remainingAfterPayment(250_000, 250_000)).toBe(0);
  });

  it('จ่ายเกินยอดคงเหลือ -> ไม่ติดลบ', () => {
    expect(remainingAfterPayment(320_500, 845_000)).toBe(0);
  });

  it('คืนค่าเป็นจำนวนเต็มสตางค์เสมอ', () => {
    expect(Number.isInteger(remainingAfterPayment(3_240_000, 845_000))).toBe(true);
  });
});

describe('splitExtraPayment', () => {
  it('แยกค่างวดกับส่วนที่จ่ายเพิ่ม (ขั้นต่ำ 2,440 จ่าย 2,500 -> เพิ่ม 60)', () => {
    expect(splitExtraPayment(5_000_000, 244_000, 250_000)).toEqual({
      installmentSatang: 244_000,
      extraSatang: 6_000,
    });
  });

  it('จ่ายเท่าค่างวดพอดี -> เพิ่ม 0', () => {
    expect(splitExtraPayment(5_000_000, 244_000, 244_000)).toEqual({
      installmentSatang: 244_000,
      extraSatang: 0,
    });
  });

  it('โป๊ะปิดยอดทั้งหมด', () => {
    expect(splitExtraPayment(1_000_000, 244_000, 1_000_000)).toEqual({
      installmentSatang: 244_000,
      extraSatang: 756_000,
    });
  });

  it('งวดสุดท้ายยอดเหลือน้อยกว่าค่างวด -> ค่างวด = ยอดคงเหลือ', () => {
    expect(splitExtraPayment(100_000, 244_000, 100_000)).toEqual({
      installmentSatang: 100_000,
      extraSatang: 0,
    });
  });

  it('จ่ายน้อยกว่าค่างวด / เกินยอดคงเหลือ / ไม่ใช่จำนวนเต็มสตางค์ -> null', () => {
    expect(splitExtraPayment(5_000_000, 244_000, 243_999)).toBeNull();
    expect(splitExtraPayment(1_000_000, 244_000, 1_000_001)).toBeNull();
    expect(splitExtraPayment(5_000_000, 244_000, 250_000.5)).toBeNull();
  });
});

describe('parentBudgetLimit', () => {
  it('ตั้งงบหลักไว้เอง -> ใช้ค่านั้น ไม่สนใจผลรวมย่อย', () => {
    expect(parentBudgetLimit(800_000, [50_000, 250_000, 400_000])).toBe(800_000);
    expect(parentBudgetLimit(800_000, [])).toBe(800_000);
  });

  it('ยังไม่ตั้งงบหลัก แต่มีงบย่อย -> ใช้ผลรวมงบย่อย', () => {
    expect(parentBudgetLimit(null, [50_000, 250_000, 400_000])).toBe(700_000);
  });

  it('ยังไม่ตั้งสักฝ่าย -> null', () => {
    expect(parentBudgetLimit(null, [])).toBeNull();
    expect(parentBudgetLimit(undefined, [undefined, null])).toBeNull();
  });

  it('งบหลัก 0 ถือว่าตั้งไว้ (ไม่ใช่ null)', () => {
    expect(parentBudgetLimit(0, [50_000])).toBe(0);
  });

  it('คืนค่าเป็นจำนวนเต็มสตางค์เสมอ', () => {
    expect(Number.isInteger(parentBudgetLimit(null, [50_000, 250_000]))).toBe(true);
  });
});

describe('subBudgetCap', () => {
  it('เพดาน = งบหลัก - งบย่อยรายการอื่น', () => {
    expect(subBudgetCap(800_000, [250_000, 400_000])).toBe(150_000);
  });

  it('ยังไม่ตั้งงบหลัก -> ไม่จำกัด (null)', () => {
    expect(subBudgetCap(null, [250_000, 400_000])).toBeNull();
  });

  it('งบย่อยอื่นกินเกินงบหลักแล้ว -> เพดาน 0 (ไม่ติดลบ)', () => {
    expect(subBudgetCap(800_000, [500_000, 400_000])).toBe(0);
  });

  it('ยังไม่มีงบย่อยรายการอื่น -> เพดานเท่างบหลัก', () => {
    expect(subBudgetCap(800_000, [null, undefined])).toBe(800_000);
  });
});

describe('shared entity schemas', () => {
  it('validates monthly budgets in integer satang', () => {
    expect(BudgetSchema.safeParse({ category: 'อาหาร', limitSatang: 500_000 }).success).toBe(true);
    expect(BudgetSchema.safeParse({ category: '', limitSatang: 500_000 }).success).toBe(false);
    expect(BudgetSchema.safeParse({ category: 'อาหาร', limitSatang: -1 }).success).toBe(false);
    expect(BudgetSchema.safeParse({ category: 'อาหาร', limitSatang: 1.5 }).success).toBe(false);
  });

  it('validates Thai bank seed and payment methods by provider kind', () => {
    expect(THAI_BANKS).toHaveLength(12);
    expect(CategorySchema.safeParse({ id: 'c1', name: 'อาหาร', kind: 'expense' }).success).toBe(true);
    expect(PaymentMethodSchema.safeParse({
      id: 'm1',
      name: 'บัตรเครดิต',
      detail: '1234',
      kind: 'card',
    }).success).toBe(false);
    expect(PaymentMethodSchema.safeParse({
      id: 'm2',
      name: 'เงินสด',
      detail: 'กระเป๋าหลัก',
      kind: 'cash',
    }).success).toBe(true);
  });

  it('rejects invalid transaction dates and non-integer or zero satang', () => {
    const transaction = {
      id: 't1',
      name: 'กาแฟ',
      category: 'อาหาร',
      date: '2026-12-22',
      amountSatang: -4_500,
    };

    expect(TransactionSchema.safeParse(transaction).success).toBe(true);
    expect(TransactionSchema.safeParse({ ...transaction, date: '2026-02-31' }).success).toBe(false);
    expect(TransactionSchema.safeParse({ ...transaction, amountSatang: 0 }).success).toBe(false);
    expect(TransactionSchema.safeParse({ ...transaction, amountSatang: 10.5 }).success).toBe(false);
  });

  it('validates recurring schedules and payment history dates and amounts', () => {
    const recurring = {
      id: 'r1',
      name: 'บริการรายเดือน',
      amountSatang: 1_000,
      cycle: 'monthly',
      nextDueDate: '2026-12-31',
      autoPay: false,
    };
    const payment = {
      id: 'p1',
      sourceId: 'r1',
      name: 'บริการรายเดือน',
      kind: 'subscription',
      amountSatang: 1_000,
      paidAt: '2026-12-22',
    };

    expect(RecurringItemSchema.safeParse(recurring).success).toBe(true);
    expect(RecurringItemSchema.safeParse({ ...recurring, category: 'สาธารณูปโภค' }).success).toBe(true);
    expect(RecurringItemSchema.safeParse({ ...recurring, nextDueDate: '2026-02-31' }).success).toBe(false);
    expect(PaymentRecordSchema.safeParse(payment).success).toBe(true);
    expect(PaymentRecordSchema.safeParse({ ...payment, amountSatang: 0 }).success).toBe(false);
    expect(PaymentRecordSchema.safeParse({
      ...payment,
      kind: 'debt',
      balanceBeforeSatang: 10_000,
      interestSatang: 100,
      principalSatang: 900,
      balanceAfterSatang: 9_100,
      manuallyAdjusted: true,
    }).success).toBe(true);
    expect(PaymentRecordSchema.safeParse({
      ...payment,
      kind: 'debt',
      balanceBeforeSatang: 10_000,
      interestSatang: 100,
      principalSatang: 800,
      balanceAfterSatang: 9_200,
    }).success).toBe(false);
  });
});

describe('DebtSchema', () => {
  const debt = {
    id: 'd1',
    name: 'หนี้ทดสอบ',
    kind: 'loan',
    outstandingSatang: 100_000,
    totalSatang: 200_000,
    minPaymentSatang: 10_000,
    dueDate: '2026-12-25',
    bankCode: 'KBANK',
  };

  it('defaults the interest rate for debts saved before A3', () => {
    const parsed = DebtSchema.parse(debt);

    expect(parsed.annualInterestRateBps).toBe(0);
    expect(parsed.interestMethod).toBe('reducing');
  });

  it('accepts an optional expense category for debt payments', () => {
    expect(DebtSchema.safeParse({ ...debt, category: 'ผ่อนชำระ' }).success).toBe(true);
  });

  it('accepts valid interest calibration data from a manually corrected payment', () => {
    expect(DebtSchema.safeParse({
      ...debt,
      interestCalibration: { balanceSatang: 100_000, interestSatang: 2_000 },
    }).success).toBe(true);
    expect(DebtSchema.safeParse({
      ...debt,
      interestCalibration: { balanceSatang: 0, interestSatang: 2_000 },
    }).success).toBe(false);
  });

  it('rejects invalid balances and installment progress', () => {
    expect(DebtSchema.safeParse({ ...debt, outstandingSatang: 200_001 }).success).toBe(false);
    expect(
      DebtSchema.safeParse({
        ...debt,
        kind: 'installment',
        installmentsTotal: 12,
        installmentsPaid: 13,
      }).success,
    ).toBe(false);
  });

  it('accepts a known term when the paid installment count is unknown', () => {
    expect(DebtSchema.safeParse({ ...debt, installmentsTotal: 60 }).success).toBe(true);
    expect(DebtSchema.safeParse({ ...debt, installmentsPaid: 3 }).success).toBe(false);
  });
});

describe('StatementSchema', () => {
  const statement = {
    id: 's1',
    debtId: 'd1',
    cycleMonth: '2026-12',
    closingDate: '2026-12-01',
    dueDate: '2026-12-25',
    balanceSatang: 100_000,
    minimumPaymentSatang: 10_000,
  };

  it('defaults the paid amount and rejects invalid statement amounts', () => {
    expect(StatementSchema.parse(statement).paidSatang).toBe(0);
    expect(StatementSchema.safeParse({ ...statement, minimumPaymentSatang: 100_001 }).success).toBe(false);
    expect(StatementSchema.safeParse({ ...statement, paidSatang: 100_001 }).success).toBe(false);
    expect(StatementSchema.safeParse({ ...statement, closingDate: '2026-02-31' }).success).toBe(false);
  });
});

describe('calculateLoanPlan', () => {
  it('calculates an exact equal payment at zero interest', () => {
    const plan = calculateLoanPlan({
      principalSatang: 120_000,
      annualInterestRateBps: 0,
      termMonths: 3,
    });

    expect(plan?.monthlyPaymentSatang).toBe(40_000);
    expect(plan?.totalPaidSatang).toBe(120_000);
    expect(plan?.totalInterestSatang).toBe(0);
    expect(plan?.schedule.map((row) => row.endingBalanceSatang)).toEqual([80_000, 40_000, 0]);
  });

  it('adds rounded monthly interest and pays off by the selected term', () => {
    const plan = calculateLoanPlan({
      principalSatang: 120_000,
      annualInterestRateBps: 1_200,
      termMonths: 3,
    });

    expect(plan).not.toBeNull();
    expect(plan?.schedule[0]).toMatchObject({
      startingBalanceSatang: 120_000,
      interestSatang: 1_200,
    });
    expect(plan?.totalPaidSatang).toBe(122_408);
    expect(plan?.monthlyPaymentSatang).toBe(40_803);
    expect(plan?.schedule).toHaveLength(3);
    expect(plan?.schedule.at(-1)?.endingBalanceSatang).toBe(0);
    expect(plan?.totalPaidSatang).toBe(
      plan?.schedule.reduce((sum, row) => sum + row.paymentSatang, 0),
    );
    expect(plan?.totalInterestSatang).toBe(
      plan?.schedule.reduce((sum, row) => sum + row.interestSatang, 0),
    );
  });

  it('calculates flat-rate interest from the original principal', () => {
    const plan = calculateLoanPlan({
      principalSatang: 120_000,
      annualInterestRateBps: 1_200,
      interestMethod: 'flat',
      termMonths: 3,
    });

    expect(plan?.monthlyPaymentSatang).toBe(41_200);
    expect(plan?.totalInterestSatang).toBe(3_600);
    expect(plan?.totalPaidSatang).toBe(123_600);
    expect(plan?.schedule.map((row) => row.interestSatang)).toEqual([1_200, 1_200, 1_200]);
    expect(plan?.schedule.at(-1)?.endingBalanceSatang).toBe(0);
  });

  it('rejects invalid calculator inputs', () => {
    expect(
      calculateLoanPlan({ principalSatang: 100_000, annualInterestRateBps: 1200, termMonths: 0 }),
    ).toBeNull();
    expect(
      calculateLoanPlan({ principalSatang: 100_000, annualInterestRateBps: 1200.5, termMonths: 12 }),
    ).toBeNull();
  });
});

describe('payDebtOnce', () => {
  const debt = {
    id: 'd1',
    name: 'หนี้ทดสอบ',
    kind: 'installment' as const,
    outstandingSatang: 10_000,
    totalSatang: 20_000,
    minPaymentSatang: 5_000,
    dueDate: '2027-01-31',
    bankCode: 'KBANK',
    annualInterestRateBps: 1_200,
    interestMethod: 'reducing' as const,
    installmentsTotal: 12,
    installmentsPaid: 4,
  };

  it('reduces balance and moves due date forward with month-end clamping', () => {
    const result = payDebtOnce(debt);
    expect(result.paidSatang).toBe(5_000);
    expect(result.interestSatang).toBe(100);
    expect(result.principalSatang).toBe(4_900);
    expect(result.next.outstandingSatang).toBe(5_100);
    expect(result.next.dueDate).toBe('2027-02-28');
    expect(result.next.installmentsPaid).toBe(5);
  });

  describe('calculateDebtPaymentFromBalance', () => {
    it('derives principal and interest from the actual ending balance in satang', () => {
      expect(calculateDebtPaymentFromBalance(13_793_350, 440_000, 13_690_000)).toEqual({
        interestSatang: 336_650,
        principalSatang: 103_350,
        remainingBalanceSatang: 13_690_000,
      });
      expect(calculateDebtPaymentFromBalance(100, 100, 0)).toEqual({
        interestSatang: 0,
        principalSatang: 100,
        remainingBalanceSatang: 0,
      });
    });

    it('rejects inconsistent balances, payments and unsafe values', () => {
      expect(calculateDebtPaymentFromBalance(100, 50, 101)).toBeNull();
      expect(calculateDebtPaymentFromBalance(100, 50, 49)).toBeNull();
      expect(calculateDebtPaymentFromBalance(100, 0, 100)).toBeNull();
      expect(calculateDebtPaymentFromBalance(100, 50, 50.5)).toBeNull();
      expect(calculateDebtPaymentFromBalance(Number.MAX_SAFE_INTEGER + 1, 50, 50)).toBeNull();
    });
  });

  it('clears the final balance without moving the due date', () => {
    const result = payDebtOnce(debt, 10_100);
    expect(result.cleared).toBe(true);
    expect(result.next.outstandingSatang).toBe(0);
    expect(result.interestSatang).toBe(100);
    expect(result.principalSatang).toBe(10_000);
    expect(result.next.dueDate).toBe(debt.dueDate);
    expect(result.next.installmentsPaid).toBe(12);
  });

  it('tracks installments for a loan as well as an installment purchase', () => {
    const result = payDebtOnce({ ...debt, kind: 'loan' });
    expect(result.next.installmentsPaid).toBe(5);
  });

  it('leaves installment progress unknown when no paid count was provided', () => {
    const result = payDebtOnce({ ...debt, installmentsPaid: undefined });
    expect(result.next.installmentsTotal).toBe(debt.installmentsTotal);
    expect(result.next.installmentsPaid).toBeUndefined();
  });

  it('uses the original loan amount for flat-rate monthly interest', () => {
    const result = calculateDebtPayment({ ...debt, interestMethod: 'flat' }, 5_200);
    expect(result).toEqual({
      paidSatang: 5_200,
      interestSatang: 200,
      principalSatang: 5_000,
      remainingBalanceSatang: 5_000,
    });
  });

  it('accepts a corrected breakdown, applies its ending balance, and calibrates the next estimate', () => {
    const result = payDebtOnce(debt, 5_000, {
      interestSatang: 300,
      principalSatang: 4_700,
      remainingBalanceSatang: 5_300,
    });

    expect(result).toMatchObject({
      interestSatang: 300,
      principalSatang: 4_700,
      remainingBalanceSatang: 5_300,
      next: {
        outstandingSatang: 5_300,
        annualInterestRateBps: debt.annualInterestRateBps,
        interestCalibration: { balanceSatang: 10_000, interestSatang: 300 },
      },
    });
    expect(calculateDebtPayment(result.next, 1_000)?.interestSatang).toBe(159);
  });

  it('rejects corrected breakdowns that do not reconcile to the payment and ending balance', () => {
    expect(() => payDebtOnce(debt, 5_000, {
      interestSatang: 300,
      principalSatang: 4_600,
      remainingBalanceSatang: 5_400,
    })).toThrow(RangeError);
    expect(() => payDebtOnce(debt, 5_000, {
      interestSatang: 300,
      principalSatang: 4_700,
      remainingBalanceSatang: 5_400,
    })).toThrow(RangeError);
  });

  it('rejects payments below accrued interest or above the payoff amount', () => {
    expect(calculateDebtPayment(debt, 99)).toBeNull();
    expect(calculateDebtPayment(debt, 10_101)).toBeNull();
  });
});
