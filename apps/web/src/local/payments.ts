// ponytail: ประวัติการชำระในเบราว์เซอร์ -> back this with the debts / recurring APIs later.
// เก็บแยกจาก transactions เพื่อรู้ว่าจ่ายให้หนี้หรือสมาชิกตัวไหน (โชว์ kind ได้)
import { todayISO } from '../lib/date';
import { th } from '../i18n/th';
import { PaymentRecordSchema } from '@expense-planner/shared';
import type { PaymentRecord, Transaction } from '@expense-planner/shared';
import { loadLocalCollection, saveLocalCollection } from './storage';
import { loadTransactions, saveTransactions } from './transactions';

export type PaymentKind = PaymentRecord['kind'];
export type { PaymentRecord } from '@expense-planner/shared';

export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  debt: th.paymentKind.debt,
  subscription: th.paymentKind.subscription,
};

export const PAYMENTS_STORAGE_KEY = 'expense-planner:payments';
const SEED_PAYMENTS: PaymentRecord[] = [];

export const loadPayments = () =>
  loadLocalCollection(PAYMENTS_STORAGE_KEY, 'ประวัติชำระ', PaymentRecordSchema, SEED_PAYMENTS);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const savePayments = (items: PaymentRecord[]) =>
  saveLocalCollection(PAYMENTS_STORAGE_KEY, PaymentRecordSchema, items);

/**
 * บันทึกประวัติชำระ + ลงเป็นรายจ่าย (ยอดบนหน้าภาพรวมจึงลดลงจริง)
 * ใช้หมวดรายจ่ายของรายการถ้ามี; รายการที่ไม่มีหมวดใช้ค่าเริ่มต้นตามชนิด. false = บันทึกไม่ครบ
 */
export async function recordPayment(
  payment: Omit<PaymentRecord, 'id' | 'paidAt'> & { category?: string },
): Promise<boolean> {
  const paidAt = todayISO();
  const [payments, transactions] = await Promise.all([loadPayments(), loadTransactions()]);
  const tx: Transaction = {
    id: crypto.randomUUID(),
    name: payment.name,
    category: payment.category ?? (payment.kind === 'subscription' ? 'สมาชิกรายเดือน' : 'อื่น ๆ'),
    date: paidAt,
    amountSatang: -payment.amountSatang,
  };
  const [savedPayment, savedTx] = await Promise.all([
    savePayments([{ ...payment, id: crypto.randomUUID(), paidAt }, ...payments]),
    saveTransactions([tx, ...transactions]),
  ]);
  return savedPayment && savedTx;
}
