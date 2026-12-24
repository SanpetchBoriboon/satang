// ponytail: browser storage -> swap for the transactions API once it exists
import { TransactionSchema } from '@expense-planner/shared';
import type { Transaction } from '@expense-planner/shared';
import { loadLocalCollection, saveLocalCollection } from './storage';

export type { Transaction } from '@expense-planner/shared';

export const TRANSACTIONS_STORAGE_KEY = 'expense-planner:transactions';

export const loadTransactions = () =>
  loadLocalCollection(TRANSACTIONS_STORAGE_KEY, 'รายการ', TransactionSchema, []);

/** false = บันทึกลงเครื่องไม่สำเร็จ (ให้ผู้เรียกแจ้งผู้ใช้) */
export const saveTransactions = (items: Transaction[]) =>
  saveLocalCollection(TRANSACTIONS_STORAGE_KEY, TransactionSchema, items);
