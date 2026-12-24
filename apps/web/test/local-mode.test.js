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

  it('inspects local finance data without exposing details or changing the originals', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('fetch', vi.fn());
    const local = await loadMode();
    await local.transactions.saveTransactions([{ id: 'one', name: 'Private item', category: 'อาหาร', date: '2026-12-24', amountSatang: -100 }]);
    await local.finance.savePaymentSources([{ id: 'card', name: 'Private card', detail: '1234567890123456', kind: 'cash' }]);
    await local.profile.saveMonthlyIncomeSatang(0);
    const writes = vi.spyOn(storage, 'setItem');
    const removals = vi.spyOn(storage, 'removeItem');
    const { inspectLocalFinance } = await import('../src/local/finance-inspection');
    const summary = await inspectLocalFinance();
    expect(summary).toMatchObject({ defaultCategories: true, sources: 1, transactions: 1, income: true, payments: 0 });
    expect(summary.categories).toBeGreaterThan(0);
    expect(JSON.stringify(summary)).not.toContain('Private');
    expect(JSON.stringify(summary)).not.toContain('1234567890123456');
    expect(writes).not.toHaveBeenCalled();
    expect(removals).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(storage.getItem('expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:payment-sources')).toContain('1234567890123456');
  });

  it('stops inspection when stored data is invalid or changes while it is being read', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    const local = await loadMode();
    const { inspectLocalFinance } = await import('../src/local/finance-inspection');
    const key = 'expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:transactions';
    storage.setItem(key, 'invalid');
    await expect(inspectLocalFinance()).rejects.toThrow('ข้อมูลรายการในเครื่องเสียหาย');
    expect(storage.getItem(key)).toBe('invalid');
    storage.removeItem(key);

    let resume;
    const waiting = new Promise((resolve) => { resume = resolve; });
    vi.spyOn(local.transactions, 'loadTransactions').mockImplementationOnce(async () => {
      await waiting;
      return [];
    });
    const inspection = inspectLocalFinance();
    storage.setItem(key, '[]');
    resume();
    await expect(inspection).rejects.toThrow('ข้อมูลในเครื่องเปลี่ยนระหว่างตรวจสอบ');
    expect(storage.getItem(key)).toBe('[]');

    let resumeAfterSwitch;
    const waitingForSwitch = new Promise((resolve) => { resumeAfterSwitch = resolve; });
    vi.spyOn(local.transactions, 'loadTransactions').mockImplementationOnce(async () => {
      await waitingForSwitch;
      return [];
    });
    const switching = inspectLocalFinance();
    storage.setItem('expense-planner:active-user', 'bbbbbbbbbbbbbbbbbbbbbbbb');
    local.mode.setStorageUser('bbbbbbbbbbbbbbbbbbbbbbbb');
    resumeAfterSwitch();
    await expect(switching).rejects.toThrow('ข้อมูลในเครื่องเปลี่ยนระหว่างตรวจสอบ');
    expect(storage.getItem(key)).toBe('[]');
  });

  it('masks payment numbers before sending a read-only import preview', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    const fetchPreview = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetchPreview);
    const local = await loadMode();
    await local.finance.savePaymentSources([{ id: 'card', name: 'Card', detail: '１２３４ ５６７８ ９０１２ ３４５６', kind: 'card', bankCode: 'KBANK' }]);
    const { previewLocalFinanceImport } = await import('../src/local/finance-inspection');
    const summary = await previewLocalFinanceImport();
    expect(summary.sources).toBe(1);
    const [url, options] = fetchPreview.mock.calls[0];
    expect(url).toBe('/api/finance/import/preview');
    const request = JSON.parse(options.body);
    expect(request.expectedUserId).toBe('aaaaaaaaaaaaaaaaaaaaaaaa');
    expect(request.data.paymentMethods[0].detail).toBe('•••• ３４５６');
    expect(options.body).not.toContain('１２３４ ５６７８ ９０１２ ３４５６');
    expect(storage.getItem('expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:payment-sources')).toContain('１２３４ ５６７８ ９０１２ ３４５６');

    await local.finance.savePaymentSources([{ id: 'card', name: 'Card', detail: 'CVV 123', kind: 'card', bankCode: 'KBANK' }]);
    await expect(previewLocalFinanceImport()).rejects.toThrow('รหัสความปลอดภัย');
    expect(fetchPreview).toHaveBeenCalledTimes(1);
  });

  it('rejects a stale server preview if local data changes during the request', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    await loadMode();
    let respond;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { respond = resolve; })));
    const { previewLocalFinanceImport } = await import('../src/local/finance-inspection');
    const preview = previewLocalFinanceImport();
    await vi.waitFor(() => expect(respond).toBeTypeOf('function'));
    storage.setItem('expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:transactions', '[]');
    respond(new Response('{}', { status: 201 }));
    await expect(preview).rejects.toThrow('ข้อมูลในเครื่องเปลี่ยนระหว่างตรวจสอบ');
  });

  it('explains a server import conflict without changing local data', async () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: 'Duplicate category name' }), { status: 409 },
    )));
    await loadMode();
    const { previewLocalFinanceImport } = await import('../src/local/finance-inspection');
    await expect(previewLocalFinanceImport()).rejects.toThrow('ชื่อหมวดหมู่ซ้ำ');
    expect(storage.getItem('expense-planner:user:aaaaaaaaaaaaaaaaaaaaaaaa:categories')).toBeNull();
  });

  it('explains when local data exceeds the import limit', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 413 })));
    await loadMode();
    const { previewLocalFinanceImport } = await import('../src/local/finance-inspection');
    await expect(previewLocalFinanceImport()).rejects.toThrow('เกิน 5 MB');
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
