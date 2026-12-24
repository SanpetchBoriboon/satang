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

  it('reuses preloaded transactions without keeping stale or mutated data', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    const mock = await loadMode('1');
    vi.doMock('../src/mock/investments', () => ({
      INVESTMENTS_STORAGE_KEY: 'expense-planner:investments',
      loadInvestmentPlans: async () => [],
    }));
    vi.doMock('../src/mock/recurring', () => ({
      RECURRING_STORAGE_KEY: 'expense-planner:recurring-v2',
      loadRecurring: async () => [],
    }));
    const section = await import('../src/mock/transaction-section');
    const original = [{ id: 'test', name: 'ค่าเดินทาง', category: 'เดินทาง', date: '2026-12-24', amountSatang: -100 }];
    expect(await mock.transactions.saveTransactions(original)).toBe(true);

    const parse = vi.spyOn(JSON, 'parse');
    const first = await section.loadSectionTransactions();
    first[0].name = 'changed locally';
    expect(await section.loadSectionTransactions()).toEqual(original);
    expect(parse).toHaveBeenCalledTimes(1);

    expect(await mock.transactions.saveTransactions([{ ...original[0], amountSatang: -200 }])).toBe(true);
    expect((await section.loadSectionTransactions())[0].amountSatang).toBe(-200);
    expect(parse).toHaveBeenCalledTimes(2);
    storage.setItem('expense-planner:mockup:transactions', 'invalid');
    await expect(section.loadSectionTransactions()).rejects.toThrow();
    parse.mockRestore();
    section.sectionCollections.forEach((collection) => collection.clear());
    vi.doUnmock('../src/mock/investments');
    vi.doUnmock('../src/mock/recurring');
  });
});
