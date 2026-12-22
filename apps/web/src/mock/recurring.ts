// ponytail: mock in web -> back this with a Phase 3 recurring/subscription API later.
// รายการประจำ = สมาชิกรายเดือน/รายปีเท่านั้น — ค่างวดหนี้ชำระจากหน้าหนี้ (อ่านจาก DEBTS ตรง ๆ)

import { addMonths } from '@/lib/date';

export type Cycle = 'monthly' | 'yearly';

/** เลื่อนวันครบกำหนดไปรอบถัดไปตามรอบการชำระ (รายปี = 12 เดือน) */
export const advanceDueDate = (iso: string, cycle: Cycle) => addMonths(iso, cycle === 'yearly' ? 12 : 1);

export interface RecurringItem {
  id: string;
  name: string;
  /** ยอดต่อรอบ (satang) */
  amountSatang: number;
  cycle: Cycle;
  /** วันครบกำหนดครั้งถัดไป ISO (Asia/Bangkok) */
  nextDueDate: string;
  /** วันครบกำหนดของรอบที่ชำระไปแล้วล่าสุด ISO — ใช้บอกว่าเดือนนั้นจ่ายแล้ว */
  lastPaidDate?: string;
  /** บัตร/บัญชีที่ใช้ตัดชำระ (อ้าง PAYMENT_SOURCES.id) */
  paymentMethodId?: string;
  /** true = ตัดชำระอัตโนมัติ */
  autoPay: boolean;
}

export const CYCLE_LABEL: Record<Cycle, string> = {
  monthly: 'รายเดือน',
  yearly: 'รายปี',
};

export const SEED_RECURRING: RecurringItem[] = [
  {
    id: 'r-netflix',
    name: 'Netflix',
    amountSatang: 41_900,
    cycle: 'monthly',
    nextDueDate: '2026-12-23',
    paymentMethodId: 'p-kbank',
    autoPay: true,
  },
  {
    id: 'r-spotify',
    name: 'Spotify',
    amountSatang: 15_900,
    cycle: 'monthly',
    nextDueDate: '2026-12-16',
    paymentMethodId: 'p-kbank',
    autoPay: true,
  },
  {
    id: 'r-icloud',
    name: 'iCloud+ 200GB',
    amountSatang: 7_900,
    cycle: 'monthly',
    nextDueDate: '2026-12-20',
    paymentMethodId: 'p-scb',
    autoPay: true,
  },
  {
    id: 'r-insurance',
    name: 'เบี้ยประกันชีวิต',
    amountSatang: 1_440_000,
    cycle: 'yearly',
    nextDueDate: '2027-01-15',
    paymentMethodId: 'p-kbank',
    autoPay: false,
  },
];

// v2: ข้อมูลเดิมมีค่างวดหนี้ปนอยู่ -> เริ่มชุดใหม่ (mock เท่านั้น)
const STORAGE_KEY = 'expense-planner:recurring-v2';

export function loadRecurring(): RecurringItem[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RecurringItem[]) : null;
  } catch {
    return null;
  }
}

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export function saveRecurring(items: RecurringItem[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    // ponytail: private mode / quota exceeded -> keep this session in memory only (user gets a danger toast)
    return false;
  }
}
