const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const schemas = require('../dist/finance/finance.schemas');

const connection = mongoose.createConnection();
const owner = new mongoose.Types.ObjectId();
const models = Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [
  name, connection.model(name, schema),
]));

const valid = {
  CategoryMongoSchema: { id: 'category', name: 'อาหาร', kind: 'expense' },
  PaymentMethodMongoSchema: { id: 'method', name: 'บัตร', detail: '•••• 1234', kind: 'card', bankCode: 'KBANK' },
  TransactionMongoSchema: { id: 'transaction', name: 'อาหาร', category: 'อาหาร', date: '2026-12-24', amountSatang: -100 },
  BudgetMongoSchema: { category: 'อาหาร', limitSatang: 0 },
  ProfileSettingsMongoSchema: { monthlyIncomeSatang: 0 },
  RecurringItemMongoSchema: { id: 'recurring', name: 'บริการ', amountSatang: 100, cycle: 'monthly', nextDueDate: '2026-12-24', autoPay: false },
  DebtMongoSchema: { id: 'debt', name: 'หนี้', kind: 'loan', outstandingSatang: 100, totalSatang: 200, minPaymentSatang: 10, dueDate: '2026-12-24', bankCode: 'KBANK' },
  StatementMongoSchema: { id: 'statement', debtId: 'debt', cycleMonth: '2026-12', closingDate: '2026-12-01', dueDate: '2026-12-24', balanceSatang: 100, minimumPaymentSatang: 10 },
  InvestmentPlanMongoSchema: { id: 'investment', name: 'ลงทุน', valuations: [{ date: '2026-12-24', valueSatang: 100 }] },
  PaymentRecordMongoSchema: { id: 'payment', sourceId: 'debt', name: 'หนี้', kind: 'debt', paidAt: '2026-12-24', amountSatang: 10, balanceBeforeSatang: 100, interestSatang: 2, principalSatang: 8, balanceAfterSatang: 92 },
};

test('all core schemas accept valid shared data and require an owner', async () => {
  for (const [name, data] of Object.entries(valid)) {
    await new models[name]({ userId: owner, ...data }).validate();
    await assert.rejects(new models[name](data).validate(), { name: 'ValidationError' });
  }
});

test('rejects invalid money, dates, and cross-field financial values', async () => {
  const cases = [
    ['TransactionMongoSchema', { amountSatang: 0 }],
    ['TransactionMongoSchema', { amountSatang: 1.5 }],
    ['TransactionMongoSchema', { amountSatang: Number.MAX_SAFE_INTEGER + 1 }],
    ['TransactionMongoSchema', { date: '2026-02-30' }],
    ['TransactionMongoSchema', { amountSatang: 100, investmentPlanId: 'investment' }],
    ['ProfileSettingsMongoSchema', { monthlyIncomeSatang: -1 }],
    ['DebtMongoSchema', { outstandingSatang: 201 }],
    ['DebtMongoSchema', { installmentsTotal: 3, installmentsPaid: 4 }],
    ['StatementMongoSchema', { dueDate: '2026-11-30' }],
    ['StatementMongoSchema', { paidSatang: 101 }],
    ['InvestmentPlanMongoSchema', { valuations: [{ date: '2026-12-24', valueSatang: 1 }, { date: '2026-12-24', valueSatang: 2 }] }],
    ['PaymentRecordMongoSchema', { principalSatang: 9 }],
  ];
  for (const [name, changes] of cases) {
    await assert.rejects(new models[name]({ userId: owner, ...valid[name], ...changes }).validate(), { name: 'ValidationError' }, `${name}: ${JSON.stringify(changes)}`);
  }
});

test('payment details reject full numeric values, including Unicode digits', async () => {
  for (const detail of ['1234 5678 9012 3456', '１２３４５', '123-45']) {
    await assert.rejects(new models.PaymentMethodMongoSchema({ userId: owner, ...valid.PaymentMethodMongoSchema, detail }).validate(), { name: 'ValidationError' });
  }
  await new models.PaymentMethodMongoSchema({ userId: owner, ...valid.PaymentMethodMongoSchema, detail: 'กระเป๋าหลัก' }).validate();
});

test('rejects unknown fields and preserves defaults and domain ids', async () => {
  assert.throws(() => new models.PaymentMethodMongoSchema({ userId: owner, ...valid.PaymentMethodMongoSchema, cvv: '123' }), { name: 'StrictModeError' });
  const debt = new models.DebtMongoSchema({ userId: owner, ...valid.DebtMongoSchema });
  await debt.validate();
  assert.equal(debt.id, 'debt');
  assert.equal(debt.interestMethod, 'reducing');
  assert.equal(debt.annualInterestRateBps, 0);
});
