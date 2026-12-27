import {
  BudgetSchema, CategorySchema, DebtSchema, InvestmentPlanSchema, PaymentMethodSchema, PaymentRecordSchema,
  BudgetCycleSchema, RecurringItemSchema, StatementSchema, TransactionSchema,
} from '@expense-planner/shared';
import type {
  Budget, BudgetCycle, Category, Debt, DebtPaymentInput, InvestmentPlan, PaymentMethod, PaymentRecord,
  RecurringItem, Statement, Transaction,
} from '@expense-planner/shared';
import { t } from '../i18n';
import { getStorageUser } from '../local/mode';
import { maskPaymentMethod } from './finance';

/** ข้อมูลพร้อม version ที่ผู้ใช้เห็น — ส่งกลับตอนแก้/ลบเพื่อไม่เขียนทับการแก้ไขจากที่อื่น */
export type Stored<T> = T & { version: number };
type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

const errorMessages = (): Record<string, string> => ({
  'Record changed; reload and try again': t('ข้อมูลนี้ถูกแก้ไขจากที่อื่นแล้ว กรุณาปิดฟอร์มแล้วเปิดใหม่เพื่อดูข้อมูลล่าสุด', 'This record was changed elsewhere. Close and reopen the form to see the latest data'),
  'Record already exists': t('มีข้อมูลนี้อยู่แล้ว', 'This record already exists'),
  'System category cannot be changed': t('หมวดนี้ระบบใช้งานอยู่ แก้ไขหรือลบไม่ได้', 'The app relies on this category, so it can’t be changed or deleted'),
  'Account changed; reload and try again': t('บัญชีเปลี่ยนไป กรุณาโหลดหน้าใหม่', 'The account has changed. Please reload the page'),
  'Payment method is used by a recurring item': t('มีรายการประจำใช้วิธีจ่ายนี้อยู่ กรุณาเปลี่ยนวิธีจ่ายของรายการนั้นก่อน', 'A recurring item uses this payment method. Change that item first'),
  'This period was already paid or superseded': t('รอบนี้ชำระแล้วหรือผ่านไปแล้ว', 'This period has already been paid or has passed'),
  'Date does not match the recurring cycle': t('วันที่ไม่ตรงกับรอบของรายการ', 'The date does not match the recurring cycle'),
  'Subcategory budgets exceed the parent budget': t('งบหมวดย่อยรวมกันเกินงบหมวดหลัก', 'Subcategory budgets exceed the category budget'),
  'Budget is below its subcategory budgets': t('งบหมวดหลักต่ำกว่าผลรวมงบหมวดย่อย', 'The category budget is below the total of its subcategory budgets'),
  'Invalid debt payment': t('ยอดชำระไม่ถูกต้องสำหรับยอดหนี้ปัจจุบัน', 'The payment amount is not valid for the current debt balance'),
  'Invalid investment total': t('ยอดลงทุนรวมไม่ถูกต้องหรือมากเกินช่วงที่รองรับ', 'The investment total is invalid or out of the supported range'),
  'Category not found': t('ไม่พบหมวดหมู่ที่เลือก', 'The selected category was not found'),
  'Subcategory not found': t('ไม่พบหมวดย่อยที่เลือก', 'The selected subcategory was not found'),
  'Payment method not found': t('ไม่พบวิธีจ่ายที่เลือก', 'The selected payment method was not found'),
  'Debt not found': t('ไม่พบหนี้ที่เลือก', 'The selected debt was not found'),
  'Card charge is already paid': t('รายการบัตรนี้ชำระแล้ว กรุณายกเลิกการชำระก่อนแก้ไข', 'This card charge is already paid. Cancel the payment first'),
  'Invalid payment date': t('วันที่ชำระต้องไม่ก่อนวันซื้อและไม่เกินวันนี้', 'The payment date cannot be before the purchase or after today'),
  'Finance data was already imported': t('บัญชีนี้นำเข้าข้อมูลแล้ว กรุณาโหลดหน้าใหม่', 'This account has already imported data. Please reload the page'),
  'Finance data already exists; import stopped': t('บัญชีนี้มีข้อมูลในระบบแล้ว กรุณาโหลดหน้าใหม่', 'This account already has data. Please reload the page'),
  'Duplicate import ID': t('ข้อมูลเดิมมีรหัสรายการซ้ำ', 'The old data has duplicate record IDs'),
  'Duplicate category name': t('ข้อมูลเดิมมีชื่อหมวดหมู่ซ้ำ', 'The old data has duplicate category names'),
  'Duplicate budget': t('ข้อมูลเดิมมีงบสำหรับหมวดเดียวกันซ้ำ', 'The old data has duplicate budgets for one category'),
  'Duplicate statement period': t('ข้อมูลเดิมมีใบแจ้งยอดรอบเดียวกันซ้ำ', 'The old data has duplicate statements for one period'),
  'Invalid parent category': t('ข้อมูลเดิมมีหมวดหลักของหมวดย่อยไม่ถูกต้อง', 'The old data has a subcategory with an invalid parent category'),
  'Budget category not found': t('ข้อมูลเดิมมีงบที่ไม่พบหมวดรายจ่าย', 'The old data has a budget with no matching expense category'),
  'Expense category not found': t('ข้อมูลเดิมมีหนี้หรือรายการประจำที่ไม่พบหมวดหลักรายจ่าย', 'The old data has a debt or recurring item with no matching expense category'),
  'Statement debt not found': t('ข้อมูลเดิมมีใบแจ้งยอดที่ไม่พบหนี้', 'The old data has a statement with no matching debt'),
  'Transaction category not found': t('ข้อมูลเดิมมีรายการที่ไม่พบหมวดหลักที่ตรงกับประเภทรายการ', 'The old data has a transaction with no category matching its type'),
  'Transaction subcategory not found': t('ข้อมูลเดิมมีรายการที่ไม่พบหมวดย่อย', 'The old data has a transaction with a missing subcategory'),
  'Investment plan not found': t('ข้อมูลเดิมมีรายการลงทุนที่ไม่พบแผนลงทุน', 'The old data has an investment with no matching plan'),
  'Payment transaction does not match': t('ข้อมูลชำระและรายจ่ายที่เชื่อมกันไม่ตรงกัน', 'A payment does not match its linked expense'),
});

