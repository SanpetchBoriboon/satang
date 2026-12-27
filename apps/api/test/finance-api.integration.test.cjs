const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID, randomBytes } = require('node:crypto');
const net = require('node:net');
const mongoose = require('mongoose');
const { DEFAULT_CATEGORIES, paymentOf } = require('@expense-planner/shared');
const { DebtMongoSchema, InvestmentPlanMongoSchema, PaymentRecordMongoSchema, RecurringItemMongoSchema, TransactionMongoSchema } = require('../dist/finance/finance.schemas');

test('finance API enforces account isolation, validation, origin and version checks', async (t) => {
  if (!process.env.MONGODB_URI_TEST) throw new Error('Set MONGODB_URI_TEST to a MongoDB server for integration testing');
  const uri = new URL(process.env.MONGODB_URI_TEST);
  uri.pathname = `/satang_finance_api_test_${randomUUID().replaceAll('-', '')}`;
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  const origin = 'http://localhost:3000';
  // An existing database still has the pre-period unique index; startup must replace it.
  const legacy = await mongoose.createConnection(uri.toString()).asPromise();
  await legacy.collection('budgets').createIndex({ userId: 1, category: 1 }, { unique: true });
  await legacy.close();
  const child = spawn(process.execPath, ['dist/main.js'], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: 'test', API_PORT: String(port), MONGODB_URI: uri.toString(), CORS_ORIGIN: origin, SESSION_SECRET: randomBytes(32).toString('hex') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (data) => { output += data; });
  child.stderr.on('data', (data) => { output += data; });
  t.after(async () => {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.exitCode !== null || child.signalCode !== null ? resolve() : child.once('exit', resolve));
    const connection = await mongoose.createConnection(uri.toString()).asPromise();
    await connection.dropDatabase();
    await connection.close();
  });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`API exited before starting: ${output}`);
    try {
      if ((await fetch(`${base}/health`)).ok) { ready = true; break; }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, `API did not start: ${output}`);
  const request = (path, { method = 'GET', body, cookie, version, requestOrigin = origin } = {}) => fetch(`${base}/${path}`, {
    method,
    headers: {
      ...(method === 'GET' ? {} : { Origin: requestOrigin }),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(version === undefined ? {} : { 'If-Match': version }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const register = async (email) => {
    const response = await request('auth/register', { method: 'POST', body: { name: 'Test', email, password: 'password123' } });
    assert.equal(response.status, 201);
    return { user: await response.json(), cookie: response.headers.get('set-cookie').split(';')[0] };
  };
  const first = await register('first@example.com');
  const second = await register('second@example.com');
  const write = (path, cookie, body, extra = {}) => request(`finance/${path}`, { method: 'POST', cookie, body, ...extra });

  assert.equal((await request('finance/budget-cycle')).status, 401);
  assert.deepEqual(await (await request('finance/budget-cycle', { cookie: first.cookie })).json(), { data: null, version: null });
  assert.equal((await write('budget-cycle', first.cookie, { startDay: 32 })).status, 400);
  assert.equal((await write('budget-cycle', first.cookie, { startDay: 1, effectiveDate: '2000-01-01' })).status, 400);
  const cycleResponse = await write('budget-cycle', first.cookie, { startDay: 25 });
  assert.equal(cycleResponse.status, 201);
  const cycle = await cycleResponse.json();
  assert.equal(cycle.data.changes[0].startDay, 25);
  assert.equal((await write('budget-cycle', first.cookie, { startDay: 1 })).status, 409);
  assert.deepEqual(await (await request('finance/budget-cycle', { cookie: second.cookie })).json(), { data: null, version: null });
  assert.equal((await request('finance/budget-cycle', { method: 'PUT', cookie: first.cookie, version: '"5"', body: { startDay: 1 } })).status, 409);
  const changedCycleResponse = await request('finance/budget-cycle', { method: 'PUT', cookie: first.cookie, version: `"${cycle.version}"`, body: { startDay: 1 } });
  assert.equal(changedCycleResponse.status, 200);
  const changedCycle = await changedCycleResponse.json();
  assert.equal(changedCycle.data.changes.length, 2);
  assert.equal(changedCycle.data.changes[1].startDay, 1);
  assert.ok(changedCycle.data.changes[1].effectiveDate > changedCycle.data.changes[0].effectiveDate);
  assert.deepEqual(await (await request('finance/budget-cycle', { cookie: first.cookie })).json(), changedCycle);

  assert.equal((await request('finance/banks')).status, 401);
  assert.equal((await write('categories', first.cookie, { name: 'Food', kind: 'expense' }, { requestOrigin: 'http://evil.example' })).status, 403);
  const banks = await request('finance/banks', { cookie: first.cookie });
  assert.equal(banks.headers.get('cache-control'), 'no-store');
  assert.ok((await banks.json()).some((bank) => bank.code === 'KBANK'));
  assert.deepEqual(await (await request('finance/categories', { cookie: first.cookie })).json(), []);
  assert.equal((await write('categories', first.cookie, { name: 'Coffee', kind: 'expense', parent: 'Food' })).status, 400);
  const category = await write('categories', first.cookie, { name: 'Food', kind: 'expense' });
  assert.equal(category.status, 201);
  const createdCategory = await category.json();
  assert.equal(createdCategory.name, 'Food');
  assert.equal(createdCategory.userId, undefined);
  assert.deepEqual(await (await request('finance/categories?withVersion=true', { cookie: first.cookie })).json(), [{ data: createdCategory, version: 0 }]);
  assert.deepEqual(await (await request('finance/categories?withVersion=true', { cookie: second.cookie })).json(), []);
  for (const query of ['withVersion=false', 'withVersion=', 'withVersion=true&withVersion=true']) {
    assert.equal((await request(`finance/categories?${query}`, { cookie: first.cookie })).status, 400);
  }
  assert.equal((await write('categories', first.cookie, { name: ' food ', kind: 'expense' })).status, 409);
  assert.equal((await write('categories', second.cookie, { name: 'Food', kind: 'expense' })).status, 201);
  const coffeeResponse = await write('categories', first.cookie, { name: 'Coffee', kind: 'expense', parent: 'Food' });
  assert.equal(coffeeResponse.status, 201);
  const coffee = await coffeeResponse.json();
  assert.equal((await write('categories', second.cookie, { name: 'Private', kind: 'expense' })).status, 201);
  assert.equal((await write('categories', first.cookie, { name: 'อาหาร', kind: 'expense' })).status, 201);
  assert.equal((await write('categories', first.cookie, { name: 'Salary', kind: 'income' })).status, 201);

  const probe = await mongoose.createConnection(uri.toString()).asPromise();
  const hello = await probe.db.admin().command({ hello: 1 });
  const supportsTransactions = Boolean(hello.setName) || hello.msg === 'isdbgrid';
  await probe.close();
  const categoryPath = `finance/categories/${createdCategory.id}`;
  assert.equal((await request(categoryPath, { cookie: second.cookie })).status, 404);
  const categoryInfo = await (await request(categoryPath, { cookie: first.cookie })).json();
  assert.equal(categoryInfo.data.name, 'Food');
  if (supportsTransactions) {
    const lockDb = await mongoose.createConnection(uri.toString()).asPromise();
    const lockSession = await lockDb.startSession();
    let waitingWrite;
    try {
      lockSession.startTransaction();
      await lockDb.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(first.user.id) }, { $inc: { __v: 1 } }, { session: lockSession });
      waitingWrite = write('categories', first.cookie, { name: 'Serialized', kind: 'expense' });
      await new Promise((resolve) => setTimeout(resolve, 300));
      assert.equal(await lockDb.collection('categories').countDocuments({ userId: new mongoose.Types.ObjectId(first.user.id), name: 'Serialized' }), 0);
      await lockSession.commitTransaction();
      assert.equal((await waitingWrite).status, 201);
    } finally {
      if (lockSession.inTransaction()) await lockSession.abortTransaction();
      if (waitingWrite) await waitingWrite;
      await lockSession.endSession();
      await lockDb.close();
    }

    const cardInput = { name: 'Card', kind: 'card', bankCode: 'KBANK', statementDay: 25, dueDay: 10, paymentDeadlineDay: 20 };
    assert.equal((await write('payment-methods', first.cookie, { ...cardInput, paymentDeadlineDay: 32 })).status, 400);
    assert.equal((await write('payment-methods', first.cookie, { name: 'Cash', kind: 'cash', paymentDeadlineDay: 20 })).status, 400);
    const cardResponse = await write('payment-methods', first.cookie, cardInput);
    assert.equal(cardResponse.status, 201);
    const { data: card } = await cardResponse.json();
    assert.deepEqual([card.statementDay, card.dueDay, card.paymentDeadlineDay], [25, 10, 20]);
    const updatedCardResponse = await request(`finance/payment-methods/${card.id}`, {
      method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...cardInput, paymentDeadlineDay: 21 },
    });
    assert.equal(updatedCardResponse.status, 200);
    assert.equal((await updatedCardResponse.json()).data.paymentDeadlineDay, 21);
    const charge = { name: 'Card charge', category: 'อาหาร', date: '2026-12-24', amountSatang: -1, paymentKind: 'card', bankCode: 'KBANK', paymentMethodId: card.id };
    assert.equal((await write('transactions', first.cookie, { ...charge, bankCode: 'SCB' })).status, 400);
    assert.equal((await write('transactions', first.cookie, { ...charge, paymentKind: 'transfer' })).status, 400);
    assert.equal((await write('transactions', second.cookie, { ...charge, category: 'Food' })).status, 400);
    const charged = await write('transactions', first.cookie, charge);
    assert.equal(charged.status, 201);
    const chargedData = await charged.json();
    assert.equal(chargedData.paymentMethodId, card.id);
    const pay = (body, cookie = first.cookie) => write('card-payments', cookie, body);
    const payment = { items: [{ id: chargedData.id, version: 0 }], paidDate: '2026-12-24' };
    assert.equal((await pay(payment, second.cookie)).status, 404);
    assert.equal((await pay({ ...payment, items: [{ id: chargedData.id, version: 1 }] })).status, 409);
    assert.equal((await pay({ ...payment, paidDate: '2026-12-23' })).status, 400);
    assert.equal((await pay({ ...payment, paidDate: '9999-01-01' })).status, 400);
    assert.equal((await pay({ ...payment, items: [...payment.items, ...payment.items] })).status, 400);
    assert.equal((await write('transactions', first.cookie, { ...charge, cardPaidDate: '2026-12-24', cardPaymentId: 'x' })).status, 400);
    const paid = await pay(payment);
    assert.equal(paid.status, 201);
    const { cardPaymentId } = await paid.json();
    assert.equal((await pay({ ...payment, items: [{ id: chargedData.id, version: 1 }] })).status, 409);
    const chargePath = `finance/transactions/${chargedData.id}`;
    assert.equal((await request(chargePath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 409);
    assert.equal((await request(chargePath, { method: 'PUT', cookie: first.cookie, version: '"1"', body: { ...charge, amountSatang: -2 } })).status, 409);
    assert.equal((await request(`finance/card-payments/${cardPaymentId}`, { method: 'DELETE', cookie: second.cookie })).status, 404);
    assert.equal((await request(`finance/card-payments/${cardPaymentId}`, { method: 'DELETE', cookie: first.cookie })).status, 200);
    const unpaid = await (await request(chargePath, { cookie: first.cookie })).json();
    assert.equal(unpaid.data.cardPaidDate, undefined);
    assert.equal(unpaid.version, 2);
    assert.equal((await request(chargePath, { method: 'DELETE', cookie: first.cookie, version: '"2"' })).status, 200);
    assert.equal((await request(`finance/payment-methods/${card.id}`, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);

    const categoryVersion = `"${categoryInfo.version}"`;
    assert.equal((await request(categoryPath, { method: 'PUT', cookie: first.cookie, version: categoryVersion, body: { name: 'Food', kind: 'income' } })).status, 409);
    const system = await (await write('categories', first.cookie, { name: 'ผ่อนชำระ', kind: 'expense' })).json();
    const systemPath = `finance/categories/${system.id}`;
    assert.equal((await request(systemPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { name: 'Loans', kind: 'expense' } })).status, 409);
    assert.equal((await request(systemPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
    const unused = await (await write('categories', first.cookie, { name: 'Unused', kind: 'expense' })).json();
    const unusedPath = `finance/categories/${unused.id}`;
    assert.equal((await request(unusedPath, { method: 'PUT', cookie: second.cookie, version: '"0"', body: { name: 'New', kind: 'expense' } })).status, 404);
    assert.equal((await request(unusedPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { name: 'Unused', kind: 'expense', parent: 'Unused' } })).status, 400);
    const renamed = await request(unusedPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { name: 'Renamed', kind: 'expense' } });
    assert.equal(renamed.status, 200);
    assert.equal((await renamed.json()).version, 1);
    const categoryList = await (await request('finance/categories?withVersion=true', { cookie: first.cookie })).json();
    assert.equal(categoryList.find((item) => item.data.id === unused.id).version, 1);
    assert.equal((await request(unusedPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
    assert.equal((await request(unusedPath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);

    const referencedDb = await mongoose.createConnection(uri.toString()).asPromise();
    try {
      const RecurringFixture = referencedDb.model('RecurringItem', RecurringItemMongoSchema);
      const DebtFixture = referencedDb.model('Debt', DebtMongoSchema);
      const made = async (body) => (await write('categories', first.cookie, body)).json();
      const versionOf = async (id) => (await (await request(`finance/categories/${id}`, { cookie: first.cookie })).json()).version;
      const main = await made({ name: 'Used', kind: 'expense' });
      const sub = await made({ name: 'Used sub', kind: 'expense', parent: 'Used' });
      assert.equal((await write('budgets', first.cookie, { category: 'Used', limitSatang: 100 })).status, 201);
      const { id: txId } = await (await write('transactions', first.cookie, { name: 'Spend', category: 'Used', subcategory: 'Used sub', date: '2026-12-24', amountSatang: -1 })).json();
      const owned = { userId: first.user.id, name: 'Ref', category: 'Used', subcategory: 'Used sub' };
      const item = await RecurringFixture.create({ ...owned, id: randomUUID(), amountSatang: 100, cycle: 'monthly', nextDueDate: '2026-12-24', autoPay: false });
      const debt = await DebtFixture.create({ ...owned, id: randomUUID(), kind: 'loan', outstandingSatang: 100, totalSatang: 100, minPaymentSatang: 10, dueDate: '2026-12-24', bankCode: 'KBANK' });
      const refs = () => Promise.all([
        request(`finance/transactions/${txId}`, { cookie: first.cookie }).then((response) => response.json()).then(({ data }) => [data.category, data.subcategory]),
        RecurringFixture.findById(item._id).then((doc) => [doc.category, doc.subcategory]),
        DebtFixture.findById(debt._id).then((doc) => [doc.category, doc.subcategory]),
      ]);
      const rename = async (id, body) => request(`finance/categories/${id}`, { method: 'PUT', cookie: first.cookie, version: `"${await versionOf(id)}"`, body });
      const drop = async (id) => request(`finance/categories/${id}`, { method: 'DELETE', cookie: first.cookie, version: `"${await versionOf(id)}"` });
      const budgetNames = async () => (await (await request('finance/budgets', { cookie: first.cookie })).json()).map(({ data }) => data.category);

      assert.equal((await rename(main.id, { name: 'Renamed main', kind: 'expense' })).status, 200);
      assert.equal((await rename(sub.id, { name: 'New sub', kind: 'expense', parent: 'Renamed main' })).status, 200);
      assert.deepEqual(await refs(), Array(3).fill(['Renamed main', 'New sub']));
      assert.deepEqual(await budgetNames(), ['Renamed main']);

      assert.equal((await drop(sub.id)).status, 200);
      assert.deepEqual(await refs(), Array(3).fill(['Renamed main', undefined]));
      await made({ name: 'Last sub', kind: 'expense', parent: 'Renamed main' });
      assert.equal((await drop(main.id)).status, 200);
      assert.deepEqual(await refs(), Array(3).fill(['อื่น ๆ', undefined]));
      assert.deepEqual(await budgetNames(), []);
      const names = (await (await request('finance/categories', { cookie: first.cookie })).json()).map((category) => category.name);
      assert.equal(names.includes('Last sub'), false);
      const { version } = await (await request(`finance/transactions/${txId}`, { cookie: first.cookie })).json();
      assert.equal((await request(`finance/transactions/${txId}`, { method: 'DELETE', cookie: first.cookie, version: `"${version}"` })).status, 200);
    } finally {
      await referencedDb.close();
    }

    for (let i = 0; i < 5; i++) {
      const name = `Race ${i}`;
      const created = await (await write('categories', first.cookie, { name, kind: 'expense' })).json();
      const [remove, create] = await Promise.all([
        request(`finance/categories/${created.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' }),
        write('transactions', first.cookie, { name: 'Race', category: name, date: '2026-12-24', amountSatang: -1 }),
      ]);
      assert.ok(
        remove.status === 200 && [201, 400].includes(create.status),
        `Unexpected concurrent result: delete ${remove.status}, create ${create.status}`,
      );
      if (create.status === 201) {
        const { id } = await create.json();
        const moved = await (await request(`finance/transactions/${id}`, { cookie: first.cookie })).json();
        assert.equal(moved.data.category, 'อื่น ๆ');
        assert.equal((await request(`finance/transactions/${id}`, { method: 'DELETE', cookie: first.cookie, version: `"${moved.version}"` })).status, 200);
      }
    }
    const parent = await (await write('categories', first.cookie, { name: 'Race parent', kind: 'expense' })).json();
    const [removeParent, createChild] = await Promise.all([
      request(`finance/categories/${parent.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' }),
      write('categories', first.cookie, { name: 'Race child', kind: 'expense', parent: 'Race parent' }),
    ]);
    assert.ok(
      removeParent.status === 200 && [201, 400].includes(createChild.status),
      `Unexpected parent race result: delete ${removeParent.status}, create ${createChild.status}`,
    );
  } else {
    assert.equal((await request(categoryPath, { method: 'DELETE', cookie: first.cookie, version: `"${categoryInfo.version}"` })).status, 503);
  }

  assert.deepEqual(await (await request('finance/budgets', { cookie: first.cookie })).json(), []);
  assert.equal((await request('finance/budgets')).status, 401);
  assert.equal((await write('budgets', first.cookie, { category: 'Private', limitSatang: 100 })).status, 400);
  assert.equal((await write('budgets', first.cookie, { category: 'Salary', limitSatang: 100 })).status, 400);
  assert.equal((await write('budgets', first.cookie, { category: 'Food', limitSatang: 1.5 })).status, 400);
  assert.equal((await write('budgets', first.cookie, { category: 'Food', limitSatang: -1 })).status, 400);
  const budget = await write('budgets', first.cookie, { category: 'Food', limitSatang: 10000 });
  assert.equal(budget.status, 201);
  assert.deepEqual(await budget.json(), { data: { category: 'Food', limitSatang: 10000 }, version: 0 });
  assert.equal((await write('budgets', first.cookie, { category: 'Food', limitSatang: 5000 })).status, 409);
  assert.deepEqual(await (await request('finance/budgets', { cookie: second.cookie })).json(), []);
  const budgetPath = 'finance/budgets/Food';
  assert.equal((await request(budgetPath, { method: 'PUT', cookie: second.cookie, version: '"0"', body: { category: 'Food', limitSatang: 1 } })).status, 404);
  assert.equal((await request(budgetPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { category: 'Coffee', limitSatang: 1 } })).status, 400);
  assert.equal((await request(budgetPath, { method: 'DELETE', cookie: first.cookie })).status, 400);
  const budgetUpdates = await Promise.all([20000, 30000].map((limitSatang) =>
    request(budgetPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { category: 'Food', limitSatang } }),
  ));
  assert.deepEqual(budgetUpdates.map((response) => response.status).sort(), [200, 409]);
  assert.equal((await request(budgetPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
  assert.equal((await request(budgetPath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);
  assert.equal((await write('budgets', first.cookie, { category: 'อาหาร', limitSatang: 100 })).status, 201);
  assert.equal((await request(`finance/budgets/${encodeURIComponent('อาหาร')}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 200);

  for (const body of [{ name: 'Coffee', kind: 'expense', parent: 'Food' }, { name: 'Lunch', kind: 'expense', parent: 'Food' }]) {
    assert.equal((await write('categories', second.cookie, body)).status, 201);
  }
  const setBudget = (category, limitSatang) => write('budgets', second.cookie, { category, limitSatang });
  const changeBudget = (category, version, limitSatang) => request(`finance/budgets/${category}`, {
    method: 'PUT', cookie: second.cookie, version: `"${version}"`, body: { category, limitSatang },
  });
  assert.equal((await setBudget('Coffee', 600)).status, 201);
  assert.equal((await setBudget('Food', 599)).status, 400);
  assert.equal((await setBudget('Food', 1000)).status, 201);
  assert.equal((await setBudget('Lunch', 401)).status, 400);
  assert.equal((await setBudget('Lunch', 400)).status, 201);
  assert.equal((await changeBudget('Coffee', 0, 601)).status, 400);
  assert.equal((await changeBudget('Food', 0, 999)).status, 400);
  assert.equal((await changeBudget('Food', 0, 1100)).status, 200);
  if (supportsTransactions) {
    const raised = await Promise.all([changeBudget('Coffee', 0, 700), changeBudget('Lunch', 0, 500)]);
    assert.deepEqual(raised.map((response) => response.status).sort(), [200, 400]);
  }

  assert.deepEqual(await (await request('finance/profile-settings', { cookie: first.cookie })).json(), { data: null, version: null });
  assert.equal((await write('profile-settings', first.cookie, { monthlyIncomeSatang: -1 })).status, 400);
  assert.equal((await write('profile-settings', first.cookie, { monthlyIncomeSatang: 100.5 })).status, 400);
  assert.equal((await write('profile-settings', first.cookie, { monthlyIncomeSatang: 100, userId: second.user.id })).status, 400);
  const settings = await write('profile-settings', first.cookie, { monthlyIncomeSatang: 5000000 });
  assert.equal(settings.status, 201);
  assert.deepEqual(await settings.json(), { data: { monthlyIncomeSatang: 5000000 }, version: 0 });
  assert.equal((await write('profile-settings', first.cookie, { monthlyIncomeSatang: 100 })).status, 409);
  assert.deepEqual(await (await request('finance/profile-settings', { cookie: second.cookie })).json(), { data: null, version: null });
  assert.equal((await request('finance/profile-settings', { method: 'PUT', cookie: second.cookie, version: '"0"', body: { monthlyIncomeSatang: 1 } })).status, 404);
  const settingUpdates = await Promise.all([4000000, 4500000].map((monthlyIncomeSatang) =>
    request('finance/profile-settings', { method: 'PUT', cookie: first.cookie, version: '"0"', body: { monthlyIncomeSatang } }),
  ));
  assert.deepEqual(settingUpdates.map((response) => response.status).sort(), [200, 409]);
  assert.equal((await request('finance/profile-settings', { method: 'PUT', cookie: first.cookie, version: '"0"', body: { monthlyIncomeSatang: 1 } })).status, 409);

  const transaction = { name: 'Lunch', category: 'Food', date: '2026-12-24', amountSatang: -100 };
  assert.equal((await write('transactions', first.cookie, { ...transaction, amountSatang: 1.5 })).status, 400);
  assert.equal((await write('transactions', first.cookie, { ...transaction, date: '2026-02-30' })).status, 400);
  assert.equal((await write('transactions', first.cookie, { ...transaction, category: 'Private' })).status, 400);
  assert.equal((await write('transactions', first.cookie, { ...transaction, subcategory: 'Private' })).status, 400);
  assert.equal((await write('transactions', first.cookie, { ...transaction, investmentPlanId: 'other' })).status, 400);
  assert.equal((await write('transactions', first.cookie, { ...transaction, sourceKind: 'manual' })).status, 400);
  assert.equal((await write('transactions', first.cookie, { ...transaction, userId: second.user.id })).status, 400);
  const saved = await write('transactions', first.cookie, { ...transaction, subcategory: 'Coffee' });
  assert.equal(saved.status, 201);
  const savedTransaction = await saved.json();
  assert.equal(savedTransaction.subcategory, 'Coffee');
  if (supportsTransactions) {
    const coffeePath = `finance/categories/${coffee.id}`;
    const { version } = await (await request(coffeePath, { cookie: first.cookie })).json();
    assert.equal((await request(coffeePath, { method: 'PUT', cookie: first.cookie, version: `"${version}"`, body: { name: 'Coffee', kind: 'expense' } })).status, 409);
  }
  assert.equal((await (await request('finance/transactions', { cookie: first.cookie })).json()).length, 1);
  assert.deepEqual(await (await request('finance/transactions', { cookie: second.cookie })).json(), []);
  const viewedTransactions = await (await request('finance/transactions?withVersion=true', { cookie: first.cookie })).json();
  assert.deepEqual(viewedTransactions, [{ data: savedTransaction, version: 0, editable: true }]);
  assert.deepEqual(await (await request('finance/transactions?withVersion=true', { cookie: second.cookie })).json(), []);
  const transactionPath = `finance/transactions/${savedTransaction.id}`;
  assert.deepEqual(await (await request(transactionPath, { cookie: first.cookie })).json(), { data: savedTransaction, version: 0 });
  assert.equal((await request(transactionPath, { cookie: second.cookie })).status, 404);
  assert.equal((await request(transactionPath, { method: 'PUT', cookie: second.cookie, version: '"0"', body: transaction })).status, 404);
  assert.equal((await request(transactionPath, { method: 'DELETE', cookie: second.cookie, version: '"0"' })).status, 404);
  assert.equal((await request(transactionPath, { method: 'PUT', cookie: first.cookie, body: transaction })).status, 400);
  assert.equal((await request(transactionPath, { method: 'DELETE', cookie: first.cookie, version: '0' })).status, 400);
  assert.equal((await request(transactionPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...transaction, sourceKind: 'payment' } })).status, 400);
  assert.equal((await request(transactionPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...transaction, category: 'Private' } })).status, 400);
  const transactionUpdates = await Promise.all([-200, -300].map((amountSatang) =>
    request(transactionPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...transaction, amountSatang } }),
  ));
  assert.deepEqual(transactionUpdates.map((response) => response.status).sort(), [200, 409]);
  const updatedTransaction = await (await request(transactionPath, { cookie: first.cookie })).json();
  assert.equal(updatedTransaction.version, 1);
  assert.equal(updatedTransaction.data.subcategory, undefined);
  assert.deepEqual(await (await request('finance/transactions?withVersion=true', { cookie: first.cookie })).json(),
    [{ data: updatedTransaction.data, version: 1, editable: true }]);
  assert.equal((await request(transactionPath, { method: 'DELETE', cookie: first.cookie, version: `"${viewedTransactions[0].version}"` })).status, 409);
  assert.equal((await request(transactionPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
  assert.equal((await request(transactionPath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);
  assert.equal((await request(transactionPath, { cookie: first.cookie })).status, 404);

  for (const [index, date] of ['2026-12-24', '2026-12-24', '2026-12-23', '2026-12-22'].entries()) {
    assert.equal((await write('transactions', first.cookie, { ...transaction, name: `Page ${index}`, date })).status, 201);
  }
  assert.equal((await write('transactions', second.cookie, transaction)).status, 201);
  const allTransactions = await (await request('finance/transactions', { cookie: first.cookie })).json();
  const pageOne = await (await request('finance/transactions?limit=2', { cookie: first.cookie })).json();
  assert.equal(pageOne.data.length, 2);
  assert.ok(pageOne.nextCursor);
  const versionedPage = await (await request('finance/transactions?limit=2&withVersion=true', { cookie: first.cookie })).json();
  assert.deepEqual(versionedPage, {
    data: pageOne.data.map((data) => ({ data, version: 0, editable: true })),
    nextCursor: pageOne.nextCursor,
  });
  const versionedPageTwo = await (await request(`finance/transactions?limit=2&withVersion=true&cursor=${encodeURIComponent(versionedPage.nextCursor)}`, { cookie: first.cookie })).json();
  assert.deepEqual([...versionedPage.data, ...versionedPageTwo.data].map((item) => item.data), allTransactions);
  assert.equal((await request(`finance/transactions/${pageOne.data[1].id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 200);
  const pageTwo = await (await request(`finance/transactions?limit=2&cursor=${encodeURIComponent(pageOne.nextCursor)}`, { cookie: first.cookie })).json();
  assert.equal(pageTwo.nextCursor, null);
  assert.deepEqual([...pageOne.data, ...pageTwo.data], allTransactions);
  const secondPage = await (await request('finance/transactions?limit=2', { cookie: second.cookie })).json();
  assert.equal(secondPage.data.length, 1);
  assert.equal(secondPage.nextCursor, null);
  assert.ok(secondPage.data.every((item) => !allTransactions.some((own) => own.id === item.id)));
  const foreignPage = await (await request(`finance/transactions?limit=2&cursor=${encodeURIComponent(pageOne.nextCursor)}`, { cookie: second.cookie })).json();
  assert.ok(foreignPage.data.every((item) => !allTransactions.some((own) => own.id === item.id)));
  const emptyPage = await (await request('finance/transactions?limit=2&cursor=2000-01-01.000000000000000000000000', { cookie: first.cookie })).json();
  assert.deepEqual(emptyPage, { data: [], nextCursor: null });
  for (const query of ['limit=0', 'limit=101', 'limit=1.5', 'limit=01', 'limit=1&limit=2', 'cursor=x', 'limit=1&cursor=x', 'limit=1&cursor=2026-02-30.000000000000000000000000', 'withVersion=false', 'withVersion=true&withVersion=true']) {
    assert.equal((await request(`finance/transactions?${query}`, { cookie: first.cookie })).status, 400, query);
  }
  for (const item of allTransactions) {
    if (item.id === pageOne.data[1].id) continue;
    assert.equal((await request(`finance/transactions/${item.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 200);
  }

  const debtDb = await mongoose.createConnection(uri.toString()).asPromise();
  try {
    const Debt = debtDb.model('Debt', DebtMongoSchema);
    const DebtTransaction = debtDb.model('Transaction', TransactionMongoSchema);
    const Payment = debtDb.model('PaymentRecord', PaymentRecordMongoSchema);
    const debtId = randomUUID();
    const debtData = {
      userId: first.user.id, id: debtId, name: 'Loan', kind: 'loan', category: 'Food',
      outstandingSatang: 10000, totalSatang: 20000, minPaymentSatang: 5000,
      dueDate: '2027-01-31', bankCode: 'KBANK', annualInterestRateBps: 1200,
      interestMethod: 'reducing', installmentsTotal: 12, installmentsPaid: 4,
    };
    await Debt.create(debtData);
    const debtPath = `finance/debts/${debtId}`;
    const payPath = `${debtPath}/payments`;
    assert.equal((await request('finance/debts')).status, 401);
    assert.deepEqual(await (await request('finance/debts', { cookie: second.cookie })).json(), []);
    assert.equal((await request(debtPath, { cookie: second.cookie })).status, 404);
    assert.equal((await request(payPath, { method: 'POST', cookie: second.cookie, version: '"0"', body: { amountSatang: 5000 } })).status, supportsTransactions ? 404 : 503);
    assert.equal((await request(payPath, { method: 'POST', cookie: first.cookie, body: { amountSatang: 5000 } })).status, 400);
    for (const body of [
      { amountSatang: 1.5 },
      { amountSatang: Number.MAX_SAFE_INTEGER + 1 },
      { amountSatang: 5000, userId: second.user.id },
      { amountSatang: 5000, adjustment: { interestSatang: 100, principalSatang: 4900, remainingBalanceSatang: 5100, extra: true } },
    ]) {
      assert.equal((await request(payPath, { method: 'POST', cookie: first.cookie, version: '"0"', body })).status, 400);
    }

    if (supportsTransactions) {
      assert.equal((await request(payPath, { method: 'POST', cookie: first.cookie, version: '"0"', body: { amountSatang: 4999 } })).status, 400);
      assert.equal((await request(payPath, { method: 'POST', cookie: first.cookie, version: '"0"', body: { amountSatang: 5000, adjustment: { interestSatang: 100, principalSatang: 4800, remainingBalanceSatang: 5200 } } })).status, 400);
      const bangkokDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
      const beforeDate = bangkokDate();
      const attempts = await Promise.all([0, 1].map(() => request(payPath, { method: 'POST', cookie: first.cookie, version: '"0"', body: { amountSatang: 5000 } })));
      const afterDate = bangkokDate();
      assert.deepEqual(attempts.map((response) => response.status).sort(), [201, 409]);
      const result = await attempts.find((response) => response.status === 201).json();
      assert.equal(result.debt.version, 1);
      assert.equal(result.debt.data.outstandingSatang, 5100);
      assert.equal(result.debt.data.dueDate, '2027-02-28');
      assert.equal(result.debt.data.lastPaidDate, '2027-01-31');
      assert.equal(result.debt.data.installmentsPaid, 5);
      assert.equal(result.transaction.amountSatang, -5000);
      assert.equal(result.payment.interestSatang, 100);
      assert.equal(result.payment.principalSatang, 4900);
      assert.equal(result.payment.transactionId, result.transaction.id);
      assert.ok([beforeDate, afterDate].includes(result.payment.paidAt));
      assert.equal(result.transaction.date, result.payment.paidAt);
      assert.equal(result.payment.manuallyAdjusted, false);
      assert.equal(await Payment.countDocuments({ userId: first.user.id, sourceId: debtId }), 1);
      assert.equal(await DebtTransaction.countDocuments({ userId: first.user.id, id: result.transaction.id }), 1);
      assert.equal((await request(`finance/transactions/${result.transaction.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
      const { id: paidId, investmentPlanId: _plan, ...paid } = result.transaction;
      const editPaid = (body) => request(`finance/transactions/${paidId}`, { method: 'PUT', cookie: first.cookie, version: '"0"', body });
      for (const change of [{ amountSatang: -1 }, { date: '2020-01-01' }, { name: 'Other' }]) {
        assert.equal((await editPaid({ ...paid, ...change })).status, 409);
      }
      const moved = await editPaid({ ...paid, category: 'อาหาร', subcategory: undefined });
      assert.equal(moved.status, 200);
      assert.equal((await moved.json()).data.category, 'อาหาร');

      const adjustment = { interestSatang: 300, principalSatang: 4700, remainingBalanceSatang: 400 };
      const adjusted = await request(payPath, { method: 'POST', cookie: first.cookie, version: '"1"', body: { amountSatang: 5000, adjustment } });
      assert.equal(adjusted.status, 201);
      const adjustedResult = await adjusted.json();
      assert.equal(adjustedResult.payment.manuallyAdjusted, true);
      assert.deepEqual(adjustedResult.debt.data.interestCalibration, { balanceSatang: 5100, interestSatang: 300 });
      assert.equal(adjustedResult.debt.data.outstandingSatang, 400);
      const final = await request(payPath, { method: 'POST', cookie: first.cookie, version: '"2"', body: { amountSatang: 424 } });
      assert.equal(final.status, 201);
      assert.equal((await final.json()).debt.data.outstandingSatang, 0);

      assert.equal((await request(debtPath, { method: 'DELETE', cookie: first.cookie, version: '"3"' })).status, 200);
      assert.equal(await Payment.countDocuments({ userId: first.user.id, sourceId: debtId }), 3);
      assert.equal(await DebtTransaction.countDocuments({ userId: first.user.id, id: result.transaction.id }), 1);

      const missingCategoryId = randomUUID();
      await Debt.create({ ...debtData, id: missingCategoryId, category: 'Private' });
      assert.equal((await request(`finance/debts/${missingCategoryId}/payments`, { method: 'POST', cookie: first.cookie, version: '"0"', body: { amountSatang: 5000 } })).status, 400);
      assert.equal((await Debt.findOne({ userId: first.user.id, id: missingCategoryId })).outstandingSatang, 10000);

      const rollbackId = randomUUID();
      await Debt.create({ ...debtData, id: rollbackId });
      const beforePayments = await Payment.countDocuments({ userId: first.user.id });
      const beforeTransactions = await DebtTransaction.countDocuments({ userId: first.user.id });
      await debtDb.db.command({ collMod: Payment.collection.name, validator: { $jsonSchema: { properties: { kind: { enum: ['subscription'] } } } } });
      try {
        assert.equal((await request(`finance/debts/${rollbackId}/payments`, { method: 'POST', cookie: first.cookie, version: '"0"', body: { amountSatang: 5000 } })).status, 500);
      } finally {
        await debtDb.db.command({ collMod: Payment.collection.name, validator: {} });
      }
      const rolledBack = await Debt.findOne({ userId: first.user.id, id: rollbackId });
      assert.equal(rolledBack.outstandingSatang, 10000);
      assert.equal(rolledBack.__v, 0);
      assert.equal(rolledBack.dueDate, '2027-01-31');
      assert.equal(await Payment.countDocuments({ userId: first.user.id }), beforePayments);
      assert.equal(await DebtTransaction.countDocuments({ userId: first.user.id }), beforeTransactions);
    } else {
      assert.equal((await request(payPath, { method: 'POST', cookie: first.cookie, version: '"0"', body: { amountSatang: 5000 } })).status, 503);
      assert.equal((await Debt.findOne({ userId: first.user.id, id: debtId })).outstandingSatang, 10000);
      assert.equal(await Payment.countDocuments({ userId: first.user.id, sourceId: debtId }), 0);
    }
  } finally {
    await debtDb.close();
  }

  assert.equal((await write('categories', first.cookie, { name: 'ลงทุน', kind: 'expense' })).status, 201);
  const investmentDb = await mongoose.createConnection(uri.toString()).asPromise();
  try {
    const Plan = investmentDb.model('InvestmentPlan', InvestmentPlanMongoSchema);
    const InvestmentTransaction = investmentDb.model('Transaction', TransactionMongoSchema);
    const planId = randomUUID();
    await Plan.create({ userId: first.user.id, id: planId, name: 'Retirement', valuations: [] });
    const planPath = `finance/investment-plans/${planId}`;
    const contributePath = `${planPath}/contributions`;
    const contribution = { amountSatang: 5000, date: '2020-01-31' };
    assert.equal((await request('finance/investment-plans')).status, 401);
    assert.deepEqual(await (await request('finance/investment-plans', { cookie: second.cookie })).json(), []);
    assert.equal((await request(planPath, { cookie: second.cookie })).status, 404);
    assert.equal((await request(contributePath, { method: 'POST', cookie: second.cookie, version: '"0"', body: contribution })).status, supportsTransactions ? 404 : 503);
    assert.equal((await request(contributePath, { method: 'POST', cookie: first.cookie, body: contribution })).status, 400);
    for (const body of [
      { ...contribution, amountSatang: 0 },
      { ...contribution, amountSatang: 1.5 },
      { ...contribution, amountSatang: Number.MAX_SAFE_INTEGER + 1 },
      { ...contribution, date: '2020-02-30' },
      { ...contribution, date: '9999-12-31' },
      { ...contribution, userId: second.user.id },
    ]) {
      assert.equal((await request(contributePath, { method: 'POST', cookie: first.cookie, version: '"0"', body })).status, 400);
    }

    if (supportsTransactions) {
      const otherPlanId = randomUUID();
      await Plan.create({ userId: second.user.id, id: otherPlanId, name: 'Private plan', valuations: [] });
      assert.equal((await request(`finance/investment-plans/${otherPlanId}/contributions`, { method: 'POST', cookie: second.cookie, version: '"0"', body: contribution })).status, 400);
      assert.equal((await Plan.findOne({ userId: second.user.id, id: otherPlanId })).__v, 0);
      const attempts = await Promise.all([0, 1].map(() => request(contributePath, { method: 'POST', cookie: first.cookie, version: '"0"', body: contribution })));
      assert.deepEqual(attempts.map((response) => response.status).sort(), [201, 409]);
      const result = await attempts.find((response) => response.status === 201).json();
      assert.equal(result.plan.version, 1);
      assert.equal(result.transaction.investmentPlanId, planId);
      assert.equal(result.transaction.amountSatang, -5000);
      assert.equal(result.transaction.category, 'ลงทุน');
      assert.equal(result.transaction.date, contribution.date);
      assert.equal((await Plan.findOne({ userId: first.user.id, id: planId })).__v, 1);
      assert.equal((await (await request(planPath, { cookie: first.cookie })).json()).version, 1);
      assert.equal(await InvestmentTransaction.countDocuments({ userId: first.user.id, investmentPlanId: planId }), 1);
      assert.equal((await request(`finance/transactions/${result.transaction.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);

      const overflowId = randomUUID();
      await Plan.create({ userId: first.user.id, id: overflowId, name: 'Overflow', valuations: [] });
      await InvestmentTransaction.create({ userId: first.user.id, id: randomUUID(), name: 'Existing', category: 'ลงทุน', date: contribution.date, amountSatang: -Number.MAX_SAFE_INTEGER, investmentPlanId: overflowId });
      assert.equal((await request(`finance/investment-plans/${overflowId}/contributions`, { method: 'POST', cookie: first.cookie, version: '"0"', body: { ...contribution, amountSatang: 1 } })).status, 400);
      assert.equal((await Plan.findOne({ userId: first.user.id, id: overflowId })).__v, 0);
      assert.equal(await InvestmentTransaction.countDocuments({ userId: first.user.id, investmentPlanId: overflowId }), 1);

      const rollbackId = randomUUID();
      await Plan.create({ userId: first.user.id, id: rollbackId, name: 'Rollback', valuations: [] });
      await investmentDb.db.command({ collMod: InvestmentTransaction.collection.name, validator: { $jsonSchema: { properties: { sourceKind: { enum: ['manual'] } } } } });
      try {
        assert.equal((await request(`finance/investment-plans/${rollbackId}/contributions`, { method: 'POST', cookie: first.cookie, version: '"0"', body: contribution })).status, 500);
      } finally {
        await investmentDb.db.command({ collMod: InvestmentTransaction.collection.name, validator: {} });
      }
      assert.equal((await Plan.findOne({ userId: first.user.id, id: rollbackId })).__v, 0);
      assert.equal(await InvestmentTransaction.countDocuments({ userId: first.user.id, investmentPlanId: rollbackId }), 0);
    } else {
      assert.equal((await request(contributePath, { method: 'POST', cookie: first.cookie, version: '"0"', body: contribution })).status, 503);
      assert.equal((await Plan.findOne({ userId: first.user.id, id: planId })).__v, 0);
      assert.equal(await InvestmentTransaction.countDocuments({ userId: first.user.id, investmentPlanId: planId }), 0);
    }
  } finally {
    await investmentDb.close();
  }

  const debtBody = {
    name: 'Editable loan', kind: 'loan', outstandingSatang: 9000, totalSatang: 10000,
    minPaymentSatang: 1000, dueDate: '2026-02-02', category: 'Food', bankCode: 'KBANK',
  };
  assert.equal((await write('debts', first.cookie, { ...debtBody, category: 'Private' })).status, 400);
  assert.equal((await write('debts', first.cookie, { ...debtBody, category: 'Coffee' })).status, 400);
  assert.equal((await write('debts', first.cookie, { ...debtBody, subcategory: 'Food' })).status, 400);
  assert.equal((await write('debts', first.cookie, { ...debtBody, category: undefined, subcategory: 'Coffee' })).status, 400);
  if (supportsTransactions) {
    const subDebt = await (await write('debts', first.cookie, { ...debtBody, subcategory: 'Coffee' })).json();
    const paidSub = await request(`finance/debts/${subDebt.data.id}/payments`, { method: 'POST', cookie: first.cookie, version: '"0"', body: { amountSatang: 1000 } });
    assert.equal(paidSub.status, 201);
    assert.equal((await paidSub.json()).transaction.subcategory, 'Coffee');
  }
  assert.equal((await write('debts', first.cookie, { ...debtBody, interestCalibration: { balanceSatang: 100, interestSatang: 1, extra: true } })).status, 400);
  const editableDebt = await (await write('debts', first.cookie, debtBody)).json();
  const editableDebtPath = `finance/debts/${editableDebt.data.id}`;
  assert.equal((await request(editableDebtPath, { method: 'PUT', cookie: second.cookie, version: '"0"', body: debtBody })).status, 404);
  assert.equal((await request(editableDebtPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...debtBody, name: 'Updated loan' } })).status, 200);
  assert.equal((await request(editableDebtPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: debtBody })).status, 409);

  const statementBody = { debtId: editableDebt.data.id, cycleMonth: '2026-01', closingDate: '2026-01-15', dueDate: '2026-02-02', balanceSatang: 1000, minimumPaymentSatang: 100, paidSatang: 0 };
  assert.equal((await write('statements', second.cookie, statementBody)).status, 400);
  const statement = await (await write('statements', first.cookie, statementBody)).json();
  assert.equal((await write('statements', first.cookie, statementBody)).status, 409);
  const statementPath = `finance/statements/${statement.data.id}`;
  const deleteDebt = (user, version) => request(editableDebtPath, { method: 'DELETE', cookie: user.cookie, version });
  assert.equal((await deleteDebt(first)).status, 400);
  assert.equal((await deleteDebt(second, '"1"')).status, supportsTransactions ? 404 : 503);
  assert.equal((await deleteDebt(first, '"0"')).status, supportsTransactions ? 409 : 503);
  assert.equal((await deleteDebt(first, '"1"')).status, supportsTransactions ? 409 : 503);
  assert.equal((await request(statementPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...statementBody, paidSatang: 500 } })).status, 200);
  assert.equal((await request(statementPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
  assert.equal((await request(statementPath, { method: 'DELETE', cookie: second.cookie, version: '"1"' })).status, 404);
  assert.equal((await request(statementPath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);
  assert.deepEqual(await (await request('finance/statements', { cookie: second.cookie })).json(), []);
  if (supportsTransactions) {
    const [removed, added] = await Promise.all([deleteDebt(first, '"1"'), write('statements', first.cookie, statementBody)]);
    assert.ok(
      (removed.status === 200 && added.status === 400) || (removed.status === 409 && added.status === 201),
      `Unexpected debt/statement race: ${removed.status}, ${added.status}`,
    );
    if (added.status === 201) {
      const raced = await added.json();
      assert.equal((await request(`finance/statements/${raced.data.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 200);
      assert.equal((await deleteDebt(first, '"1"')).status, 200);
    }
    assert.equal((await request(editableDebtPath, { cookie: first.cookie })).status, 404);
  }
  assert.equal((await request('finance/payments')).status, 401);
  assert.deepEqual(await (await request('finance/payments', { cookie: second.cookie })).json(), []);

  const planBody = { name: 'Editable plan', valuations: [] };
  assert.equal((await write('investment-plans', first.cookie, { ...planBody, valuations: [{ date: '2020-01-01', valueSatang: 1, extra: true }] })).status, 400);
  assert.equal((await write('investment-plans', first.cookie, { ...planBody, valuations: [{ date: '9999-12-31', valueSatang: 1 }] })).status, 400);
  const editablePlan = await (await write('investment-plans', first.cookie, planBody)).json();
  const editablePlanPath = `finance/investment-plans/${editablePlan.data.id}`;
  const updatedPlanBody = { ...planBody, initialSatang: 500000, valuations: [{ date: '2020-01-01', valueSatang: 12345 }] };
  const updatedPlan = await request(editablePlanPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: updatedPlanBody });
  assert.equal(updatedPlan.status, 200);
  assert.equal((await updatedPlan.json()).data.initialSatang, 500000);
  assert.equal((await request(editablePlanPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: updatedPlanBody })).status, 409);
  assert.equal((await request(editablePlanPath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, supportsTransactions ? 200 : 503);

  const method = { name: 'Card', detail: '•••• 1234', kind: 'card', bankCode: 'KBANK' };
  assert.equal((await write('payment-methods', first.cookie, { ...method, detail: '1234 5678 9012 3456' })).status, 400);
  assert.equal((await write('payment-methods', first.cookie, { ...method, detail: '１２３４５' })).status, 400);
  assert.equal((await write('payment-methods', first.cookie, { ...method, cvv: '123' })).status, 400);
  assert.equal((await write('payment-methods', first.cookie, { ...method, name: 'Card 1234567890123456' })).status, 400);
  assert.equal((await write('payment-methods', first.cookie, { ...method, detail: 'CVV 123' })).status, 400);
  const created = await write('payment-methods', first.cookie, method);
  assert.equal(created.status, 201);
  const { data, version } = await created.json();
  assert.equal(version, 0);
  assert.equal(data.userId, undefined);
  assert.deepEqual(await (await request('finance/payment-methods', { cookie: second.cookie })).json(), []);
  const recurringInput = { name: 'Stream', amountSatang: 100, cycle: 'monthly', category: 'Food', subcategory: 'Coffee', nextDueDate: '2026-01-31', autoPay: true, paymentMethodId: data.id };
  assert.equal((await request('finance/recurring-items')).status, 401);
  assert.equal((await write('recurring-items', second.cookie, recurringInput)).status, 400);
  assert.equal((await write('recurring-items', first.cookie, { ...recurringInput, category: 'Coffee' })).status, 400);
  assert.equal((await write('recurring-items', first.cookie, { ...recurringInput, category: undefined })).status, 400);
  assert.equal((await write('recurring-items', first.cookie, { ...recurringInput, subcategory: 'Food' })).status, 400);
  assert.equal((await write('recurring-items', first.cookie, { ...recurringInput, lastPaidDate: '2026-01-31' })).status, 400);
  assert.equal((await write('recurring-items', first.cookie, { ...recurringInput, paymentMethodId: 'missing' })).status, 400);
  const recurringResponse = await write('recurring-items', first.cookie, recurringInput);
  assert.equal(recurringResponse.status, 201);
  const recurringItem = await recurringResponse.json();
  const recurringPath = `finance/recurring-items/${recurringItem.data.id}`;
  assert.equal((await request(recurringPath, { cookie: second.cookie })).status, 404);
  assert.equal((await request(recurringPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...recurringInput, name: 'New Stream' } })).status, 200);
  assert.equal((await request(recurringPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
  const recurringPayPath = `${recurringPath}/payments`;
  assert.equal((await request(recurringPayPath, { method: 'POST', cookie: first.cookie, version: '"1"', body: { dueDate: '2026-02-30' } })).status, 400);
  if (supportsTransactions) {
    assert.equal((await request(recurringPayPath, { method: 'POST', cookie: first.cookie, version: '"1"', body: { dueDate: '2025-12-31' } })).status, 400);
    assert.equal((await request(recurringPayPath, { method: 'POST', cookie: first.cookie, version: '"1"', body: { dueDate: '2026-02-27' } })).status, 400);
    const recurringPayments = await Promise.all([0, 1].map(() => request(recurringPayPath, { method: 'POST', cookie: first.cookie, version: '"1"', body: { dueDate: '2026-02-28' } })));
    assert.deepEqual(recurringPayments.map((response) => response.status).sort(), [201, 409]);
    const paid = await recurringPayments.find((response) => response.status === 201).json();
    assert.equal(paid.recurring.data.lastPaidDate, '2026-02-28');
    assert.equal(paid.recurring.data.nextDueDate, '2026-03-28');
    assert.equal(paid.recurring.version, 2);
    assert.equal(paid.payment.dueDate, '2026-02-28');
    assert.equal(paid.payment.transactionId, paid.transaction.id);
    assert.equal(paid.transaction.amountSatang, -100);
    // Auto-pay recorded late is still dated on its due date.
    assert.equal(paid.transaction.date, '2026-02-28');
    assert.equal(paid.payment.paidAt, '2026-02-28');
    assert.equal(paid.transaction.category, 'Food');
    assert.equal(paid.transaction.subcategory, 'Coffee');
    assert.equal((await request(recurringPayPath, { method: 'POST', cookie: first.cookie, version: '"2"', body: { dueDate: '2026-02-28' } })).status, 409);
    assert.equal((await request(`finance/transactions/${paid.transaction.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
    assert.equal((await request(recurringPath, { method: 'DELETE', cookie: first.cookie, version: '"2"' })).status, 200);

    // A card charge recorded late is dated on its due date even without auto-pay.
    const onCard = await (await write('recurring-items', first.cookie, { ...recurringInput, autoPay: false })).json();
    const onCardPath = `finance/recurring-items/${onCard.data.id}`;
    const charged = await (await request(`${onCardPath}/payments`, { method: 'POST', cookie: first.cookie, version: '"0"', body: { dueDate: '2026-01-31' } })).json();
    assert.equal(charged.transaction.date, '2026-01-31');
    assert.equal(charged.transaction.paymentKind, 'card');
    assert.equal((await request(onCardPath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);

    const rollbackRecurring = await (await write('recurring-items', first.cookie, recurringInput)).json();
    const rollbackPath = `finance/recurring-items/${rollbackRecurring.data.id}`;
    const recurringDb = await mongoose.createConnection(uri.toString()).asPromise();
    try {
      const before = await recurringDb.collection('transactions').countDocuments({ userId: new mongoose.Types.ObjectId(first.user.id) });
      await recurringDb.db.command({ collMod: 'paymentrecords', validator: { $jsonSchema: { properties: { kind: { enum: ['debt'] } } } } });
      try {
        assert.equal((await request(`${rollbackPath}/payments`, { method: 'POST', cookie: first.cookie, version: '"0"', body: { dueDate: '2026-01-31' } })).status, 500);
      } finally {
        await recurringDb.db.command({ collMod: 'paymentrecords', validator: {} });
      }
      const unchanged = await (await request(rollbackPath, { cookie: first.cookie })).json();
      assert.equal(unchanged.version, 0);
      assert.equal(unchanged.data.nextDueDate, '2026-01-31');
      assert.equal(unchanged.data.lastPaidDate, undefined);
      assert.equal(await recurringDb.collection('transactions').countDocuments({ userId: new mongoose.Types.ObjectId(first.user.id) }), before);
      assert.equal((await request(rollbackPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 200);
    } finally {
      await recurringDb.close();
    }

    const raceMethod = await (await write('payment-methods', first.cookie, { ...method, name: 'Race method' })).json();
    const [deleteMethod, addRecurring] = await Promise.all([
      request(`finance/payment-methods/${raceMethod.data.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' }),
      write('recurring-items', first.cookie, { ...recurringInput, paymentMethodId: raceMethod.data.id }),
    ]);
    assert.ok(
      (deleteMethod.status === 200 && addRecurring.status === 400) || (deleteMethod.status === 409 && addRecurring.status === 201),
      `Unexpected recurring/method race: ${deleteMethod.status}, ${addRecurring.status}`,
    );
    if (addRecurring.status === 201) {
      const raced = await addRecurring.json();
      assert.equal((await request(`finance/recurring-items/${raced.data.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 200);
      assert.equal((await request(`finance/payment-methods/${raceMethod.data.id}`, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 200);
    }
  } else {
    assert.equal((await request(recurringPayPath, { method: 'POST', cookie: first.cookie, version: '"1"', body: { dueDate: '2026-02-28' } })).status, 503);
    assert.equal((await request(recurringPath, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);
  }
  const path = `finance/payment-methods/${data.id}`;
  assert.equal((await request(path, { method: 'PUT', cookie: second.cookie, version: '"0"', body: method })).status, 404);
  assert.equal((await request(path, { method: 'DELETE', cookie: second.cookie, version: '"0"' })).status, supportsTransactions ? 404 : 503);
  assert.equal((await request(path, { method: 'PUT', cookie: first.cookie, body: method })).status, 400);
  const updates = await Promise.all(['One', 'Two'].map((name) =>
    request(path, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...method, name } }),
  ));
  assert.deepEqual(updates.map((response) => response.status).sort(), [200, 409]);
  assert.equal((await request(path, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, supportsTransactions ? 409 : 503);

  const db = await mongoose.createConnection(uri.toString()).asPromise();
  const Recurring = db.model('RecurringItem', RecurringItemMongoSchema);
  const Transaction = db.model('Transaction', TransactionMongoSchema);
  const investmentId = randomUUID();
  await Transaction.create({ ...transaction, userId: first.user.id, id: investmentId, investmentPlanId: 'plan', sourceKind: 'manual' });
  const investmentPath = `finance/transactions/${investmentId}`;
  assert.equal((await request(investmentPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...transaction, amountSatang: transaction.amountSatang - 1 } })).status, 409);
  assert.equal((await request(investmentPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
  assert.equal(await Transaction.countDocuments({ userId: first.user.id, id: investmentId }), 1);
  const restrictedIds = [investmentId];
  for (const sourceKind of [undefined, 'payment']) {
    const id = randomUUID();
    restrictedIds.push(id);
    await Transaction.create({ ...transaction, userId: first.user.id, id, sourceKind });
    const linkedPath = `finance/transactions/${id}`;
    assert.equal((await request(linkedPath, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...transaction, name: 'Changed' } })).status, 409);
    assert.equal((await request(linkedPath, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);
  }
  const restricted = await (await request('finance/transactions?withVersion=true', { cookie: first.cookie })).json();
  for (const id of restrictedIds) assert.equal(restricted.find((item) => item.data.id === id).editable, false);
  await Recurring.create({ userId: first.user.id, id: randomUUID(), name: 'Subscription', amountSatang: 100, cycle: 'monthly', nextDueDate: '2026-12-24', autoPay: false, paymentMethodId: data.id });
  assert.equal((await request(path, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, supportsTransactions ? 409 : 503);
  await Recurring.deleteOne({ userId: first.user.id, paymentMethodId: data.id });
  if (supportsTransactions) {
    const session = await db.startSession();
    let deleting;
    try {
      session.startTransaction();
      await db.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(first.user.id) }, { $inc: { __v: 1 } }, { session });
      await Recurring.create([{ userId: first.user.id, id: randomUUID(), name: 'Concurrent subscription', amountSatang: 100, cycle: 'monthly', nextDueDate: '2026-12-24', autoPay: false, paymentMethodId: data.id }], { session });
      deleting = request(path, { method: 'DELETE', cookie: first.cookie, version: '"1"' });
      let completed = false;
      void deleting.then(() => { completed = true; }, () => { completed = true; });
      await new Promise((resolve) => setTimeout(resolve, 300));
      assert.equal(completed, false);
      assert.equal(await db.collection('paymentmethods').countDocuments({ userId: new mongoose.Types.ObjectId(first.user.id), id: data.id }), 1);
      await session.commitTransaction();
      assert.equal((await deleting).status, 409);
    } finally {
      if (session.inTransaction()) await session.abortTransaction();
      if (deleting) await deleting;
      await session.endSession();
    }
    await Recurring.deleteOne({ userId: first.user.id, paymentMethodId: data.id });
  }
  await db.close();
  assert.equal((await request(path, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, supportsTransactions ? 200 : 503);
  assert.equal((await (await request('finance/payment-methods', { cookie: first.cookie })).json()).length, supportsTransactions ? 0 : 1);

  const importing = await register('import@example.com');
  const snapshot = {
    categories: [
      { id: 'food', name: 'Food', kind: 'expense' },
      { id: 'invest', name: 'ลงทุน', kind: 'expense' },
    ],
    paymentMethods: [{ id: 'method', name: 'Card', detail: '•••• 1234', kind: 'card', bankCode: 'KBANK', statementDay: 25, dueDay: 10, paymentDeadlineDay: 20 }],
    transactions: [
      { id: 'payment-tx', name: 'Membership', category: 'Food', date: '2026-01-02', amountSatang: -100 },
      { id: 'invest-tx', name: 'ลงทุน Plan', category: 'ลงทุน', date: '2026-01-02', amountSatang: -400, investmentPlanId: 'plan' },
      { id: 'unknown-tx', name: 'Old expense', category: 'Food', date: '2026-01-02', amountSatang: -200 },
    ],
    budgets: [{ category: 'Food', limitSatang: 5000 }],
    profileSettings: { monthlyIncomeSatang: 100000 },
    recurringItems: [{ id: 'recurring', name: 'Membership', amountSatang: 100, cycle: 'monthly', category: 'Food', nextDueDate: '2026-02-02', autoPay: true, paymentMethodId: 'method' }],
    debts: [{ id: 'debt', name: 'Loan', kind: 'loan', outstandingSatang: 9000, totalSatang: 10000, minPaymentSatang: 1000, dueDate: '2026-02-02', bankCode: 'KBANK', category: 'Food' }],
    statements: [{ id: 'statement', debtId: 'debt', cycleMonth: '2026-01', closingDate: '2026-01-15', dueDate: '2026-02-02', balanceSatang: 1000, minimumPaymentSatang: 100, paidSatang: 0 }],
    investmentPlans: [{ id: 'plan', name: 'Plan', valuations: [] }],
    payments: [{ id: 'payment', transactionId: 'payment-tx', sourceId: 'recurring', name: 'Membership', kind: 'subscription', amountSatang: 100, paidAt: '2026-01-02' }],
  };
  const previewImport = (user, data) => write('import/preview', user.cookie, { expectedUserId: user.user.id, data });
  const importFinance = (user, data, confirm = true) => write('import', user.cookie, { expectedUserId: user.user.id, confirm, data });
  const startFresh = (user) => write('import/start-fresh', user.cookie, { expectedUserId: user.user.id, confirm: true });
  assert.equal((await request('finance/import/status')).status, 401);
  assert.equal((await request('finance/import/start-fresh', { method: 'POST', body: { expectedUserId: importing.user.id, confirm: true } })).status, 401);
  assert.equal((await write('import/start-fresh', importing.cookie, { expectedUserId: importing.user.id })).status, 400);
  assert.equal((await write('import/start-fresh', importing.cookie, { expectedUserId: first.user.id, confirm: true })).status, 409);
  assert.equal((await write('import/start-fresh', importing.cookie, { expectedUserId: importing.user.id, confirm: true, extra: true })).status, 400);
  assert.equal((await request('finance/import/preview', { method: 'POST', body: { expectedUserId: importing.user.id, data: snapshot } })).status, 401);
  assert.deepEqual(await (await request('finance/import/status', { cookie: importing.cookie })).json(), { imported: false, needsSetup: true });
  assert.equal((await previewImport(first, snapshot)).status, 409);
  assert.equal((await importFinance(importing, snapshot, false)).status, 400);
  assert.equal((await write('import/preview', importing.cookie, { expectedUserId: first.user.id, data: snapshot })).status, 409);
  assert.equal((await write('import', importing.cookie, { expectedUserId: first.user.id, confirm: true, data: snapshot })).status, 409);
  assert.equal((await previewImport(importing, { ...snapshot, transactions: [{ ...snapshot.transactions[0], userId: first.user.id }] })).status, 400);
  assert.equal((await previewImport(importing, { ...snapshot, paymentMethods: [{ ...snapshot.paymentMethods[0], detail: '1234567890123456' }] })).status, 400);
  assert.equal((await previewImport(importing, { ...snapshot, categories: [...snapshot.categories, { id: 'duplicate', name: ' food ', kind: 'expense' }] })).status, 409);
  assert.equal((await previewImport(importing, { ...snapshot, recurringItems: [{ ...snapshot.recurringItems[0], paymentMethodId: 'missing' }] })).status, 409);
  assert.equal((await previewImport(importing, { ...snapshot, payments: [{ ...snapshot.payments[0], amountSatang: 101 }] })).status, 409);
  const preview = await previewImport(importing, snapshot);
  assert.equal(preview.status, 201);
  assert.equal((await preview.json()).counts.transactions, 3);
  const largeSnapshot = {
    ...snapshot,
    payments: [],
    transactions: Array.from({ length: 600 }, (_, index) => ({
      id: `large-${index}`, name: 'x'.repeat(150), category: 'Food', date: '2026-01-02', amountSatang: -1,
    })),
  };
  const largeRequest = { expectedUserId: importing.user.id, data: largeSnapshot };
  assert.ok(Buffer.byteLength(JSON.stringify(largeRequest)) > 100 * 1024);
  assert.equal((await write('import/preview', importing.cookie, largeRequest)).status, 201);
  const maxBytes = 5 * 1024 * 1024;
  const atLimit = { expectedUserId: importing.user.id, data: snapshot, padding: '' };
  atLimit.padding = 'x'.repeat(maxBytes - Buffer.byteLength(JSON.stringify(atLimit)));
  assert.equal(Buffer.byteLength(JSON.stringify(atLimit)), maxBytes);
  assert.equal((await write('import/preview', importing.cookie, atLimit)).status, 400);
  atLimit.padding += 'x';
  assert.equal((await write('import/preview', importing.cookie, atLimit)).status, 413);
  assert.equal((await write('import', importing.cookie, atLimit)).status, 413);
  assert.equal((await write('categories', importing.cookie, { name: 'x'.repeat(101 * 1024), kind: 'expense' })).status, 413);
  assert.deepEqual(await (await request('finance/categories', { cookie: importing.cookie })).json(), []);
  assert.deepEqual(await (await request('finance/import/status', { cookie: importing.cookie })).json(), { imported: false, needsSetup: true });

  if (supportsTransactions) {
    const failing = await register('import-rollback@example.com');
    const importDb = await mongoose.createConnection(uri.toString()).asPromise();
    try {
      await importDb.db.command({ collMod: 'paymentrecords', validator: { $jsonSchema: { properties: { kind: { enum: ['debt'] } } } } });
      try {
        assert.equal((await importFinance(failing, snapshot)).status, 500);
      } finally {
        await importDb.db.command({ collMod: 'paymentrecords', validator: {} });
      }
      assert.deepEqual(await (await request('finance/categories', { cookie: failing.cookie })).json(), []);
      assert.deepEqual(await (await request('finance/transactions', { cookie: failing.cookie })).json(), []);
      assert.deepEqual(await (await request('finance/import/status', { cookie: failing.cookie })).json(), { imported: false, needsSetup: true });
      await importDb.db.command({ collMod: 'categories', validator: { $jsonSchema: { properties: { kind: { enum: ['expense'] } } } } });
      try {
        assert.equal((await startFresh(failing)).status, 500);
      } finally {
        await importDb.db.command({ collMod: 'categories', validator: {} });
      }
      assert.deepEqual(await (await request('finance/categories', { cookie: failing.cookie })).json(), []);
      await importDb.db.command({ collMod: 'paymentmethods', validator: { $jsonSchema: { properties: { kind: { enum: ['cash'] } } } } });
      try {
        assert.equal((await startFresh(failing)).status, 500);
      } finally {
        await importDb.db.command({ collMod: 'paymentmethods', validator: {} });
      }
      assert.deepEqual(await (await request('finance/categories', { cookie: failing.cookie })).json(), []);
      assert.deepEqual(await (await request('finance/payment-methods', { cookie: failing.cookie })).json(), []);
      assert.deepEqual(await (await request('finance/import/status', { cookie: failing.cookie })).json(), { imported: false, needsSetup: true });
      assert.equal((await startFresh(failing)).status, 201);
      assert.deepEqual(await (await request('finance/categories', { cookie: failing.cookie })).json(), DEFAULT_CATEGORIES);
      const defaultMethods = (await (await request('finance/payment-methods', { cookie: failing.cookie })).json()).map(({ data }) => data);
      assert.deepEqual(defaultMethods.map(({ name, kind, bankCode }) => ({ name, kind, bankCode })), [
        { name: 'เงินสด', kind: 'cash', bankCode: undefined },
        { name: 'พร้อมเพย์', kind: 'transfer', bankCode: undefined },
        { name: 'Shopee Pay Later', kind: 'paylater', bankCode: 'SPAYLATER' },
      ]);
      assert.equal(new Set(defaultMethods.map(({ id }) => id)).size, 3);
      for (const method of defaultMethods) {
        const response = await write('transactions', failing.cookie, {
          name: 'Test payment', category: 'อาหาร', date: '2026-12-24', amountSatang: -100,
          ...paymentOf(method),
        });
        assert.equal(response.status, 201);
        assert.equal((await response.json()).paymentMethodId, method.id);
      }
      assert.equal((await startFresh(failing)).status, 409);
      assert.equal((await (await request('finance/payment-methods', { cookie: failing.cookie })).json()).length, 3);
      assert.deepEqual(await (await request('finance/import/status', { cookie: failing.cookie })).json(), { imported: false, needsSetup: false });
      assert.equal((await importFinance(failing, snapshot)).status, 409);
      assert.equal((await startFresh(first)).status, 409);
      const race = await register('start-fresh-race@example.com');
      const competing = await Promise.all([startFresh(race), importFinance(race, snapshot)]);
      assert.deepEqual(competing.map((response) => response.status).sort(), [201, 409]);
      const raceCategories = await (await request('finance/categories', { cookie: race.cookie })).json();
      const raceStatus = await (await request('finance/import/status', { cookie: race.cookie })).json();
      assert.deepEqual(raceCategories, raceStatus.imported ? snapshot.categories : DEFAULT_CATEGORIES);
      const raceMethods = (await (await request('finance/payment-methods', { cookie: race.cookie })).json()).map(({ data }) => data);
      assert.equal(raceMethods.length, raceStatus.imported ? 1 : 3);
      const attempts = await Promise.all([0, 1].map(() => importFinance(importing, snapshot)));
      assert.deepEqual(attempts.map((response) => response.status).sort(), [201, 409]);
      assert.deepEqual(await (await request('finance/import/status', { cookie: importing.cookie })).json(), { imported: true, needsSetup: false });
      const imported = importDb.model('Transaction', TransactionMongoSchema);
      assert.equal((await imported.findOne({ userId: importing.user.id, id: 'payment-tx' })).sourceKind, 'payment');
      assert.equal((await imported.findOne({ userId: importing.user.id, id: 'invest-tx' })).sourceKind, 'investment');
      assert.equal((await imported.findOne({ userId: importing.user.id, id: 'unknown-tx' })).sourceKind, undefined);
      assert.equal((await request('finance/transactions/unknown-tx', { method: 'DELETE', cookie: importing.cookie, version: '"0"' })).status, 409);
      const importedMethods = (await (await request('finance/payment-methods', { cookie: importing.cookie })).json()).map(({ data }) => data);
      assert.deepEqual(importedMethods, snapshot.paymentMethods);
      assert.equal((await previewImport(importing, snapshot)).status, 409);
    } finally {
      await importDb.close();
    }
  } else {
    assert.equal((await startFresh(importing)).status, 503);
    assert.equal((await importFinance(importing, snapshot)).status, 503);
    assert.deepEqual(await (await request('finance/import/status', { cookie: importing.cookie })).json(), { imported: false, needsSetup: true });
    assert.deepEqual(await (await request('finance/categories', { cookie: importing.cookie })).json(), []);
  }

  // The second account's budgets were saved without a salary day, so they belong to the first period.
  const periodDb = await mongoose.createConnection(uri.toString()).asPromise();
  try {
    const list = async (query = '') => (await request(`finance/budgets${query}`, { cookie: second.cookie })).json();
    const before = await list();
    assert.ok(before.some((item) => item.data.category === 'Food'));
    await periodDb.collection('budgetcycles').insertOne({
      userId: new mongoose.Types.ObjectId(second.user.id), changes: [{ effectiveDate: '2020-01-01', startDay: 1 }], __v: 0,
    });
    assert.deepEqual(await list(), []);
    assert.deepEqual(await list('?periodStart=2020-01-15'), before);
    const foodPath = 'finance/budgets/Food';
    assert.equal((await request(foodPath, { method: 'DELETE', cookie: second.cookie, version: '"0"' })).status, 404);
    assert.equal((await write('budgets', second.cookie, { category: 'Food', limitSatang: 900 })).status, 201);
    assert.equal((await write('budgets', second.cookie, { category: 'Food', limitSatang: 900 })).status, 409);
    assert.deepEqual(await list(), [{ data: { category: 'Food', limitSatang: 900 }, version: 0 }]);
    assert.deepEqual(await list('?periodStart=2020-01-15'), before);
    for (const query of ['?periodStart=2020-02-30', '?periodStart=', '?periodStart=2020-01-01&periodStart=2020-02-01']) {
      assert.equal((await request(`finance/budgets${query}`, { cookie: second.cookie })).status, 400, query);
    }
  } finally {
    await periodDb.close();
  }

  await request('auth/logout', { method: 'POST', cookie: first.cookie, body: {} });
  assert.equal((await request('finance/transactions', { cookie: first.cookie })).status, 401);
});
