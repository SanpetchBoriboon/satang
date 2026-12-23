// ponytail: mock in web -> back this with the Phase 2 budget API later

import { BudgetSchema } from '@expense-planner/shared';
import type { Budget } from '@expense-planner/shared';
import { loadMockCollection, saveMockCollection } from './storage';
import { isMockup } from './mode';

export type { Budget } from '@expense-planner/shared';

/** seed ให้ดูออกทั้งสี่สถานะ: งบหลักที่ตั้งเอง / งบย่อย / เกินงบ / ยังไม่ตั้ง */
export const BUDGETS: Budget[] = [
  // งบหลัก "อาหาร" ตั้งสูงกว่าผลรวมงบย่อย (฿7,000) อยู่ ฿1,000 -> เห็นทั้งเพดานและที่เหลือให้ตั้ง
  { category: 'อาหาร', limitSatang: 800_000 },
  { category: 'กาแฟ', limitSatang: 50_000 },
  { category: 'อาหารกลางวัน', limitSatang: 250_000 },
  { category: 'ซื้อกับข้าว', limitSatang: 400_000 },
  { category: 'BTS/MRT', limitSatang: 120_000 },
  { category: 'น้ำมัน', limitSatang: 150_000 },
  { category: 'ค่าเช่า/ผ่อนบ้าน', limitSatang: 1_300_000 },
  { category: 'ค่าส่วนกลาง', limitSatang: 80_000 },
  { category: 'ค่าไฟฟ้า', limitSatang: 150_000 },
  { category: 'ค่าน้ำ', limitSatang: 30_000 },
  { category: 'ค่าเน็ต/มือถือ', limitSatang: 70_000 },
  { category: 'ของใช้ในบ้าน', limitSatang: 300_000 },
  { category: 'เสื้อผ้า', limitSatang: 200_000 },
  // ตั้งต่ำกว่าที่จ่ายจริง (฿578) เพื่อให้เห็นสถานะ "เกินงบ"
  { category: 'บริการสตรีมมิ่ง', limitSatang: 50_000 },
];

// v2: งบย้ายจากระดับหมวดหลักไปอยู่ที่หมวดย่อย -> คีย์เดิมใช้ต่อไม่ได้
const STORAGE_KEY = 'expense-planner:budgets-v2';

export const loadBudgets = () =>
  loadMockCollection(STORAGE_KEY, 'งบประมาณ', BudgetSchema, isMockup ? BUDGETS : []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveBudgets = (items: Budget[]) =>
  saveMockCollection(STORAGE_KEY, BudgetSchema, items);
