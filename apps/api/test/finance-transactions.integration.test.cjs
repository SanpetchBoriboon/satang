const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const { PaymentRecordMongoSchema, TransactionMongoSchema } = require('../dist/finance/finance.schemas');

test('finance documents commit together and roll back on validation failure', async (t) => {
  if (!process.env.MONGODB_URI_TEST) throw new Error('Set MONGODB_URI_TEST to a MongoDB replica set for transaction testing');
  const uri = new URL(process.env.MONGODB_URI_TEST);
  uri.pathname = `/satang_transaction_test_${randomUUID().replaceAll('-', '')}`;
  const db = await mongoose.createConnection(uri.toString()).asPromise();
  let session;
  t.after(async () => {
    try {
      if (session) await session.endSession();
      await db.dropDatabase();
    } finally {
      await db.close();
    }
  });
  const hello = await db.db.admin().command({ hello: 1 });
  assert.ok(hello.setName, 'Transaction tests require a MongoDB replica set');

  const Transaction = db.model('Transaction', TransactionMongoSchema);
  const PaymentRecord = db.model('PaymentRecord', PaymentRecordMongoSchema);
  await Promise.all([Transaction.init(), PaymentRecord.init()]);
  const userId = new mongoose.Types.ObjectId();
  session = await db.startSession();

  const transaction = (id) => new Transaction({
    userId, id, name: 'Payment', category: 'Debt', date: '2026-12-24', amountSatang: -100,
  });
  const payment = (id, amountSatang) => new PaymentRecord({
    userId, id, sourceId: 'debt', name: 'Payment', kind: 'debt', amountSatang, paidAt: '2026-12-24',
  });

  await session.withTransaction(async () => {
    await transaction('committed').save({ session });
    await payment('committed', 100).save({ session });
  });
  assert.equal(await Transaction.countDocuments({ userId, id: 'committed' }), 1);
  assert.equal(await PaymentRecord.countDocuments({ userId, id: 'committed' }), 1);

  await assert.rejects(session.withTransaction(async () => {
    await transaction('rolled-back').save({ session });
    await payment('rolled-back', -100).save({ session });
  }), { name: 'ValidationError' });
  assert.equal(await Transaction.countDocuments({ userId, id: 'rolled-back' }), 0);
  assert.equal(await PaymentRecord.countDocuments({ userId, id: 'rolled-back' }), 0);
  assert.equal(await Transaction.countDocuments({ userId }), 1);
  assert.equal(await PaymentRecord.countDocuments({ userId }), 1);
});
