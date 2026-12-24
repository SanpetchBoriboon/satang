import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBanks } from '../src/lib/finance-server';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('bank reference data', () => {
  it('loads validated bank data with the current session', async () => {
    vi.stubEnv('API_INTERNAL_URL', 'http://api:3001');
    const bank = { code: 'KBANK', name: 'Kasikornbank', nameEn: 'Kasikornbank', color: '#138f2d' };
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify([bank])));
    vi.stubGlobal('fetch', fetch);

    await expect(loadBanks('satang.sid=session')).resolves.toEqual([bank]);
    expect(fetch).toHaveBeenCalledWith('http://api:3001/finance/banks', {
      headers: { cookie: 'satang.sid=session' },
      cache: 'no-store',
    });
  });

  it('rejects an API error or invalid response instead of returning stale data', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'KBANK' }]))));

    await expect(loadBanks('')).rejects.toThrow('HTTP 401');
    await expect(loadBanks('')).rejects.toThrow();
  });
});
