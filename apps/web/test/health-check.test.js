import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkSystemStatus } from '../src/components/health-check';

afterEach(() => vi.unstubAllGlobals());

describe('system status', () => {
  it('is online only when the API and database are healthy', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', db: 'connected' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', db: 'disconnected' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'error', db: 'connected' }))));

    await expect(checkSystemStatus('http://localhost:3001')).resolves.toBe('online');
    await expect(checkSystemStatus('http://localhost:3001')).resolves.toBe('offline');
    await expect(checkSystemStatus('http://localhost:3001')).resolves.toBe('offline');
  });

  it('is offline when the health endpoint cannot be checked', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('invalid json')));

    await expect(checkSystemStatus(undefined)).resolves.toBe('offline');
    await expect(checkSystemStatus('http://localhost:3001')).resolves.toBe('offline');
    await expect(checkSystemStatus('http://localhost:3001')).resolves.toBe('offline');
    await expect(checkSystemStatus('http://localhost:3001')).resolves.toBe('offline');
  });
});
