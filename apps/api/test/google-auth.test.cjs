const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID, randomBytes } = require('node:crypto');
const net = require('node:net');
const mongoose = require('mongoose');
const { exportJWK, generateKeyPair, SignJWT, UnsecuredJWT } = require('jose');
const { verifyGoogleToken } = require('../dist/auth/google-token');

const PROJECT = 'satang-test';
const origin = 'http://localhost:3000';

async function startApi(t, env) {
  const uri = new URL(process.env.MONGODB_URI_TEST);
  uri.pathname = `/satang_google_test_${randomUUID().replaceAll('-', '')}`;
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  const child = spawn(process.execPath, ['--require', './test/fake-google-keys.cjs', 'dist/main.js'], {
    env: { ...process.env, NODE_ENV: 'test', API_PORT: String(port), MONGODB_URI: uri.toString(), CORS_ORIGIN: origin, SESSION_SECRET: randomBytes(32).toString('hex'), ...env },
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
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`API exited before starting: ${output}`);
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, uri: uri.toString() };
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`API did not start: ${output}`);
}

const post = (port, path, body) => fetch(`http://127.0.0.1:${port}/auth/${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body),
});

test('Google sign-in creates, reuses and safely links accounts', async (t) => {
  if (!process.env.MONGODB_URI_TEST) throw new Error('Set MONGODB_URI_TEST to a MongoDB server for integration testing');
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const TEST_JWKS = JSON.stringify({ keys: [{ ...await exportJWK(publicKey), kid: 'k1', alg: 'RS256', use: 'sig' }] });
  const now = () => Math.floor(Date.now() / 1000);
  const claims = (extra = {}) => ({
    email: 'New@Example.com', email_verified: true, name: 'New User', auth_time: now(),
    firebase: { sign_in_provider: 'google.com' }, ...extra,
  });
  const sign = (extra, { sub = 'uid-new', aud = PROJECT, iss = `https://securetoken.google.com/${PROJECT}`, key = privateKey, exp = '1h' } = {}) =>
    new SignJWT(claims(extra)).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject(sub).setAudience(aud).setIssuer(iss)
      .setIssuedAt().setExpirationTime(exp).sign(key);

  // Each API process has its own 5-per-minute limit, so rejected tokens use separate instances.
  const forged = (await generateKeyPair('RS256')).privateKey;
  const rejected = [
    await sign({}, { key: forged }),
    new UnsecuredJWT(claims()).setSubject('uid-new').setAudience(PROJECT).setIssuer(`https://securetoken.google.com/${PROJECT}`).setIssuedAt().setExpirationTime('1h').encode(),
    await sign({}, { aud: 'other-project', iss: 'https://securetoken.google.com/other-project' }),
    await sign({}, { exp: now() - 10 }),
    await sign({ auth_time: now() - 600 }),
    await sign({ email_verified: false }),
    await sign({ firebase: { sign_in_provider: 'password' } }),
    'not-a-token',
  ];
  for (let i = 0; i < rejected.length; i += 4) {
    const { port, uri } = await startApi(t, { TEST_JWKS, FIREBASE_PROJECT_ID: PROJECT });
    for (const idToken of rejected.slice(i, i + 4)) assert.equal((await post(port, 'google', { idToken })).status, 401, idToken.slice(0, 40));
    const db = await mongoose.createConnection(uri).asPromise();
    assert.equal(await db.collection('users').countDocuments(), 0);
    await db.close();
  }

  const { port, uri } = await startApi(t, { TEST_JWKS, FIREBASE_PROJECT_ID: PROJECT });
  const created = await post(port, 'google', { idToken: await sign() });
  assert.equal(created.status, 201);
  const user = await created.json();
  assert.deepEqual({ name: user.name, email: user.email }, { name: 'New User', email: 'new@example.com' });
  assert.match(created.headers.get('set-cookie'), /HttpOnly/i);
  // The stable uid identifies the account even after the Google email changes.
  assert.equal((await (await post(port, 'google', { idToken: await sign({ email: 'renamed@example.com' }) })).json()).id, user.id);
  // Accounts without a password must not match the internal placeholder hash.
  assert.equal((await post(port, 'login', { email: 'new@example.com', password: 'not-a-real-password' })).status, 401);
  assert.equal((await post(port, 'register', { name: 'X', email: 'new@example.com', password: 'password123' })).status, 409);

  const registered = await (await post(port, 'register', { name: 'Owner', email: 'owner@example.com', password: 'password123' })).json();
  const idToken = await sign({ email: 'owner@example.com' }, { sub: 'uid-owner' });
  const unlinked = await post(port, 'google', { idToken });
  assert.equal(unlinked.status, 409);
  assert.equal((await unlinked.json()).code, 'LINK_REQUIRED');
  assert.equal(unlinked.headers.get('set-cookie'), null);
  assert.equal((await post(port, 'google', { idToken, password: 'wrong-password' })).status, 401);
  const linked = await post(port, 'google', { idToken, password: 'password123' });
  assert.equal(linked.status, 201);
  assert.equal((await linked.json()).id, registered.id);
  assert.equal((await post(port, 'google', { idToken })).status, 429);
  const db = await mongoose.createConnection(uri).asPromise();
  assert.equal(await db.collection('users').countDocuments(), 2);
  assert.equal((await db.collection('users').findOne({ email: 'owner@example.com' })).firebaseUid, 'uid-owner');
  await db.close();
});

test('Google sign-in is unavailable without a Firebase project', async (t) => {
  const { port } = await startApi(t, { TEST_JWKS: '{"keys":[]}', FIREBASE_PROJECT_ID: '' });
  assert.equal((await post(port, 'google', { idToken: 'token' })).status, 503);
});

test('unsigned emulator tokens work only for demo projects outside production', async (t) => {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = (project, extra = {}) => new UnsecuredJWT({
    email: 'local@example.com', email_verified: true, auth_time: now, firebase: { sign_in_provider: 'google.com' }, ...extra,
  }).setSubject('uid-local').setAudience(project).setIssuer(`https://securetoken.google.com/${project}`).setIssuedAt().setExpirationTime('1h').encode();

  const { port } = await startApi(t, { TEST_JWKS: '{"keys":[]}', FIREBASE_PROJECT_ID: 'demo-satang' });
  assert.equal((await post(port, 'google', { idToken: unsigned('demo-satang') })).status, 201);
  assert.equal((await post(port, 'google', { idToken: unsigned('demo-other') })).status, 401);
  assert.equal((await post(port, 'google', { idToken: unsigned('demo-satang', { auth_time: now - 600 }) })).status, 401);

  await assert.rejects(verifyGoogleToken(unsigned('demo-satang'), 'demo-satang', true), { status: 401 });
  await assert.rejects(verifyGoogleToken(unsigned('satang-prod'), 'satang-prod', false), { status: 401 });
});
