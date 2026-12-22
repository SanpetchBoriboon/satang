// ponytail: mock in web -> back this with a Phase 3 recurring/subscription API later.
// รายการประจำ = สมาชิกรายเดือน/รายปีเท่านั้น — ค่างวดหนี้ชำระจากหน้าหนี้ (อ่านจาก DEBTS ตรง ๆ)

import { addMonths } from '@/lib/date';
import { RecurringItemSchema } from '@expense-planner/shared';
import type { RecurringItem } from '@expense-planner/shared';
import { loadMockCollection, saveMockCollection } from './storage';

export type Cycle = RecurringItem['cycle'];
export type { RecurringItem } from '@expense-planner/shared';

/** เลื่อนวันครบกำหนดไปรอบถัดไปตามรอบการชำระ (รายปี = 12 เดือน) */
export const advanceDueDate = (iso: string, cycle: Cycle) => addMonths(iso, cycle === 'yearly' ? 12 : 1);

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

export const loadRecurring = () =>
  loadMockCollection(STORAGE_KEY, 'รายการประจำ', RecurringItemSchema, SEED_RECURRING);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveRecurring = (items: RecurringItem[]) =>
  saveMockCollection(STORAGE_KEY, RecurringItemSchema, items);
