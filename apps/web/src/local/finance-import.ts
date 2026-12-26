// ข้อมูลเดิมในเบราว์เซอร์: อ่านเพื่อนำเข้าระบบครั้งเดียวเท่านั้น ห้ามแก้หรือลบต้นฉบับ
import { DEFAULT_CATEGORIES, FinanceImportSchema, LEGACY_SUBCATEGORIES } from '@expense-planner/shared';
import type { FinanceImport } from '@expense-planner/shared';
import { t } from '../i18n';
import { maskPaymentMethod } from '../lib/finance';
import { financeRequest } from '../lib/finance-api';
import { getStorageUser, storageKey } from './mode';

const KEYS: Record<keyof FinanceImport, string> = {
  categories: 'expense-planner:categories',
  paymentMethods: 'expense-planner:payment-sources',
  transactions: 'expense-planner:transactions',
  budgets: 'expense-planner:budgets-v2',
  profileSettings: 'expense-planner:profile-settings',
  recurringItems: 'expense-planner:recurring-v2',
  debts: 'expense-planner:debts',
  statements: 'expense-planner:statements-v1',
  investmentPlans: 'expense-planner:investments',
  payments: 'expense-planner:payments',
};

/** ข้อความดิบของทุกชุดข้อมูล — ใช้ยืนยันว่าสิ่งที่นำเข้าคือสิ่งที่ผู้ใช้เพิ่งตรวจ */
const snapshot = () => JSON.stringify(Object.values(KEYS).map((key) => localStorage.getItem(storageKey(key))));

export const hasLocalFinance = () => Object.values(KEYS).some((key) => localStorage.getItem(storageKey(key)) !== null);

function readLocalFinance() {
  const raw = Object.fromEntries(Object.entries(KEYS).map(([name, key]) => {
    const text = localStorage.getItem(storageKey(key));
    if (text === null) return [name, name === 'categories' ? DEFAULT_CATEGORIES : name === 'profileSettings' ? null : []];
    try {
      const value: unknown = JSON.parse(text);
      return [name, name === 'profileSettings' ? { monthlyIncomeSatang: value } : value];
    } catch {
      throw new Error(t('ข้อมูลเดิมในเบราว์เซอร์เสียหาย จึงหยุดการนำเข้า', 'The old data in this browser is damaged, so the import was stopped'));
    }
  }));
  const parsed = FinanceImportSchema.safeParse(raw);
  if (!parsed.success) throw new Error(t('ข้อมูลเดิมในเบราว์เซอร์ไม่ถูกต้อง จึงหยุดการนำเข้า', 'The old data in this browser is invalid, so the import was stopped'));

  // ข้อมูลเดิมที่ไม่ได้เก็บหมวดไว้ อาจอ้างหมวดย่อยที่เคยเป็นค่าเริ่มต้น — เติมให้เฉพาะตัวที่ใช้
  let { categories } = parsed.data;
  if (localStorage.getItem(storageKey(KEYS.categories)) === null) {
    const used = new Set([
      ...parsed.data.transactions.map((transaction) => transaction.subcategory),
      ...parsed.data.budgets.map((budget) => budget.category),
    ]);
    categories = [...categories, ...LEGACY_SUBCATEGORIES.filter((category) => used.has(category.name))];
  }

  const paymentMethods = parsed.data.paymentMethods.map(maskPaymentMethod);
  const methodIds = new Set(paymentMethods.map((method) => method.id));
  let missingMethods = 0;
  // หน้าจอเดิมยอมให้ลบวิธีจ่ายที่รายการประจำใช้อยู่ และแสดงรายการนั้นโดยไม่มีวิธีจ่าย
  const recurringItems = parsed.data.recurringItems.map((item) => {
    if (!item.paymentMethodId || methodIds.has(item.paymentMethodId)) return item;
    missingMethods++;
    return { ...item, paymentMethodId: undefined };
  });
  return { data: { ...parsed.data, categories, paymentMethods, recurringItems }, missingMethods };
}

/** ตรวจกับระบบโดยยังไม่บันทึก */
export async function previewLocalFinanceImport() {
  const expectedUserId = getStorageUser();
  const before = snapshot();
  const { data, missingMethods } = readLocalFinance();
  await financeRequest('import/preview', { method: 'POST', body: { expectedUserId, data } });
  if (getStorageUser() !== expectedUserId || snapshot() !== before) {
    throw new Error(t('ข้อมูลเดิมเปลี่ยนระหว่างตรวจสอบ กรุณาตรวจสอบอีกครั้ง', 'The old data changed during the check. Please check again'));
  }
  return { data, missingMethods, snapshot: before };
}

export async function importLocalFinance(preview: { snapshot: string }) {
  if (snapshot() !== preview.snapshot) throw new Error(t('ข้อมูลเดิมเปลี่ยนหลังตรวจสอบ กรุณาตรวจสอบอีกครั้ง', 'The old data changed after the check. Please check again'));
  await financeRequest('import', {
    method: 'POST', body: { confirm: true, expectedUserId: getStorageUser(), data: readLocalFinance().data },
  });
}
