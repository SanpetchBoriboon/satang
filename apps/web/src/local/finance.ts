// ponytail: browser storage -> back categories and payment methods with API later

import {
  CategorySchema,
  DEFAULT_CATEGORIES,
  DebtSchema,
  PaymentMethodSchema,
  PayToSchema,
  THAI_BANKS,
  payDebtOnce,
} from '@expense-planner/shared';
import type {
  Bank,
  Category,
  Debt,
  DebtKind,
  InterestMethod,
  PaymentMethod,
  PayTo,
} from '@expense-planner/shared';
import { loadLocalCollection, saveLocalCollection } from './storage';

export { payDebtOnce, THAI_BANKS };
export type { Bank, Category, Debt, DebtKind, InterestMethod, PaymentMethod, PayTo };

/**
 * หมวดหมู่แบบ 2 ชั้น: หมวดหลัก ตามด้วยหมวดย่อยของมัน
 * หมวดย่อยเก็บ `kind` ซ้ำกับหมวดหลัก เพื่อให้กรองรายรับ/รายจ่ายได้ด้วยเงื่อนไขเดียว
 */
export const CATEGORIES: Category[] = DEFAULT_CATEGORIES;

export const CATEGORIES_STORAGE_KEY = 'expense-planner:categories';

export const loadCategories = () =>
  loadLocalCollection(CATEGORIES_STORAGE_KEY, 'หมวดหมู่', CategorySchema, CATEGORIES);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveCategories = (items: Category[]) =>
  saveLocalCollection(CATEGORIES_STORAGE_KEY, CategorySchema, items);

/** หมวดย่อยของหมวดหลักหนึ่ง (เรียงตามลำดับใน CATEGORIES) — ว่าง = หมวดนี้เป็นใบ ตั้งงบเองได้ */

export const subCategoriesOf = (parent: string, categories: Category[] = CATEGORIES): Category[] =>
  categories.filter((cat) => cat.parent === parent);

/**
 * ปิดเลขบัญชี/บัตรสำหรับแสดงผล — เหลือ 4 ตัวท้าย เช่น `•••• 4455`
 * ค่าที่ไม่ใช่ตัวเลข (เช่น "กระเป๋าหลัก") คืนค่าเดิม
 */
export function maskDetail(detail: string): string {
  const digits = detail.replace(/\D/g, '');
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : detail;
}

/** ลำดับการจัดกลุ่มวิธีจ่ายตามชนิด */
export const PAYMENT_KIND_ORDER: PaymentMethod['kind'][] = ['card', 'account', 'cash', 'transfer', 'paylater'];

export const PAYMENT_KIND_LABEL: Record<PaymentMethod['kind'], string> = {
  card: 'บัตรเครดิต',
  account: 'ธนาคาร',
  cash: 'เงินสด',
  transfer: 'พร้อมเพย์',
  paylater: 'Pay Later',
};

export const DEBTS_STORAGE_KEY = 'expense-planner:debts';

export const loadDebts = () =>
  loadLocalCollection(DEBTS_STORAGE_KEY, 'หนี้', DebtSchema, []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveDebts = (items: Debt[]) =>
  saveLocalCollection(DEBTS_STORAGE_KEY, DebtSchema, items);

export const DEBT_KIND_LABEL: Record<DebtKind, string> = {
  'credit-card': 'บัตรเครดิต',
  loan: 'สินเชื่อ',
  installment: 'ผ่อนชำระ',
};

/** ปลายทางที่ต้องชำระ — ธนาคารหรือผู้ให้บริการจ่ายทีหลัง มีรูปทรงเดียวกันเพื่อใช้ select ร่วมกันได้ */
/** ผู้ให้บริการ "จ่ายทีหลัง" (BNPL) — ไม่ใช่ธนาคาร แต่เป็นปลายทางที่ต้องชำระ */
// ponytail: สีแบรนด์ใส่ไว้ให้ดูออกตอนนี้ -> ย้ายเป็น seed ใน Mongo ตอน Phase 2
export const PAY_LATER: PayTo[] = PayToSchema.array().parse([
  { code: 'SPAYLATER', name: 'Shopee Pay Later', color: '#ee4d2d' },
  { code: 'LAZPAYLATER', name: 'Lazada PayLater', color: '#0f146d' },
  { code: 'GRABPAYLATER', name: 'Grab PayLater', color: '#00b14f' },
  { code: 'ATOME', name: 'Atome', color: '#f04e5c' },
]);

export const INSTALLMENT_PROVIDERS: PayTo[] = PayToSchema.array().parse([
  { code: 'THEONE', name: 'The One', color: '#333333' },
  { code: 'UMEPLUS', name: 'Umeplus', color: '#6b7280' },
  { code: 'UNKNOWN', name: 'ไม่ระบุผู้ให้บริการ', color: '#9ca3af' },
  { code: 'LINKBK', name: 'LinkBK', color: '#00a2e8' },
]);

/** หาปลายทางจากรหัส (ธนาคาร + จ่ายทีหลัง) — ใช้แสดงจุดสีแบรนด์ */
export const PAY_TO_BY_CODE = new Map<string, PayTo>(
  [...THAI_BANKS, ...PAY_LATER, ...INSTALLMENT_PROVIDERS].map((p) => [p.code, { code: p.code, name: p.name, color: p.color }] as const),
);

export const SOURCES_STORAGE_KEY = 'expense-planner:payment-sources';

export const loadPaymentSources = () =>
  loadLocalCollection(SOURCES_STORAGE_KEY, 'วิธีจ่าย', PaymentMethodSchema, []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const savePaymentSources = (items: PaymentMethod[]) =>
  saveLocalCollection(SOURCES_STORAGE_KEY, PaymentMethodSchema, items);