function failureMessage(status: number, body: unknown) {
  const message = body && typeof body === 'object' && 'message' in body ? body.message : undefined;
  const known = errorMessages();
  if (typeof message === 'string' && Object.hasOwn(known, message)) return known[message];
  if (status === 401) return t('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'Your session has expired. Please sign in again');
  if (status === 404) return t('ไม่พบข้อมูลนี้แล้ว อาจถูกลบจากที่อื่น', 'This record was not found. It may have been deleted elsewhere');
  if (status === 409) return t('ข้อมูลขัดแย้งกับข้อมูลในระบบ กรุณาโหลดหน้าใหม่', 'This conflicts with saved data. Please reload the page');
  if (status === 413) return t('ข้อมูลมีขนาดใหญ่เกินที่ระบบรองรับ', 'The data is too large');
  if (status === 503) return t('ฐานข้อมูลยังไม่รองรับการบันทึกส่วนนี้ (ต้องเป็น MongoDB replica set)', 'The database cannot save this yet (a MongoDB replica set is required)');
  if (status === 400) return t('ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง', 'Invalid data. Please check and try again');
  return t(`ระบบขัดข้อง (HTTP ${status}) กรุณาตรวจสอบรายการก่อนลองใหม่`, `Something went wrong (HTTP ${status}). Check your records before trying again`);
}

const invalidResponse = () => new Error(t('ข้อมูลที่ได้รับจากระบบไม่ถูกต้อง', 'The server returned invalid data'));

// ponytail: 10-minute in-memory GET cache shared by section tabs and pages; writes here clear it, but writes from
// other devices or browser tabs show up late -> query library if live sync is needed.
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();
export const FINANCE_CHANGED = 'finance-changed';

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
      ? t('เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่', 'Could not connect. Please try again')
      : t('การเชื่อมต่อขาดระหว่างบันทึก กรุณาตรวจสอบรายการก่อนลองใหม่', 'The connection dropped while saving. Check your records before trying again'));
  } finally {
    // A failed write may still have reached the server, so never keep earlier reads.
    if (method !== 'GET') {
      cache.clear();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(FINANCE_CHANGED));
    }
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
  if (!parsed.success) throw invalidResponse();
  return parsed.data;
}

