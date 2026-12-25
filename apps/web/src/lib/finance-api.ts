import {
  BudgetSchema, CategorySchema, DebtSchema, InvestmentPlanSchema, PaymentMethodSchema, PaymentRecordSchema,
  BudgetCycleSchema, RecurringItemSchema, StatementSchema, TransactionSchema,
} from '@expense-planner/shared';
import type {
  Budget, BudgetCycle, Category, Debt, DebtPaymentInput, InvestmentPlan, PaymentMethod, PaymentRecord,
  RecurringItem, Statement, Transaction,
} from '@expense-planner/shared';
import { getStorageUser } from '../local/mode';
import { maskPaymentMethod } from './finance';

/** ข้อมูลพร้อม version ที่ผู้ใช้เห็น — ส่งกลับตอนแก้/ลบเพื่อไม่เขียนทับการแก้ไขจากที่อื่น */
export type Stored<T> = T & { version: number };
type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

const MESSAGES: Record<string, string> = {
  'Record changed; reload and try again': 'ข้อมูลนี้ถูกแก้ไขจากที่อื่นแล้ว กรุณาปิดฟอร์มแล้วเปิดใหม่เพื่อดูข้อมูลล่าสุด',
  'Record already exists': 'มีข้อมูลนี้อยู่แล้ว',
  'Account changed; reload and try again': 'บัญชีเปลี่ยนไป กรุณาโหลดหน้าใหม่',
  'Payment method is used by a recurring item': 'มีรายการประจำใช้วิธีจ่ายนี้อยู่ กรุณาเปลี่ยนวิธีจ่ายของรายการนั้นก่อน',
  'This period was already paid or superseded': 'รอบนี้ชำระแล้วหรือผ่านไปแล้ว',
  'Date does not match the recurring cycle': 'วันที่ไม่ตรงกับรอบของรายการ',
  'Subcategory budgets exceed the parent budget': 'งบหมวดย่อยรวมกันเกินงบหมวดหลัก',
  'Budget is below its subcategory budgets': 'งบหมวดหลักต่ำกว่าผลรวมงบหมวดย่อย',
  'Invalid debt payment': 'ยอดชำระไม่ถูกต้องสำหรับยอดหนี้ปัจจุบัน',
  'Invalid investment total': 'ยอดลงทุนรวมไม่ถูกต้องหรือมากเกินช่วงที่รองรับ',
  'Category not found': 'ไม่พบหมวดหมู่ที่เลือก',
  'Subcategory not found': 'ไม่พบหมวดย่อยที่เลือก',
  'Payment method not found': 'ไม่พบวิธีจ่ายที่เลือก',
  'Debt not found': 'ไม่พบหนี้ที่เลือก',
  'Finance data was already imported': 'บัญชีนี้นำเข้าข้อมูลแล้ว กรุณาโหลดหน้าใหม่',
  'Finance data already exists; import stopped': 'บัญชีนี้มีข้อมูลในระบบแล้ว กรุณาโหลดหน้าใหม่',
  'Duplicate import ID': 'ข้อมูลเดิมมีรหัสรายการซ้ำ',
  'Duplicate category name': 'ข้อมูลเดิมมีชื่อหมวดหมู่ซ้ำ',
  'Duplicate budget': 'ข้อมูลเดิมมีงบสำหรับหมวดเดียวกันซ้ำ',
  'Duplicate statement period': 'ข้อมูลเดิมมีใบแจ้งยอดรอบเดียวกันซ้ำ',
  'Invalid parent category': 'ข้อมูลเดิมมีหมวดหลักของหมวดย่อยไม่ถูกต้อง',
  'Budget category not found': 'ข้อมูลเดิมมีงบที่ไม่พบหมวดรายจ่าย',
  'Expense category not found': 'ข้อมูลเดิมมีหนี้หรือรายการประจำที่ไม่พบหมวดหลักรายจ่าย',
  'Statement debt not found': 'ข้อมูลเดิมมีใบแจ้งยอดที่ไม่พบหนี้',
  'Transaction category not found': 'ข้อมูลเดิมมีรายการที่ไม่พบหมวดหลักที่ตรงกับประเภทรายการ',
  'Transaction subcategory not found': 'ข้อมูลเดิมมีรายการที่ไม่พบหมวดย่อย',
  'Investment plan not found': 'ข้อมูลเดิมมีรายการลงทุนที่ไม่พบแผนลงทุน',
  'Payment transaction does not match': 'ข้อมูลชำระและรายจ่ายที่เชื่อมกันไม่ตรงกัน',
};

