import { afterEach, describe, expect, it, vi } from 'vitest';

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

async function loadMode() {
  vi.resetModules();
  const mode = await import('../src/local/mode');
  const user = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  mode.setStorageUser(user);
  localStorage.setItem('expense-planner:active-user', user);
  return {
    mode,
    finance: await import('../src/local/finance'),
    transactions: await import('../src/local/transactions'),
    budget: await import('../src/local/budget'),
    statements: await import('../src/local/statements'),
    profile: await import('../src/local/profile-settings'),
    recurring: await import('../src/local/recurring'),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('account-scoped local storage', () => {
  it('starts local without personal sample data but keeps reference categories', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const local = await loadMode();
    expect(await local.transactions.loadTransactions()).toEqual([]);
    expect(await local.finance.loadDebts()).toEqual([]);
    expect(await local.finance.loadPaymentSources()).toEqual([]);
    expect(await local.budget.loadBudgets()).toEqual([]);
    expect(await local.statements.loadStatements()).toEqual([]);
    expect(await local.recurring.loadRecurring()).toEqual([]);
    expect(await local.profile.loadMonthlyIncomeSatang()).toBeNull();
    expect((await local.finance.loadCategories()).length).toBeGreaterThan(0);
  });

  it('requires an authenticated account even if an old environment flag is set', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubEnv('NEXT_PUBLIC_MOCKUP', '1');
    const mode = await import('../src/local/mode');
    expect(() => mode.storageKey('expense-planner:transactions')).toThrow('กรุณาเข้าสู่ระบบ');
    mode.setStorageUser('aaaaaaaaaaaaaaaaaaaaaaaa');
    expect(() => mode.storageKey('expense-planner:transactions')).toThrow('บัญชีเปลี่ยนไป');
    storage.setItem('expense-planner:active-user', 'aaaaaaaaaaaaaaaaaaaaaaaa');
    expect(mode.storageKey('expense-planner:transactions')).toBe('expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:transactions');
  });

  it('keeps account data separate and refuses access after switching accounts', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    storage.setItem('expense-planner:profile-settings', '123');
    const local = await loadMode();
    expect(await local.profile.saveMonthlyIncomeSatang(125_000)).toBe(true);
    storage.setItem('expense-planner:active-user', 'bbbbbbbbbbbbbbbbbbbbbbbb');
    await expect(local.profile.loadMonthlyIncomeSatang()).rejects.toThrow('บัญชีเปลี่ยนไป');
    local.mode.setStorageUser('bbbbbbbbbbbbbbbbbbbbbbbb');
    expect(await local.profile.loadMonthlyIncomeSatang()).toBeNull();
    expect(storage.getItem('expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:profile-settings')).toBe('125000');
    expect(storage.getItem('expense-planner:profile-settings')).toBe('123');
  });

  it('reuses preloaded transactions without keeping stale or mutated data', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    const local = await loadMode();
    vi.doMock('../src/local/investments', () => ({
      INVESTMENTS_STORAGE_KEY: 'expense-planner:investments',
      loadInvestmentPlans: async () => [],
    }));
    vi.doMock('../src/local/recurring', () => ({
      RECURRING_STORAGE_KEY: 'expense-planner:recurring-v2',
      loadRecurring: async () => [],
    }));
    const section = await import('../src/local/transaction-section');
    const original = [{ id: 'test', name: 'ค่าเดินทาง', category: 'เดินทาง', date: '2026-12-24', amountSatang: -100 }];
    expect(await local.transactions.saveTransactions(original)).toBe(true);

    const parse = vi.spyOn(JSON, 'parse');
    const first = await section.loadSectionTransactions();
    first[0].name = 'changed locally';
    expect(await section.loadSectionTransactions()).toEqual(original);
    expect(parse).toHaveBeenCalledTimes(1);

    expect(await local.transactions.saveTransactions([{ ...original[0], amountSatang: -200 }])).toBe(true);
    expect((await section.loadSectionTransactions())[0].amountSatang).toBe(-200);
    expect(parse).toHaveBeenCalledTimes(2);
    storage.setItem('expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:transactions', 'invalid');
    await expect(section.loadSectionTransactions()).rejects.toThrow();
    parse.mockRestore();
    section.sectionCollections.forEach((collection) => collection.clear());
    vi.doUnmock('../src/local/investments');
    vi.doUnmock('../src/local/recurring');
  });
});
