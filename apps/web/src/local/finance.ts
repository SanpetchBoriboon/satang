// ponytail: browser storage -> back categories and payment methods with API later

import {
  CategorySchema,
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
export const CATEGORIES: Category[] = CategorySchema.array().parse([
  { id: 'c-food', name: 'อาหาร', kind: 'expense' },
  { id: 'sc-food-coffee', name: 'กาแฟ', kind: 'expense', parent: 'อาหาร' },
  { id: 'sc-food-lunch', name: 'อาหารกลางวัน', kind: 'expense', parent: 'อาหาร' },
  { id: 'sc-food-grocery', name: 'ซื้อกับข้าว', kind: 'expense', parent: 'อาหาร' },

  { id: 'c-transport', name: 'เดินทาง', kind: 'expense' },
  { id: 'sc-transport-rail', name: 'BTS/MRT', kind: 'expense', parent: 'เดินทาง' },
  { id: 'sc-transport-bus', name: 'รถเมล์/วิน', kind: 'expense', parent: 'เดินทาง' },
  { id: 'sc-transport-fuel', name: 'น้ำมัน', kind: 'expense', parent: 'เดินทาง' },

  { id: 'c-home', name: 'ที่อยู่อาศัย', kind: 'expense' },
  { id: 'sc-home-rent', name: 'ค่าเช่า/ผ่อนบ้าน', kind: 'expense', parent: 'ที่อยู่อาศัย' },
  { id: 'sc-home-common', name: 'ค่าส่วนกลาง', kind: 'expense', parent: 'ที่อยู่อาศัย' },

  { id: 'c-utilities', name: 'สาธารณูปโภค', kind: 'expense' },
  { id: 'sc-utilities-power', name: 'ค่าไฟฟ้า', kind: 'expense', parent: 'สาธารณูปโภค' },
  { id: 'sc-utilities-water', name: 'ค่าน้ำ', kind: 'expense', parent: 'สาธารณูปโภค' },
  { id: 'sc-utilities-net', name: 'ค่าเน็ต/มือถือ', kind: 'expense', parent: 'สาธารณูปโภค' },

  { id: 'c-shopping', name: 'ช้อปปิ้ง', kind: 'expense' },
  { id: 'sc-shopping-house', name: 'ของใช้ในบ้าน', kind: 'expense', parent: 'ช้อปปิ้ง' },
  { id: 'sc-shopping-clothes', name: 'เสื้อผ้า', kind: 'expense', parent: 'ช้อปปิ้ง' },
  { id: 'sc-shopping-it', name: 'อุปกรณ์ไอที', kind: 'expense', parent: 'ช้อปปิ้ง' },

  { id: 'c-health', name: 'สุขภาพ', kind: 'expense' },
  { id: 'sc-health-med', name: 'ค่ายา', kind: 'expense', parent: 'สุขภาพ' },
  { id: 'sc-health-doctor', name: 'พบแพทย์', kind: 'expense', parent: 'สุขภาพ' },
  { id: 'sc-health-insurance', name: 'ประกันสุขภาพ', kind: 'expense', parent: 'สุขภาพ' },

  { id: 'c-subscription', name: 'สมาชิกรายเดือน', kind: 'expense' },
  { id: 'sc-sub-streaming', name: 'บริการสตรีมมิ่ง', kind: 'expense', parent: 'สมาชิกรายเดือน' },
  { id: 'sc-sub-app', name: 'แอป/ซอฟต์แวร์', kind: 'expense', parent: 'สมาชิกรายเดือน' },

  { id: 'c-education', name: 'การศึกษา', kind: 'expense' },
  { id: 'sc-education-course', name: 'คอร์สเรียน', kind: 'expense', parent: 'การศึกษา' },
  { id: 'sc-education-book', name: 'หนังสือ', kind: 'expense', parent: 'การศึกษา' },

  { id: 'c-investment', name: 'ลงทุน', kind: 'expense' },
  { id: 'c-tax-social', name: 'ภาษีและประกันสังคม', kind: 'expense' },
  { id: 'c-living', name: 'ชีวิตประจำวัน', kind: 'expense' },
  { id: 'c-installment', name: 'ผ่อนชำระ', kind: 'expense' },
  { id: 'c-charity', name: 'บริจาค', kind: 'expense' },

  // หมวดที่ไม่มีหมวดย่อย -> ตั้งงบที่ตัวหมวดเองได้เลย
  { id: 'c-other', name: 'อื่น ๆ', kind: 'expense' },

  { id: 'c-salary', name: 'เงินเดือน', kind: 'income' },
  { id: 'c-bonus', name: 'โบนัส', kind: 'income' },
  { id: 'c-interest', name: 'ดอกเบี้ย', kind: 'income' },
  { id: 'c-other-income', name: 'รายได้อื่น', kind: 'income' },
]);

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
