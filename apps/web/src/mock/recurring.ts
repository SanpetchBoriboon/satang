// ponytail: mock in web -> back this with a Phase 3 recurring/subscription API later.
// รายการประจำ = สมาชิกรายเดือน/รายปีเท่านั้น — ค่างวดหนี้ชำระจากหน้าหนี้ (อ่านจาก DEBTS ตรง ๆ)

import { addMonths } from '@/lib/date';
import { RecurringItemSchema } from '@expense-planner/shared';
import type { RecurringItem } from '@expense-planner/shared';
import { loadMockCollection, saveMockCollection } from './storage';
import { isMockup } from './mode';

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
    id: 'r-social-security',
    name: 'ประกันสังคม',
    amountSatang: 87_500,
    cycle: 'monthly',
    category: 'ภาษีและประกันสังคม',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-withholding-tax',
    name: 'หัก ณ ที่จ่าย',
    amountSatang: 50_000,
    cycle: 'monthly',
    category: 'ภาษีและประกันสังคม',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-room-utilities',
    name: 'ค่าห้อง + น้ำไฟ',
    amountSatang: 550_000,
    cycle: 'monthly',
    category: 'ที่อยู่อาศัย',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-mobile-package',
    name: 'Internet & mobile package · mobile package',
    amountSatang: 37_343,
    cycle: 'monthly',
    category: 'สาธารณูปโภค',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-internet-package',
    name: 'Internet & mobile package · internet package',
    amountSatang: 53_447,
    cycle: 'monthly',
    category: 'สาธารณูปโภค',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-google-one',
    name: 'Internet & mobile package · google one',
    amountSatang: 7_000,
    cycle: 'monthly',
    category: 'สาธารณูปโภค',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-fuel',
    name: 'ค่าน้ำมัน',
    amountSatang: 600_000,
    cycle: 'monthly',
    category: 'เดินทาง',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-parking',
    name: 'ค่าที่จอดรถ',
    amountSatang: 235_400,
    cycle: 'monthly',
    category: 'เดินทาง',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-investment',
    name: 'กองทุน + หุ้น',
    amountSatang: 200_000,
    cycle: 'monthly',
    category: 'ลงทุน',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-laundry',
    name: 'ซักผ้า',
    amountSatang: 100_000,
    cycle: 'monthly',
    category: 'ชีวิตประจำวัน',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-charity',
    name: 'charity',
    amountSatang: 60_000,
    cycle: 'monthly',
    category: 'บริจาค',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
  {
    id: 'r-youtube-premium',
    name: 'youtube premium',
    amountSatang: 39_900,
    cycle: 'monthly',
    category: 'สมาชิกรายเดือน',
    nextDueDate: '2026-12-23',
    autoPay: false,
  },
];

// v2: ข้อมูลเดิมมีค่างวดหนี้ปนอยู่ -> เริ่มชุดใหม่ (mock เท่านั้น)
export const RECURRING_STORAGE_KEY = 'expense-planner:recurring-v2';

export const loadRecurring = () =>
  loadMockCollection(RECURRING_STORAGE_KEY, 'รายการประจำ', RecurringItemSchema, isMockup ? SEED_RECURRING : []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveRecurring = (items: RecurringItem[]) =>
  saveMockCollection(RECURRING_STORAGE_KEY, RecurringItemSchema, items);
