// ponytail: browser storage -> back this with a Phase B3 recurring/subscription API later.
// รายการประจำ = สมาชิกรายเดือน/รายปีเท่านั้น — ค่างวดหนี้ชำระจากหน้าหนี้

import { addMonths } from '../lib/date';
import { RecurringItemSchema } from '@expense-planner/shared';
import type { RecurringItem } from '@expense-planner/shared';
import { loadLocalCollection, saveLocalCollection } from './storage';

export type Cycle = RecurringItem['cycle'];
export type { RecurringItem } from '@expense-planner/shared';

/** เลื่อนวันครบกำหนดไปรอบถัดไปตามรอบการชำระ (รายปี = 12 เดือน) */
export const advanceDueDate = (iso: string, cycle: Cycle) => addMonths(iso, cycle === 'yearly' ? 12 : 1);

export const CYCLE_LABEL: Record<Cycle, string> = {
  monthly: 'รายเดือน',
  yearly: 'รายปี',
};

export const RECURRING_STORAGE_KEY = 'expense-planner:recurring-v2';

export const loadRecurring = () =>
  loadLocalCollection(RECURRING_STORAGE_KEY, 'รายการประจำ', RecurringItemSchema, []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveRecurring = (items: RecurringItem[]) =>
  saveLocalCollection(RECURRING_STORAGE_KEY, RecurringItemSchema, items);
