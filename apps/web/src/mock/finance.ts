// ponytail: mock in web -> back these with the Phase 2 API (categories / payment methods / banks) later

import { remainingAfterPayment } from '@expense-planner/shared';
import { addMonths } from '@/lib/date';

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  /** ชื่อหมวดหลัก — มีค่า = หมวดนี้เป็น "หมวดย่อย" ของหมวดนั้น (งบย่อยตั้งที่ระดับนี้) */
  parent?: string;
}

/**
 * หมวดหมู่แบบ 2 ชั้น: หมวดหลัก ตามด้วยหมวดย่อยของมัน
 * หมวดย่อยเก็บ `kind` ซ้ำกับหมวดหลัก เพื่อให้กรองรายรับ/รายจ่ายได้ด้วยเงื่อนไขเดียว
 */
export const CATEGORIES: Category[] = [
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

  // หมวดที่ไม่มีหมวดย่อย -> ตั้งงบที่ตัวหมวดเองได้เลย
  { id: 'c-other', name: 'อื่น ๆ', kind: 'expense' },

  { id: 'c-salary', name: 'เงินเดือน', kind: 'income' },
  { id: 'c-bonus', name: 'โบนัส', kind: 'income' },
  { id: 'c-interest', name: 'ดอกเบี้ย', kind: 'income' },
  { id: 'c-other-income', name: 'รายได้อื่น', kind: 'income' },
];

/** หมวดย่อยของหมวดหลักหนึ่ง (เรียงตามลำดับใน CATEGORIES) — ว่าง = หมวดนี้เป็นใบ ตั้งงบเองได้ */
export const subCategoriesOf = (parent: string): Category[] =>
  CATEGORIES.filter((cat) => cat.parent === parent);

export interface PaymentMethod {
  id: string;
  name: string;
  detail: string;
  kind: 'cash' | 'card' | 'transfer' | 'account' | 'paylater';
  /** ปลายทางของบัตร/บัญชี/Pay Later — ใช้แสดงจุดสีแบรนด์ (อ้าง PAY_TO_BY_CODE) */
  bankCode?: string;
}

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

export type DebtKind = 'credit-card' | 'loan' | 'installment';

export interface Debt {
  id: string;
  name: string;
  kind: DebtKind;
  /** ยอดคงเหลือที่ต้องจ่าย (satang) */
  outstandingSatang: number;
  /** วงเงิน (บัตร) หรือยอดกู้ตั้งต้น (สินเชื่อ) (satang) — ใช้คำนวณแถบสัดส่วน */
  totalSatang: number;
  /** ยอดชำระขั้นต่ำ / งวด (satang) */
  minPaymentSatang: number;
  /** ISO date (Asia/Bangkok) */
  dueDate: string;
  /** ISO date ของงวดที่จ่ายล่าสุด — ใช้บอกว่าเดือนนั้นจ่ายไปแล้ว */
  lastPaidDate?: string;
  /** ปลายทางที่ต้องชำระค่างวด — อ้าง THAI_BANKS.code หรือ PAY_LATER.code */
  bankCode: string;
}

export const DEBTS: Debt[] = [
  {
    id: 'd-kbank',
    name: 'บัตรเครดิต KBank',
    kind: 'credit-card',
    outstandingSatang: 3_240_000,
    totalSatang: 5_000_000,
    minPaymentSatang: 845_000,
    dueDate: '2026-12-25',
    bankCode: 'KBANK',
  },
  {
    id: 'd-scb',
    name: 'บัตรเครดิต SCB',
    kind: 'credit-card',
    outstandingSatang: 1_120_000,
    totalSatang: 3_000_000,
    minPaymentSatang: 320_500,
    dueDate: '2026-12-22',
    bankCode: 'SCB',
  },
  {
    id: 'd-loan',
    name: 'สินเชื่อส่วนบุคคล',
    kind: 'loan',
    outstandingSatang: 18_450_000,
    totalSatang: 30_000_000,
    minPaymentSatang: 612_500,
    dueDate: '2026-12-28',
    bankCode: 'KTB',
  },
  {
    id: 'd-phone',
    name: 'ผ่อน iPhone 15',
    kind: 'installment',
    outstandingSatang: 1_500_000,
    totalSatang: 3_000_000,
    minPaymentSatang: 250_000,
    dueDate: '2026-12-30',
    bankCode: 'KBANK',
  },
];

const DEBTS_STORAGE_KEY = 'expense-planner:debts';

