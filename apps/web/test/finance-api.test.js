import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const USER = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const key = (name) => `expense-planner:user:${USER}:${name}`;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
let storage;
let fetchMock;

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: vi.fn((name, value) => items.set(name, String(value))),
    removeItem: vi.fn((name) => items.delete(name)),
  };
}

beforeEach(async () => {
  vi.resetModules();
  storage = memoryStorage();
  fetchMock = vi.fn();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('fetch', fetchMock);
  const mode = await import('../src/local/mode');
  mode.setStorageUser(USER);
  storage.setItem('expense-planner:active-user', USER);
});
afterEach(() => vi.unstubAllGlobals());

describe('finance API client', () => {
  const debt = {
    id: 'debt/1', name: 'Loan', kind: 'loan', outstandingSatang: 900, totalSatang: 1000, minPaymentSatang: 100,
    dueDate: '2026-12-31', lastPaidDate: '2026-11-30', bankCode: 'KBANK', annualInterestRateBps: 0, interestMethod: 'reducing',
  };

  it('sends the version the user saw and never sends server-owned fields', async () => {
    const api = await import('../src/lib/finance-api');
    fetchMock.mockImplementation(async () => json({ data: debt, version: 4 }));
    expect(await api.saveDebt({ ...debt, version: 3 }, 3)).toEqual({ ...debt, version: 4 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/finance/debts/debt%2F1');
    expect(options.method).toBe('PUT');
    expect(options.headers['If-Match']).toBe('"3"');
    expect(Object.keys(JSON.parse(options.body))).not.toEqual(expect.arrayContaining(['id']));
    expect(options.body).not.toMatch(/version|lastPaidDate/);

    await api.saveDebt(debt);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/finance/debts');
    expect(fetchMock.mock.calls[1][1].headers['If-Match']).toBeUndefined();
  });

  it('shares reads until any write is attempted, including a failed one', async () => {
    const api = await import('../src/lib/finance-api');
    fetchMock.mockImplementation(async (_url, { method }) => method === 'GET' ? json([]) : json({}, 500));
    await Promise.all([api.fetchTransactions(), api.fetchTransactions()]);
    await api.fetchTransactions();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(api.createCategory('x', 'income')).rejects.toThrow('HTTP 500');
    await api.fetchTransactions();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('records every missed auto-pay or card cycle once, and one failing item does not block the rest', async () => {
    const api = await import('../src/lib/finance-api');
    const item = (id, nextDueDate, autoPay = true, paymentMethodId) =>
      ({ id, name: id, amountSatang: 100, cycle: 'monthly', nextDueDate, autoPay, paymentMethodId });
    const paidDates = [];
    fetchMock.mockImplementation(async (url, { method, body }) => {
      if (url.includes('payment-methods')) {
        return json([{ data: { id: 'visa', name: 'Visa', kind: 'card', bankCode: 'KBANK' }, version: 0 }]);
      }
      if (method === 'GET') {
        return json([item('broken', '2026-01-05'), item('late', '2026-01-05'), item('manual', '2026-01-05', false),
          item('oncard', '2026-02-05', false, 'visa')].map((data) => ({ data, version: 0 })));
      }
      if (url.includes('broken')) return json({}, 500);
      const { dueDate } = JSON.parse(body);
      paidDates.push(dueDate);
      return json({ recurring: { data: item('late', dueDate.replace(/-(\d\d)-/, (_, m) => `-0${Number(m) + 1}-`)), version: paidDates.length } });
    });
    const [first, second] = await Promise.all([api.recordAutoPayments('2026-02-05'), api.recordAutoPayments('2026-02-05')]);
    expect(paidDates).toEqual(['2026-01-05', '2026-02-05', '2026-02-05']);
    expect(first).toBe(second);
    expect(first.recorded).toBe(3);
    expect(first.error).toBeDefined();
  });

  it('does not reuse a failed read and rejects malformed data', async () => {
    const api = await import('../src/lib/finance-api');
    fetchMock.mockResolvedValueOnce(json({}, 401)).mockResolvedValueOnce(json([{ data: debt }]));
    await expect(api.fetchDebts()).rejects.toThrow('เข้าสู่ระบบใหม่');
    await expect(api.fetchDebts()).rejects.toThrow('ไม่ถูกต้อง');
  });

  it('explains conflicts and unknown outcomes without claiming success', async () => {
    const api = await import('../src/lib/finance-api');
    fetchMock.mockResolvedValueOnce(json({ message: 'Record changed; reload and try again' }, 409));
    await expect(api.payDebt({ ...debt, version: 1 }, { amountSatang: 100 })).rejects.toThrow('ถูกแก้ไขจากที่อื่น');
    fetchMock.mockRejectedValueOnce(new TypeError('network'));
    await expect(api.payDebt({ ...debt, version: 1 }, { amountSatang: 100 })).rejects.toThrow('ตรวจสอบรายการก่อนลองใหม่');
  });

  it('stops before any request when another tab switched accounts', async () => {
    const api = await import('../src/lib/finance-api');
    fetchMock.mockImplementation(async () => json([]));
    await api.fetchTransactions();
    storage.setItem('expense-planner:active-user', 'bbbbbbbbbbbbbbbbbbbbbbbb');
    await expect(api.fetchTransactions()).rejects.toThrow('บัญชีเปลี่ยนไป');
    await expect(api.saveBudgetCycle(1)).rejects.toThrow('บัญชีเปลี่ยนไป');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('masks full card numbers and refuses security codes', async () => {
    const api = await import('../src/lib/finance-api');
    const method = { id: 'm', name: 'KBANK 1234567890', detail: '１２３４ ５６７８ ９０１２ ３４５６', kind: 'card', bankCode: 'KBANK' };
    fetchMock.mockImplementation(async (_url, { body }) => json({ data: { ...JSON.parse(body), id: 'm' }, version: 0 }));
    expect(await api.savePaymentMethod(method)).toMatchObject({ name: 'KBANK ••••••7890', detail: '•••• ３４５６' });
    await expect(api.savePaymentMethod({ ...method, detail: 'CVV 123' })).rejects.toThrow('รหัสความปลอดภัย');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('importing browser data', () => {
  function seed() {
    storage.setItem(key('payment-sources'), JSON.stringify([{ id: 'card', name: 'Card', detail: '1234567890123456', kind: 'card', bankCode: 'KBANK' }]));
    storage.setItem(key('recurring-v2'), JSON.stringify([
      { id: 'a', name: 'A', amountSatang: 100, cycle: 'monthly', nextDueDate: '2026-12-31', autoPay: true, paymentMethodId: 'card' },
      { id: 'b', name: 'B', amountSatang: 100, cycle: 'monthly', nextDueDate: '2026-12-31', autoPay: true, paymentMethodId: 'deleted' },
    ]));
    storage.setItem(key('profile-settings'), '125000');
    storage.setItem.mockClear();
  }

  it('previews masked data, then imports it only after confirmation, keeping the originals', async () => {
    seed();
    fetchMock.mockImplementation(async () => json({}, 201));
    const local = await import('../src/local/finance-import');
    expect(local.hasLocalFinance()).toBe(true);
    const preview = await local.previewLocalFinanceImport();
    expect(preview.missingMethods).toBe(1);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/finance/import/preview']);

    await local.importLocalFinance(preview);
    const [url, options] = fetchMock.mock.calls[1];
    const body = JSON.parse(options.body);
    expect(url).toBe('/api/finance/import');
    expect(body).toMatchObject({ confirm: true, expectedUserId: USER });
    expect(body.data.paymentMethods[0].detail).toBe('•••• 3456');
    expect(body.data.profileSettings).toEqual({ monthlyIncomeSatang: 125000 });
    expect(body.data.recurringItems.map((item) => item.paymentMethodId)).toEqual(['card', undefined]);
    expect(body.data.categories.length).toBeGreaterThan(0);
    expect(options.body).not.toContain('1234567890123456');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
    expect(storage.getItem(key('payment-sources'))).toContain('1234567890123456');
  });

  it('stops when browser data changes during or after the preview', async () => {
    seed();
    const local = await import('../src/local/finance-import');
    fetchMock.mockImplementationOnce(async () => {
      storage.setItem(key('transactions'), '[]');
      return json({}, 201);
    });
    await expect(local.previewLocalFinanceImport()).rejects.toThrow('เปลี่ยนระหว่างตรวจสอบ');
    fetchMock.mockImplementation(async () => json({}, 201));
    const preview = await local.previewLocalFinanceImport();
    storage.setItem(key('profile-settings'), '1');
    await expect(local.importLocalFinance(preview)).rejects.toThrow('เปลี่ยนหลังตรวจสอบ');
    expect(fetchMock.mock.calls.every(([url]) => url.endsWith('/preview'))).toBe(true);
  });

  it('adds only the old default subcategories that legacy data still uses', async () => {
    storage.setItem(key('transactions'), JSON.stringify([
      { id: 't1', name: 'Latte', category: 'อาหาร', subcategory: 'กาแฟ', date: '2026-01-02', amountSatang: -100 },
    ]));
    fetchMock.mockImplementation(async () => json({}, 201));
    const local = await import('../src/local/finance-import');
    await local.previewLocalFinanceImport();
    const { categories } = JSON.parse(fetchMock.mock.calls[0][1].body).data;
    expect(categories.filter((category) => category.parent).map((category) => category.name)).toEqual(['กาแฟ']);
  });

  it('stops on damaged, conflicting or oversized data', async () => {
    const local = await import('../src/local/finance-import');
    expect(local.hasLocalFinance()).toBe(false);
    storage.setItem(key('debts'), 'broken');
    await expect(local.previewLocalFinanceImport()).rejects.toThrow('เสียหาย');
    storage.setItem(key('debts'), '[{}]');
    await expect(local.previewLocalFinanceImport()).rejects.toThrow('ไม่ถูกต้อง');
    expect(fetchMock).not.toHaveBeenCalled();
    storage.setItem(key('debts'), '[]');
    fetchMock.mockResolvedValueOnce(json({ message: 'Duplicate category name' }, 409)).mockResolvedValueOnce(new Response('', { status: 413 }));
    await expect(local.previewLocalFinanceImport()).rejects.toThrow('ชื่อหมวดหมู่ซ้ำ');
    await expect(local.previewLocalFinanceImport()).rejects.toThrow('ขนาดใหญ่เกิน');
  });
});