function stored<T>(schema: Schema<T>, value: unknown): Stored<T> {
  const { data, version } = (value ?? {}) as { data?: unknown; version?: unknown };
  if (typeof version !== 'number' || !Number.isSafeInteger(version)) throw invalidResponse();
  return { ...parse(schema, data), version };
}

async function list<T>(path: string, item: (value: unknown) => T): Promise<T[]> {
  const values = await read(path);
  if (!Array.isArray(values)) throw invalidResponse();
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
export const createCategory = async (name: string, kind: Category['kind'], parent?: string) =>
  parse<Category>(CategorySchema, await financeRequest('categories', { method: 'POST', body: { name, kind, parent } }));
export const fetchCategoryRows = () =>
  list('categories?withVersion=true', (value) => stored<Category>(CategorySchema, value));
export const renameCategory = (item: Stored<Category>, name: string) =>
  financeRequest(`categories/${encodeURIComponent(item.id)}`, {
    method: 'PUT', body: { name, kind: item.kind, parent: item.parent }, version: item.version,
  });
export const deleteCategory = (item: Stored<Category>) => remove('categories', item);

export const fetchTransactions = () => list('transactions', (value) => parse<Transaction>(TransactionSchema, value));
/** editable = false คือรายการจากการชำระ/ลงทุน แก้ได้แค่หมวดหมู่ */
export type TransactionRow = Stored<Transaction> & { editable: boolean };
export const fetchTransactionRows = () => list('transactions?withVersion=true', (value): TransactionRow => ({
  ...stored<Transaction>(TransactionSchema, value),
  editable: (value as { editable?: unknown }).editable === true,
}));
const transactionBody = ({ name, category, subcategory, date, amountSatang, paymentKind, bankCode, paymentMethodId }: Transaction) =>
  ({ name, category, subcategory, date, amountSatang, paymentKind, bankCode, paymentMethodId });
export const updateTransaction = (transaction: Transaction, version: number) =>
  financeRequest(`transactions/${encodeURIComponent(transaction.id)}`, { method: 'PUT', body: transactionBody(transaction), version });
export const deleteTransaction = (item: TransactionRow) => remove('transactions', item);
export const payCardCharges = (charges: TransactionRow[], paidDate: string) => financeRequest('card-payments', {
  method: 'POST', body: { paidDate, items: charges.map(({ id, version }) => ({ id, version })) },
});
export const cancelCardPayment = (cardPaymentId: string) =>
  financeRequest(`card-payments/${encodeURIComponent(cardPaymentId)}`, { method: 'DELETE' });
export async function createTransaction(transaction: Transaction) {
  return parse<Transaction>(TransactionSchema, await financeRequest('transactions', {
    method: 'POST', body: transactionBody(transaction),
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

let autoPaying: Promise<{ recorded: number; error?: unknown }> | undefined;

// ponytail: runs when the app is opened -> API scheduled job if it must record while nobody opens it
/** บันทึกรายจ่ายของรายการตัดอัตโนมัติและรายการบัตรเครดิตที่ถึงกำหนดแล้ว รวมรอบที่ค้าง — เรียกซ้อนกันได้ผลชุดเดียว */
export function recordAutoPayments(today: string) {
  return autoPaying ??= (async () => {
    let recorded = 0;
    let failure: unknown;
    const [items, methods] = await Promise.all([fetchRecurring(), fetchPaymentMethods()]);
    const cards = new Set(methods.filter((method) => method.kind === 'card').map((method) => method.id));
    for (let item of items) {
      // รายการหนึ่งบันทึกไม่ได้ ต้องไม่ขวางรายการอื่น
      try {
        while ((item.autoPay || cards.has(item.paymentMethodId ?? '')) && item.nextDueDate <= today) {
          item = await payRecurring(item, item.nextDueDate);
          recorded++;
        }
      } catch (error) {
        failure = error;
      }
    }
    return { recorded, error: failure };
  })().finally(() => { autoPaying = undefined; });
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
  if (typeof status?.needsSetup !== 'boolean') throw invalidResponse();
  return status.needsSetup;
}
export const startFresh = () =>
  financeRequest('import/start-fresh', { method: 'POST', body: { confirm: true, expectedUserId: getStorageUser() } });
