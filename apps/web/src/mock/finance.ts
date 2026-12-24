// ponytail: mock in web -> back categories and payment methods with API later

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
import { loadMockCollection, saveMockCollection } from './storage';
import { isMockup } from './mode';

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

const CATEGORIES_STORAGE_KEY = 'expense-planner:categories';

export const loadCategories = () =>
  loadMockCollection(CATEGORIES_STORAGE_KEY, 'หมวดหมู่', CategorySchema, CATEGORIES);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveCategories = (items: Category[]) =>
  saveMockCollection(CATEGORIES_STORAGE_KEY, CategorySchema, items);

/** หมวดย่อยของหมวดหลักหนึ่ง (เรียงตามลำดับใน CATEGORIES) — ว่าง = หมวดนี้เป็นใบ ตั้งงบเองได้ */

export const subCategoriesOf = (parent: string, categories: Category[] = CATEGORIES): Category[] =>
  categories.filter((cat) => cat.parent === parent);

/** เก็บเลขบัญชี/บัตรแบบเต็ม — ปิดเลขตอนแสดงผลด้วย maskDetail() */
export const PAYMENT_METHODS: PaymentMethod[] = [
  { id: 'p-cash', name: 'เงินสด', detail: 'กระเป๋าหลัก', kind: 'cash' },
  { id: 'p-kbank', name: 'บัตรเครดิต KBank', detail: '4026123456784455', kind: 'card', bankCode: 'KBANK' },
  { id: 'p-scb', name: 'บัตรเดบิต SCB', detail: '4026987654321122', kind: 'card', bankCode: 'SCB' },
  { id: 'p-promptpay', name: 'พร้อมเพย์', detail: '0812341234', kind: 'transfer' },
];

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

const INSTALLMENT_SEEDS = [
  {
    id: 'd-kbank',
    name: 'ผ่อน KBank',
    loanAmountSatang: 15_600_000,
    remainingBalanceSatang: 13_793_350,
    monthlyPaymentSatang: 440_000,
    annualInterestRateBps: 2_300,
    months: 60,
    bankCode: 'KBANK',
  },
  {
    id: 'd-ttb',
    name: 'ผ่อน TTB',
    loanAmountSatang: 23_000_000,
    remainingBalanceSatang: 16_098_624,
    monthlyPaymentSatang: 500_000,
    annualInterestRateBps: 2_500,
    months: 60,
    bankCode: 'TTB',
  },
  {
    id: 'd-umeplus',
    name: 'ผ่อน Umeplus',
    loanAmountSatang: 21_280_000,
    remainingBalanceSatang: 19_258_091,
    monthlyPaymentSatang: 600_000,
    annualInterestRateBps: 2_500,
    months: 60,
    bankCode: 'UMEPLUS',
  },
  {
    id: 'd-iphone-air',
    name: 'ผ่อน iPhoneAir',
    loanAmountSatang: 3_240_000,
    remainingBalanceSatang: 3_240_000,
    monthlyPaymentSatang: 90_000,
    annualInterestRateBps: 0,
    months: 36,
    bankCode: 'UNKNOWN',
  },
  {
    id: 'd-uob-express',
    name: 'ผ่อน UOB Express',
    loanAmountSatang: 14_100_000,
    remainingBalanceSatang: 14_100_000,
    monthlyPaymentSatang: 398_000,
    annualInterestRateBps: 2_200,
    months: 60,
    bankCode: 'UOB',
  },
  {
    id: 'd-linkbk',
    name: 'ผ่อน LinkBK',
    loanAmountSatang: 9_713_924,
    remainingBalanceSatang: 9_713_924,
    monthlyPaymentSatang: 250_000,
    annualInterestRateBps: 2_500,
    months: 39,
    bankCode: 'LINKBK',
  },
] as const;

export const DEBTS: Debt[] = INSTALLMENT_SEEDS.map(({
  id,
  name,
  loanAmountSatang,
  remainingBalanceSatang,
  monthlyPaymentSatang,
  annualInterestRateBps,
  months,
  bankCode,
}) => ({
  id,
  name,
  kind: 'installment',
  outstandingSatang: remainingBalanceSatang,
  totalSatang: loanAmountSatang,
  minPaymentSatang: monthlyPaymentSatang,
  dueDate: '2026-12-23',
  category: 'ผ่อนชำระ',
  bankCode,
  annualInterestRateBps,
  interestMethod: 'reducing',
  installmentsTotal: months,
}));

export const DEBTS_STORAGE_KEY = 'expense-planner:debts';

export const loadDebts = () =>
  loadMockCollection(DEBTS_STORAGE_KEY, 'หนี้', DebtSchema, isMockup ? DEBTS : []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveDebts = (items: Debt[]) =>
  saveMockCollection(DEBTS_STORAGE_KEY, DebtSchema, items);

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

// ponytail: บัญชีตัดเงินรายเดือน mock -> ผูกกับบัญชีจริงของผู้ใช้ตอนทำ Phase 2
export const BANK_ACCOUNTS: PaymentMethod[] = THAI_BANKS.map((bank, i) => ({
  id: `acc-${bank.code.toLowerCase()}`,
  name: `ออมทรัพย์ ${bank.code}`,
  detail: `200000${String(4000 + i * 137)}`,
  kind: 'account',
  bankCode: bank.code,
}));

/** ตัวเลือก "ตัดจาก" เริ่มต้น — บัตร/เงินสด/พร้อมเพย์ + บัญชีธนาคารของผู้ใช้ */
export const SEED_PAYMENT_SOURCES: PaymentMethod[] = [...PAYMENT_METHODS, ...BANK_ACCOUNTS];

export const SOURCES_STORAGE_KEY = 'expense-planner:payment-sources';

export const loadPaymentSources = () =>
  loadMockCollection(SOURCES_STORAGE_KEY, 'วิธีจ่าย', PaymentMethodSchema, isMockup ? SEED_PAYMENT_SOURCES : []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const savePaymentSources = (items: PaymentMethod[]) =>
  saveMockCollection(SOURCES_STORAGE_KEY, PaymentMethodSchema, items);

export interface UserProfile {
  name: string;
  email: string;
}

export const PROFILE: UserProfile = {
  name: 'Test User',
  email: 'test@example.com',
};
