const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const { CategoryMongoSchema, PaymentMethodMongoSchema, TransactionMongoSchema, StatementMongoSchema } = require('../dist/finance/finance.schemas');

test('scoped uniqueness and optimistic concurrency in MongoDB', async (t) => {
  if (!process.env.MONGODB_URI_TEST) throw new Error('Set MONGODB_URI_TEST to a MongoDB server for integration testing');
  const uri = new URL(process.env.MONGODB_URI_TEST);
  uri.pathname = `/satang_finance_test_${randomUUID().replaceAll('-', '')}`;
  const db = await mongoose.createConnection(uri.toString()).asPromise();
  t.after(async () => { await db.dropDatabase(); await db.close(); });
  const Category = db.model('Category', CategoryMongoSchema);
  const Transaction = db.model('Transaction', TransactionMongoSchema);
  const Statement = db.model('Statement', StatementMongoSchema);
  const PaymentMethod = db.model('PaymentMethod', PaymentMethodMongoSchema);
  await Promise.all([Category.init(), Transaction.init(), Statement.init(), PaymentMethod.init()]);

  const firstUser = new mongoose.Types.ObjectId();
  const secondUser = new mongoose.Types.ObjectId();
  const category = { id: 'same-id', name: 'Food', kind: 'expense' };
  await Category.create({ userId: firstUser, ...category });
  await Category.create({ userId: secondUser, ...category });
  await assert.rejects(Category.create({ userId: firstUser, ...category, id: 'another-id', name: ' food ' }), { code: 11000 });

  const statement = { id: 'one', debtId: 'debt', cycleMonth: '2026-12', closingDate: '2026-12-01', dueDate: '2026-12-24', balanceSatang: 100, minimumPaymentSatang: 10 };
  await Statement.create({ userId: firstUser, ...statement });
  await assert.rejects(Statement.create({ userId: firstUser, ...statement, id: 'two' }), { code: 11000 });
  await Statement.create({ userId: secondUser, ...statement });

  const transaction = await Transaction.create({ userId: firstUser, id: 'tx', name: 'Test', category: 'Food', date: '2026-12-24', amountSatang: -100 });
  const a = await Transaction.findById(transaction._id);
  const b = await Transaction.findById(transaction._id);
  a.amountSatang = -200;
  b.amountSatang = -300;
  await a.save();
  await assert.rejects(b.save(), { name: 'VersionError' });

  const method = await PaymentMethod.create({ userId: firstUser, id: 'card', name: 'Card', kind: 'card', bankCode: 'KBANK', detail: '•••• 1234' });
  method.detail = '1234 5678 9012 3456';
  await assert.rejects(method.save({ validateBeforeSave: false }), { name: 'ValidationError' });
  await assert.rejects(PaymentMethod.updateOne({ _id: method._id }, { detail: '1234 5678 9012 3456' }), /validated document/);
  await assert.rejects(PaymentMethod.bulkWrite([{ updateOne: { filter: { _id: method._id }, update: { detail: '1234 5678 9012 3456' } } }]), /validated document/);
  await assert.rejects(PaymentMethod.insertMany([{ userId: firstUser, id: 'card2', name: 'Card', kind: 'card', bankCode: 'KBANK', detail: '1234 5678 9012 3456' }], { lean: true }), /requires validation/);
  assert.equal((await PaymentMethod.findById(method._id)).detail, '•••• 1234');
});
