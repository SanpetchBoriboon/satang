// ใช้ผ่าน `pnpm run deploy:api` / `pnpm run deploy:web` ซึ่งอ่านค่าจาก .env.production.local
import { spawnSync } from 'node:child_process';

const target = process.argv[2];
if (target !== 'api' && target !== 'web') throw new Error('Usage: deploy.mjs api|web');

function value(name) {
  const text = process.env[name]?.trim();
  if (!text) throw new Error(`${name} is empty in .env.production.local`);
  return text;
}

function fly(args, input) {
  const { status, error } = spawnSync('fly', args, { input, stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'] });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

const deploy = ['deploy', '.', '--config', `apps/${target}/fly.toml`, '--ha=false'];

if (target === 'api') {
  if (value('NODE_ENV') !== 'production') throw new Error('NODE_ENV must be production');
  if (value('FIREBASE_PROJECT_ID').startsWith('demo-')) throw new Error('FIREBASE_PROJECT_ID is an emulator project');
  // Secrets go through stdin so they never appear in the process list or shell history.
  const secrets = ['MONGODB_URI', 'SESSION_SECRET'].map((name) => `${name}=${value(name)}\n`).join('');
  fly(['secrets', 'import', '--stage', '--app', 'satang-api'], secrets);
  fly([
    ...deploy, '--flycast', '--no-public-ips',
    '--env', `CORS_ORIGIN=${value('CORS_ORIGIN')}`, '--env', `FIREBASE_PROJECT_ID=${value('FIREBASE_PROJECT_ID')}`,
  ]);
} else {
  const api = `API_INTERNAL_URL=${value('API_INTERNAL_URL')}`;
  fly([
    ...deploy, '--env', api, '--build-arg', api,
    ...['NEXT_PUBLIC_APP_ZONE', 'NEXT_PUBLIC_FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN']
      .flatMap((name) => ['--build-arg', `${name}=${value(name)}`]),
  ]);
}
