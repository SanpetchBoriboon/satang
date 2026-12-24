const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID, randomBytes } = require('node:crypto');
const net = require('node:net');
const mongoose = require('mongoose');

const origin = 'https://satang.example';

test('production machines share rate limits per visitor and issue secure cookies', async (t) => {
  if (!process.env.MONGODB_URI_TEST) throw new Error('Set MONGODB_URI_TEST to a MongoDB server for integration testing');
  const uri = new URL(process.env.MONGODB_URI_TEST);
  uri.pathname = `/satang_production_test_${randomUUID().replaceAll('-', '')}`;
  const children = [];
  t.after(async () => {
    for (const child of children) {
      child.kill('SIGTERM');
      await new Promise((resolve) => child.exitCode !== null || child.signalCode !== null ? resolve() : child.once('exit', resolve));
    }
    const connection = await mongoose.createConnection(uri.toString()).asPromise();
    await connection.dropDatabase();
    await connection.close();
  });
  const secret = randomBytes(32).toString('hex');
  async function start() {
    const server = net.createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    await new Promise((resolve) => server.close(resolve));
    const child = spawn(process.execPath, ['dist/main.js'], {
      env: { ...process.env, NODE_ENV: 'production', API_PORT: String(port), MONGODB_URI: uri.toString(), CORS_ORIGIN: origin, SESSION_SECRET: secret },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(child);
    let output = '';
    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw new Error(`API exited before starting: ${output}`);
      try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return port; } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`API did not start: ${output}`);
  }
  const ports = [await start(), await start()];
  const post = (port, path, body, headers) => fetch(`http://127.0.0.1:${port}/auth/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...headers }, body: JSON.stringify(body),
  });

  const registered = await post(ports[0], 'register', { name: 'A', email: 'a@example.com', password: 'password123' }, { 'X-Client-IP': '203.0.113.9', 'X-Forwarded-Proto': 'http' });
  assert.equal(registered.status, 201);
  assert.match(registered.headers.get('set-cookie'), /; Secure/i);
  const cookie = registered.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(`http://127.0.0.1:${ports[1]}/auth/me`, { headers: { Cookie: cookie } })).status, 200);

  const wrong = { email: 'a@example.com', password: 'wrong-password' };
  // Rotating X-Forwarded-For must not give one visitor more attempts.
  const attempt = (index, ip) => post(ports[index % 2], 'login', wrong, { 'X-Client-IP': ip, 'X-Forwarded-For': `198.51.100.${index}` });
  const statuses = (await Promise.all(Array.from({ length: 8 }, (_, index) => attempt(index, '203.0.113.1')))).map((response) => response.status);
  assert.deepEqual(statuses.sort(), [401, 401, 401, 401, 401, 429, 429, 429]);
  assert.equal((await attempt(9, '203.0.113.2')).status, 401);

  const db = await mongoose.createConnection(uri.toString()).asPromise();
  await db.collection('ratelimits').updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
  assert.equal((await attempt(10, '203.0.113.1')).status, 401);
  await db.close();
});
