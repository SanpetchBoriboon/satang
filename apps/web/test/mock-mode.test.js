import { afterEach, describe, expect, it, vi } from 'vitest';

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

async function loadMode(mockup, zone = 'local', nodeEnv = 'development') {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', nodeEnv);
  vi.stubEnv('NEXT_PUBLIC_APP_ZONE', zone);
  vi.stubEnv('NEXT_PUBLIC_MOCKUP', mockup);
  return {
    finance: await import('../src/mock/finance'),
    transactions: await import('../src/mock/transactions'),
    budget: await import('../src/mock/budget'),
    statements: await import('../src/mock/statements'),
    profile: await import('../src/mock/profile-settings'),
    session: await import('../src/mock/session'),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('local and mockup storage', () => {
  it('starts local without personal sample data but keeps reference categories', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const local = await loadMode('0');
    expect(await local.transactions.loadTransactions()).toEqual([]);
    expect(await local.finance.loadDebts()).toEqual([]);
    expect(await local.finance.loadPaymentSources()).toEqual([]);
    expect(await local.budget.loadBudgets()).toEqual([]);
    expect(await local.statements.loadStatements()).toEqual([]);
    expect(await local.profile.loadMonthlyIncomeSatang()).toBeNull();
    expect((await local.finance.loadCategories()).length).toBeGreaterThan(0);
    expect(local.session.isLocalAuthDemo).toBe(false);
  });

  it('isolates saved data and preserves legacy keys while loading mockup seeds', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', memoryStorage());
    storage.setItem('expense-planner:profile-settings', '123');
    const local = await loadMode('0');
    expect(await local.profile.saveMonthlyIncomeSatang(125_000)).toBe(true);

    const mock = await loadMode('1');
    expect((await mock.finance.loadDebts()).length).toBeGreaterThan(0);
    expect((await mock.transactions.loadTransactions()).length).toBeGreaterThan(0);
    expect(await mock.profile.loadMonthlyIncomeSatang()).toBe(4_730_000);
    expect(await mock.profile.saveMonthlyIncomeSatang(250_000)).toBe(true);
    expect(mock.session.isLocalAuthDemo).toBe(true);
    mock.session.startDemoSession();
    expect(mock.session.hasDemoSession()).toBe(true);

    const reloadedLocal = await loadMode('0');
    expect(await reloadedLocal.profile.loadMonthlyIncomeSatang()).toBe(125_000);
    expect(reloadedLocal.session.hasDemoSession()).toBe(false);
    expect(() => reloadedLocal.session.startDemoSession()).toThrow();
    expect(storage.getItem('expense-planner:profile-settings')).toBe('123');
    const reloadedMock = await loadMode('1');
    expect(await reloadedMock.profile.loadMonthlyIncomeSatang()).toBe(250_000);
    expect(reloadedMock.session.hasDemoSession()).toBe(true);
  });

  it('does not enable the sample session outside local development', async () => {
    expect((await loadMode('1', 'prod')).session.isLocalAuthDemo).toBe(false);
    expect((await loadMode('1', 'local', 'production')).session.isLocalAuthDemo).toBe(false);
  });
});
