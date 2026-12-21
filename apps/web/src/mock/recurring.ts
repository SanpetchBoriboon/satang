// ponytail: mock in web -> back this with a Phase 3 recurring/subscription API later.
// รายการค่างวดหนี้ seed มาจาก DEBTS เพื่อไม่ให้ยอด/วันครบกำหนดซ้ำซ้อนกัน

import { addMonths } from '@/lib/date';
import { DEBTS, type Debt } from './finance';

export type RecurringKind = 'subscription' | 'debt';
export type Cycle = 'monthly' | 'yearly';

/** เลื่อนวันครบกำหนดไปรอบถัดไปตามรอบการชำระ (รายปี = 12 เดือน) */
export const advanceDueDate = (iso: string, cycle: Cycle) => addMonths(iso, cycle === 'yearly' ? 12 : 1);

/** id ของค่างวดที่ผูกกับหนี้คือ `r-<debtId>` — ย้อนกลับไปหา debtId ได้ด้วยวิธีนี้ */
export const debtIdFromRecurring = (recurringId: string) => recurringId.replace(/^r-/, '');

export interface RecurringItem {
  id: string;
  name: string;
  kind: RecurringKind;
  /** ยอดต่อรอบ (satang) */
  amountSatang: number;
  cycle: Cycle;
  /** วันครบกำหนดครั้งถัดไป ISO (Asia/Bangkok) */
  nextDueDate: string;
  /** ธนาคารที่ต้องชำระ — ค่างวดหนี้ต้องระบุ (อ้าง THAI_BANKS.code) */
  bankCode?: string;
  /** บัตร/บัญชีที่ใช้ตัดชำระ (อ้าง PAYMENT_SOURCES.id) */
  paymentMethodId?: string;
  /** true = ตัดชำระอัตโนมัติ */
  autoPay: boolean;
}

export const CYCLE_LABEL: Record<Cycle, string> = {
  monthly: 'รายเดือน',
  yearly: 'รายปี',
};

export const RECURRING_KIND_LABEL: Record<RecurringKind, string> = {
  debt: 'ค่างวดหนี้',
  subscription: 'สมาชิกรายเดือน',
};

/**
 * ค่างวดในรายการประจำที่ผูกกับหนี้ — หนี้เป็นตัวหลักของการ link
 * id คงที่ `r-<debtId>` เพื่อให้เพิ่ม/แก้หนี้แล้วเขียนทับรายการเดิมได้เลย
 */
export function recurringFromDebt(debt: Debt): RecurringItem {
  return {
    id: `r-${debt.id}`,
    name: debt.name,
    kind: 'debt',
    amountSatang: debt.minPaymentSatang,
    cycle: 'monthly',
    nextDueDate: debt.dueDate,
    bankCode: debt.bankCode,
    autoPay: false,
  };
}

const SEED_DEBT: RecurringItem[] = DEBTS.map(recurringFromDebt);

const SEED_SUBSCRIPTION: RecurringItem[] = [
  {
    id: 'r-netflix',
    name: 'Netflix',
    kind: 'subscription',
    amountSatang: 41_900,
    cycle: 'monthly',
    nextDueDate: '2026-12-23',
    paymentMethodId: 'p-kbank',
    autoPay: true,
  },
  {
    id: 'r-spotify',
    name: 'Spotify',
    kind: 'subscription',
    amountSatang: 15_900,
    cycle: 'monthly',
    nextDueDate: '2026-12-16',
    paymentMethodId: 'p-kbank',
    autoPay: true,
  },
  {
    id: 'r-icloud',
    name: 'iCloud+ 200GB',
    kind: 'subscription',
    amountSatang: 7_900,
    cycle: 'monthly',
    nextDueDate: '2026-12-20',
    paymentMethodId: 'p-scb',
    autoPay: true,
  },
  {
    id: 'r-insurance',
    name: 'เบี้ยประกันชีวิต',
    kind: 'subscription',
    amountSatang: 1_440_000,
    cycle: 'yearly',
    nextDueDate: '2027-01-15',
    paymentMethodId: 'p-kbank',
    autoPay: false,
  },
];

export const SEED_RECURRING: RecurringItem[] = [...SEED_DEBT, ...SEED_SUBSCRIPTION];

const STORAGE_KEY = 'expense-planner:recurring';

export function loadRecurring(): RecurringItem[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RecurringItem[]) : null;
  } catch {
    return null;
  }
}

export function saveRecurring(items: RecurringItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ponytail: private mode / quota exceeded -> keep this session in memory only
  }
}
