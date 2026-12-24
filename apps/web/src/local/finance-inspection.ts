import { BUDGETS_STORAGE_KEY, loadBudgets } from './budget';
import type { FinanceImport, PaymentMethod } from '@expense-planner/shared';
import { CATEGORIES_STORAGE_KEY, DEBTS_STORAGE_KEY, SOURCES_STORAGE_KEY, loadCategories, loadDebts, loadPaymentSources } from './finance';
import { INVESTMENTS_STORAGE_KEY, loadInvestmentPlans } from './investments';
import { getStorageUser, storageKey } from './mode';
import { PAYMENTS_STORAGE_KEY, loadPayments } from './payments';
import { PROFILE_SETTINGS_STORAGE_KEY, loadMonthlyIncomeSatang } from './profile-settings';
import { RECURRING_STORAGE_KEY, loadRecurring } from './recurring';
import { STATEMENTS_STORAGE_KEY, loadStatements } from './statements';
import { TRANSACTIONS_STORAGE_KEY, loadTransactions } from './transactions';

const KEYS = [
  CATEGORIES_STORAGE_KEY, SOURCES_STORAGE_KEY, TRANSACTIONS_STORAGE_KEY, BUDGETS_STORAGE_KEY,
  PROFILE_SETTINGS_STORAGE_KEY, RECURRING_STORAGE_KEY, DEBTS_STORAGE_KEY, STATEMENTS_STORAGE_KEY,
  INVESTMENTS_STORAGE_KEY, PAYMENTS_STORAGE_KEY,
];

async function readLocalFinance() {
  const expectedUserId = getStorageUser();
  const keys = KEYS.map(storageKey);
  const before = keys.map((key) => localStorage.getItem(key));
  const [categories, sources, transactions, budgets, income, recurring, debts, statements, investments, payments] = await Promise.all([
    loadCategories(), loadPaymentSources(), loadTransactions(), loadBudgets(), loadMonthlyIncomeSatang(),
    loadRecurring(), loadDebts(), loadStatements(), loadInvestmentPlans(), loadPayments(),
  ]);
  if (getStorageUser() !== expectedUserId || KEYS.some((key, index) => storageKey(key) !== keys[index] || localStorage.getItem(keys[index]) !== before[index])) {
    throw new Error('ข้อมูลในเครื่องเปลี่ยนระหว่างตรวจสอบ กรุณาตรวจสอบอีกครั้ง');
  }
  const data: FinanceImport = {
    categories, paymentMethods: sources, transactions, budgets,
    profileSettings: income === null ? null : { monthlyIncomeSatang: income },
    recurringItems: recurring, debts, statements, investmentPlans: investments, payments,
  };
  return { expectedUserId, data, defaultCategories: before[0] === null, keys, before };
}

function summarize(data: FinanceImport, defaultCategories: boolean) {
  return {
    categories: data.categories.length,
    defaultCategories,
    sources: data.paymentMethods.length,
    transactions: data.transactions.length,
    budgets: data.budgets.length,
    income: data.profileSettings !== null,
    recurring: data.recurringItems.length,
    debts: data.debts.length,
    statements: data.statements.length,
    investments: data.investmentPlans.length,
    payments: data.payments.length,
  };
}

export async function inspectLocalFinance() {
  const { data, defaultCategories } = await readLocalFinance();
  return summarize(data, defaultCategories);
}

function maskPaymentMethod(method: PaymentMethod): PaymentMethod {
  const securityCode = /cvv|cvc|security code|รหัสหลังบัตร/i;
  for (const value of [method.name, method.detail, method.bankCode ?? '']) {
    if (securityCode.test(value)) throw new Error('วิธีจ่ายมีข้อมูลรหัสความปลอดภัย กรุณาแก้ไขก่อนตรวจสอบ');
  }
  if ([method.name, method.bankCode ?? ''].some((value) => (value.match(/\p{Decimal_Number}/gu) ?? []).length > 4)) {
    throw new Error('ชื่อหรือผู้ให้บริการวิธีจ่ายมีเลขมากเกินไป กรุณาแก้ไขก่อนตรวจสอบ');
  }
  const digits = method.detail.match(/\p{Decimal_Number}/gu) ?? [];
  return { ...method, detail: digits.length > 4 ? `•••• ${digits.slice(-4).join('')}` : method.detail };
}

