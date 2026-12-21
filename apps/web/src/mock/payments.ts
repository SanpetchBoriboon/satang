// ponytail: ประวัติการชำระ mock -> back this with the debts / recurring APIs later.
// เก็บแยกจาก transactions เพื่อรู้ว่าจ่ายให้หนี้หรือสมาชิกตัวไหน (โชว์ kind ได้)
import { todayISO } from '@/lib/date';
import { loadTransactions, saveTransactions, SEED_TRANSACTIONS, type Transaction } from './transactions';

export type PaymentKind = 'debt' | 'subscription';

export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  debt: 'ค่างวดหนี้',
  subscription: 'สมาชิกรายเดือน',
};

export interface PaymentRecord {
  id: string;
  /** id ของสิ่งที่ถูกชำระ: Debt.id (kind debt) หรือ RecurringItem.id (kind subscription) */
  sourceId: string;
  name: string;
  kind: PaymentKind;
  /** ยอดที่จ่ายจริงรอบนั้น (satang, บวก) */
  amountSatang: number;
  /** วันที่ชำระ ISO (Asia/Bangkok) */
  paidAt: string;
}

const STORAGE_KEY = 'expense-planner:payments';

export function loadPayments(): PaymentRecord[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PaymentRecord[]) : null;
  } catch {
    return null;
  }
}

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export function savePayments(items: PaymentRecord[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    // ponytail: private mode / quota exceeded -> keep this session in memory only (user gets a danger toast)
    return false;
  }
}

/**
 * บันทึกประวัติชำระ + ลงเป็นรายจ่าย (ยอดบนหน้าภาพรวมจึงลดลงจริง)
 * สมาชิกรายเดือนใช้หมวดของตัวเอง ค่างวดหนี้เข้าหมวด "อื่น ๆ". false = บันทึกไม่ครบ
 */
export function recordPayment(payment: Omit<PaymentRecord, 'id' | 'paidAt'>): boolean {
  const paidAt = todayISO();
  const savedPayment = savePayments([
    { ...payment, id: crypto.randomUUID(), paidAt },
    ...(loadPayments() ?? []),
  ]);
  const tx: Transaction = {
    id: crypto.randomUUID(),
    name: payment.name,
    category: payment.kind === 'subscription' ? 'สมาชิกรายเดือน' : 'อื่น ๆ',
    date: paidAt,
    amountSatang: -payment.amountSatang,
  };
  const savedTx = saveTransactions([tx, ...(loadTransactions() ?? SEED_TRANSACTIONS)]);
  return savedPayment && savedTx;
}
