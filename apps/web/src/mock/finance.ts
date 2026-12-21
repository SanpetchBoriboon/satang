// ponytail: mock in web -> back these with the Phase 2 API (categories / payment methods / banks) later

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
}

export const CATEGORIES: Category[] = [
  { id: 'c-food', name: 'อาหาร', kind: 'expense' },
  { id: 'c-transport', name: 'เดินทาง', kind: 'expense' },
  { id: 'c-home', name: 'ที่อยู่อาศัย', kind: 'expense' },
  { id: 'c-utilities', name: 'สาธารณูปโภค', kind: 'expense' },
  { id: 'c-shopping', name: 'ช้อปปิ้ง', kind: 'expense' },
  { id: 'c-health', name: 'สุขภาพ', kind: 'expense' },
  { id: 'c-subscription', name: 'สมาชิกรายเดือน', kind: 'expense' },
  { id: 'c-education', name: 'การศึกษา', kind: 'expense' },
  { id: 'c-other', name: 'อื่น ๆ', kind: 'expense' },
  { id: 'c-salary', name: 'เงินเดือน', kind: 'income' },
  { id: 'c-bonus', name: 'โบนัส', kind: 'income' },
  { id: 'c-interest', name: 'ดอกเบี้ย', kind: 'income' },
  { id: 'c-other-income', name: 'รายได้อื่น', kind: 'income' },
];

export interface PaymentMethod {
  id: string;
  name: string;
  detail: string;
  kind: 'cash' | 'card' | 'transfer' | 'account';
  /** ธนาคารของบัตร/บัญชี — ใช้แสดงจุดสีแบรนด์ (อ้าง THAI_BANKS.code) */
  bankCode?: string;
}

export const PAYMENT_METHODS: PaymentMethod[] = [
  { id: 'p-cash', name: 'เงินสด', detail: 'กระเป๋าหลัก', kind: 'cash' },
  { id: 'p-kbank', name: 'บัตรเครดิต KBank', detail: '•••• 4455', kind: 'card', bankCode: 'KBANK' },
  { id: 'p-scb', name: 'บัตรเดบิต SCB', detail: '•••• 1122', kind: 'card', bankCode: 'SCB' },
  { id: 'p-promptpay', name: 'พร้อมเพย์', detail: '08x-xxx-1234', kind: 'transfer' },
];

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
  /** ธนาคารที่ต้องชำระค่างวด — อ้าง THAI_BANKS.code */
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

// ponytail: บัญชีตัดเงินรายเดือน mock -> ผูกกับบัญชีจริงของผู้ใช้ตอนทำ Phase 2
export const BANK_ACCOUNTS: PaymentMethod[] = THAI_BANKS.map((bank, i) => ({
  id: `acc-${bank.code.toLowerCase()}`,
  name: `ออมทรัพย์ ${bank.code}`,
  detail: `•••• ${4000 + i * 137}`,
  kind: 'account',
  bankCode: bank.code,
}));

/** ตัวเลือก "ตัดจาก" — บัตร/เงินสด/พร้อมเพย์ + บัญชีธนาคารของผู้ใช้ */
export const PAYMENT_SOURCES: PaymentMethod[] = [...PAYMENT_METHODS, ...BANK_ACCOUNTS];

export interface UserProfile {
  name: string;
  email: string;
}

export const PROFILE: UserProfile = {
  name: 'สมชาย ใจดี',
  email: 'somchai@example.com',
};
