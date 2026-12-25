const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID, randomBytes } = require('node:crypto');
const net = require('node:net');
const mongoose = require('mongoose');

test('authentication, session revocation, validation and origin checks', async (t) => {
  if (!process.env.MONGODB_URI_TEST) throw new Error('Set MONGODB_URI_TEST to a MongoDB server for integration testing');
  const uri = new URL(process.env.MONGODB_URI_TEST);
  uri.pathname = `/satang_auth_test_${randomUUID().replaceAll('-', '')}`;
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
  const request = (path, body, cookie, requestOrigin = origin) => fetch(`${base}/auth/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json', Origin: requestOrigin }), ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal((await request('me')).status, 401);
  assert.equal((await request('register', { name: 'Test', email: 'bad', password: 'short' })).status, 400);
  assert.equal((await request('register', { name: 'Test', email: 'user@example.com', password: 'password123' }, undefined, 'http://evil.example')).status, 403);
  const registered = await request('register', { name: 'Test', email: 'USER@example.com', password: 'password123' });
  assert.equal(registered.status, 201);
  const user = await registered.json();
  assert.equal(user.email, 'user@example.com');
  assert.equal(user.passwordHash, undefined);
  const cookie = registered.headers.get('set-cookie').split(';')[0];
  assert.match(registered.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(registered.headers.get('set-cookie'), /SameSite=Lax/i);
  assert.equal(registered.headers.get('cache-control'), 'no-store');
  // Cookie expiry has one-second resolution, so wait before checking that a visit extends it.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const visit = await request('me', undefined, cookie);
  assert.equal(visit.status, 200);
  const expiry = (response) => Date.parse(/Expires=([^;]+)/i.exec(response.headers.get('set-cookie'))[1]);
  assert.ok(expiry(visit) > expiry(registered));
  assert.equal((await request('register', { name: 'Test', email: 'user@example.com', password: 'password123' })).status, 409);
  const second = await request('register', { name: 'Second', email: 'second@example.com', password: 'password123' });
  assert.equal(second.status, 201);
  const secondCookie = second.headers.get('set-cookie').split(';')[0];
  assert.notEqual((await (await request('me', undefined, secondCookie)).json()).id, user.id);
  assert.equal((await request('login', { email: 'user@example.com', password: 'wrong-password' })).status, 401);
  const login = await request('login', { email: 'user@example.com', password: 'password123' }, cookie);
  assert.equal(login.status, 201);
  const newCookie = login.headers.get('set-cookie').split(';')[0];
  assert.notEqual(newCookie, cookie);
  assert.equal((await request('me', undefined, cookie)).status, 401);
  assert.equal((await request('logout', {}, newCookie)).status, 201);
  assert.equal((await request('me', undefined, newCookie)).status, 401);
  for (let i = 0; i < 3; i++) {
    assert.equal((await request('login', { email: 'user@example.com', password: 'wrong-password' })).status, 401);
  }
  assert.equal((await request('login', { email: 'user@example.com', password: 'wrong-password' })).status, 429);
});
