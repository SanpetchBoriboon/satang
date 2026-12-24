// ponytail: browser storage -> back this with the Phase B2 budget API later

import { BudgetSchema } from '@expense-planner/shared';
import type { Budget } from '@expense-planner/shared';
import { loadLocalCollection, saveLocalCollection } from './storage';

export type { Budget } from '@expense-planner/shared';

// v2: งบย้ายจากระดับหมวดหลักไปอยู่ที่หมวดย่อย -> คีย์เดิมใช้ต่อไม่ได้
export const BUDGETS_STORAGE_KEY = 'expense-planner:budgets-v2';

export const loadBudgets = () =>
  loadLocalCollection(BUDGETS_STORAGE_KEY, 'งบประมาณ', BudgetSchema, []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveBudgets = (items: Budget[]) =>
  saveLocalCollection(BUDGETS_STORAGE_KEY, BudgetSchema, items);
