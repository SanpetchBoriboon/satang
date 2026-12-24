const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID, randomBytes } = require('node:crypto');
const net = require('node:net');
const mongoose = require('mongoose');
const { RecurringItemMongoSchema } = require('../dist/finance/finance.schemas');

test('finance API enforces account isolation, validation, origin and version checks', async (t) => {
  if (!process.env.MONGODB_URI_TEST) throw new Error('Set MONGODB_URI_TEST to a MongoDB server for integration testing');
  const uri = new URL(process.env.MONGODB_URI_TEST);
  uri.pathname = `/satang_finance_api_test_${randomUUID().replaceAll('-', '')}`;
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  const origin = 'http://localhost:3000';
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
  assert.equal((await write('categories', first.cookie, { name: ' food ', kind: 'expense' })).status, 409);
  assert.equal((await write('categories', second.cookie, { name: 'Food', kind: 'expense' })).status, 201);
  assert.equal((await write('categories', first.cookie, { name: 'Coffee', kind: 'expense', parent: 'Food' })).status, 201);
  assert.equal((await write('categories', second.cookie, { name: 'Private', kind: 'expense' })).status, 201);
  assert.equal((await write('categories', first.cookie, { name: 'อาหาร', kind: 'expense' })).status, 201);
  assert.equal((await write('categories', first.cookie, { name: 'Salary', kind: 'income' })).status, 201);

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
  assert.equal((await write('transactions', first.cookie, { ...transaction, userId: second.user.id })).status, 400);
  const saved = await write('transactions', first.cookie, { ...transaction, subcategory: 'Coffee' });
  assert.equal(saved.status, 201);
  assert.equal((await saved.json()).subcategory, 'Coffee');
  assert.equal((await (await request('finance/transactions', { cookie: first.cookie })).json()).length, 1);
  assert.deepEqual(await (await request('finance/transactions', { cookie: second.cookie })).json(), []);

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
  const path = `finance/payment-methods/${data.id}`;
  assert.equal((await request(path, { method: 'PUT', cookie: second.cookie, version: '"0"', body: method })).status, 404);
  assert.equal((await request(path, { method: 'DELETE', cookie: second.cookie, version: '"0"' })).status, 404);
  assert.equal((await request(path, { method: 'PUT', cookie: first.cookie, body: method })).status, 400);
  const updates = await Promise.all(['One', 'Two'].map((name) =>
    request(path, { method: 'PUT', cookie: first.cookie, version: '"0"', body: { ...method, name } }),
  ));
  assert.deepEqual(updates.map((response) => response.status).sort(), [200, 409]);
  assert.equal((await request(path, { method: 'DELETE', cookie: first.cookie, version: '"0"' })).status, 409);

  const db = await mongoose.createConnection(uri.toString()).asPromise();
  const Recurring = db.model('RecurringItem', RecurringItemMongoSchema);
  await Recurring.create({ userId: first.user.id, id: randomUUID(), name: 'Subscription', amountSatang: 100, cycle: 'monthly', nextDueDate: '2026-12-24', autoPay: false, paymentMethodId: data.id });
  assert.equal((await request(path, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 409);
  await Recurring.deleteOne({ userId: first.user.id, paymentMethodId: data.id });
  await db.close();
  assert.equal((await request(path, { method: 'DELETE', cookie: first.cookie, version: '"1"' })).status, 200);
  assert.deepEqual(await (await request('finance/payment-methods', { cookie: first.cookie })).json(), []);
  await request('auth/logout', { method: 'POST', cookie: first.cookie, body: {} });
  assert.equal((await request('finance/transactions', { cookie: first.cookie })).status, 401);
});
