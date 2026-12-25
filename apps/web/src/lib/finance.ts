import { PayToSchema, THAI_BANKS } from '@expense-planner/shared';
import type { Category, DebtKind, PaymentMethod, PaymentRecord, PayTo, RecurringItem } from '@expense-planner/shared';
import { th } from '../i18n/th';

/** หมวดย่อยของหมวดหลักหนึ่ง — ว่าง = หมวดนี้ไม่มีหมวดย่อย ตั้งงบเองได้ */
export const subCategoriesOf = (parent: string, categories: Category[]): Category[] =>
  categories.filter((cat) => cat.parent === parent);

const countDigits = (text: string) => (text.match(/\p{Decimal_Number}/gu) ?? []).length;

/** เลขบัญชี/บัตรสำหรับแสดงผล — เหลือ 4 ตัวท้าย เช่น `•••• 4455`; ค่าที่ไม่ใช่ตัวเลขคืนค่าเดิม */
export function maskDetail(detail: string): string {
  const digits = detail.match(/\p{Decimal_Number}/gu) ?? [];
  return digits.length >= 4 ? `•••• ${digits.slice(-4).join('')}` : detail;
}

/** ปิดเลขเต็มก่อนออกจากเบราว์เซอร์ และไม่ยอมส่งรหัสความปลอดภัยของบัตร */
export function maskPaymentMethod<T extends PaymentMethod>(method: T): T {
  if ([method.name, method.detail ?? '', method.bankCode ?? ''].some((value) => /cvv|cvc|security code|รหัสหลังบัตร/i.test(value))) {
    throw new Error('วิธีจ่ายมีข้อมูลรหัสความปลอดภัยของบัตร จึงไม่ส่งไปยังระบบ');
  }
  let hidden = countDigits(method.name) - 4;
  return {
    ...method,
    name: method.name.replace(/\p{Decimal_Number}/gu, (digit) => (hidden-- > 0 ? '•' : digit)),
    detail: method.detail && countDigits(method.detail) > 4 ? maskDetail(method.detail) : method.detail,
  };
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

/** ประวัติชำระเป็นของหนี้หรือรายการประจำ */
export const PAYMENT_RECORD_LABEL: Record<PaymentRecord['kind'], string> = {
  debt: th.paymentKind.debt,
  subscription: th.paymentKind.subscription,
};

export const DEBT_KIND_LABEL: Record<DebtKind, string> = {
  'credit-card': 'บัตรเครดิต',
  loan: 'สินเชื่อ',
  installment: 'ผ่อนชำระ',
};

export const CYCLE_LABEL: Record<RecurringItem['cycle'], string> = {
  monthly: 'รายเดือน',
  yearly: 'รายปี',
};

/** ผู้ให้บริการ "จ่ายทีหลัง" (BNPL) — ไม่ใช่ธนาคาร แต่เป็นปลายทางที่ต้องชำระ */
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
