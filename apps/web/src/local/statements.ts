// ponytail: browser storage -> replace with the Phase B4 statements API.

import { StatementSchema } from '@expense-planner/shared';
import type { Statement } from '@expense-planner/shared';
import { loadLocalCollection, saveLocalCollection } from './storage';

export type { Statement } from '@expense-planner/shared';

const STORAGE_KEY = 'expense-planner:statements-v1';

export const loadStatements = () =>
  loadLocalCollection(STORAGE_KEY, 'ใบแจ้งยอด', StatementSchema, []);

/** false = local storage write failed or data did not match the shared statement schema. */
export const saveStatements = (items: Statement[]) =>
  saveLocalCollection(STORAGE_KEY, StatementSchema, items);