function failureMessage(status: number, body: unknown) {
  const message = body && typeof body === 'object' && 'message' in body ? body.message : undefined;
  if (typeof message === 'string' && Object.hasOwn(MESSAGES, message)) return MESSAGES[message];
  if (status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่';
  if (status === 404) return 'ไม่พบข้อมูลนี้แล้ว อาจถูกลบจากที่อื่น';
  if (status === 409) return 'ข้อมูลขัดแย้งกับข้อมูลในระบบ กรุณาโหลดหน้าใหม่';
  if (status === 413) return 'ข้อมูลมีขนาดใหญ่เกินที่ระบบรองรับ';
  if (status === 503) return 'ฐานข้อมูลยังไม่รองรับการบันทึกส่วนนี้ (ต้องเป็น MongoDB replica set)';
  if (status === 400) return 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
  return `ระบบขัดข้อง (HTTP ${status}) กรุณาตรวจสอบรายการก่อนลองใหม่`;
}

// ponytail: 30s in-memory GET cache shared by tabs and pages -> query library if live sync across devices is needed.
const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

export async function financeRequest(
  path: string,
  { method = 'GET', body, version }: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: object; version?: number } = {},
): Promise<unknown> {
  getStorageUser(); // refuses to continue when another tab switched accounts
  let response: Response;
  try {
    response = await fetch(`/api/finance/${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(version === undefined ? {} : { 'If-Match': `"${version}"` }),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new Error(method === 'GET'
      ? 'เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่'
      : 'การเชื่อมต่อขาดระหว่างบันทึก กรุณาตรวจสอบรายการก่อนลองใหม่');
  } finally {
    // A failed write may still have reached the server, so never keep earlier reads.
    if (method !== 'GET') cache.clear();
  }
  if (!response.ok) throw new Error(failureMessage(response.status, await response.json().catch(() => null)));
  return response.json();
}

function read(path: string): Promise<unknown> {
  getStorageUser();
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = financeRequest(path);
  cache.set(path, { at: Date.now(), value });
  value.catch(() => { if (cache.get(path)?.value === value) cache.delete(path); });
  return value;
}

function parse<T>(schema: Schema<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error('ข้อมูลที่ได้รับจากระบบไม่ถูกต้อง');
  return parsed.data;
}

function stored<T>(schema: Schema<T>, value: unknown): Stored<T> {
  const { data, version } = (value ?? {}) as { data?: unknown; version?: unknown };
  if (typeof version !== 'number' || !Number.isSafeInteger(version)) throw new Error('ข้อมูลที่ได้รับจากระบบไม่ถูกต้อง');
  return { ...parse(schema, data), version };
}

async function list<T>(path: string, item: (value: unknown) => T): Promise<T[]> {
  const values = await read(path);
  if (!Array.isArray(values)) throw new Error('ข้อมูลที่ได้รับจากระบบไม่ถูกต้อง');
  return values.map(item);
}

/** ค่าที่ระบบเป็นผู้กำหนด ห้ามส่งกลับไป */
const SERVER_FIELDS = ['id', 'version', 'lastPaidDate'];

/** ไม่มี version = สร้างใหม่, มี version = แก้รายการเดิม */
async function save<T extends { id: string }>(path: string, schema: Schema<T>, item: T, version?: number) {
  const body = Object.fromEntries(Object.entries(item).filter(([key]) => !SERVER_FIELDS.includes(key)));
  return stored(schema, version === undefined
    ? await financeRequest(path, { method: 'POST', body })
    : await financeRequest(`${path}/${encodeURIComponent(item.id)}`, { method: 'PUT', body, version }));
}

const remove = (path: string, item: Stored<{ id: string }>) =>
  financeRequest(`${path}/${encodeURIComponent(item.id)}`, { method: 'DELETE', version: item.version });

export const fetchCategories = () => list('categories', (value) => parse<Category>(CategorySchema, value));
export const createExpenseCategory = async (name: string) =>
  parse<Category>(CategorySchema, await financeRequest('categories', { method: 'POST', body: { name, kind: 'expense' } }));

export const fetchTransactions = () => list('transactions', (value) => parse<Transaction>(TransactionSchema, value));
/** editable = false คือรายการจากการชำระ/ลงทุน แก้ได้แค่หมวดหมู่ */
export type TransactionRow = Stored<Transaction> & { editable: boolean };
export const fetchTransactionRows = () => list('transactions?withVersion=true', (value): TransactionRow => ({
  ...stored<Transaction>(TransactionSchema, value),
  editable: (value as { editable?: unknown }).editable === true,
}));
export const updateTransaction = ({ id, name, category, subcategory, date, amountSatang }: Transaction, version: number) =>
  financeRequest(`transactions/${encodeURIComponent(id)}`, { method: 'PUT', body: { name, category, subcategory, date, amountSatang }, version });
export const deleteTransaction = (item: TransactionRow) => remove('transactions', item);
export async function createTransaction({ name, category, subcategory, date, amountSatang }: Transaction) {
  return parse<Transaction>(TransactionSchema, await financeRequest('transactions', {
    method: 'POST', body: { name, category, subcategory, date, amountSatang },
  }));
}

/** ไม่ระบุ periodStart = รอบปัจจุบัน — เขียนได้เฉพาะรอบปัจจุบันเท่านั้น */
export const fetchBudgets = (periodStart?: string) => list(
  periodStart ? `budgets?periodStart=${encodeURIComponent(periodStart)}` : 'budgets',
  (value) => stored<Budget>(BudgetSchema, value),
);
export async function saveBudget({ category, limitSatang }: Budget, version?: number) {
  const body = { category, limitSatang };
  return stored<Budget>(BudgetSchema, version === undefined
    ? await financeRequest('budgets', { method: 'POST', body })
    : await financeRequest(`budgets/${encodeURIComponent(category)}`, { method: 'PUT', body, version }));
}
export const deleteBudget = ({ category, version }: Stored<Budget>) =>
  financeRequest(`budgets/${encodeURIComponent(category)}`, { method: 'DELETE', version });

/** null = ยังไม่เคยตั้งวันเงินเดือนเข้า */
export async function fetchBudgetCycle() {
  const value = await read('budget-cycle');
  return (value as { data?: unknown } | null)?.data === null ? null : stored<BudgetCycle>(BudgetCycleSchema, value);
}
export const saveBudgetCycle = async (startDay: number, version?: number) =>
  stored<BudgetCycle>(BudgetCycleSchema, await financeRequest('budget-cycle', {
    method: version === undefined ? 'POST' : 'PUT', body: { startDay }, version,
  }));

export const fetchPaymentMethods = () => list('payment-methods', (value) => stored<PaymentMethod>(PaymentMethodSchema, value));
export const savePaymentMethod = async (method: PaymentMethod, version?: number) =>
  save('payment-methods', PaymentMethodSchema as Schema<PaymentMethod>, maskPaymentMethod(method), version);
export const deletePaymentMethod = (method: Stored<PaymentMethod>) => remove('payment-methods', method);

export const fetchRecurring = () => list('recurring-items', (value) => stored<RecurringItem>(RecurringItemSchema, value));
export const saveRecurring = (item: RecurringItem, version?: number) =>
  save('recurring-items', RecurringItemSchema as Schema<RecurringItem>, item, version);
export const deleteRecurring = (item: Stored<RecurringItem>) => remove('recurring-items', item);
export async function payRecurring(item: Stored<RecurringItem>, dueDate: string) {
  const result = await financeRequest(`recurring-items/${encodeURIComponent(item.id)}/payments`, {
    method: 'POST', body: { dueDate }, version: item.version,
  }) as { recurring?: unknown };
  return stored<RecurringItem>(RecurringItemSchema, result.recurring);
}

export const fetchDebts = () => list('debts', (value) => stored<Debt>(DebtSchema as Schema<Debt>, value));
export const saveDebt = (debt: Debt, version?: number) => save('debts', DebtSchema as Schema<Debt>, debt, version);
export async function payDebt(debt: Stored<Debt>, input: DebtPaymentInput) {
  const result = await financeRequest(`debts/${encodeURIComponent(debt.id)}/payments`, {
    method: 'POST', body: input, version: debt.version,
  }) as { debt?: unknown; payment?: unknown };
  return {
    debt: stored<Debt>(DebtSchema as Schema<Debt>, result.debt),
    payment: parse<PaymentRecord>(PaymentRecordSchema, result.payment),
  };
}

export const fetchStatements = () => list('statements', (value) => stored<Statement>(StatementSchema as Schema<Statement>, value));
export const saveStatement = (statement: Statement, version?: number) =>
  save('statements', StatementSchema as Schema<Statement>, statement, version);
export const deleteStatement = (statement: Stored<Statement>) => remove('statements', statement);

export const fetchInvestmentPlans = () => list('investment-plans', (value) => stored<InvestmentPlan>(InvestmentPlanSchema, value));
export const saveInvestmentPlan = (plan: InvestmentPlan, version?: number) =>
  save('investment-plans', InvestmentPlanSchema as Schema<InvestmentPlan>, plan, version);
export const deleteInvestmentPlan = (plan: Stored<InvestmentPlan>) => remove('investment-plans', plan);
export async function contributeToPlan(plan: Stored<InvestmentPlan>, input: { date: string; amountSatang: number }) {
  const result = await financeRequest(`investment-plans/${encodeURIComponent(plan.id)}/contributions`, {
    method: 'POST', body: input, version: plan.version,
  }) as { plan?: unknown; transaction?: unknown };
  return {
    plan: stored<InvestmentPlan>(InvestmentPlanSchema, result.plan),
    transaction: parse<Transaction>(TransactionSchema, result.transaction),
  };
}

export const fetchPayments = () => list('payments', (value) => parse<PaymentRecord>(PaymentRecordSchema, value));

export async function fetchNeedsSetup(): Promise<boolean> {
  const status = await financeRequest('import/status') as { needsSetup?: unknown };
  if (typeof status?.needsSetup !== 'boolean') throw new Error('ข้อมูลที่ได้รับจากระบบไม่ถูกต้อง');
  return status.needsSetup;
}
export const startFresh = () =>
  financeRequest('import/start-fresh', { method: 'POST', body: { confirm: true, expectedUserId: getStorageUser() } });