export async function previewLocalFinanceImport() {
  const { expectedUserId, data, defaultCategories, keys, before } = await readLocalFinance();
  const safeData = { ...data, paymentMethods: data.paymentMethods.map(maskPaymentMethod) };
  const response = await fetch('/api/finance/import/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedUserId, data: safeData }),
    cache: 'no-store',
  });
  if (getStorageUser() !== expectedUserId || KEYS.some((key, index) => storageKey(key) !== keys[index] || localStorage.getItem(keys[index]) !== before[index])) {
    throw new Error('ข้อมูลในเครื่องเปลี่ยนระหว่างตรวจสอบ กรุณาตรวจสอบอีกครั้ง');
  }
  if (!response.ok) {
    if (response.status === 409) {
      const body: unknown = await response.json();
      const message = body && typeof body === 'object' && 'message' in body ? body.message : undefined;
      const reasons: Record<string, string> = {
        'Account changed; reload and try again': 'บัญชีเปลี่ยนไป กรุณาโหลดหน้าใหม่',
        'Finance data was already imported': 'บัญชีนี้นำเข้าข้อมูลแล้ว',
        'Finance data already exists; import stopped': 'บัญชีนี้มีข้อมูลในระบบแล้ว จึงหยุดการนำเข้า',
        'Duplicate import ID': 'ข้อมูลในเครื่องมีรหัสรายการซ้ำ',
        'Duplicate category name': 'ข้อมูลในเครื่องมีชื่อหมวดหมู่ซ้ำ',
        'Duplicate budget': 'ข้อมูลในเครื่องมีงบสำหรับหมวดเดียวกันซ้ำ',
        'Duplicate statement period': 'ข้อมูลในเครื่องมีใบแจ้งยอดรอบเดียวกันซ้ำ',
        'Invalid parent category': 'ข้อมูลในเครื่องมีหมวดหลักของหมวดย่อยไม่ถูกต้อง',
        'Budget category not found': 'ข้อมูลในเครื่องมีงบที่ไม่พบหมวดรายจ่าย',
        'Expense category not found': 'ข้อมูลในเครื่องมีหนี้หรือรายการประจำที่ไม่พบหมวดหลักรายจ่าย',
        'Payment method not found': 'ข้อมูลในเครื่องมีรายการประจำที่ไม่พบวิธีจ่าย',
        'Statement debt not found': 'ข้อมูลในเครื่องมีใบแจ้งยอดที่ไม่พบหนี้',
        'Transaction category not found': 'ข้อมูลในเครื่องมีรายการที่ไม่พบหมวดหลักที่ตรงกับประเภทรายการ',
        'Transaction subcategory not found': 'ข้อมูลในเครื่องมีรายการที่ไม่พบหมวดย่อย',
        'Investment plan not found': 'ข้อมูลในเครื่องมีรายการลงทุนที่ไม่พบแผนลงทุน',
        'Payment transaction does not match': 'ข้อมูลชำระและรายการรายจ่ายที่เชื่อมกันไม่ตรงกัน',
        'Invalid investment total': 'ยอดลงทุนในเครื่องไม่ถูกต้องหรือมากเกินช่วงที่รองรับ',
      };
      throw new Error(typeof message === 'string' && reasons[message] ? reasons[message] : 'ข้อมูลขัดแย้งกับระบบ ไม่สามารถนำเข้าได้');
    }
    if (response.status === 400) throw new Error('ข้อมูลในเครื่องไม่ผ่านการตรวจสอบ กรุณาตรวจสอบข้อมูลก่อนนำเข้า');
    if (response.status === 413) throw new Error('ข้อมูลในเครื่องมีขนาดเกิน 5 MB ไม่สามารถตรวจสอบได้');
    throw new Error(`ไม่สามารถตรวจข้อมูลกับระบบได้ (HTTP ${response.status})`);
  }
  return summarize(data, defaultCategories);
}