export function loadDebts(): Debt[] | null {
  try {
    const raw = localStorage.getItem(DEBTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Debt[]) : null;
  } catch {
    return null;
  }
}

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export function saveDebts(items: Debt[]): boolean {
  try {
    localStorage.setItem(DEBTS_STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    // ponytail: private mode / quota exceeded -> keep this session in memory only (user gets a danger toast)
    return false;
  }
}

export const DEBT_KIND_LABEL: Record<DebtKind, string> = {
  'credit-card': 'บัตรเครดิต',
  loan: 'สินเชื่อ',
  installment: 'ผ่อนชำระ',
};

/**
 * ชำระหนี้หนึ่งงวด — ยอดที่จ่ายจริงคือส่วนที่ตัดยอดคงเหลือได้ (งวดสุดท้ายจ่ายแค่ที่เหลือ)
 * แล้วเลื่อนวันครบกำหนดไปเดือนถัดไป (ผ่อนครบแล้วคงวันเดิมไว้)
 * ใช้ร่วมกันระหว่างหน้า "หนี้" กับลิสต์รายการประจำ เพื่อให้สูตรเงินมีที่เดียว
 */
export function payDebtOnce(debt: Debt, amountSatang: number = debt.minPaymentSatang) {
  const outstandingSatang = remainingAfterPayment(debt.outstandingSatang, amountSatang);
  const cleared = outstandingSatang === 0;
  return {
    paidSatang: debt.outstandingSatang - outstandingSatang,
    cleared,
    next: {
      ...debt,
      outstandingSatang,
      dueDate: cleared ? debt.dueDate : addMonths(debt.dueDate, 1),
    },
  };
}

export interface Bank {
  code: string;
  name: string;
  nameEn: string;
  /** สีแบรนด์โดยประมาณ ใช้เป็นพื้น badge */
  color: string;
}

// ponytail: ย้ายไป packages/shared ตอนทำ Phase 2 (banks seed) — ตอนนั้น seed เข้า Mongo ด้วย
export const THAI_BANKS: Bank[] = [
  { code: 'KBANK', name: 'ธนาคารกสิกรไทย', nameEn: 'Kasikornbank', color: '#138f2d' },
  { code: 'SCB', name: 'ธนาคารไทยพาณิชย์', nameEn: 'Siam Commercial Bank', color: '#4e2a84' },
  { code: 'BBL', name: 'ธนาคารกรุงเทพ', nameEn: 'Bangkok Bank', color: '#1e4598' },
  { code: 'KTB', name: 'ธนาคารกรุงไทย', nameEn: 'Krungthai Bank', color: '#0066b3' },
  { code: 'TTB', name: 'ธนาคารทหารไทยธนชาต', nameEn: 'TMBThanachart', color: '#0055a6' },
  { code: 'BAY', name: 'ธนาคารกรุงศรีอยุธยา', nameEn: 'Bank of Ayudhya', color: '#c8a24a' },
  { code: 'GSB', name: 'ธนาคารออมสิน', nameEn: 'Government Savings Bank', color: '#eb198d' },
  { code: 'BAAC', name: 'ธ.ก.ส.', nameEn: 'Bank for Agriculture and Agricultural Cooperatives', color: '#1c8b3c' },
  { code: 'CIMB', name: 'ธนาคารซีไอเอ็มบี ไทย', nameEn: 'CIMB Thai', color: '#b01e24' },
  { code: 'UOB', name: 'ธนาคารยูโอบี', nameEn: 'United Overseas Bank', color: '#0f5ea8' },
  { code: 'KKP', name: 'ธนาคารเกียรตินาคินภัทร', nameEn: 'Kiatnakin Phatra Bank', color: '#0d3b66' },
  { code: 'TISCO', name: 'ธนาคารทิสโก้', nameEn: 'TISCO Bank', color: '#007f4e' },
];

/** ปลายทางที่ต้องชำระ — ธนาคารหรือผู้ให้บริการจ่ายทีหลัง มีรูปทรงเดียวกันเพื่อใช้ select ร่วมกันได้ */
export interface PayTo {
  code: string;
  name: string;
  color: string;
}

/** ผู้ให้บริการ "จ่ายทีหลัง" (BNPL) — ไม่ใช่ธนาคาร แต่เป็นปลายทางที่ต้องชำระ */
// ponytail: สีแบรนด์ใส่ไว้ให้ดูออกตอนนี้ -> ย้ายเป็น seed ใน Mongo ตอน Phase 2
export const PAY_LATER: PayTo[] = [
  { code: 'SPAYLATER', name: 'Shopee Pay Later', color: '#ee4d2d' },
  { code: 'LAZPAYLATER', name: 'Lazada PayLater', color: '#0f146d' },
  { code: 'GRABPAYLATER', name: 'Grab PayLater', color: '#00b14f' },
  { code: 'ATOME', name: 'Atome', color: '#f04e5c' },
];

/** หาปลายทางจากรหัส (ธนาคาร + จ่ายทีหลัง) — ใช้แสดงจุดสีแบรนด์ */
export const PAY_TO_BY_CODE = new Map<string, PayTo>(
  [...THAI_BANKS, ...PAY_LATER].map((p) => [p.code, { code: p.code, name: p.name, color: p.color }] as const),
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

const SOURCES_STORAGE_KEY = 'expense-planner:payment-sources';

export function loadPaymentSources(): PaymentMethod[] | null {
  try {
    const raw = localStorage.getItem(SOURCES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PaymentMethod[]) : null;
  } catch {
    return null;
  }
}

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export function savePaymentSources(items: PaymentMethod[]): boolean {
  try {
    localStorage.setItem(SOURCES_STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    // ponytail: private mode / quota exceeded -> keep this session in memory only (user gets a danger toast)
    return false;
  }
}

export interface UserProfile {
  name: string;
  email: string;
}

export const PROFILE: UserProfile = {
  name: 'สมชาย ใจดี',
  email: 'somchai@example.com',
};
